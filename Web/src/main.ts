import { matchesShortcut, shortcutActions, type ShortcutAction } from './shortcuts';
import { setupFiledPages, type FiledEntry } from './filedPages';
import { setupGuide } from './guide';
import { isSkinArrow, setupSkinPicker, skins, type Skin } from './skinPicker';
import { selectAllNoteText } from './editorInput';
import { renderDocumentPreview } from './documentPreview';
import { setupPageDock } from './pageDock';
import { NoteSurfaces } from './surfaces';
import { serializeMarkdown } from './markdown';
import { appendTask, insertTask, isBlankPage } from './editor';
import { applyFormat, formatActive, formats, type Format } from './formatting';
import { connectNative, windows, windowsDefaults, prepareWindows, matchesWindowsKey, keyLabel, recordWindowsKey, edgeSkin } from './platform';
import { NoteWorkspace, type LoadedPage, type NoteSession } from './workspace';
import { defaultSettings, fixedSettings, pages, pageName, type AppSettings, type HotKeySettings } from './pages';
import type { SaveReceipt, NoteSnapshot } from './types';
import { beginHistoryLoad, showHistory, type HistoryEntry } from './history';
import { describeNote, exportName } from './notePresentation';
import { insertPlainParagraphAfterBlock, clearCompleted, completedSummary } from './dailyEditing';
import { setCompletedFold } from './completedFold';
import { setupSearch } from './search';
import { previewArchive, validateArchiveDocuments, type ArchivePreview, type WorkspaceArchive } from './archiveUI';

declare global {
  interface Window {
    webkit?: { messageHandlers: { notes: { postMessage: (message: unknown) => void } } };
    totNotes: { receive: (message: unknown) => void; selectAll: () => boolean };
  }
}
const status = document.querySelector<HTMLSpanElement>('#status')!;
const retry = document.querySelector<HTMLButtonElement>('#retry')!;
const exportButton = document.querySelector<HTMLButtonElement>('#export')!;
const hint = document.querySelector<HTMLDivElement>('#hint')!;
const count = document.querySelector<HTMLSpanElement>('#word-count')!;
let dragRegionQueued = false;
const windowMode = document.querySelector<HTMLButtonElement>('#window-mode')!;
const pin = document.querySelector<HTMLButtonElement>('#pin-button')!;
const tabs = document.querySelector<HTMLElement>('.page-tabs')!;
const bridge = connectNative(window);
const defaults = windows ? { ...defaultSettings, ...windowsDefaults } : defaultSettings;
if (windows) prepareWindows(bridge);
window.totNotes = { receive: value => bridge.receive(value), selectAll: () => selectAllNoteText(workspace.active?.editor) };
let settings = { ...defaults };
let previewSkin: Skin | undefined;
let loadFailed = false;
let initialLoading = true;
let systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
let systemSolid = false;
let preferenceQueue = Promise.resolve();
let preferenceError: Error | undefined;
let statusDetail = '';
let preferenceRevision = 0;
let exportInProgress = false;
let historyOpen = false;
let hotKeyRecording = false;
let archiveBusy = false;
let operationError: { message: string; retry?: () => Promise<void> } | undefined;
const busy = (): boolean => initialLoading || historyOpen || hotKeyRecording || archiveBusy || exportInProgress || !!document.querySelector('dialog[open]');
interface PageOverview { pageID: string; snapshot?: NoteSnapshot | null; error?: string }
interface PageView extends ReturnType<typeof describeNote> {
  document?: NoteSnapshot['document']; scrollTop?: number; error?: string; revision: number;
}
const pageOverviews = new Map<string, PageView>();
const pagePreview = document.querySelector<HTMLElement>('#page-preview')!;
let previewPageID: string | undefined;
let hoveredPageID: string | undefined;
let stripPointer: {x:number;y:number} | undefined;
let overviewGeneration = 0;
async function refreshPageOverview(): Promise<void> {
  const generation = ++overviewGeneration;
  const overview = await bridge.request<PageOverview[]>('listPages');
  if (generation !== overviewGeneration || !Array.isArray(overview)) return;
  for (const page of overview) if (page.pageID !== workspace.active?.pageID) {
    // 读取七页期间可能已经编辑并切走，迟到的摘要不能覆盖更新的正文。
    const revision = page.snapshot?.revision ?? 0;
    if ((pageOverviews.get(page.pageID)?.revision ?? 0) > revision) continue;
    pageOverviews.set(page.pageID, { ...describeNote(page.snapshot?.document), error: page.error,
      document: page.snapshot?.document, scrollTop: page.snapshot?.selection?.scrollTop, revision });
  }
  renderAppearance();
  if (hoveredPageID) previewPage(hoveredPageID, true);
}
const workspace = new NoteWorkspace(document.querySelector('#editor')!, id => bridge.request<LoadedPage>('loadPage', { pageID: id }),
  snapshot => bridge.request<SaveReceipt>('save', snapshot));

const surfaces = new NoteSurfaces(() => workspace.active?.editor.commands.focus(undefined, { scrollIntoView:false }));
let undoCleanup: { session:NoteSession; document:string } | undefined;
let undoTimer: ReturnType<typeof setTimeout> | undefined;

