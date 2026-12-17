import type { NativeBridge } from './bridge';
import type { NoteSession, NoteWorkspace } from './workspace';
import type { NoteSnapshot } from './types';
import { describeNote } from './notePresentation';
import { renderDocumentPreview } from './documentPreview';
import { confirmRestore, type NoteSurfaces } from './surfaces';
import type { JSONContent } from '@tiptap/core';

export interface FiledEntry { id:string; title:string; date:string; snapshot:NoteSnapshot }
interface Turn { id:string; snapshot:NoteSnapshot }

export function plainFiledText(node:JSONContent):string {
  if (node.type === 'hardBreak') return '\n';
  const inline = ['paragraph','heading','codeBlock'].includes(node.type ?? '');
  return node.text ?? node.content?.map(plainFiledText).join(inline ? '' : '\n') ?? '';
}

export function setupFiledPages(workspace:NoteWorkspace, bridge:NativeBridge, surfaces:NoteSurfaces,
  name:(id:string)=>string, switched:(id:string)=>void, busy:()=>boolean, report:(error:unknown)=>void) {
  const get = (id:string) => document.getElementById(id)!;
  const turnButton = get('turn-page');
  const dialog = get('turn-dialog') as HTMLDialogElement;
  const title = get('turn-title') as HTMLInputElement;
  const form = get('turn-form') as HTMLFormElement;
  const toast = get('turn-toast');
  const emptyToast = get('empty-page-toast');
  const list = get('filed-list');
  const search = get('filed-search') as HTMLInputElement;
  const preview = get('filed-preview');
  const restoreButton = get('filed-restore');
  const deleteButton = get('filed-delete');
  let entries: FiledEntry[] = [];
  let selection: FiledEntry | undefined;
  let pending = false;
  let loadGeneration = 0;
  let undo: { session:NoteSession; id:string } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let toastDeadline = 0;
  let toastRemaining = 0;
  function hideToast() {
    clearTimeout(timer); timer = undefined;
    toastRemaining = 0; toastDeadline = 0;
    undo = undefined;
    toast.classList.remove('is-paused');
    toast.hidden = emptyToast.hidden = true;
  }
  function scheduleToastHide(target: HTMLElement, duration: number) {
    clearTimeout(timer);
    toastDeadline = Date.now() + duration;
    toastRemaining = duration;
    timer = setTimeout(hideToast, duration);
    if (target === toast) toast.classList.remove('is-paused');
  }
  function showToast(entry?: Turn) {
    hideToast();
    if (entry && workspace.active) undo = { session: workspace.active, id: entry.id };
    const target = entry ? toast : emptyToast;
    const duration = entry ? 5000 : 2000;
    target.hidden = false;
    // 连续触发同一条提示时，淡出动画也要重新计时。
    target.getAnimations?.().forEach(animation => { animation.currentTime = 0; });
    scheduleToastHide(target, duration);
  }
  toast.addEventListener('pointerenter', () => {
    if (toast.hidden || timer === undefined) return;
    toastRemaining = Math.max(1200, toastDeadline - Date.now());
    clearTimeout(timer); timer = undefined;
    toast.classList.add('is-paused');
  });
  toast.addEventListener('pointerleave', () => {
    if (toast.hidden || timer !== undefined) return;
    scheduleToastHide(toast, toastRemaining || 1500);
  });

  turnButton.onclick = () => {
    const session = workspace.active;
    if (busy() || workspace.changingPage || !session || session.editor.view.composing) return;
    surfaces.close(false);
    const summary = describeNote(session.editor.getJSON());
    if (!summary.hasContent) { showToast(); return; }
    title.value = summary.title || name(session.pageID);
    get('turn-error').textContent = '';
    dialog.showModal(); title.select();
  };
  dialog.oncancel = event => { if (pending) event.preventDefault(); };
  get('turn-cancel').onclick = () => { if (!pending) dialog.close(); };
  form.onsubmit = event => {
    event.preventDefault();
    if (pending || !workspace.active) return;
    const label = title.value.trim();
    if (!label) { get('turn-error').textContent = '请填写归档名称'; return; }
    pending = true;
    form.querySelectorAll('button').forEach(el => el.disabled = true);
    let entry: Turn;
    void workspace.restoreActive(async (pageID, expectedRevision) => {
      entry = await bridge.request<Turn>('turnPage', {pageID,expectedRevision,title:label}, null);
      return entry.snapshot;
    }).then(() => {
      dialog.close();
      showToast(entry);
      workspace.active?.editor.commands.focus();
    }).catch(error => { get('turn-error').textContent = error.message; }).finally(() => {
      pending = false; form.querySelectorAll('button').forEach(el => el.disabled = false);
    });
  };
  async function restore(pageID:string, id:string, revert:boolean) {
    if (pending) throw Error('正在处理其他操作');
    pending = true;
    try {
      // 只有从归档列表恢复才需要切页，轻提示的撤销只作用于当前页。
      if (!revert) {
        await workspace.activate(pageID);
        if (workspace.active?.pageID !== pageID) throw Error('目标便签已切换，请重新选择');
        switched(pageID);
      }
      await workspace.restoreActive((page,expectedRevision) => {
        if (page !== pageID) throw Error('目标便签已切换，请重新选择');
        return bridge.request<NoteSnapshot>('restoreFiledPage', {pageID,id,expectedRevision,undo:revert},null);
      });
      hideToast();
    } finally { pending = false; }
  }
  get('turn-undo').onclick = () => {
    if (!undo || pending || busy() || workspace.changingPage || workspace.active !== undo.session ||
        workspace.active.editor.view.composing) return;
    void restore(undo.session.pageID,undo.id,true).catch(report);
  };

  function openPreview(entry: FiledEntry) {
    try { renderDocumentPreview(preview, entry.snapshot.document); } catch (error) { report(error); return; }
    selection = entry;
    list.hidden = search.hidden = true;
    preview.hidden = restoreButton.hidden = deleteButton.hidden = false;
    get('filed-count').textContent = entry.title;
    surfaces.onBack = renderList;
    restoreButton.focus();
  }

  function renderList() {
    selection = undefined; surfaces.onBack = undefined;
    list.hidden = search.hidden = false;
    preview.hidden = restoreButton.hidden = deleteButton.hidden = true;
    preview.replaceChildren(); list.replaceChildren();
    const query = search.value.trim().toLowerCase();
    const visible = entries.filter(e => [e.title,name(e.snapshot.pageID),plainFiledText(e.snapshot.document)].join('\n').toLowerCase().includes(query));
    get('filed-count').textContent = `${visible.length} 份归档`;
    if (!visible.length) list.textContent = query ? '没有匹配的归档' : '还没有归档。点右上角归档按钮即可收好一页。';
    for (const entry of visible) {
      const button = document.createElement('button'); button.className = 'menu-action';
      const label = document.createElement('strong'); label.textContent = entry.title;
      const date = document.createElement('small');
      date.textContent = `${name(entry.snapshot.pageID)} · ${new Date(entry.date).toLocaleDateString()}`;
      button.append(label,date); list.append(button);
      button.onclick = () => openPreview(entry);
    }
  }
  search.oninput = renderList;

  const isFiledTabVisible = () => surfaces.current === 'history-panel' && !get('history-tab-filed').hidden;

  function openList(focusSearch = true) {
    hideToast();
    const generation = ++loadGeneration;
    search.value = ''; entries = []; renderList(); list.textContent = '正在读取…';
    if (focusSearch) search.focus();
    void bridge.request<FiledEntry[]>('listFiledPages').then(items => {
      if (generation === loadGeneration && isFiledTabVisible()) { entries = items; renderList(); }
    }).catch(error => { if (generation === loadGeneration && isFiledTabVisible()) list.textContent = error.message; });
  }

  function openEntry(entry: FiledEntry, all: FiledEntry[]) {
    hideToast();
    loadGeneration++;
    search.value = '';
    // 搜索时已经读取完整归档，立即返回或删除时也能展示其余条目。
    entries = all;
    openPreview(entry);
  }

  restoreButton.onclick = () => {
    if (!selection || busy()) return;
    const { id,snapshot } = selection;
    void confirmRestore('恢复到「'+name(snapshot.pageID)+'」？','如果原页已有内容，会先将它另存到归档。','恢复到原页',
      () => restore(snapshot.pageID,id,false)).then(ok => { if (ok) surfaces.close(); });
  };

  deleteButton.onclick = () => {
    if (!selection || busy()) return;
    const target = selection;
    void confirmRestore('删除这份归档？', `「${target.title}」删除后无法恢复，当前七页内容不受影响。`, '删除归档',
      async () => {
        await bridge.request('deleteFiledPage', { id: target.id });
        loadGeneration++;
        entries = entries.filter(item => item.id !== target.id);
      }, '正在删除…').then(ok => { if (ok) renderList(); });
  };

  return {
    openList,
    openEntry,
    changed() {
      const session = workspace.active;
      turnButton.hidden = !session || !describeNote(session.editor.getJSON()).hasContent;
      // 整套恢复后页号可能相同，但旧的归档撤销不能应用到新会话。
      if (!emptyToast.hidden || (undo && session !== undo.session)) hideToast();
    }
  };
}