function setStatus(text: string, error = false): void {
  const failed = workspace.failedSession;
  statusDetail = text; status.dataset.error = String(error);
  status.textContent = error ? (loadFailed && !workspace.active ? '无法读取' : failed ? '尚未保存' : preferenceError ? '设置未保存' : '操作未完成') : text;
  document.querySelector<HTMLElement>('#error-banner')!.hidden = !error;
  document.querySelector('#error-heading')!.textContent = failed ? '这次修改还没有保存' : '这项操作还未完成';
  document.querySelector('#error-summary')!.textContent = failed && failed !== workspace.active
    ? '「' + pageName(settings, failed.pageID) + '」的修改尚未保存，请重试保存。'
    : failed ? '内容仍在窗口中，请重试保存或先导出一份副本。' : text;
  document.body.classList.toggle('error', error); retry.hidden = !error;
  document.querySelector<HTMLButtonElement>('#error-details-button')!.hidden = !error;
}
function showError(error: unknown, retryAction?: () => Promise<void>): void {
  const message = error instanceof Error ? error.message : '操作失败，内容仍保留在窗口中';
  if (!workspace.failedSession && !preferenceError) operationError = { message, retry: retryAction };
  if (operationError || workspace.failedSession) renderSaveStatus(); else setStatus(message, true);
}
const guide = setupGuide(saveSettings, closePanels, insertCurrentTask);
const filed = setupFiledPages(workspace,bridge,surfaces,id=>pageName(settings,id),pageID=>saveSettings({pageID}),busy,showError);
document.querySelector('#collapse-note')!.addEventListener('click', () => {
  if (busy() || workspace.changingPage || workspace.active?.editor.view.composing) return;
  cancelPagePreview(); surfaces.close(false); void bridge.request('collapseNote').catch(showError);
});
function renderAppearance(): void {
  guide.render(settings);
  const dark = (previewSkin ?? settings.skin) === 'moon' || settings.theme === 'dark' || (settings.theme === 'system' && systemDark);
  document.body.classList.toggle('dark', dark); document.body.classList.toggle('solid', settings.reduceTransparency || systemSolid);
  const skin = previewSkin ?? settings.skin;
  document.body.dataset.skin = skin;
  document.body.classList.toggle('without-decorations', !settings.decorations);
  const family = settings.fontFamily === 'auto' ? (skins.find(item => item.id === skin)?.font ?? 'system') : settings.fontFamily;
  document.body.style.setProperty('--note-font-family', family === 'hand' ? '"Jot WenKai", var(--font-ui)' : family === 'serif' ? '"Songti SC", "STSong", "SimSun", "宋体", serif' : 'var(--font-ui)');
  document.querySelector<HTMLSelectElement>('#font-family')!.value = settings.fontFamily;
  document.querySelectorAll<HTMLButtonElement>('[data-preview-skin]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.previewSkin === settings.skin));
    button.classList.toggle('is-preview', button.dataset.previewSkin === previewSkin);
  });
  // 保留已保存的字号档位值，渲染为紧凑版的 13 / 14 / 16 pt，避免重置用户的档位选择。
  document.body.style.setProperty('--editor-font', `${settings.fontSize - 2}px`);
  renderPageHeader(previewPageID ?? workspace.active?.pageID);
  const page = pages.find(page => page.id === workspace.active?.pageID) ?? pages[2];
  tabs.style.setProperty('--active-page', String(pages.indexOf(page)));
  document.querySelector('#notes-title')!.textContent = `当前页 · ${pageName(settings,page.id)}`;
  tabs.querySelectorAll<HTMLButtonElement>('button').forEach((button, index) => {
    button.style.setProperty('--dot', dark ? pages[index].dark : pages[index].color);
    if (button.dataset.page === workspace.active?.pageID) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    const summary = pageOverviews.get(pages[index].id);
    button.classList.toggle('has-content', summary?.hasContent === true);
    button.classList.toggle('unavailable', !!summary?.error);
    const title = summary?.error ? '无法读取' : summary ? summary.title || (summary.hasContent ? '未填写文字' : '空白页') : '正在读取';
    button.setAttribute('aria-label', `第 ${index + 1} 页 · ${pageName(settings, pages[index].id)} · ${title}`);
  });
  renderShortcuts();
  document.body.classList.toggle('pinned', settings.pinned);
  scheduleDragRegion();
  pin.setAttribute('aria-pressed', String(settings.pinned));
  pin.setAttribute('aria-label', settings.pinned ? '取消置顶' : '置顶便签');

  document.querySelector<HTMLInputElement>('#solid-toggle')!.checked = settings.reduceTransparency;
  if (windows) {
    document.querySelector<HTMLInputElement>('#auto-update')!.checked = settings.autoUpdate === true;
    document.querySelector<HTMLInputElement>('#edge-toggle')!.checked = settings.edgeEnabled !== false;
    document.querySelectorAll<HTMLButtonElement>('[data-edge-skin]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.edgeSkin === edgeSkin(settings.edgeSkin)));
    });
  }
  document.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach(button => {
    button.classList.toggle('selected', button.dataset.theme === settings.theme); button.setAttribute('aria-pressed', String(button.dataset.theme === settings.theme));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-font]').forEach(button => {
    button.classList.toggle('selected', Number(button.dataset.font) === settings.fontSize); button.setAttribute('aria-pressed', String(Number(button.dataset.font) === settings.fontSize));
  });
}
function renderPageHeader(pageID?: string): void {
  const dark = document.body.classList.contains('dark');
  const page = pages.find(page => page.id === pageID) ?? pages[2];
  document.body.style.setProperty('--page-color', dark ? page.dark : page.color);
  document.body.style.setProperty('--page-rgb', page.rgb);
  const index = pages.indexOf(page);
  document.body.style.setProperty('--accent', dark ? page.dark : ['#8c6a1a','#9a5734','#a34260','#7d5d93','#6b6474','#2d7480','#59703f'][index]);

  document.querySelector<HTMLElement>('.page-track')!.hidden = !workspace.active;
  document.querySelector('#page-index')!.textContent = String(index + 1).padStart(2,'0');
  document.querySelector('#current-page-name')!.textContent = pageName(settings,page.id);
}

// 借用已有的七页快照，只替换可见内容，原编辑器保持焦点、选区及滚动位置。
function previewPage(id?: string, refresh = false): void {
  const active = workspace.active;
  const page = id ? pageOverviews.get(id) : undefined;
  if (!active || id === active.pageID || !page || page.error || busy() || surfaces.current ||
      active.editor.view.composing || !active.editor.isEditable) id = undefined;
  if (previewPageID === id && !refresh) return;
  pagePreview.replaceChildren();
  if (id && page?.document && page.hasContent) {
    try {
      renderDocumentPreview(pagePreview, page.document, active?.editor.schema);
      if (settings.hideCompleted) {
        for (const item of pagePreview.querySelectorAll('li[data-checked=true]')) {
          if (!item.querySelector('li[data-checked=false]')) item.classList.add('completed-folded');
        }
      }
    }
    catch { id = undefined; }
  }
  previewPageID = id;
  pagePreview.hidden = !id;
  document.body.classList.toggle('previewing-page', !!id);
  document.body.classList.toggle('previewing-empty', !!id && !page?.hasContent);
  if (id) {
    pagePreview.scrollTop = workspace.scrollPosition(id) ?? page?.scrollTop ?? 0;
    const text = pagePreview.textContent ?? '';
    document.body.classList.toggle('full-page', text.length > 88 || pagePreview.scrollHeight > pagePreview.clientHeight);
    count.textContent = String(Array.from(text.replace(/\s/g, '')).length) + ' 字';
  } else {
    renderPageStats();
  }
  renderPageHeader(id ?? active?.pageID);
}

function renderContent(): void {
  if (previewPageID) {
    previewPageID = undefined;
    pagePreview.hidden = true;
    pagePreview.replaceChildren();
    document.body.classList.remove('previewing-page','previewing-empty');
  }
  filed.changed();
  const session = workspace.active;
  if (session) {
    const documentJSON = session.editor.getJSON();
    pageOverviews.set(session.pageID, { ...describeNote(documentJSON), document: documentJSON, scrollTop: session.scrollTop, revision: session.revision });
    setCompletedFold(session.editor, settings.hideCompleted);
    const completed = completedSummary(documentJSON);
    const toggle = document.querySelector<HTMLButtonElement>('#completed-summary')!;
    toggle.hidden = completed.total === 0;
    toggle.textContent = `${settings.hideCompleted ? '已隐藏' : '已完成'} ${completed.total} 项`;
    document.querySelector('#fold-completed')!.textContent = settings.hideCompleted ? '显示已完成' : '隐藏已完成';
    document.querySelector<HTMLButtonElement>('#clear-completed')!.disabled = completed.removable === 0;
    document.querySelector('#clear-completed')!.textContent = `移除 ${completed.removable} 项已完成待办`;
    if (undoCleanup && (undoCleanup.session !== session || undoCleanup.document !== JSON.stringify(session.editor.getJSON()))) { undoCleanup = undefined; document.querySelector<HTMLElement>('#undo-toast')!.hidden = true; }
  }
  hint.hidden = !session || !isBlankPage(session.editor);
  renderPageStats();
  renderAppearance();
  document.querySelectorAll<HTMLButtonElement>('[data-format]').forEach(button => {
    const active = !!session && formatActive(session.editor, button.dataset.format as Format);
    button.setAttribute('aria-pressed', String(active)); button.classList.toggle('selected', active);
  });
}
function renderPageStats(): void {
  const session = workspace.active;
  const doc = session?.editor.state.doc;
  count.textContent = `${Array.from((session?.editor.getText() ?? '').replace(/\s/g, '')).length} 字`;
  document.body.classList.toggle('full-page', (doc?.textContent.length ?? 0) > 88 || (doc?.childCount ?? 0) > 6 ||
    ((session?.editor.view.dom.lastElementChild?.getBoundingClientRect().bottom ?? 0) - (session?.editor.view.dom.getBoundingClientRect().top ?? 0)) > document.querySelector('#editor')!.clientHeight * .72);
}
workspace.onChange = renderContent;
let lastUsageAttempt = 0;
function recordUsage(): void {
  if (windows || !settings.usageStatistics || initialLoading || Date.now() - lastUsageAttempt < 60_000) return;
  lastUsageAttempt = Date.now();
  void bridge.request('usageActivity').catch(() => {});
}
workspace.onEdit = () => { recordUsage(); };
document.querySelector('#editor')!.addEventListener('pointerdown', recordUsage);
function renderSaveStatus(): void {
  const session = workspace.active;
  const failed = workspace.failedSession;
  const state = failed ? 'error' : session?.coordinator.status ?? 'saved';
  const error = failed?.coordinator.error;
  if (loadFailed && !session) { setStatus(operationError?.message ?? '正文加载失败，请重新加载', true); retry.textContent = '重新加载'; return; }
  retry.textContent = preferenceError && state !== 'error' ? '重试设置' : operationError && state !== 'error' ? (operationError.retry ? '重试操作' : '查看详情') : '重试保存';
  if (preferenceError && state !== 'error') {
    setStatus(`设置未保存：${preferenceError.message}`, true); return;
  }
  if (operationError && state !== 'error') { setStatus(operationError.message, true); return; }
  setStatus(state === 'saved' ? (workspace.active?.recovered ? '已从备份恢复' : '已保存') : state === 'error' ? `保存失败，请重试或导出备份：${error}` : '正在保存…', state === 'error');
}
workspace.onStatus = renderSaveStatus;
function saveSettings(patch: Partial<AppSettings>): void {
  settings = { ...settings, ...patch }; renderAppearance();
  const revision = ++preferenceRevision;
  preferenceQueue = preferenceQueue.then(async () => {
    try {
      // 排队期间托盘、窗口和快捷键可能已更新，发送时再取得完整设置。
      await bridge.request('setSettings', { ...settings });
      if (revision === preferenceRevision) preferenceError = undefined;
    } catch (error) {
      // 旧设置的失败不能覆盖更新的选择；最新失败保持可见，直到真正重试成功。
      if (revision === preferenceRevision) preferenceError = error instanceof Error ? error : Error('设置保存失败');
    }
    document.querySelector('#preference-message')!.textContent = preferenceError ? `设置未保存：${preferenceError.message}` : '';
    renderSaveStatus();
  });
}
function editingAvailable(): void {
  loadFailed = false; exportButton.disabled = exportInProgress; retry.textContent = '重试保存';
  void bridge.request('editorReady').catch(showError);
}
async function selectPage(pageID: string): Promise<void> {
  if (busy()) return;
  closePanels();
  hoveredPageID = undefined;
  try {
    await workspace.activate(pageID);
    if (workspace.active?.pageID === pageID) { editingAvailable(); saveSettings({ pageID }); guide.advance('pages'); }
  } catch (error) { previewPage(); showError(error); }
}
// 折叠条与主窗的圆点位置不同。展开使按钮移到指针下时，等指针真正移动再试读。
function stillAtStrip(event: PointerEvent): boolean {
  return !!stripPointer && Math.hypot(event.clientX-stripPointer.x,event.clientY-stripPointer.y)<2;
}
function hoverTab(event: PointerEvent, id: string): void {
  if (event.buttons || event.pointerType === 'touch') return;
  if (stillAtStrip(event)) return;
  stripPointer=undefined;
  hoveredPageID=id;
  previewPage(id);
}
if (windows) document.addEventListener('pointermove',event=>{
  if (!stripPointer || !(event.target instanceof Element)) return;
  if (stillAtStrip(event)) {
    if (tabs.contains(event.target)) event.stopPropagation();
    return;
  }
  stripPointer=undefined;
  const id=event.target.closest<HTMLElement>('.page-tab')?.dataset.page;
  if (id) hoverTab(event,id);
},true);
pages.forEach((page, index) => {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'page-tab'; button.dataset.page = page.id;
  button.disabled = true;
  button.setAttribute('aria-label', `第 ${index + 1} 页 · ${page.name}`);
  button.setAttribute('aria-keyshortcuts', (windows ? 'Control+' : 'Meta+') + (index + 1));
  button.addEventListener('pointerenter', event => hoverTab(event,page.id));
  button.addEventListener('click', () => { void selectPage(page.id); }); tabs.append(button);
});

setupPageDock(tabs);
const cancelPagePreview = () => { hoveredPageID = undefined; previewPage(); };
tabs.addEventListener('pointerleave', cancelPagePreview);
tabs.addEventListener('pointercancel', cancelPagePreview);
window.addEventListener('blur', cancelPagePreview);
document.addEventListener('keydown', cancelPagePreview, true);
document.addEventListener('beforeinput', cancelPagePreview, true);
document.addEventListener('compositionstart', cancelPagePreview, true);
const track = document.createElement('span'); track.className = 'page-track'; track.setAttribute('aria-hidden','true'); tabs.append(track);
function closePanels(): void { surfaces.close(false); }
function togglePanel(id: string): void {
  if (busy() || workspace.active?.editor.view.composing) return;
  if (surfaces.current === id) { surfaces.close(); return; }
  surfaces.show(id, id === 'settings' ? 'notes' : undefined);
  if (id === 'skins') revealSelectedSkin();
}
for (const id of ['settings','format','notes','skins']) document.querySelector(`#${id}-button`)!.addEventListener('click', () => togglePanel(id));
document.querySelector('#close-skins')!.addEventListener('click', () => surfaces.close());
document.querySelector<HTMLButtonElement>('#skins-button')!.addEventListener('keydown', event => {
  if (!isSkinArrow(event) || busy() || workspace.active?.editor.view.composing) return;
  event.preventDefault(); if (surfaces.current !== 'skins') togglePanel('skins');
  document.querySelector<HTMLButtonElement>('#skins [aria-pressed=true]')?.focus({ preventScroll:true });
});
document.querySelector('#help-button')!.addEventListener('click', () => togglePanel('help-panel'));
document.querySelectorAll('[data-back]').forEach(button => button.addEventListener('click', () => { if (!busy()) surfaces.back(); }));
for (const format of formats) {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'menu-action';
  const mark = ['bold','italic','strike','code'].includes(format.id);
  const markLabels: Partial<Record<Format,string>> = {bold:'B',italic:'I',strike:'S'};
  button.dataset.format = format.id; button.textContent = markLabels[format.id] ?? format.label;
  if (format.id === 'code') button.innerHTML = '<svg aria-hidden="true"><use href="#i-code"/></svg>';
  button.setAttribute('aria-label', format.label);
  if (format.shortcut) button.setAttribute('aria-description', keyLabel(format.shortcut));
  // 鼠标操作保留编辑选区；键盘操作同样使用编辑器保存的逻辑选区。
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    if (!busy() && workspace.active && applyFormat(workspace.active.editor,format.id)) {
      if (!mark) closePanels(); renderContent();
    }
  });
  document.querySelector(mark ? '#mark-actions' : format.id === 'clear' ? '#extra-formats' : '#format-actions')!.append(button);
}
// 段落类型按设计稿排列，任务仍使用现有的同一行插入动作。
const blockActions = document.querySelector('#format-actions')!;
const blockIcons: Record<string,string> = { task:'task',bulletList:'list',orderedList:'list',blockquote:'quote',codeBlock:'code' };
for (const id of ['paragraph','heading1','task','bulletList','orderedList','blockquote','heading2','codeBlock']) {
  const button = document.querySelector<HTMLButtonElement>(id === 'task' ? '#insert-task' : `[data-format="${id}"]`)!;
  const icon = blockIcons[id];
  if (icon) button.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true"><use href="#i-${icon}"/></svg>`);
  blockActions.append(button);
}
document.addEventListener('pointerdown', event => {
  if (busy()) return;
  if (!(event.target as Element).closest('.popover,.content-pane,#rename-page,#completed-summary,#format-button,#notes-button,#skins-button,#help-button') && !document.querySelector<HTMLElement>('.content-pane:not([hidden])')) closePanels();
});
document.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach(button => button.addEventListener('click', () => { if (!busy()) saveSettings({ theme: button.dataset.theme as AppSettings['theme'] }); }));
document.querySelectorAll<HTMLButtonElement>('[data-font]').forEach(button => button.addEventListener('click', () => { if (!busy()) saveSettings({ fontSize: Number(button.dataset.font) as AppSettings['fontSize'] }); }));
function previewAppearance(skin?: Skin): void {
  if (skin && (busy() || surfaces.current !== 'skins')) return;
  if (previewSkin === skin) return;
  previewSkin = skin; renderAppearance();
  // 原生尖角同步临时配色；该消息不修改偏好或正文。
  void bridge.request('previewSkin', { skin: skin ?? null }).catch(showError);
}
const revealSelectedSkin = setupSkinPicker(previewAppearance, skin => {
  if (busy()) return;
  saveSettings({ skin }); surfaces.close(); guide.advance('theme');
});
surfaces.onClose = id => {
  if (id === 'skins') previewAppearance();
  if (id === 'history-panel') { historyOpen = false; historyTabGeneration++; }
};
window.addEventListener('blur', () => { if (surfaces.current === 'skins') surfaces.close(false); });
document.querySelector('#font-family')!.addEventListener('change', event => {
  if (busy()) { renderAppearance(); return; }
  saveSettings({ fontFamily: (event.target as HTMLSelectElement).value as AppSettings['fontFamily'] });
});
if (windows) document.querySelectorAll<HTMLButtonElement>('[data-edge-skin]').forEach(button =>
  button.addEventListener('click', () => {
    if (!busy()) saveSettings({ edgeSkin: edgeSkin(button.dataset.edgeSkin) });
  }));
if (windows) document.querySelector<HTMLInputElement>('#auto-update')!.addEventListener('change', event => {
  saveSettings({autoUpdate:(event.currentTarget as HTMLInputElement).checked});
});
if (windows) document.querySelector<HTMLInputElement>('#edge-toggle')!.addEventListener('change', event => {
  const input = event.currentTarget as HTMLInputElement;
  if (busy()) { input.checked = settings.edgeEnabled !== false; return; }
  saveSettings({ edgeEnabled: input.checked });
});
document.querySelector('#solid-toggle')!.addEventListener('change', event => {
  const input = event.target as HTMLInputElement;
  if (busy()) { input.checked = settings.reduceTransparency; return; }
  saveSettings({ reduceTransparency: input.checked });
});
pin.addEventListener('click', () => { if (!busy()) saveSettings({ pinned: !settings.pinned }); });
function insertCurrentTask(text?: string): boolean {
  const editor = workspace.active?.editor;
  if (busy() || workspace.changingPage || !editor?.isEditable || editor.view.composing) return false;
  closePanels();
  return text ? appendTask(editor, text) : insertTask(editor);
}
for (const id of ['insert-task','empty-insert-task']) document.getElementById(id)!.addEventListener('click', () => {
  if (!guide.tryInsertExample()) insertCurrentTask();
});
let historyTab: 'filed' | 'snapshots' = 'filed';
let historyTabGeneration = 0;
type FiledPreview = { entry: FiledEntry; entries: FiledEntry[] };
function switchHistoryTab(tab: 'filed' | 'snapshots', preview?: FiledPreview): void {
  if (tab === 'snapshots' && !workspace.active) return;
  historyTab = tab;
  const generation = ++historyTabGeneration;
  document.querySelectorAll<HTMLButtonElement>('[data-history-tab]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.historyTab === tab));
  });
  document.querySelector<HTMLElement>('#history-tab-filed')!.hidden = tab !== 'filed';
  document.querySelector<HTMLElement>('#history-tab-snapshots')!.hidden = tab !== 'snapshots';
  surfaces.onBack = undefined;
  if (tab === 'filed') {
    historyOpen = false;
    if (preview) filed.openEntry(preview.entry, preview.entries); else filed.openList();
    return;
  }
  const session = workspace.active!;
  historyOpen = true;
  beginHistoryLoad();
  void (async () => {
    await workspace.flush();
    if (generation !== historyTabGeneration) return;
    const entries = await bridge.request<HistoryEntry[]>('listHistory', { pageID: session.pageID });
    if (generation !== historyTabGeneration || surfaces.current !== 'history-panel' || historyTab !== 'snapshots') return;
    showHistory(entries, async backupID => {
      await workspace.restoreActive((pageID, expectedRevision) => bridge.request<NoteSnapshot>('restoreHistory', { pageID, backupID, expectedRevision }));
      void refreshPageOverview().catch(showError);
    }, () => { historyOpen = false; if (!surfaces.current) workspace.active?.editor.commands.focus(undefined, { scrollIntoView: false }); }, surfaces, pageName(settings, session.pageID));
  })().catch(error => {
    if (generation !== historyTabGeneration) return;
    historyOpen = false;
    if (surfaces.current === 'history-panel') document.querySelector('#history-message')!.textContent = error instanceof Error ? error.message : '无法读取历史版本';
    showError(error);
  });
}
function openHistoryPanel(preview?: FiledPreview): void {
  if (busy() || !workspace.active || workspace.changingPage) return;
  closePanels();
  surfaces.show('history-panel', preview ? undefined : 'notes');
  switchHistoryTab('filed', preview);
}
document.querySelector('#history-button')!.addEventListener('click', () => openHistoryPanel());
document.querySelector('#close-history')!.addEventListener('click', () => {
  if (!initialLoading && !hotKeyRecording && !archiveBusy && !exportInProgress && !document.querySelector('dialog[open]')) surfaces.back();
});
document.querySelectorAll<HTMLButtonElement>('[data-history-tab]').forEach(button => {
  button.addEventListener('click', () => {
    if (archiveBusy || exportInProgress || hotKeyRecording) return;
    const next = button.dataset.historyTab as 'filed' | 'snapshots';
    if (next !== historyTab) switchHistoryTab(next);
  });
});
async function exportNote(all = false): Promise<void> {
  if (busy()) return;
  const session = workspace.active;
  if (!session) throw Error('正文尚未加载，无法导出');
  exportInProgress = true; exportButton.disabled = true;
  try {
    session.editor.view.dom.blur(); await new Promise(resolve => setTimeout(resolve, 0));
    if (session.editor.view.composing) throw Error('请先完成当前中文选词，再导出');
    if (all) {
      const overview = await bridge.request<PageOverview[]>('listPages');
      const files = pages.map((page, index) => {
        const stored = overview.find(item => item.pageID === page.id);
        if (!stored || stored.error) throw Error(`${page.name}无法读取，全部导出已取消`);
        const doc = page.id === session.pageID ? session.editor.getJSON() : stored.snapshot?.document;
        return { name: `${String(index + 1).padStart(2, '0')}-${exportName(describeNote(doc).title, pageName(settings, page.id))}`, text: doc ? serializeMarkdown(doc) : '' };
      });
      await bridge.request('exportAll', { files }, null);
    } else {
      const doc = session.editor.getJSON();
      const name = exportName(describeNote(doc).title, pageName(settings, session.pageID));
      await bridge.request('exportMarkdown', { text: serializeMarkdown(doc), name }, null);
    }
  } finally {
    exportInProgress = false; exportButton.disabled = !workspace.active;
    if (workspace.active === session && !session.editor.isDestroyed && !surfaces.current) {
      session.editor.commands.focus(undefined, { scrollIntoView: false });
    }
  }
}
const editableShortcuts = document.querySelector('#editable-shortcuts')!;
for (const action of [{ id: 'global', label: '打开 / 收起便签' }, ...shortcutActions]) {
  const row = document.createElement('div'); row.className = 'shortcut-row';
  const label = document.createElement('span'); label.textContent = action.label;
  if (action.id === 'global') { const badge = document.createElement('small'); badge.textContent = '全局'; label.append(badge); }
  const button = document.createElement('button'); button.type = 'button'; button.className = 'shortcut-key'; button.dataset.shortcut = action.id;
  button.setAttribute('aria-label', `修改${action.label}快捷键`);
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'shortcut-reset'; reset.textContent = '↺'; reset.dataset.resetShortcut = action.id;
  reset.setAttribute('aria-label', `恢复${action.label}默认快捷键`);
  button.addEventListener('click', () => { void changeShortcut(action.id, button); });
  reset.addEventListener('click', () => { void changeShortcut(action.id, button, true); });
  row.append(label, button, reset); editableShortcuts.append(row);
}
function renderShortcuts(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-shortcut]')) {
    const id = button.dataset.shortcut!;
    const key = id === 'global' ? settings.hotKey : settings.shortcuts[id as ShortcutAction];
    const original = id === 'global' ? defaults.hotKey : defaults.shortcuts[id as ShortcutAction];
    if (!button.classList.contains('is-recording')) button.textContent = key.label;
    button.disabled = hotKeyRecording;
    document.querySelector<HTMLButtonElement>(`[data-reset-shortcut="${id}"]`)!.disabled = hotKeyRecording || (key.keyCode === original.keyCode && key.modifiers === original.modifiers);
  }
  document.querySelector('#search-button')!.setAttribute('aria-description', settings.shortcuts.search.label);
  document.querySelector('#export span')!.textContent = settings.shortcuts.export.label;
}
async function changeShortcut(action: string, button: HTMLButtonElement, reset = false): Promise<void> {
  if (busy() || !workspace.active) return;
  const message = document.querySelector<HTMLElement>('#shortcut-message')!;
  const feedback = (text: string, error = false): void => { message.textContent = text; message.dataset.error = String(error); };
  const session = workspace.active;
  if (session.editor.view.composing) { feedback('请先完成中文选词，再录制快捷键'); return; }
  hotKeyRecording = true; session.editor.setEditable(false, false);
  if (!reset && button.dataset.shortcut) { button.classList.add('is-recording'); button.textContent = '请按组合键…'; }
  button.disabled = true; renderShortcuts(); feedback(reset ? '正在恢复默认…' : '按下新组合键，Esc 取消');
  try {
    await flushAll();
    const key = reset ? (action === 'global' ? defaults.hotKey : defaults.shortcuts[action as ShortcutAction])
      : windows ? await recordWindowsKey(bridge) : await bridge.request<HotKeySettings | null>('recordHotKey', undefined, null);
    if (!key) { feedback('已取消，原快捷键保持不变'); return; }
    const saved = await bridge.request<AppSettings>(action === 'global' ? 'setHotKey' : 'setShortcut', action === 'global' ? key : { action, key, reset });
    if (action === 'global') settings.hotKey = saved.hotKey;
    else settings.shortcuts = saved.shortcuts;
    feedback(reset ? '已恢复默认快捷键' : '快捷键已生效');
  } catch (error) { feedback(error instanceof Error ? error.message : '未能保存，原快捷键保持不变', true); }
  finally {
    hotKeyRecording = false; button.classList.remove('is-recording'); button.disabled = false;
    if (!session.editor.isDestroyed) session.editor.setEditable(true, false);
    renderAppearance();
  }
}
// 等设置回执时仍可能发生输入、切页或新的设置请求。两边都已落盘才能关闭。
async function flushAll(): Promise<void> {
  for (;;) {
    await workspace.flush();
    const pending = preferenceQueue;
    await pending;
    if (pending === preferenceQueue && !workspace.needsFlush) return;
  }
}
async function saveNow(): Promise<void> {
  if (busy()) return;
  try { await flushAll(); renderSaveStatus(); }
  finally { workspace.active?.editor.commands.focus(undefined, { scrollIntoView: false }); }
}
exportButton.addEventListener('click', () => { closePanels(); void exportNote().catch(error => showError(error, () => exportNote())); });
retry.addEventListener('click', () => {
  if (loadFailed) { void loadNote(); return; }
  if (operationError && !preferenceError && !workspace.failedSession) {
    const action = operationError.retry; if (!action) { openErrorDetails(); return; }
    operationError = undefined; void action().then(renderSaveStatus).catch(error => showError(error, action)); return;
  }
  void (async () => {
    if (preferenceError) { saveSettings({}); await preferenceQueue; }
    const failed = workspace.failedSession;
    await workspace.flush(); renderSaveStatus();
    if (failed && failed !== workspace.active) void refreshPageOverview().catch(showError);
    workspace.active?.editor.commands.focus(undefined, { scrollIntoView: false });
  })().catch(showError);
});
document.querySelector('#close')!.addEventListener('click', () => { void bridge.request('hide').catch(showError); });
document.querySelector('#check-updates')!.addEventListener('click', () => { void bridge.request('checkForUpdates', undefined, null).catch(showError); });
document.querySelector('#quit')!.addEventListener('click', () => { void bridge.request('quit').catch(showError); });
function runShortcut(action: ShortcutAction): void {
  if (busy()) return;
  if (action === 'search') openSearch();
  else if (action === 'export') void exportNote().catch(showError);
  else {
    const current = pages.findIndex(page => page.id === workspace.active?.pageID);
    void selectPage(pages[(current + (action === 'next' ? 1 : 6)) % 7].id);
  }
}
document.addEventListener('keydown', event => {
  if (event.defaultPrevented) return;
  if (document.querySelector('dialog[open]') || hotKeyRecording) return;
  if (event.isComposing || event.keyCode === 229 || workspace.active?.editor.view.composing) return;
  // Windows 在捕获阶段接管宿主快捷键，斜杠菜单仍由编辑器优先取消。
  if (windows && event.key === 'Escape' && document.querySelector('.slash-menu')) return;
  if (historyOpen || archiveBusy) { if (event.key === 'Escape') { event.preventDefault(); if (surfaces.onBack || historyOpen) surfaces.back(); } return; }
  const matches = windows ? matchesWindowsKey : matchesShortcut;
  const shortcut = shortcutActions.find(action => matches(event, settings.shortcuts[action.id]));
  if (shortcut) { event.preventDefault(); runShortcut(shortcut.id); return; }
  if (event.key === 'Escape' && search.isOpen) { event.preventDefault(); search.close(); workspace.active?.editor.commands.focus(undefined, { scrollIntoView: false }); return; }
  const primary = windows ? event.ctrlKey && !event.metaKey : event.metaKey && !event.ctrlKey;
  if (primary && !event.altKey && !event.shiftKey) {
    if (/^[1-7]$/.test(event.key)) { event.preventDefault(); void selectPage(pages[Number(event.key) - 1].id); }
    if (windows && [87,81,83].includes(event.keyCode)) {
      event.preventDefault();
      if (event.keyCode === 83) void saveNow().catch(showError);
      else void bridge.request(event.keyCode === 87 ? 'hide' : 'quit').catch(showError);
    }
  }
  if (event.key === 'Escape') {
    event.preventDefault(); const open = !!surfaces.current;
    if (open) surfaces.back();
    else if (guide.active) guide.finish();
    else void bridge.request('hide').catch(showError);
  }
}, windows);
bridge.onCommand = message => {
  if (message.type === 'requestFlush') {
    stripPointer=undefined;
    cancelPagePreview();
    if (windows && !busy()) { search.close(); surfaces.close(false); }
    else if (surfaces.current === 'skins') surfaces.close(false);
    void (async () => {
      try {
        // 初次加载失败且始终只读时，不存在未保存编辑，允许正常退出。
        if (!workspace.active && !loadFailed) throw Error('编辑器尚未完成加载');
        await flushAll();
        if (preferenceError) throw Error(`设置未保存：${preferenceError.message}`);
        bridge.send({ type: 'flushResult', requestID: message.requestID, ok: true });
      } catch (error) {
        showError(error); bridge.send({ type: 'flushResult', requestID: message.requestID, ok: false, error: statusDetail });
      }
    })();
  } else if (windows && message.type === 'updateStatus') {
    const update = document.querySelector<HTMLButtonElement>('#check-updates')!;
    update.disabled = message.busy === true;
    update.textContent = String(message.text);
  } else if (message.type === 'requestSettings') { if (!busy()) surfaces.show('settings'); }
  else if (message.type === 'requestAppend') { quickAppend(); }
  else if (message.type === 'widgetError') showError(Error('小组件摘要写入失败，请检查共享容器。'));
  else if (message.type === 'widgetToggle' && typeof message.pageID === 'string' &&
           typeof message.revision === 'number' && typeof message.index === 'number') {
    void workspace.toggleFromWidget(message.pageID,message.revision,message.index)
      .then(refreshPageOverview).catch(showError).finally(() => { void bridge.request('refreshWidget', windows ? {request:message.request} : undefined).catch(showError); });
  }
  else if (message.type === 'requestPageStep') runShortcut(message.step === 1 ? 'next' : 'previous');
  else if (message.type === 'requestSearch') { openSearch(); }
  else if (message.type === 'requestSave') void saveNow().catch(showError);
  else if (windows && message.type === 'recordedKey') {
    window.dispatchEvent(new CustomEvent('jot-registered-key', {detail:message}));
  } else if (message.type === 'hotKeyRecording') {
    document.querySelector('#shortcut-message')!.textContent = '按下新组合键，Esc 取消';
  } else if (message.type === 'nativeSettings') {
    const native = message.settings as AppSettings;
    if (windows) settings.edgeEnabled = native.edgeEnabled !== false;
    settings.pinned = native.pinned; settings.windowWidth = native.windowWidth; settings.windowHeight = native.windowHeight; settings.hotKey = native.hotKey; renderAppearance();
  } else if (message.type === 'quickPanel') {
    if (message.mode === 'strip') {
      if (windows && typeof message.pointerX==='number' && typeof message.pointerY==='number') {
        stripPointer={x:message.pointerX,y:message.pointerY};
        cancelPagePreview();
      }
      guide.advance('fold');
    }
  } else if (message.type === 'requestWindowMode') {
    windowMode.click();
  } else if (message.type === 'windowMode') {
    const floating = message.floating === true;
    const changed = windowMode.getAttribute('aria-pressed') !== String(floating);
    renderWindowMode(floating, message.busy === true);
    if (floating && !message.busy && (changed || message.moved)) guide.advance('float');
  }
  else if (message.type === 'requestExport') void exportNote().catch(showError);
  else if (message.type === 'focusEditor') {
    scheduleDragRegion();
    if (!busy() && !surfaces.current && !search.isOpen) workspace.active?.editor.commands.focus(undefined, { scrollIntoView: false });
  }
  else if (message.type === 'selectPage' && typeof message.index === 'number' && pages[message.index]) void selectPage(pages[message.index].id);
  else if (message.type === 'environment') {
    systemDark = message.dark === true; systemSolid = message.reduceTransparency === true; renderAppearance();
  }
};
async function loadNote(): Promise<void> {
  initialLoading = true; loadFailed = false; operationError = undefined; retry.hidden = true;
  tabs.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.disabled = true; });
  try {
    const result = await bridge.request<LoadedPage & { settings?: AppSettings; firstUse?: boolean; hotKeyError?: string; appendShortcut?: string; floating?: boolean }>('ready');
    const legacyMac = !windows && !!result.settings?.hotKey && !('guideSeen' in result.settings) && result.firstUse === undefined;
    settings = windows
      ? { ...defaults, ...result.settings, usageStatistics: false }
      : legacyMac
        ? { ...defaultSettings, ...result.settings }
        : { ...defaultSettings, ...result.settings, ...fixedSettings };
    // 旧版 Mac 宿主只接受八款皮肤，不具备单页归档和折叠能力。
    if (legacyMac) {
      document.querySelectorAll<HTMLElement>('#collapse-note,#turn-page,#filed-button,#guide-replay,[data-preview-skin=moon],[data-preview-skin=ink],[data-preview-skin=citrus]').forEach(el => el.remove());
      const row = document.createElement('label');
      row.className = 'setting-row';
      row.innerHTML = '<span>匿名使用统计</span><input type="checkbox" role="switch">';
      const input = row.querySelector('input')!;
      input.checked = settings.usageStatistics;
      input.onchange = () => saveSettings({usageStatistics:input.checked});
      document.querySelector('.update-row')!.before(row);
    }
    renderAppearance(); renderWindowMode(result.floating === true);
    if (result.hotKeyError) {
      const message = document.querySelector<HTMLElement>('#shortcut-message')!;
      message.textContent = result.hotKeyError; message.dataset.error = 'true';
    }
    await workspace.activate(settings.pageID, result);
    editingAvailable();
    if (result.firstUse) guide.start();
    void loadLoginStatus();
    void refreshPageOverview().catch(showError);
  } catch (error) { loadFailed = true; hint.hidden = true; showError(error); retry.textContent = '重新加载'; retry.hidden = false; }
  finally { initialLoading = false; tabs.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.disabled = false; }); }
}
const search = setupSearch(async all => {
  const active = workspace.active;
  if (!active) return [];
  if (!all) return [{ id: active.pageID, name: pageName(settings, active.pageID), document: active.editor.getJSON() }];
  const stored = await bridge.request<PageOverview[]>('listPages');
  return pages.map(page => {
    const value = stored.find(item => item.pageID === page.id);
    return { id: page.id, name: pageName(settings, page.id), document: page.id === active.pageID ? active.editor.getJSON() : value?.snapshot?.document,
      error: page.id === active.pageID ? undefined : value?.error ?? (!value ? '无法读取' : undefined) };
  });
}, async (pageID, match) => {
  await workspace.activate(pageID);
  if (workspace.active?.pageID !== pageID) return;
  const editor = workspace.active.editor;
  if (match.to > editor.state.doc.content.size || editor.state.doc.textBetween(match.from, match.to, '\n', '\n') !== match.text) throw Error('内容已变化，请使用刷新后的搜索结果');
  editor.commands.setTextSelection({ from: match.from, to: match.to });
  saveSettings({ pageID });
}, showError, jumped => {
  // 关闭搜索页解除 inert 后再恢复焦点，否则 WebKit 可能仍把选区留在搜索框。
  surfaces.close(false);
  const editor = workspace.active?.editor;
  editor?.view.focus();
  if (jumped) editor?.commands.scrollIntoView();
}, async () => {
  const entries = await bridge.request<FiledEntry[]>('listFiledPages');
  return entries.map(entry => ({ ...entry, pageName: pageName(settings, entry.snapshot.pageID) }));
}, (entry, entries) => {
  openHistoryPanel({ entry, entries });
});
function openSearch(): void { if (busy() || workspace.active?.editor.view.composing) return; surfaces.show('search-panel'); search.open(); }
function quickAppend(): void {
  if (busy() || !workspace.active) return;
  closePanels(); search.close();
  if (!insertPlainParagraphAfterBlock(workspace.active.editor)) showError(Error('请先完成中文选词，再新建正文'));
  else workspace.active.editor.commands.focus(undefined, { scrollIntoView: false });
}
document.querySelector('#search-button')!.addEventListener('click', openSearch);
document.querySelector('#completed-summary')!.addEventListener('click', () => togglePanel('completed-panel'));
document.querySelector('#fold-completed')!.addEventListener('click', () => {
  if (busy() || workspace.active?.editor.view.composing) return; saveSettings({ hideCompleted: !settings.hideCompleted }); closePanels(); renderContent();
});
document.querySelector('#clear-completed')!.addEventListener('click', () => {
  if (busy() || !workspace.active) return;
  const session = workspace.active; closePanels(); archiveBusy = true;
  void (async () => {
    await workspace.flush();
    if (session.editor.view.composing) throw Error('请先完成中文选词，再移除待办');
    session.editor.setEditable(false, false);
    await bridge.request('checkpoint', { pageID: session.pageID });
    session.editor.setEditable(true, false); const removed = completedSummary(session.editor.getJSON()).removable;
    if (!clearCompleted(session.editor)) throw Error('未能移除待办，正文保持不变');
    undoCleanup = { session, document:JSON.stringify(session.editor.getJSON()) };
    document.querySelector('#undo-message')!.textContent = `已移除 ${removed} 项已完成待办`; document.querySelector<HTMLElement>('#undo-toast')!.hidden = false;
    clearTimeout(undoTimer); undoTimer = setTimeout(() => { undoCleanup = undefined; document.querySelector<HTMLElement>('#undo-toast')!.hidden = true; },6000);
    session.editor.commands.focus(undefined, { scrollIntoView: false });
  })().catch(showError).finally(() => { archiveBusy = false; session.editor.setEditable(true, false); });
});
function openErrorDetails(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#error-dialog')!;
  document.querySelector('#error-description')!.textContent = statusDetail;
  const failed = workspace.failedSession;
  const background = failed && failed !== workspace.active;
  document.querySelector<HTMLButtonElement>('#error-export')!.hidden = !!background;
  document.querySelector('#error-guidance')!.textContent = background
    ? '「' + pageName(settings, failed.pageID) + '」尚未保存。请保留窗口并重试保存。'
    : failed ? '当前编辑尚未写入本机。请保留窗口，重试保存或先导出当前页。' : preferenceError ? '正文和设置分别保存。设置尚未保存，可重试；正文状态以保存结果为准。' : '该操作未完成。正文仍保留在便签中，可查看原因后重试。';
  document.querySelector<HTMLButtonElement>('#error-retry')!.disabled = !failed && !preferenceError && !loadFailed && !operationError?.retry;
  if (!dialog.open) dialog.showModal();
}
document.querySelector('#error-details-button')!.addEventListener('click', openErrorDetails);
document.querySelector('#error-close')!.addEventListener('click', () => {
  document.querySelector<HTMLDialogElement>('#error-dialog')!.close(); operationError = undefined; renderSaveStatus();
});
document.querySelector('#error-retry')!.addEventListener('click', () => { document.querySelector<HTMLDialogElement>('#error-dialog')!.close(); retry.click(); });
document.querySelector('#error-export')!.addEventListener('click', () => { document.querySelector<HTMLDialogElement>('#error-dialog')!.close(); void exportNote().catch(showError); });
document.querySelector('#rename-page')!.addEventListener('click', () => {
  if (busy() || !workspace.active || workspace.active.editor.view.composing) return;
  if (surfaces.current === 'rename-dialog') { surfaces.close(); return; }
  document.querySelector<HTMLInputElement>('#page-name-input')!.value = settings.pageNames[workspace.active.pageID] ?? '';
  document.querySelector('#rename-message')!.textContent = '最多 20 字，留空恢复默认名称。';
  surfaces.show('rename-dialog'); document.querySelector<HTMLInputElement>('#page-name-input')!.select();
});
document.querySelector('#rename-cancel')!.addEventListener('click', () => surfaces.close());
document.querySelector('#rename-form')!.addEventListener('submit', event => {
  event.preventDefault(); const name = document.querySelector<HTMLInputElement>('#page-name-input')!.value.trim();
  if (Array.from(name).length > 20 || /[\x00-\x1f\x7f]/.test(name)) { document.querySelector('#rename-message')!.textContent = '名称最多 20 字，请移除控制字符'; return; }
  const pageNames = { ...settings.pageNames }; if (name) pageNames[workspace.active!.pageID] = name; else delete pageNames[workspace.active!.pageID];
  const button = document.querySelector<HTMLButtonElement>('#rename-confirm')!; button.disabled = true; saveSettings({pageNames});
  void preferenceQueue.then(() => { button.disabled = false; if (preferenceError) document.querySelector('#rename-message')!.textContent = `名称未保存：${preferenceError.message}`; else if (surfaces.current === 'rename-dialog') surfaces.close(); });
});
document.querySelector('#undo-clear')!.addEventListener('click', () => {
  if (busy() || !undoCleanup || !workspace.active || workspace.active.editor.view.composing) return;
  const active = workspace.active;
  if (active === undoCleanup.session && JSON.stringify(active.editor.getJSON()) === undoCleanup.document) active.editor.commands.undo();
  undoCleanup = undefined; document.querySelector<HTMLElement>('#undo-toast')!.hidden = true; active.editor.commands.focus(undefined,{scrollIntoView:false});
});
document.querySelector('#banner-export')!.addEventListener('click', () => { void exportNote().catch(showError); });
async function manageArchive(mode: 'export' | 'import'): Promise<void> {
  if (busy() || !workspace.active) return;
  search.close(); surfaces.show('settings', 'notes'); archiveBusy = true;
  const message = document.querySelector('#backup-message')!;
  message.textContent = mode === 'export' ? '正在准备导出完整备份…' : '正在选择并校验备份…';
  try {
    await flushAll();
    if (preferenceError) throw Error('页名或设置尚未保存，请先重试设置');
    if (mode === 'export') {
      await bridge.request('exportArchive', undefined, null);
      message.textContent = '导出含七页正文、页名与已归档内容的完整 JSON；恢复前可先预览。';
    } else {
      const preview = await bridge.request<ArchivePreview | null>('chooseArchive', undefined, null);
      if (!preview) { message.textContent = '导出含七页正文、页名与已归档内容的完整 JSON；恢复前可先预览。'; return; }
      validateArchiveDocuments(preview.archive);
      const current = await bridge.request<PageOverview[]>('listPages');
      await previewArchive(preview, async () => {
        await workspace.replaceAll(async () => {
          const restored = await bridge.request<WorkspaceArchive>('restoreArchive', { token: preview.token }, null);
          // 整套恢复后版本号可能变小，旧目录的缓存和在途响应都不能再参与比较。
          overviewGeneration++;
          pageOverviews.clear();
          cancelPagePreview();
          settings.pageNames = restored.pageNames;
          return restored.notes;
        });
        operationError = undefined; renderSaveStatus(); void refreshPageOverview().catch(showError);
      }, surfaces, current, settings.pageNames);
      await bridge.request('discardArchive');
      message.textContent = '导出含七页正文、页名与已归档内容的完整 JSON；恢复前可先预览。';
    }
  } catch (error) { message.textContent = error instanceof Error ? error.message : '备份操作失败'; throw error; }
  finally { archiveBusy = false; if (!surfaces.current) workspace.active?.editor.commands.focus(undefined, { scrollIntoView: false }); }
}
for (const [id, mode] of [['backup-export', 'export'], ['backup-import', 'import']] as const) {
  document.querySelector(`#${id}`)!.addEventListener('click', () => { void manageArchive(mode).catch(error => showError(error, () => manageArchive(mode))); });
}
interface LoginStatus { enabled: boolean; qa?: boolean; message: string }
function renderLoginStatus(value: LoginStatus): void {
  const toggle = document.querySelector<HTMLInputElement>('#login-toggle')!;
  toggle.checked = value.enabled; toggle.disabled = value.qa === true;
  if (value.message) toggle.setAttribute('aria-description', value.message);
  else toggle.removeAttribute('aria-description');
}
async function loadLoginStatus(): Promise<void> {
  try { const value = await bridge.request<LoginStatus>('loginStatus'); if (value) renderLoginStatus(value); }
  catch (error) { showError(error, loadLoginStatus); }
}
document.querySelector('#login-toggle')!.addEventListener('change', event => {
  const toggle = event.target as HTMLInputElement; const enabled = toggle.checked; toggle.disabled = true;
  void bridge.request<LoginStatus>('setLoginItem', { enabled }).then(value => {
    renderLoginStatus(value);
    if (!windows && value.message && !value.qa) showError(Error(value.message));
  }).catch(error => {
    toggle.checked = !enabled; toggle.disabled = false;
    showError(error);
  });
});
renderAppearance(); void loadNote();

function renderWindowMode(floating: boolean, busy = false): void {
  windowMode.setAttribute('aria-pressed', String(floating)); windowMode.disabled = busy;
  windowMode.querySelector('use')!.setAttribute('href', floating ? '#i-floating' : '#i-docked');
  windowMode.setAttribute('aria-label', windows ? (floating ? '自由移动 · 点击归位，拖动可移动便签' : '已归位 · 点击悬浮，拖动可移动便签') : floating ? '自由移动 · 点击回到菜单栏，拖动可移动便签' : '跟随菜单栏 · 点击悬浮，拖动可移动便签');
}
windowMode.addEventListener('click', () => {
  if (busy()) return;
  if (surfaces.current === 'skins') surfaces.close(false);
  cancelPagePreview();
  void preferenceQueue.then(() => bridge.request('toggleWindowMode')).catch(showError);
});

// 网页只报告空白热区的位置；拖动完全由原生窗口处理，避免跨桥逐帧移动。
function scheduleDragRegion(): void {
  if (windows) return;
  if (dragRegionQueued) return;
  dragRegionQueued = true;
  // 隐藏或刚恢复的 WKWebView 可能暂停动画帧；热区同步不能依赖绘制循环。
  queueMicrotask(() => {
    dragRegionQueued = false;
    const region = document.querySelector<HTMLElement>('#window-drag-region')!;
    const rect = region.getBoundingClientRect();
    const visible = !region.hidden && !document.querySelector('dialog[open]');
    // 内容页位于工具栏下方；仅扣除真实控件与浮层，避免整页禁用拖动。
    const controls = [...region.querySelectorAll<HTMLElement>('.toolbar-leading,.page-tabs,.toolbar-actions'),
      ...document.querySelectorAll<HTMLElement>('.popover:not([hidden])')].map(element => {
      const box = element.getBoundingClientRect();
      const x = Math.max(rect.left, box.left), y = Math.max(rect.top, box.top);
      return { x, y, width: Math.min(rect.right, box.right) - x, height: Math.min(rect.bottom, box.bottom) - y };
    }).filter(box => box.width > 0 && box.height > 0);
    const { x, y, width, height } = windowMode.getBoundingClientRect();
    const handle = { x, y, width, height };
    void bridge.request('windowDragRegion', visible ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height, controls, handle } : null).catch(() => {});
  });
}
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(scheduleDragRegion).observe(document.querySelector('.window-toolbar')!);
new MutationObserver(scheduleDragRegion).observe(document.querySelector('.note-window')!, { attributes: true, attributeFilter: ['class'] });
const previousSurfaceClose = surfaces.onClose;
surfaces.onClose = id => { previousSurfaceClose?.(id); scheduleDragRegion(); };
// 浮层和模态框变化时同步热区，避免原生层拦截网页控件。
new MutationObserver(scheduleDragRegion).observe(document.querySelector('.note-window')!, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });

// 仅供官网试写模块导入，桌面构建不增加运行时代码或全局接口。
export {workspace, busy, saveSettings, settings};
