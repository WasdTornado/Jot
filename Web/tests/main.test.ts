// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Editor, JSONContent } from '@tiptap/core';
import html from '../index.html?raw';
import type { NoteSnapshot } from '../src/types';

// jsdom 没有排版引擎，补齐滚动选区所需接口；实际视觉位置由原生窗口验收。
beforeAll(() => {
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null });
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

const editors = vi.hoisted(() => ({ current: undefined as Editor | undefined, all: [] as Editor[] }));
vi.mock('../src/editor', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/editor')>();
  return { ...actual, createNoteEditor: (...args: Parameters<typeof actual.createNoteEditor>) => {
    editors.current = actual.createNoteEditor(...args); editors.all.push(editors.current); return editors.current;
  } };
});
// 每次重新导入入口模块后清理全局监听，避免旧编辑器响应下一条用例的按键。
let documentListeners: ReturnType<typeof vi.spyOn>, windowListeners: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  documentListeners = vi.spyOn(document, 'addEventListener');
  windowListeners = vi.spyOn(window, 'addEventListener');
});
afterEach(async () => {
  // 先完成真实保存流程，避免上一条用例的延迟写盘进入下一条用例。
  const notes = window.webkit?.messageHandlers.notes;
  if (notes && window.totNotes) {
    await new Promise<void>(resolve => {
      const postMessage = notes.postMessage;
      notes.postMessage = value => {
        const message = value as Record<string, unknown>;
        if (message.type === 'flushResult' && message.requestID === 'test-cleanup') resolve();
        else postMessage(value);
      };
      window.totNotes.receive({ type: 'requestFlush', requestID: 'test-cleanup' });
    });
  }
  editors.all.forEach(editor => editor.destroy()); editors.all = []; editors.current = undefined;
  for (const [type, listener, options] of documentListeners.mock.calls) document.removeEventListener(type, listener, options);
  for (const [type, listener, options] of windowListeners.mock.calls) window.removeEventListener(type, listener, options);
  documentListeners.mockRestore(); windowListeners.mockRestore();
  delete window.webkit; vi.resetModules();
});

async function openNote(snapshot: NoteSnapshot | null = null, intercept?: (message: Record<string, unknown>) => boolean): Promise<Editor> {
  document.body.innerHTML = html;
  window.webkit = { messageHandlers: { notes: { postMessage: value => {
    const message = value as Record<string, unknown>;
    if (intercept?.(message)) return;
    queueMicrotask(() => window.totNotes.receive({
      type: 'result', requestID: message.requestID, ok: true,
      payload: message.type === 'ready' ? { snapshot, recovered: false } : message.payload,
    }));
  } } } };
  await import('../src/main');
  await vi.waitFor(() => expect(editors.current?.isEditable).toBe(true));
  return editors.current!;
}

test('Windows 极简条展开时静止指针不试读其他页，移动后恢复试读', async () => {
  Object.defineProperty(window,'chrome',{ configurable:true, value:{webview:{
    addEventListener() {},
    postMessage(value:unknown) { window.webkit!.messageHandlers.notes.postMessage(value); }
  }}});
  const media = window.matchMedia;
  window.matchMedia = () => ({matches:false,addEventListener(){}} as unknown as MediaQueryList);
  try {
    await openNote(null, m => {
      if (m.type !== 'listPages' && m.type !== 'ready') return false;
      const payload=m.type==='listPages' ? [{pageID:'page-3',snapshot:null}] : {snapshot:null,settings:{guideSeen:true}};
      queueMicrotask(()=>window.totNotes.receive({type:'result',requestID:m.requestID,ok:true,payload}));
      return true;
    });
    const tab=document.querySelector('[data-page=page-3]')!;
    await vi.waitFor(()=>expect(tab.getAttribute('aria-label')).toContain('空白页'));
    const name=document.querySelector('#current-page-name')!;
    const hover=(type:string,x:number)=>tab.dispatchEvent(new MouseEvent(type,{bubbles:true,clientX:x,clientY:23}));
    window.totNotes.receive({type:'quickPanel',mode:'strip',pointerX:183,pointerY:23});
    hover('pointerenter',183);
    hover('pointermove',183);
    expect(name.textContent).toBe('日常');
    hover('pointermove',186);
    expect(name.textContent).toBe('工作');
    document.querySelector('.page-tabs')!.dispatchEvent(new MouseEvent('pointerleave'));
    expect(name.textContent).toBe('日常');
  } finally { Reflect.deleteProperty(window,'chrome'); window.matchMedia = media; }
});

test('Windows 四步引导适配归位和折叠，设置可重播，不发送统计和 Mac 专用消息', async () => {
  const sent: string[] = [];
  const clicks = (id:string) => document.getElementById(id)!.click();
  Object.defineProperty(window,'chrome',{ configurable:true, value:{webview:{
    addEventListener() {},
    postMessage(value:unknown) { window.webkit!.messageHandlers.notes.postMessage(value); }
  }}});
  const media = window.matchMedia;
  window.matchMedia = () => ({matches:false,addEventListener(){}} as unknown as MediaQueryList);
  try {
    await openNote(null, m => {
      sent.push(String(m.type));
      if (m.type !== 'ready') return false;
      queueMicrotask(() => window.totNotes.receive({requestID:m.requestID,ok:true,type:'readyResult',
        payload:{ snapshot:null,firstUse:true,settings:{usageStatistics:true} }}));
      return true;
    });
    const guide=document.getElementById('guide')!;
    expect(guide.textContent).toContain('七颗圆点');
    expect(document.querySelectorAll('.skin-card')).toHaveLength(11);
    expect(document.querySelectorAll('[data-edge-skin]')).toHaveLength(3);
    for(let i=0; i<4; i++){
      expect(guide.textContent).toContain((i+1) + ' / 4');
      if(i===1) expect(guide.textContent).toContain('归位');
      expect(guide.textContent).not.toMatch(/菜单栏|小组件|Mac/);
      if(i!==3) clicks('guide-next');
    }
    expect([...document.querySelectorAll('.window-toolbar .icon-button')].map(b=>b.id))
      .toEqual(['close','collapse-note','search-button','window-mode','pin-button']);
    expect(document.querySelector('.shortcut-list')!.textContent).toContain('Ctrl+Shift+Enter');
    clicks('guide-skip');
    clicks('guide-replay');
    expect(guide.hidden).toBe(false);
    clicks('guide-skip');
    document.getElementById('editor')!.dispatchEvent(new Event('pointerdown'));
    const hand = document.getElementById('window-mode')!;
    hand.querySelector('svg')!.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,buttons:1}));
    window.dispatchEvent(new MouseEvent('pointermove',{buttons:1,clientX:3}));
    expect(sent).not.toContain('beginDrag');
    window.dispatchEvent(new MouseEvent('pointermove',{buttons:1,clientX:4}));
    hand.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}));
    expect(sent).toContain('beginDrag');
    expect(sent).not.toContain('toggleWindowMode');
    hand.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,buttons:1}));
    hand.dispatchEvent(new MouseEvent('pointerup',{bubbles:true}));
    hand.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}));
    await vi.waitFor(()=>expect(sent).toContain('toggleWindowMode'));
    clicks('collapse-note');
    expect(sent).toContain('collapseNote');
    expect(sent).not.toContain('usageActivity');
    expect(sent).not.toContain('windowDragRegion');
  } finally { Reflect.deleteProperty(window,'chrome'); window.matchMedia = media; }
});

test('空白页输入待办快捷语法后隐藏提示，清空后恢复提示', async () => {
  const editor = await openNote();
  const hint = document.querySelector<HTMLElement>('#hint')!;
  expect(hint.hidden).toBe(false);
  for (const ch of '[] ') {
    const { from, to } = editor.state.selection;
    let handled = false;
    editor.view.someProp('handleTextInput', handler => {
      handled = handler(editor.view, from, to, ch, () => editor.state.tr.insertText(ch)) || handled;
      return handled;
    });
    if (!handled) editor.view.dispatch(editor.state.tr.insertText(ch));
  }
  expect(editor.view.dom.querySelector('input[type="checkbox"]')).not.toBeNull();
  expect(hint.hidden).toBe(true);
  editor.commands.insertContent('今天整理会议记录');
  expect(hint.hidden).toBe(true);
  editor.commands.clearContent();
  expect(hint.hidden).toBe(false);
});

test('启动加载完成前不选中默认页，加载后只标记实际打开的页', async () => {
  document.body.innerHTML = html;
  const sent: Record<string, unknown>[] = [];
  window.webkit = { messageHandlers: { notes: { postMessage: value => {
    const message = value as Record<string, unknown>; sent.push(message);
    if (message.type !== 'ready') queueMicrotask(() => window.totNotes.receive({
      type: 'result', requestID: message.requestID, ok: true, payload: message.payload,
    }));
  } } } };
  await import('../src/main');
  const initialSelection = document.querySelectorAll('[aria-current="page"]').length;
  const ready = sent.find(message => message.type === 'ready')!;
  window.totNotes.receive({ type: 'load', requestID: ready.requestID, ok: true, payload: {
    snapshot: null, recovered: false,
    settings: { pageID: 'page-5', fontSize: 15, pinned: false, theme: 'system', reduceTransparency: false },
  } });
  await vi.waitFor(() => expect(editors.current?.isEditable).toBe(true));
  expect(initialSelection).toBe(0);
  const selected = document.querySelectorAll<HTMLButtonElement>('[aria-current="page"]');
  expect(selected).toHaveLength(1); expect(selected[0].dataset.page).toBe('page-5');
});

test('重新打开已保存的空待办时不叠加空白提示', async () => {
  await openNote({
    schemaVersion: 1, pageID: 'page-1', revision: 1, updatedAt: '2026-10-20T00:00:00Z',
    document: { type: 'doc', content: [{ type: 'taskList', content: [
      { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] },
    ] }] }, selection: { anchor: 3, head: 3 },
  });
  expect(document.querySelector('#editor input[type="checkbox"]')).not.toBeNull();
  expect(document.querySelector<HTMLElement>('#hint')!.hidden).toBe(true);
});

test('导出面板打开期间忽略重复请求，关闭后可再次导出', async () => {
  const exports: Record<string, unknown>[] = [];
  const editor = await openNote(null, message => {
    if (message.type !== 'exportMarkdown') return false;
    exports.push(message); return true;
  });
  await vi.waitFor(() => expect(editor.isFocused).toBe(true));
  const button = document.querySelector<HTMLButtonElement>('#export')!;
  window.totNotes.receive({ type: 'requestExport' });
  window.totNotes.receive({ type: 'requestExport' });
  await vi.waitFor(() => expect(exports.length).toBeGreaterThan(0));
  expect(exports).toHaveLength(1); expect(button.disabled).toBe(true);
  expect(editor.isFocused).toBe(false);
  window.totNotes.receive({ type: 'exportResult', requestID: exports[0].requestID, ok: true });
  await vi.waitFor(() => expect(button.disabled).toBe(false));
  await vi.waitFor(() => expect(editor.isFocused).toBe(true));
  window.totNotes.receive({ type: 'requestExport' });
  await vi.waitFor(() => expect(exports).toHaveLength(2));
  window.totNotes.receive({ type: 'exportResult', requestID: exports[1].requestID, ok: false, error: '导出失败' });
  await vi.waitFor(() => expect(button.disabled).toBe(false));
  expect(document.querySelector('#error-summary')?.textContent).toBe('导出失败');
});

test('设置保存失败不会被正文保存掩盖，重试会重新提交设置', async () => {
  let rejectSettings = true;
  const sent: Record<string, unknown>[] = [];
  const editor = await openNote(null, message => {
    sent.push(message);
    if (message.type !== 'setSettings' || !rejectSettings) return false;
    queueMicrotask(() => window.totNotes.receive({ type: 'settingsResult', requestID: message.requestID, ok: false, error: '设置写入失败' }));
    return true;
  });
  document.querySelector<HTMLButtonElement>('[data-font="18"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('#status')?.textContent).toContain('设置'));
  editor.commands.insertContent('正文仍要写盘');
  window.totNotes.receive({ type: 'requestFlush', requestID: 'settings-failed-close' });
  await vi.waitFor(() => expect(sent.some(message => message.requestID === 'settings-failed-close')).toBe(true));
  expect(sent.find(message => message.requestID === 'settings-failed-close')?.ok).toBe(false);
  expect(document.querySelector('#status')?.textContent).toContain('设置');
  const retry = document.querySelector<HTMLButtonElement>('#retry')!;
  expect(retry.hidden).toBe(false);
  rejectSettings = false; retry.click();
  await vi.waitFor(() => expect(sent.filter(message => message.type === 'setSettings')).toHaveLength(2));
  expect(sent.filter(message => message.type === 'setSettings')[1].payload).toMatchObject({ fontSize: 18 });
  await vi.waitFor(() => expect(retry.hidden).toBe(true));
});

test('已有待办中使用插入待办按钮新增空项，保留已有正文与勾选状态', async () => {
  const editor = await openNote();
  editor.commands.setContent({ type: 'doc', content: [{ type: 'taskList', content: [
    { type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '已完成的原待办' }] }] },
  ] }] });
  editor.commands.setTextSelection(5);
  document.querySelector<HTMLButtonElement>('#insert-task')!.click();
  const list = (editor.getJSON() as JSONContent).content![0];
  expect(list.type).toBe('taskList');
  expect(list.content).toHaveLength(2);
  expect(list.content![0].attrs?.checked).toBe(true);
  expect(list.content![0].content![0].content![0].text).toBe('已完成的原待办');
  expect(list.content![1].attrs?.checked).toBe(false);
  expect(editor.state.selection.$from.parent.textContent).toBe('');
  editor.commands.insertContent('新的待办');
  expect((editor.getJSON() as JSONContent).content![0].content![1].content![0].content![0].text).toBe('新的待办');
});

test('文档加载失败后允许正常退出，保持只读且不发送空白保存', async () => {
  document.body.innerHTML = html;
  const sent: Record<string, unknown>[] = [];
  window.webkit = { messageHandlers: { notes: { postMessage: value => {
    const message = value as Record<string, unknown>; sent.push(message);
    if (message.type === 'editorReady') queueMicrotask(() => window.totNotes.receive({ type: 'editorReadyResult', requestID: message.requestID, ok: true }));
    if (message.type === 'save') queueMicrotask(() => window.totNotes.receive({ type: 'saveResult', requestID: message.requestID, ok: true, payload: message.payload }));
  } } } };
  await import('../src/main');
  const ready = sent.find(message => message.type === 'ready')!;
  window.totNotes.receive({ type: 'load', requestID: ready.requestID, ok: false, error: '文档损坏' });
  await vi.waitFor(() => expect(document.querySelector('#error-summary')?.textContent).toBe('文档损坏'));
  expect(editors.current).toBeUndefined();
  window.totNotes.receive({ type: 'requestFlush', requestID: 'close-read-only' });
  await vi.waitFor(() => expect(sent.find(message => message.type === 'flushResult')?.ok).toBe(true));
  expect(sent.some(message => message.type === 'save')).toBe(false);
  const retry = document.querySelector<HTMLButtonElement>('#retry')!;
  expect(retry.hidden).toBe(false); expect(retry.textContent).toBe('重新加载');
  retry.click();
  const reloaded = sent.filter(message => message.type === 'ready').at(-1)!;
  window.totNotes.receive({ type: 'load', requestID: reloaded.requestID, ok: true, payload: { snapshot: null, recovered: false } });
  await vi.waitFor(() => expect(editors.current?.isEditable).toBe(true));
  window.totNotes.receive({ type: 'requestFlush', requestID: 'close-after-reload' });
  await vi.waitFor(() => expect(sent.find(message => message.requestID === 'close-after-reload')?.ok).toBe(true));
});

test('初始损坏页后切到健康页，仍启用导出并通知原生等待最新写盘', async () => {
  document.body.innerHTML = html;
  const sent: Record<string, unknown>[] = [];
  window.webkit = { messageHandlers: { notes: { postMessage: value => {
    const message = value as Record<string, unknown>; sent.push(message);
    if (message.type === 'loadPage') queueMicrotask(() => window.totNotes.receive({ type: 'load', requestID: message.requestID, ok: true, payload: { snapshot: null, recovered: false } }));
    if (['save', 'setSettings', 'editorReady'].includes(String(message.type))) queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true, payload: message.payload }));
  } } } };
  await import('../src/main');
  const ready = sent.find(message => message.type === 'ready')!;
  window.totNotes.receive({ type: 'load', requestID: ready.requestID, ok: false, error: '当前页损坏' });
  await vi.waitFor(() => expect(document.querySelector('#error-summary')?.textContent).toBe('当前页损坏'));
  document.querySelector<HTMLButtonElement>('[data-page="page-2"]')!.click();
  await vi.waitFor(() => expect(editors.current?.isEditable).toBe(true));
  expect(sent.some(message => message.type === 'editorReady')).toBe(true);
  expect(document.querySelector<HTMLButtonElement>('#export')!.disabled).toBe(false);
  editors.current!.commands.insertContent('立即退出也要保存');
  window.totNotes.receive({ type: 'requestFlush', requestID: 'quit-after-recovery' });
  await vi.waitFor(() => expect(sent.find(message => message.requestID === 'quit-after-recovery')?.ok).toBe(true));
  expect(sent.find(message => message.type === 'save')?.payload).toMatchObject({ pageID: 'page-2' });
});

test('立即保存不弹导出面板，设置中的完整备份触发原生导出', async () => {
  const sent: Record<string, unknown>[] = [];
  const editor = await openNote(null, message => {
    sent.push(message);
    if (message.type !== 'exportArchive') return false;
    queueMicrotask(() => window.totNotes.receive({ type: 'archiveExportResult', requestID: message.requestID, ok: true }));
    return true;
  });
  editor.commands.insertContent('项目/会议记录');
  window.totNotes.receive({ type: 'requestSave' });
  await vi.waitFor(() => expect(sent.some(message => message.type === 'save')).toBe(true));
  expect(sent.some(message => message.type === 'exportMarkdown')).toBe(false);
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  document.querySelector<HTMLButtonElement>('#settings-button')!.click();
  document.querySelector<HTMLButtonElement>('#backup-export')!.click();
  await vi.waitFor(() => expect(sent.some(message => message.type === 'exportArchive')).toBe(true));
});

test('标题快捷键不触发切页，页面内容标记与选中状态独立', async () => {
  const sent: Record<string, unknown>[] = [];
  const editor = await openNote(null, message => { sent.push(message); return false; });
  const tab = document.querySelector<HTMLButtonElement>('[data-page="page-1"]')!;
  expect(tab.getAttribute('aria-current')).toBe('page'); expect(tab.classList.contains('has-content')).toBe(false);
  editor.commands.insertContent('当前页首行');
  expect(tab.getAttribute('aria-label')).toContain('当前页首行'); expect(tab.classList.contains('has-content')).toBe(true);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: '2', metaKey: true, altKey: true, bubbles: true }));
  expect(sent.some(message => message.type === 'loadPage')).toBe(false);
});

test('快捷键冲突保持旧显示并反馈原因', async () => {
  await openNote(null, message => {
    if (message.type !== 'recordHotKey' && message.type !== 'setHotKey') return false;
    queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID,
      ok: message.type === 'recordHotKey', payload: { keyCode: 0, modifiers: 256, label: '⌘A' }, error: '快捷键已被占用' }));
    return true;
  });
  document.querySelector<HTMLButtonElement>('[data-shortcut="global"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('#shortcut-message')?.textContent).toBe('快捷键已被占用'));
  expect(document.querySelector('[data-shortcut="global"]')?.textContent).toBe('⌃⌥空格');
  expect(document.querySelector<HTMLButtonElement>('[data-shortcut="global"]')!.disabled).toBe(false);
});

test('快捷键录制等待期间正文只读，取消后恢复编辑且内容不变', async () => {
  let pending: Record<string, unknown> | undefined;
  const editor = await openNote(null, message => {
    if (message.type !== 'recordHotKey') return false;
    pending = message; return true;
  });
  editor.commands.insertContent('不能被录制按键替换');
  document.querySelector<HTMLButtonElement>('[data-shortcut="global"]')!.click();
  await vi.waitFor(() => expect(pending).toBeDefined());
  expect(editor.isEditable).toBe(false);
  window.totNotes.receive({ type: 'hotKeyRecording' });
  expect(document.querySelector('#shortcut-message')?.textContent).toContain('按下新组合键');
  window.totNotes.receive({ type: 'result', requestID: pending!.requestID, ok: true, payload: null });
  await vi.waitFor(() => expect(editor.isEditable).toBe(true));
  expect(editor.getText()).toBe('不能被录制按键替换');
});


test('追加命令保留选区，模态窗口打开时拒绝追加和抢焦点', async () => {
  const editor = await openNote(); editor.commands.insertContent('原文不能覆盖'); editor.commands.selectAll();
  window.totNotes.receive({ type: 'requestAppend' }); editor.commands.insertContent('追加文字');
  expect(editor.getText()).toBe('原文不能覆盖\n\n追加文字');
  const dialog = document.querySelector<HTMLDialogElement>('#confirm-dialog')!;
  dialog.setAttribute('open', '');
  const before = editor.getJSON(), selection = editor.state.selection.toJSON();
  window.totNotes.receive({ type: 'requestAppend' }); window.totNotes.receive({ type: 'focusEditor' });
  expect(editor.getJSON()).toEqual(before); expect(editor.state.selection.toJSON()).toEqual(selection);
  dialog.removeAttribute('open');
});

test('搜索支持七页切换并选择准确的匹配位置', async () => {
  const snapshot: NoteSnapshot = { schemaVersion: 1, pageID: 'page-2', revision: 1, updatedAt: '2026-10-26T00:00:00Z',
    document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '另一页会议记录' }] }] }, selection: { anchor: 1, head: 1 } };
  await openNote(null, message => {
    if (!['listPages', 'loadPage'].includes(String(message.type))) return false;
    queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true,
      payload: message.type === 'listPages' ? [{ pageID: 'page-2', snapshot }] : { snapshot, recovered: false } })); return true;
  });
  window.totNotes.receive({ type: 'requestSearch' });
  const input = document.querySelector<HTMLInputElement>('#search-input')!; input.value = '会议';
  const scope = document.querySelector<HTMLSelectElement>('#search-scope')!; scope.value = 'all'; scope.dispatchEvent(new Event('change'));
  await vi.waitFor(() => expect(document.querySelector('#search-results button')?.textContent).toContain('另一页会议记录'));
  document.querySelector<HTMLButtonElement>('#search-results button')!.click();
  await vi.waitFor(() => expect(document.querySelector('[aria-current="page"]')?.getAttribute('data-page')).toBe('page-2'));
  const editor = editors.current!; const { from, to } = editor.state.selection;
  expect(editor.state.doc.textBetween(from, to)).toBe('会议');
  expect(document.querySelector<HTMLElement>('#search-panel')!.hidden).toBe(true);
});


test('操作错误在后续保存成功后仍保留，详情可以确认关闭', async () => {
  const editor = await openNote(null, message => {
    if (message.type !== 'exportMarkdown') return false;
    queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: false, error: '测试导出路径不可写' })); return true;
  });
  document.querySelector<HTMLButtonElement>('#export')!.click();
  await vi.waitFor(() => expect(document.querySelector('#error-summary')?.textContent).toBe('测试导出路径不可写'));
  editor.commands.insertContent('仍可编辑');
  window.totNotes.receive({ type: 'requestSave' });
  await vi.waitFor(() => expect(document.querySelector('#retry')?.textContent).toBe('重试操作'));
  expect(document.querySelector('#error-summary')?.textContent).toBe('测试导出路径不可写');
  const dialog = document.querySelector<HTMLDialogElement>('#error-dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', ''); dialog.close = () => dialog.removeAttribute('open');
  document.querySelector<HTMLButtonElement>('#error-details-button')!.click();
  expect(document.querySelector('#error-description')?.textContent).toBe('测试导出路径不可写');
  document.querySelector<HTMLButtonElement>('#error-close')!.click();
  await vi.waitFor(() => expect(document.querySelector('#status')?.textContent).toBe('已保存'));
});

test('文字样式面板连续应用于原选区，选择段落类型后回到正文', async () => {
  const editor = await openNote(); editor.commands.insertContent('保留这个选区');
  editor.commands.setTextSelection({ from: 1, to: 5 });
  document.querySelector<HTMLButtonElement>('#format-button')!.click();
  document.querySelector<HTMLButtonElement>('[data-format="bold"]')!.click();
  expect(document.querySelector<HTMLElement>('#format')!.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('[data-format="italic"]')!.click();
  expect(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to)).toBe('保留这个');
  expect(editor.isActive('bold')).toBe(true); expect(editor.isActive('italic')).toBe(true);
  document.querySelector<HTMLButtonElement>('[data-format="heading1"]')!.click();
  expect(document.querySelector<HTMLElement>('#format')!.hidden).toBe(true);
  expect(editor.isActive('heading', { level: 1 })).toBe(true);
});

test('设置与搜索返回后保留原选区和正文，清理可在原页撤销', async () => {
  const editor = await openNote(); editor.commands.insertContent('返回时保留这里'); editor.commands.setTextSelection({from:2,to:5});
  const selection = editor.state.selection.toJSON(); const before = editor.getJSON();
  document.querySelector<HTMLButtonElement>('#notes-button')!.click(); document.querySelector<HTMLButtonElement>('#settings-button')!.click();
  expect(document.querySelector<HTMLElement>('#editor')!.inert).toBe(true);
  document.querySelector<HTMLButtonElement>('#settings [data-back]')!.click();
  expect(document.querySelector<HTMLElement>('#notes')!.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  document.querySelector<HTMLButtonElement>('#search-button')!.click(); document.querySelector<HTMLButtonElement>('#search-close')!.click();
  expect(editor.getJSON()).toEqual(before); expect(editor.state.selection.toJSON()).toEqual(selection);
  expect(document.querySelector<HTMLElement>('#editor')!.inert).toBe(false);
  editor.commands.setContent({type:'doc',content:[{type:'taskList',content:[
    {type:'taskItem',attrs:{checked:true},content:[{type:'paragraph',content:[{type:'text',text:'完成项'}]}]},
    {type:'taskItem',attrs:{checked:false},content:[{type:'paragraph',content:[{type:'text',text:'待处理'}]}]},
  ]}]});
  document.querySelector<HTMLButtonElement>('#completed-summary')!.click();
  expect(document.querySelector<HTMLElement>('#completed-panel')!.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('#clear-completed')!.click();
  await vi.waitFor(()=>expect(document.querySelector<HTMLElement>('#undo-toast')!.hidden).toBe(false));
  expect(editor.getText()).not.toContain('完成项');
  document.querySelector<HTMLButtonElement>('#undo-clear')!.click(); expect(editor.getText()).toContain('完成项');
});

test('空白页插入入口在同一行开始待办并隐藏提示', async () => {
  const editor = await openNote();
  const button = document.querySelector<HTMLButtonElement>('#empty-insert-task');
  expect(button).not.toBeNull(); button!.click(); editor.commands.insertContent('同一行继续写');
  expect(editor.getJSON().content).toHaveLength(1);
  expect(editor.getJSON().content![0].type).toBe('taskList');
  expect(editor.state.doc.firstChild?.childCount).toBe(1);
  expect(editor.state.doc.firstChild?.firstChild?.firstChild?.textContent).toBe('同一行继续写');
  expect(document.querySelector<HTMLElement>('#hint')!.hidden).toBe(true);
});

test('取消备份文件选择后结束等待提示并保留设置页', async () => {
  await openNote(null, message => {
    if (message.type !== 'chooseArchive') return false;
    queueMicrotask(() => window.totNotes.receive({type:'result',requestID:message.requestID,ok:true,payload:null})); return true;
  });
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  document.querySelector<HTMLButtonElement>('#settings-button')!.click();
  document.querySelector<HTMLButtonElement>('#backup-import')!.click();
  await vi.waitFor(() => expect(document.querySelector('#backup-message')?.textContent).toContain('恢复前可先预览'));
  expect(document.querySelector<HTMLElement>('#settings')!.hidden).toBe(false);
});

test('原生新建正文命令在当前块后插入而非跳到整页末尾', async () => {
  const editor = await openNote();
  editor.commands.setContent('<blockquote><p>当前引用</p></blockquote><p>后面的内容</p>');
  editor.commands.setTextSelection(4);
  window.totNotes.receive({ type: 'requestAppend' });
  editor.commands.insertContent('菜单新建正文');
  expect(editor.getJSON().content?.map(node=>node.type)).toEqual(['blockquote','paragraph','paragraph']);
  expect(editor.getJSON().content?.[1]).toEqual({type:'paragraph',attrs:{indent:0},content:[{type:'text',text:'菜单新建正文'}]});
});


test('查找和切页只响应约定组合，不吞掉带额外修饰键的操作', async () => {
  const sent: Record<string, unknown>[] = [];
  await openNote(null, message => { sent.push(message); return false; });
  for (const modifiers of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true }]) {
    const event = new KeyboardEvent('keydown', { key: 'f', metaKey: true, ...modifiers, bubbles: true, cancelable: true });
    document.dispatchEvent(event); expect(event.defaultPrevented).toBe(false);
  }
  for (const modifiers of [{ shiftKey: true }, { ctrlKey: true }]) {
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', metaKey: true, altKey: true, ...modifiers, bubbles: true, cancelable: true });
    document.dispatchEvent(event); expect(event.defaultPrevented).toBe(false);
  }
  expect(sent.some(message => message.type === 'loadPage')).toBe(false);
  const find = new KeyboardEvent('keydown', { key: 'f', metaKey: true, bubbles: true, cancelable: true });
  document.dispatchEvent(find); expect(find.defaultPrevented).toBe(true);
  expect(document.querySelector<HTMLElement>('#search-panel')!.hidden).toBe(false);
});

test('切换皮肤和字体只保存外观设置，不改写正文或选区', async () => {
  const saved: Record<string, unknown>[] = [];
  const editor = await openNote(null, message => { if (message.type === 'setSettings') saved.push(message.payload as Record<string, unknown>); return false; });
  editor.commands.setContent({ type: 'doc', content: [{ type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: '皮肤不能改写中文正文' }] }] }] });
  editor.commands.setTextSelection({ from: 3, to: 6 });
  const content = editor.getJSON(); const selection = editor.state.selection.toJSON();
  const skin = document.querySelector<HTMLButtonElement>('[data-preview-skin="cream"]');
  expect(skin).not.toBeNull(); skin!.click();
  const font = document.querySelector<HTMLSelectElement>('#font-family')!;
  font.value = 'hand'; font.dispatchEvent(new Event('change'));
  await vi.waitFor(() => expect(saved.at(-1)).toMatchObject({ skin: 'cream', fontFamily: 'hand', decorations: true }));
  expect(editor.getJSON()).toEqual(content); expect(editor.state.selection.toJSON()).toEqual(selection);
  document.querySelector<HTMLButtonElement>('[data-preview-skin="default"]')!.click();
  await vi.waitFor(() => expect(saved.at(-1)).toMatchObject({ skin: 'default', fontFamily: 'hand', decorations: true }));
  expect(editor.getJSON()).toEqual(content);
});

test('皮肤抽屉悬停仅预览，离开与 Escape 恢复，点击后才保存且保留正文选区', async () => {
  const saved: Record<string, unknown>[] = [];
  const editor = await openNote(null, message => { if (message.type === 'setSettings') saved.push(message.payload as Record<string, unknown>); return false; });
  editor.commands.insertContent('预览不会改变正文'); editor.commands.setTextSelection({ from: 2, to: 5 });
  const content = editor.getJSON(), selection = editor.state.selection.toJSON();
  const trigger = document.querySelector<HTMLButtonElement>('#skins-button');
  expect(trigger).not.toBeNull(); trigger!.click();
  const panel = document.querySelector<HTMLElement>('#skins')!;
  const mint = panel.querySelector<HTMLButtonElement>('[data-preview-skin="mint"]')!;
  mint.dispatchEvent(new MouseEvent('pointerenter'));
  expect(document.body.dataset.skin).toBe('mint'); expect(saved).toHaveLength(0);
  panel.dispatchEvent(new MouseEvent('pointerleave'));
  expect(document.body.dataset.skin).toBe('default');
  mint.focus(); expect(document.body.dataset.skin).toBe('mint');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(panel.hidden).toBe(true); expect(document.body.dataset.skin).toBe('default');
  trigger!.click(); mint.dispatchEvent(new MouseEvent('pointerenter')); mint.click();
  await vi.waitFor(() => expect(saved.at(-1)?.skin).toBe('mint'));
  expect(panel.hidden).toBe(true); expect(document.body.dataset.skin).toBe('mint');
  expect(editor.getJSON()).toEqual(content); expect(editor.state.selection.toJSON()).toEqual(selection);
});

test('皮肤预览可用方向键浏览，切换面板或窗口失焦会取消且不落盘', async () => {
  const saved: Record<string, unknown>[] = [], previews: unknown[] = [];
  await openNote(null, message => {
    if (message.type === 'setSettings') saved.push(message.payload as Record<string, unknown>);
    if (message.type === 'previewSkin') previews.push(message.payload);
    return false;
  });
  const trigger = document.querySelector<HTMLButtonElement>('#skins-button')!;
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
  const panel = document.querySelector<HTMLElement>('#skins')!;
  expect(panel.hidden).toBe(false);
  panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  expect(document.body.dataset.skin).toBe("citrus");
  panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  expect(document.body.dataset.skin).toBe('ink');
  expect(document.querySelector('.skin-card.is-preview')?.getAttribute('aria-label')).toBe('远山水墨');
  panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  expect(document.body.dataset.skin).toBe('citrus');
  document.querySelector<HTMLButtonElement>('#format-button')!.click();
  expect(document.body.dataset.skin).toBe('default'); expect(previews.at(-1)).toEqual({ skin: null });
  trigger.click(); panel.querySelector<HTMLButtonElement>('[data-preview-skin="sakura"]')!.focus();
  expect(document.body.dataset.skin).toBe('sakura');
  window.dispatchEvent(new Event('blur'));
  expect(panel.hidden).toBe(true); expect(document.body.dataset.skin).toBe('default');
  expect(saved).toHaveLength(0);
});

test.each(['#skins-button', '[data-preview-skin=mint]'])('焦点在 %s 时调色板不拦截翻页快捷键', async selector => {
  await openNote();
  const trigger = document.querySelector<HTMLButtonElement>('#skins-button')!;
  if (selector !== '#skins-button') trigger.click();
  const control = document.querySelector<HTMLButtonElement>(selector)!;
  control.focus();
  control.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'ArrowRight', code: 'ArrowRight', metaKey: true, altKey: true, bubbles: true, cancelable: true,
  }));
  expect(document.querySelector<HTMLElement>('#skins')!.hidden).toBe(true);
  expect(document.body.dataset.skin).toBe('default');
  await vi.waitFor(() => expect(document.querySelector('[aria-current=page]')?.getAttribute('data-page')).toBe('page-4'));
});

test('键盘离开纸样到关闭键时还原预览，向左回到最后一款', async () => {
  await openNote();
  document.querySelector<HTMLButtonElement>('#skins-button')!.click();
  document.querySelector<HTMLButtonElement>('[data-preview-skin=mint]')!.focus();
  const close = document.querySelector<HTMLButtonElement>('#close-skins')!;
  close.focus();
  expect(document.body.dataset.skin).toBe('default');
  close.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
  expect(document.body.dataset.skin).toBe('citrus');
  expect(document.activeElement).toBe(document.querySelector('.skin-card:last-child'));
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  expect(document.activeElement).toBe(document.querySelector('.skin-card:last-child'));
});

test('启动恢复置顶且动画帧暂停时仍报告热区，重新呼出时刷新位置', async () => {
  const regions: unknown[] = [];
  const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(180, 52, 100, 26));
  try {
    await openNote(null, message => {
      if (message.type === 'windowDragRegion') regions.push(message.payload);
      if (message.type !== 'ready') return false;
      queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true,
        payload: { snapshot: null, recovered: false, settings: { pinned: true } } }));
      return true;
    });
    await vi.waitFor(() => expect(regions.at(-1)).toEqual(expect.objectContaining({ x: 180, y: 52, width: 100, height: 26, controls: expect.any(Array) })));
    bounds.mockReturnValue(new DOMRect(190, 52, 90, 26));
    window.totNotes.receive({ type: 'focusEditor' });
    await vi.waitFor(() => expect(regions.at(-1)).toEqual(expect.objectContaining({ x: 190, y: 52, width: 90, height: 26 })));
  } finally { frame.mockRestore(); bounds.mockRestore(); }
});

test('顶部热区排除控件和浮层，打开菜单与取消置顶后仍可拖动且正文不变', async () => {
  const regions: unknown[] = [];
  const editor = await openNote(null, message => {
    if (message.type === 'windowDragRegion') regions.push(message.payload);
    return false;
  });
  editor.commands.insertContent('拖动窗口不能修改文字');
  const content = editor.getJSON();
  const region = document.querySelector<HTMLElement>('#window-drag-region')!;
  region.getBoundingClientRect = () => new DOMRect(180, 52, 100, 26);
  region.querySelectorAll<HTMLElement>('.toolbar-leading,.page-tabs,.toolbar-actions').forEach((control,i)=>{ control.getBoundingClientRect=()=>new DOMRect(180+i*10,52,8,20); });
  document.querySelector<HTMLElement>('#notes')!.getBoundingClientRect=()=>new DOMRect(200,60,120,300);
  document.querySelector<HTMLButtonElement>('#pin-button')!.click();
  await vi.waitFor(() => expect(regions.at(-1)).toEqual(expect.objectContaining({ x: 180, y: 52, width: 100, height: 26, controls: expect.any(Array) })));
  expect(region.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  await vi.waitFor(() => expect(regions.at(-1)).toEqual(expect.objectContaining({ controls: expect.arrayContaining([expect.any(Object)]) })));
  await vi.waitFor(() => expect((regions.at(-1) as {controls: unknown[]}).controls).toHaveLength(4));
  expect((regions.at(-1) as {controls: unknown[]}).controls.at(-1)).toEqual({x:200,y:60,width:80,height:18});
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  await vi.waitFor(() => expect(regions.at(-1)).not.toBeNull());
  document.querySelector<HTMLButtonElement>('#pin-button')!.click();
  await vi.waitFor(() => expect(regions.at(-1)).not.toBeNull());
  expect(region.hidden).toBe(false); expect(editor.getJSON()).toEqual(content);
});


test('便签控件和状态不弹出悬停说明，图标保留无障碍名称', async () => {
  await openNote();
  window.totNotes.receive({ type: 'windowMode', floating: true, busy: false });
  document.querySelector<HTMLButtonElement>('#pin-button')!.click();
  expect(document.querySelector('.note-window [title], [role=tooltip]')).toBeNull();
  for (const button of document.querySelectorAll('.icon-button, .shortcut-reset, [data-format]')) {
    expect(button.getAttribute('aria-label') || button.textContent?.trim()).toBeTruthy();
  }
});

test('模式切换独立于置顶和正文，忙碌状态阻止重复点击且保留收起入口', async () => {
  const requests: string[] = [];
  const editor = await openNote(null, message => { requests.push(String(message.type)); return false; });
  editor.commands.insertContent('模式切换保留正文'); const content = editor.getJSON();
  const mode = document.querySelector<HTMLButtonElement>('#window-mode')!;
  const symbol = () => mode.querySelector('use')!.getAttribute('href');
  expect(symbol()).toBe('#i-docked');
  expect(mode.getAttribute('aria-label')).toContain('跟随菜单栏'); window.totNotes.receive({ type: 'requestWindowMode' });
  await vi.waitFor(() => expect(requests.filter(type => type === 'toggleWindowMode')).toHaveLength(1));
  window.totNotes.receive({ type: 'windowMode', floating: true, busy: true });
  expect(mode.disabled).toBe(true); mode.click();
  expect(requests.filter(type => type === 'toggleWindowMode')).toHaveLength(1);
  window.totNotes.receive({ type: 'windowMode', floating: true, busy: false });
  expect(mode.getAttribute('aria-label')).toContain('自由移动'); expect(mode.disabled).toBe(false);
  expect(symbol()).toBe('#i-floating');
  window.totNotes.receive({ type: 'windowMode', floating: false });
  expect(symbol()).toBe('#i-docked');
  expect(mode.getAttribute('aria-pressed')).toBe('false');
  expect(document.querySelector('#pin-button')!.getAttribute('aria-pressed')).toBe('false');
  document.querySelector<HTMLButtonElement>('#close')!.click();
  await vi.waitFor(() => expect(requests).toContain('hide'));
  expect(editor.getJSON()).toEqual(content);
});


test('所有内容页保留顶部拖动热区，模态确认时暂停并在关闭后恢复', async () => {
  const regions: unknown[]=[];
  await openNote(null,message=>{if(message.type==='windowDragRegion')regions.push(message.payload);return false;});
  const toolbar=document.querySelector<HTMLElement>('#window-drag-region')!;
  toolbar.getBoundingClientRect=()=>new DOMRect(0,0,480,52);
  const {NoteSurfaces}=await import('../src/surfaces');const surfaces=new NoteSurfaces(()=>{});
  for(const panel of document.querySelectorAll<HTMLElement>('.content-pane')) {
    regions.length=0;surfaces.show(panel.id);
    await vi.waitFor(()=>expect(regions.at(-1)).toEqual(expect.objectContaining({width:480,height:52})));
  }
  const dialog=document.querySelector<HTMLDialogElement>('#confirm-dialog')!;
  dialog.setAttribute('open','');await vi.waitFor(()=>expect(regions.at(-1)).toBeNull());
  dialog.removeAttribute('open');await vi.waitFor(()=>expect(regions.at(-1)).not.toBeNull());
});


test('修改查找快捷键同步无障碍说明，旧组合失效，新组合打开查找，恢复后还原', async () => {
  const { defaultSettings } = await import('../src/pages');
  let shortcuts = { ...defaultSettings.shortcuts };
  await openNote(null, message => {
    if (message.type !== 'recordHotKey' && message.type !== 'setShortcut') return false;
    const payload = message.payload as { action: string; key: { keyCode: number; modifiers: number; label: string }; reset: boolean };
    if (message.type === 'setShortcut') shortcuts = { ...shortcuts, [payload.action]: payload.key };
    queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true,
      payload: message.type === 'recordHotKey' ? { keyCode: 5, modifiers: 768, label: '⇧⌘G' } : { ...defaultSettings, shortcuts } }));
    return true;
  });
  document.querySelector<HTMLButtonElement>('[data-shortcut="search"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('[data-shortcut="search"]')?.textContent).toBe('⇧⌘G'));
  expect(document.querySelector('#search-button')?.getAttribute('aria-description')).toContain('⇧⌘G');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', metaKey: true, bubbles: true }));
  expect(document.querySelector<HTMLElement>('#search-panel')!.hidden).toBe(true);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'G', code: 'KeyG', metaKey: true, shiftKey: true, bubbles: true }));
  expect(document.querySelector<HTMLElement>('#search-panel')!.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('[data-reset-shortcut="search"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('[data-shortcut="search"]')?.textContent).toBe('⌘F'));
});

test('应用快捷键被拒绝时保留原键，录制取消不改正文或配置', async () => {
  let cancel = false;
  const editor = await openNote(null, message => {
    if (message.type !== 'recordHotKey' && message.type !== 'setShortcut') return false;
    queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID,
      ok: message.type === 'recordHotKey', payload: cancel ? null : { keyCode: 0, modifiers: 256, label: '⌘A' }, error: '此组合为编辑保留键' }));
    return true;
  });
  editor.commands.insertContent('原有正文');
  document.querySelector<HTMLButtonElement>('[data-shortcut="search"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('#shortcut-message')?.textContent).toContain('保留键'));
  expect(document.querySelector('[data-shortcut="search"]')?.textContent).toBe('⌘F');
  cancel = true;
  document.querySelector<HTMLButtonElement>('[data-shortcut="export"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('#shortcut-message')?.textContent).toContain('已取消'));
  expect(editor.getText()).toBe('原有正文'); expect(editor.isEditable).toBe(true);
});


test('底栏快捷键入口可直接开关，从设置切入后返回正文并保持选区', async () => {
  const editor = await openNote(); editor.commands.insertContent('快捷入口不影响正文'); editor.commands.setTextSelection({from:2,to:5});
  const doc = editor.getJSON(), selection = editor.state.selection.toJSON();
  const help = document.querySelector<HTMLButtonElement>('#help-button')!;
  expect(help.closest('.footer-actions')).not.toBeNull();
  help.focus(); help.click();
  expect(document.querySelector<HTMLElement>('#help-panel')!.hidden).toBe(false);
  expect(help.getAttribute('aria-expanded')).toBe('true');
  help.click(); expect(document.querySelector<HTMLElement>('#help-panel')!.hidden).toBe(true);
  document.querySelector<HTMLButtonElement>('#settings-button')!.click();
  help.focus(); help.click();
  expect(document.querySelector<HTMLElement>('#settings')!.hidden).toBe(true);
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
  expect(document.querySelector<HTMLElement>('#help-panel')!.hidden).toBe(true);
  expect(help.getAttribute('aria-expanded')).toBe('false'); expect(document.activeElement).toBe(help);
  expect(editor.getJSON()).toEqual(doc); expect(editor.state.selection.toJSON()).toEqual(selection);
  expect(document.querySelectorAll('#append-button,#backup-button,.skin-options,#decorations-toggle,#reset-appearance,#hotkey-button,#append-shortcut')).toHaveLength(0);
});

test('加载、滚动、光标移动不产生 DAU，编辑上报不带正文且限频', async () => {
  const sent: Array<Record<string, any>> = [];
  const editor = await openNote(null, message => { sent.push(message); return false; });
  expect(sent.filter(message => message.type === 'usageActivity')).toHaveLength(0);
  document.querySelector('#editor')!.dispatchEvent(new Event('scroll'));
  editor.commands.setTextSelection(1);
  expect(sent.filter(message => message.type === 'usageActivity')).toHaveLength(0);
  editor.commands.insertContent('这段私人正文不得进入统计事件');
  await vi.waitFor(() => expect(sent.filter(message => message.type === 'usageActivity')).toHaveLength(1));
  expect(sent.find(message => message.type === 'usageActivity')?.payload).toBeUndefined();
  expect(document.querySelector('#usage-toggle')).toBeNull();
  editor.commands.insertContent('继续编辑');
  expect(sent.filter(message => message.type === 'usageActivity')).toHaveLength(1);
});

test('新手提示可重播、跳过，提示不写进正文', async () => {
  const editor = await openNote();
  const doc = editor.getJSON();
  const guide = document.querySelector<HTMLElement>('#guide')!;
  document.querySelector<HTMLButtonElement>('#guide-replay')!.click();
  expect(guide.hidden).toBe(false);
  expect(guide.textContent).toContain('七颗圆点');
  document.querySelector<HTMLButtonElement>('#guide-next')!.click();
  expect(guide.textContent).toContain('拖拽悬浮');
  document.querySelector<HTMLButtonElement>('#guide-skip')!.click();
  expect(guide.hidden).toBe(true);
  expect(editor.getJSON()).toEqual(doc);
});

function reachGuideTask() {
  document.querySelector<HTMLButtonElement>('#guide-replay')!.click();
  const next = document.querySelector<HTMLButtonElement>('#guide-next')!;
  for (let i = 0; i < 3; i++) next.click();
  expect(next.textContent).toBe('插入待办');
  return next;
}

const congratulations = '恭喜你，你已完成全部教程，现在开始愉快使用吧！';

test('引导仅在明确完成或插入成功时庆祝，点击编辑区、跳过与退出不触发', async () => {
  const editor = await openNote();
  const effects = await import('../src/guideFireworks');
  const fireworks = vi.spyOn(effects, 'showFireworks').mockImplementation(() => {});
  document.querySelector<HTMLButtonElement>('#guide-replay')!.click();
  document.querySelector<HTMLButtonElement>('#guide-skip')!.click();
  reachGuideTask();
  document.querySelector('#editor')!.dispatchEvent(new Event('pointerdown'));
  expect(document.querySelector<HTMLElement>('#guide')!.hidden).toBe(false);
  expect(fireworks).not.toHaveBeenCalled();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(document.querySelector<HTMLElement>('#guide')!.hidden).toBe(true);
  expect(fireworks).not.toHaveBeenCalled();
  reachGuideTask();
  document.querySelector<HTMLButtonElement>('#guide-skip')!.click();
  expect(fireworks).toHaveBeenCalledTimes(1);
  expect(editor.state.doc.textContent).toBe('');
  const insert = reachGuideTask();
  editor.setEditable(false, false);
  insert.click();
  expect(fireworks).toHaveBeenCalledTimes(1);
  editor.setEditable(true, false);
  insert.click();
  expect(fireworks).toHaveBeenCalledTimes(2);
  document.querySelector<HTMLButtonElement>('#insert-task')!.click();
  expect(fireworks).toHaveBeenCalledTimes(2);
  fireworks.mockRestore();
});

test('减少动态效果时完成引导仍能插入待办，不创建烟花画布', async () => {
  const editor = await openNote();
  const windowBox = document.querySelector<HTMLElement>('.note-window')!;
  Object.defineProperties(windowBox, { clientWidth: { value: 360 }, clientHeight: { value: 360 } });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
  try {
    reachGuideTask().click();
    expect(editor.state.doc.textContent).toBe(congratulations);
    expect(canvas).not.toHaveBeenCalled();
  } finally { canvas.mockRestore(); vi.unstubAllGlobals(); }
});

test('引导最后一步在空页只插入一条未完成的祝贺待办，普通插入仍为空', async () => {
  const editor = await openNote();
  reachGuideTask().click();
  expect(document.querySelector<HTMLElement>('#guide')!.hidden).toBe(true);
  expect(editor.getJSON().content).toEqual([{ type: 'taskList', content: [
    { type: 'taskItem', attrs: { checked: false }, content: [
      { type: 'paragraph', attrs: { indent: 0 }, content: [{ type: 'text', text: congratulations }] }
    ] }
  ] }]);
  expect(editor.commands.undo()).toBe(true);
  document.querySelector<HTMLButtonElement>('#empty-insert-task')!.click();
  expect(editor.isActive('taskItem')).toBe(true);
  expect(editor.state.doc.textContent).toBe('');
});

test('引导最后一步从格式菜单插入时接在已有待办后面', async () => {
  const editor = await openNote();
  editor.chain().toggleTaskList().insertContent('已有的待办').updateAttributes('taskItem', { checked: true }).run();
  const first = editor.getJSON().content![0].content![0];
  reachGuideTask();
  document.querySelector<HTMLButtonElement>('#format-button')!.click();
  document.querySelector<HTMLButtonElement>('#insert-task')!.click();
  const list = editor.getJSON().content![0].content!;
  expect(list).toHaveLength(2);
  expect(list[0]).toEqual(first);
  expect(list[1]).toMatchObject({ type: 'taskItem', attrs: { checked: false } });
  expect(editor.state.selection.$from.parent.textContent).toBe(congratulations);
});

test('重播引导插入待办时保留选中的正文，单次撤销只移除祝贺待办', async () => {
  const editor = await openNote();
  editor.commands.insertContent('已有的正文');
  editor.commands.selectAll();
  const original = editor.getJSON();
  reachGuideTask().click();
  expect(editor.getJSON().content?.[0]).toEqual(original.content![0]);
  expect(editor.state.doc.lastChild?.textContent).toBe(congratulations);
  expect(editor.commands.undo()).toBe(true);
  expect(editor.getJSON()).toEqual(original);
});

test('选择新增纸张不改变已输入的内容，保留纸面装饰开关', async () => {
  const saved: Record<string, unknown>[] = [];
  const editor = await openNote(null, message => {
    if (message.type === 'setSettings') saved.push(message.payload as Record<string,unknown>);
    return false;
  });
  editor.commands.insertContent('海边的风');
  for (const skin of ['moon','ink','citrus']) {
    document.querySelector<HTMLButtonElement>('#skins-button')!.click();
    document.querySelector<HTMLButtonElement>(`[data-preview-skin="${skin}"]`)!.click();
    expect(document.body.dataset.skin).toBe(skin);
  }
  document.querySelector<HTMLInputElement>('#show-art')!.click();
  await vi.waitFor(() => expect(saved.at(-1)).toMatchObject({ decorations:false, skin:'citrus' }));
  expect(editor.getText()).toBe('海边的风');
});

test('折叠只在顶部提供图标入口，触发一次原生折叠', async () => {
  const sent: unknown[] = [];
  await openNote(null, message => { sent.push(message.type); return false; });
  const button = document.querySelector<HTMLButtonElement>('.toolbar-leading #collapse-note')!;
  expect(button?.getAttribute('aria-label')).toContain('极简折叠');
  expect(button.querySelector('svg')).not.toBeNull();
  expect(document.querySelector('#notes')!.textContent).not.toContain('折叠');
  button.click();
  expect(sent.filter(type => type === 'collapseNote')).toHaveLength(1);
});

test('新手提示可实操切页、悬浮、折叠和主题，返回后继续且不写正文', async () => {
  const editor = await openNote();
  const doc = editor.getJSON();
  function press(selector: string) {
    const button = document.querySelector<HTMLButtonElement>(selector)!;
    button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    button.click();
  }
  const step = (label: string) => {
    const guide = document.querySelector<HTMLElement>('#guide')!;
    expect(guide.hidden).toBe(false);
    expect(guide.textContent).toContain(label);
  };
  press('#guide-replay');
  step('圆点');
  window.totNotes.receive({ type: 'focusEditor' });
  step('圆点');
  press('#guide-next');
  step('拖拽悬浮');
  window.totNotes.receive({ type: 'windowMode', floating: false, busy: true });
  step('拖拽悬浮');
  window.totNotes.receive({ type: 'windowMode', floating: true, busy: false });
  step('主题');
  press('#guide-prev');
  step('拖拽悬浮');
  window.totNotes.receive({ type: 'quickPanel', mode: 'strip' });
  step('主题');
  press('#skins-button');
  press('[data-preview-skin=sea]');
  step('待办');
  press('#guide-skip');
  expect(editor.getJSON()).toEqual(doc);
});

test('滑过圆点在原位试读，离开还原选区，只有点击才切页并记住选择', async () => {
  const sent: string[] = [];
  const other: NoteSnapshot = {
    schemaVersion: 1, pageID: 'page-2', revision: 3, updatedAt: new Date().toISOString(),
    document: { type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '周末计划' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '下午四点去看展' }] },
    ] }, selection: { anchor: 1, head: 1 }
  };
  const editor = await openNote(null, message => {
    const type = String(message.type); sent.push(type);
    if (type !== 'listPages' && type !== 'loadPage') return false;
    const payload = type === 'listPages' ? [{ pageID: 'page-2', snapshot: other }, { pageID: 'page-3', snapshot: null }]
      : { snapshot: other, recovered: false };
    queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true, payload }));
    return true;
  });
  editor.commands.insertContent('当前页正在编辑'); editor.commands.setTextSelection({ from: 2, to: 5 });
  const before = editor.state.selection.toJSON();
  const tab = document.querySelector<HTMLButtonElement>('[data-page=page-2]')!;
  await vi.waitFor(() => expect(tab.getAttribute('aria-label')).toContain('周末计划'));
  const tabs = document.querySelector('.page-tabs')!;
  const name = document.querySelector('#current-page-name')!;
  sent.length = 0;
  tab.dispatchEvent(new MouseEvent('pointerenter'));
  expect(name.textContent).toBe('灵感');
  expect(document.querySelector('#page-preview h2')?.textContent).toBe('周末计划');
  expect(document.querySelector('#page-preview p')?.textContent).toBe('下午四点去看展');
  expect(tabs.querySelector('[role=tooltip]')).toBeNull();
  document.querySelector('[data-page=page-3]')!.dispatchEvent(new MouseEvent('pointerenter'));
  expect(name.textContent).toBe('工作');
  expect(document.querySelector('#page-preview')!.textContent).not.toContain('周末计划');
  tabs.dispatchEvent(new MouseEvent('pointerleave'));
  expect(name.textContent).toBe('日常');
  expect(editor.state.selection.toJSON()).toEqual(before);
  expect(editor.getText()).toBe('当前页正在编辑');
  expect(sent.filter(type => ['loadPage','setSettings','save'].includes(type))).toEqual([]);
  tab.dispatchEvent(new MouseEvent('pointerenter')); tab.click();
  tabs.dispatchEvent(new MouseEvent('pointerleave'));
  await vi.waitFor(() => expect(tab.getAttribute('aria-current')).toBe('page'));
  expect(document.querySelector<HTMLElement>('#page-preview')!.hidden).toBe(true);
  expect(name.textContent).toBe('灵感');
  expect(sent.filter(type => type === 'setSettings')).toHaveLength(1);
});

async function setupArchive(intercept?: (message: Record<string, unknown>) => boolean) {
  const restores: unknown[] = [];
  await openNote(null, message => {
    if (intercept?.(message)) return true;
    if (message.type === 'restoreFiledPage') {
      restores.push(message.payload);
      const { pageID, expectedRevision } = message.payload as { pageID: string; expectedRevision: number };
      queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true,
        payload: { pageID, revision: expectedRevision + 1, selection: { anchor: 1, head: 1 },
          document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '归档测试' }] }] } } }));
      return true;
    }
    if (message.type !== 'turnPage') return false;
    const { pageID, expectedRevision } = message.payload as { pageID: string; expectedRevision: number };
    queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true,
      payload: { id: 'archive', snapshot: { pageID, revision: expectedRevision + 1,
        document: { type: 'doc', content: [{ type: 'paragraph' }] }, selection: { anchor: 1, head: 1 } } } }));
    return true;
  });
  const dialog = document.querySelector<HTMLDialogElement>('#turn-dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => dialog.removeAttribute('open');
  const archive = document.querySelector<HTMLButtonElement>('#turn-page')!;
  const toast = document.querySelector<HTMLElement>('#turn-toast')!;
  const empty = document.querySelector<HTMLElement>('#empty-page-toast')!;
  const undo = document.querySelector<HTMLButtonElement>('#turn-undo')!;
  function turnPage() {
    editors.current!.commands.insertContent('归档测试');
    archive.click();
    document.querySelector<HTMLButtonElement>('#turn-form .primary')!.click();
  }
  return { toast, empty, archive, undo, restores, turnPage };
}

test('归档后双击撤销只恢复一次，不遗留操作失败提示', async () => {
  const { toast, undo, restores, turnPage } = await setupArchive();
  turnPage();
  await vi.waitFor(() => expect(toast.hidden).toBe(false));
  undo.click();
  undo.click();
  await vi.waitFor(() => expect(editors.current!.getText()).toBe('归档测试'));
  expect(restores).toHaveLength(1);
  expect(document.querySelector<HTMLElement>('#error-banner')!.hidden).toBe(true);
});

test('归档后切换页的过程中，旧页的撤销按钮不能把用户拉回原页', async () => {
  const { toast, undo, restores, turnPage } = await setupArchive();
  turnPage();
  await vi.waitFor(() => expect(toast.hidden).toBe(false));
  const target = document.querySelector<HTMLButtonElement>('[data-page=page-2]')!;
  target.click();
  undo.click();
  await vi.waitFor(() => expect(toast.hidden).toBe(true));
  expect(restores).toHaveLength(0);
  expect(target.getAttribute('aria-current')).toBe('page');
  expect(document.querySelector<HTMLElement>('#error-banner')!.hidden).toBe(true);
});

test('归档成功提示在五秒后关闭，悬停可暂停且连续操作不叠加空白页提示', async () => {
  const { toast, empty, archive, turnPage } = await setupArchive();
  vi.useFakeTimers();
  try {
    for (const repeat of [false, true]) {
      turnPage();
      await vi.advanceTimersByTimeAsync(0);
      expect(toast.hidden).toBe(false);
      vi.advanceTimersByTime(4999);
      expect(toast.hidden).toBe(false);
      if (repeat) {
        toast.dispatchEvent(new MouseEvent('pointerenter'));
        vi.advanceTimersByTime(3000);
        expect(toast.hidden).toBe(false);
        toast.dispatchEvent(new MouseEvent('pointerleave'));
        vi.advanceTimersByTime(1199);
        expect(toast.hidden).toBe(false);
        archive.click();
        expect(empty.hidden).toBe(false);
        vi.advanceTimersByTime(2000);
        expect(empty.hidden).toBe(true);
      } else {
        vi.advanceTimersByTime(1);
        expect(toast.hidden).toBe(true);
        expect(empty.hidden).toBe(true);
      }
    }
  } finally { vi.useRealTimers(); }
});

test('历史与归档面板支持双页签切换及删除归档', async () => {
  const deleted: string[] = [];
  const archived = {
    id: '00000000-0000-0000-0000-000000000001',
    title: '旧的周报',
    date: '2026-12-01T00:00:00Z',
    snapshot: { schemaVersion: 1, pageID: 'page-1', revision: 2, updatedAt: '2026-12-01T00:00:00Z',
      document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '归档内容' }] }] }, selection: { anchor: 1, head: 1 } }
  };
  await openNote(null, message => {
    const reply = (payload: unknown) => queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true, payload }));
    if (message.type === 'listFiledPages') { reply([archived]); return true; }
    if (message.type === 'listHistory') { reply([]); return true; }
    if (message.type === 'deleteFiledPage') { deleted.push((message.payload as { id: string }).id); reply(null); return true; }
    return false;
  });
  const dialog = document.querySelector<HTMLDialogElement>('#confirm-dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => { dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close')); };
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  document.querySelector<HTMLButtonElement>('#history-button')!.click();
  await vi.waitFor(() => expect(document.querySelector('#filed-list')?.textContent).toContain('旧的周报'));
  document.querySelector<HTMLButtonElement>('[data-history-tab="snapshots"]')!.click();
  await vi.waitFor(() => expect(document.querySelector<HTMLElement>('#history-tab-snapshots')!.hidden).toBe(false));
  document.querySelector<HTMLButtonElement>('[data-history-tab="filed"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('#filed-list button')).not.toBeNull());
  document.querySelector<HTMLButtonElement>('#filed-list button')!.click();
  expect(document.querySelector<HTMLElement>('#filed-delete')!.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('#filed-delete')!.click();
  document.querySelector<HTMLButtonElement>('#confirm-accept')!.click();
  await vi.waitFor(() => expect(deleted).toEqual([archived.id]));
  await vi.waitFor(() => expect(document.querySelector('#filed-count')?.textContent).toBe('0 份归档'));
});

test('搜索已归档进入预览后返回正文不误弹菜单，迟到的归档列表不写回已删除项', async () => {
  const archived = {
    id: '00000000-0000-0000-0000-000000000002',
    title: '九月复盘',
    date: '2026-12-01T00:00:00Z',
    snapshot: { schemaVersion: 1, pageID: 'page-1', revision: 2, updatedAt: '2026-12-01T00:00:00Z',
      document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '复盘正文' }] }] }, selection: { anchor: 1, head: 1 } }
  };
  let listCount = 0;
  let delayedReply!: () => void;
  await openNote(null, message => {
    const reply = (payload: unknown) => queueMicrotask(() => window.totNotes.receive({ type: 'result', requestID: message.requestID, ok: true, payload }));
    if (message.type === 'listFiledPages') {
      listCount++;
      if (listCount === 2) { reply([archived]); return true; }
      delayedReply = () => reply([archived]);
      return true;
    }
    if (message.type === 'deleteFiledPage') { reply(null); return true; }
    return false;
  });
  const dialog = document.querySelector<HTMLDialogElement>('#confirm-dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => { dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close')); };
  // 让之前打开的列表延迟返回，随后从全局搜索进入同一份归档。
  document.getElementById('history-button')!.click();
  document.getElementById('close-history')!.click();
  document.querySelector<HTMLInputElement>('#filed-search')!.value = '旧筛选词';
  document.querySelector<HTMLButtonElement>('#search-button')!.click();
  document.querySelector<HTMLButtonElement>('[data-search-scope="filed"]')!.click();
  const input = document.querySelector<HTMLInputElement>('#search-input')!;
  input.value = ' 九月 '; input.dispatchEvent(new Event('input'));
  await vi.waitFor(() => expect(document.querySelector('#search-results mark')?.textContent).toBe('九月'));
  document.querySelector<HTMLButtonElement>('#search-results button')!.click();
  expect(document.querySelector<HTMLInputElement>('#filed-search')!.value).toBe('');
  expect(document.querySelector<HTMLElement>('#history-panel')!.hidden).toBe(false);
  expect(document.querySelector<HTMLElement>('#filed-preview')!.hidden).toBe(false);
  document.querySelector<HTMLButtonElement>('#filed-delete')!.click();
  document.querySelector<HTMLButtonElement>('#confirm-accept')!.click();
  await vi.waitFor(() => expect(document.querySelector('#filed-count')?.textContent).toBe('0 份归档'));
  delayedReply();
  await Promise.resolve();
  expect(document.querySelector('#filed-list button')).toBeNull();
  document.querySelector<HTMLButtonElement>('#close-history')!.click();
  expect(document.querySelector<HTMLElement>('#history-panel')!.hidden).toBe(true);
  expect(document.querySelector<HTMLElement>('#notes')!.hidden).toBe(true);
});

test('空白页归档只显示限时提示，保留正常保存状态', async () => {
  const sent: string[] = [];
  await openNote(null, message => { sent.push(String(message.type)); return false; });
  vi.useFakeTimers();
  try {
    document.querySelector<HTMLButtonElement>('#notes-button')!.click();
    document.querySelector<HTMLButtonElement>('#turn-page')!.click();
    const toast = document.querySelector<HTMLElement>('#empty-page-toast')!;
    expect(toast?.hidden).toBe(false);
    expect(toast.textContent).toContain('空白');
    expect(document.querySelector<HTMLElement>('#error-banner')!.hidden).toBe(true);
    expect(document.querySelector('#status')!.textContent).toContain('已保存');
    expect(sent).not.toContain('turnPage');
    vi.advanceTimersByTime(2500);
    expect(toast.hidden).toBe(true);
  } finally { vi.useRealTimers(); }
});

test('滚动后切走再悬停，试读沿用刚才的阅读位置', async () => {
  const editor = await openNote();
  editor.commands.insertContent('长文');
  const container = document.querySelector<HTMLElement>('#editor')!;
  container.scrollTop = 145; container.dispatchEvent(new Event('scroll'));
  const tab = document.querySelector<HTMLButtonElement>('[data-page=page-2]')!;
  tab.click();
  await vi.waitFor(() => expect(tab.getAttribute('aria-current')).toBe('page'));
  const first = document.querySelector<HTMLButtonElement>('[data-page=page-1]')!;
  first.dispatchEvent(new MouseEvent('pointerenter'));
  const preview = document.querySelector<HTMLElement>('#page-preview')!;
  expect(preview.textContent).toContain('长文');
  expect(preview.scrollTop).toBe(145);
  first.click();
  await vi.waitFor(() => expect(first.getAttribute('aria-current')).toBe('page'));
  expect(container.scrollTop).toBe(145);
});

test('切换未完成时不能以原页的标题归档新页', async () => {
  const editor = await openNote();
  editor.commands.insertContent('原页标题');
  const dialog = document.querySelector<HTMLDialogElement>('#turn-dialog')!;
  dialog.showModal = vi.fn();
  document.querySelector<HTMLButtonElement>('[data-page=page-2]')!.click();
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  document.querySelector<HTMLButtonElement>('#turn-page')!.click();
  expect(dialog.showModal).not.toHaveBeenCalled();
});

test('小组件后台保存失败时可在当前页重试保存，不会重复勾选待办', async () => {
  const note: NoteSnapshot = {schemaVersion:1, pageID:'page-2', revision:3, updatedAt:new Date().toISOString(),
    selection:{anchor:3,head:3}, document:{type:'doc',content:[{type:'taskList',content:[
      {type:'taskItem',attrs:{checked:false},content:[{type:'paragraph',content:[{type:'text',text:'买花'}]}]}
    ]}]}};
  const writes: NoteSnapshot[] = [];
  await openNote(null, message => {
    const reply = (ok: boolean, payload?: unknown) => queueMicrotask(() =>
      window.totNotes.receive({type:'result',requestID:message.requestID,ok,payload,error:'只读目录'}));
    if (message.type === 'loadPage') { reply(true,{snapshot:note,recovered:false}); return true; }
    if (message.type === 'save' && (message.payload as NoteSnapshot).pageID === note.pageID) {
      writes.push(message.payload as NoteSnapshot);
      reply(writes.length > 1,message.payload); return true;
    }
    return false;
  });
  window.totNotes.receive({type:'widgetToggle',pageID:note.pageID,revision:note.revision,index:0});
  const button = document.querySelector<HTMLButtonElement>('#retry')!;
  await vi.waitFor(() => expect(button.hidden).toBe(false));
  expect(button.textContent).toBe('重试保存');
  const dialog = document.querySelector<HTMLDialogElement>('#error-dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => dialog.removeAttribute('open');
  document.querySelector<HTMLButtonElement>('#error-details-button')!.click();
  expect(document.querySelector('#error-guidance')!.textContent).toContain('灵感');
  expect(document.querySelector<HTMLButtonElement>('#error-export')!.hidden).toBe(true);
  document.querySelector<HTMLButtonElement>('#error-retry')!.click();
  await vi.waitFor(() => expect(button.hidden).toBe(true));
  expect(writes).toHaveLength(2);
  expect(writes[1].document.content![0].content![0].attrs!.checked).toBe(true);
  expect(document.querySelector('[aria-current="page"]')?.getAttribute('data-page')).toBe('page-1');
});

test('迟到的启动摘要不会覆盖刚编辑的试读内容或提前收起空页提示', async () => {
  let requestID: unknown;
  const editor = await openNote(null, message => {
    if (message.type !== 'listPages') return false;
    requestID = message.requestID;
    return true;
  });
  editor.commands.insertContent('刚记下的内容');
  const tab = document.querySelector<HTMLButtonElement>('[data-page=page-2]')!;
  tab.click();
  await vi.waitFor(() => expect(tab.getAttribute('aria-current')).toBe('page'));
  document.querySelector<HTMLButtonElement>('#notes-button')!.click();
  document.querySelector<HTMLButtonElement>('#turn-page')!.click();
  const toast = document.querySelector<HTMLElement>('#empty-page-toast')!;
  expect(toast.hidden).toBe(false);
  window.totNotes.receive({type:'result', requestID, ok:true, payload:[{pageID:'page-1',snapshot:null}]});
  await Promise.resolve();
  document.querySelector('[data-page=page-1]')!.dispatchEvent(new MouseEvent('pointerenter'));
  expect(document.querySelector('#page-preview')!.textContent).toContain('刚记下的内容');
  expect(toast.hidden).toBe(false);
});

test('固定调色板二次点击收起，打开不换肤，移出纸样还原', async () => {
  const sent: string[] = [];
  await openNote(null, message => { sent.push(String(message.type)); return false; });
  expect([...document.querySelectorAll('.footer-actions button')].map(el => el.id))
    .toEqual(['help-button','format-button','skins-button','notes-button']);
  const trigger = document.querySelector<HTMLButtonElement>('#skins-button')!;
  trigger.click();
  expect(document.querySelector('#skin-preview-status')).toBeNull();
  expect(sent).not.toContain('previewSkin');
  document.querySelector('[data-preview-skin=moon]')!.dispatchEvent(new MouseEvent('pointerenter'));
  expect(document.body.dataset.skin).toBe('moon');
  document.querySelector('.skin-samples')!.dispatchEvent(new MouseEvent('pointerleave'));
  expect(document.body.dataset.skin).toBe('default');
  trigger.click();
  expect(document.querySelector<HTMLElement>('#skins')!.hidden).toBe(true);
  expect(sent).not.toContain('setSettings');
});

test('纸样溢出时竖向滚轮横移，横向触控板交给系统，不误选主题', async () => {
  const saved: unknown[] = [];
  await openNote(null, m => { if (m.type === 'setSettings') saved.push(m.payload); return false; });
  document.querySelector<HTMLButtonElement>('#skins-button')!.click();
  const list = document.querySelector<HTMLElement>('.skin-samples')!;
  const wheel = (deltaY: number, deltaX = 0, deltaMode = 0) => {
    const e = new WheelEvent('wheel', {deltaX,deltaY,deltaMode,cancelable:true,bubbles:true});
    list.firstElementChild!.dispatchEvent(e);
    return e.defaultPrevented;
  };
  expect(wheel(30)).toBe(false);
  Object.defineProperties(list,{scrollWidth:{value:600},clientWidth:{value:300}});
  expect(wheel(64)).toBe(true);
  expect(list.scrollLeft).toBe(64);
  expect(wheel(-30)).toBe(true);
  expect(list.scrollLeft).toBe(34);
  expect(wheel(2,48)).toBe(false);
  expect(list.scrollLeft).toBe(34);
  expect(wheel(1,0,1)).toBe(true);
  expect(list.scrollLeft).toBeGreaterThan(34);
  expect(saved).toHaveLength(0);
});
test('设置只保留可调整项，菜单按钮不带省略号', async () => {
  await openNote();
  expect(document.querySelector('#hover-preview,#hover-delay,#preview-private,#fold-preview,#widget-enabled,#widget-private,#widget-info,#login-message,#usage-hint,#usage-toggle')).toBeNull();
  expect(document.querySelector('#settings')!.textContent).not.toMatch(/隐私|菜单栏与折叠|桌面小组件/);
  expect(document.querySelector('#guide-replay svg')).not.toBeNull();
  expect(document.querySelector('#login-toggle')).not.toBeNull();
  for (const el of document.querySelectorAll('#notes button,#settings button')) expect(el.textContent).not.toMatch(/…|\.{3}/);
});

test('历史重新加载期间不显示或恢复上次的内容，关闭后忽略迟到的读取失败', async () => {
  let reads = 0;
  let reject!: () => void;
  await openNote(null, message => {
    const reply = (payload: unknown) => queueMicrotask(() => window.totNotes.receive({type:'result',requestID:message.requestID,ok:true,payload}));
    if (message.type === 'listFiledPages') { reply([]); return true; }
    if (message.type !== 'listHistory') return false;
    if (++reads === 1) reply([{id:'h1',snapshot:{pageID:'page-1',updatedAt:'2026-12-01T00:00:00Z',
      document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'旧历史'}]}]}}}]);
    else reject = () => window.totNotes.receive({type:'result',requestID:message.requestID,ok:false,error:'已关闭'});
    return true;
  });
  const click = (selector:string) => document.querySelector<HTMLButtonElement>(selector)!.click();
  click('#history-button');
  click('[data-history-tab="snapshots"]');
  await vi.waitFor(() => expect(document.getElementById('history-preview')!.textContent).toBe('旧历史'));
  click('[data-history-tab="filed"]');
  click('[data-history-tab="snapshots"]');
  await vi.waitFor(() => expect(reads).toBe(2));
  expect.soft(document.getElementById('history-preview')!.textContent).toBe('');
  expect.soft(document.querySelector<HTMLButtonElement>('#restore-history')!.disabled).toBe(true);
  click('#close-history');
  reject();
  await new Promise(resolve => setTimeout(resolve,0));
  expect(document.getElementById('error-banner')!.hidden).toBe(true);
});

test('从归档搜索预览立即返回，列表仍显示没有命中关键词的其他归档', async () => {
  let reads = 0;
  const entries = ['周报','采购'].map(title => ({id:title,title,date:'2026-12-01T00:00:00Z',
    snapshot:{pageID:'page-1',document:{type:'doc',content:[{type:'paragraph'}]}}}));
  await openNote(null,message => {
    if (message.type !== 'listFiledPages') return false;
    if (++reads === 1) queueMicrotask(() => window.totNotes.receive({type:'result',requestID:message.requestID,ok:true,payload:entries}));
    return true;
  });
  document.getElementById('search-button')!.click();
  document.querySelector<HTMLInputElement>('#search-input')!.value = '周报';
  document.querySelector<HTMLButtonElement>('[data-search-scope="filed"]')!.click();
  await vi.waitFor(() => expect(document.querySelector('#search-results mark')?.textContent).toBe('周报'));
  document.querySelector<HTMLButtonElement>('#search-results button')!.click();
  document.getElementById('close-history')!.click();
  expect(document.getElementById('filed-list')!.textContent).toContain('采购');
  expect(reads).toBe(1);
});

test('退出等待设置期间追加的正文和设置也必须在成功回执前写入',async()=>{
  const calls:Record<string,unknown>[]=[];
  let release:(()=>void)|undefined;
  const editor=await openNote(null,m=>{
    calls.push(m);
    if(m.type!=='setSettings'||release)return false;
    release=()=>window.totNotes.receive({type:'settingsResult',requestID:m.requestID,ok:true});
    return true;
  });
  document.querySelector<HTMLButtonElement>('[data-font="18"]')!.click();
  await vi.waitFor(()=>expect(release).toBeDefined());
  editor.commands.insertContent('第一行');
  window.totNotes.receive({type:'requestFlush',requestID:'quit-pending-preference'});
  await vi.waitFor(()=>expect(calls.some(m=>m.type==='save')).toBe(true));
  editor.commands.insertContent('最后追加');
  document.querySelector<HTMLButtonElement>('[data-font="16"]')!.click();
  release!();
  await vi.waitFor(()=>expect(calls.some(m=>m.requestID==='quit-pending-preference'&&m.ok)).toBe(true));
  const before=calls.slice(0,calls.findIndex(m=>m.requestID==='quit-pending-preference'));
  expect(JSON.stringify(before.filter(m=>m.type==='save').at(-1)?.payload)).toContain('最后追加');
  expect(before.filter(m=>m.type==='setSettings')).toHaveLength(2);
});

test.each(['旧缓存','旧撤销','迟到的摘要'])('整套恢复后试读和撤销只作用于新资料，忽略%s',async(scenario)=>{
  const make=(pageID:string,text:string,revision:number):NoteSnapshot=>({
    schemaVersion:1,pageID,revision,updatedAt:new Date().toISOString(),selection:{anchor:1,head:1},
    document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]}
  });
  const notes=Array.from({length:7},(_,i)=>make('page-'+(i+1),'恢复的正文'+i,1));
  const archive={notes,pageNames:{},filedPages:[],format:'tot-notes-backup',version:1,createdAt:new Date().toISOString()};
  let restored=false;
  let deliverLate: (()=>void) | undefined;
  const {turnPage,toast,undo,restores}=await setupArchive(m=>{
    let payload:unknown;
    if(m.type==='chooseArchive')payload={token:'sample',archive};
    else if(m.type==='restoreArchive'){restored=true;payload=archive;}
    else if(m.type==='listPages')payload=notes.map(snapshot=>({pageID:snapshot.pageID,
      snapshot:restored?snapshot:make(snapshot.pageID,'恢复前的正文',99)}));
    else return false;
    const deliver=()=>window.totNotes.receive({type:'result',requestID:m.requestID,ok:true,payload});
    if(scenario==='迟到的摘要' && !deliverLate && m.type==='listPages') deliverLate=deliver;
    else queueMicrotask(deliver);
    return true;
  });
  const click=(id:string)=>document.getElementById(id)!.click();
  const tab=document.querySelector<HTMLElement>('[data-page=page-2]')!;
  const dialog=document.querySelector<HTMLDialogElement>('#confirm-dialog')!;
  dialog.showModal=()=>dialog.setAttribute('open','');
  dialog.close=()=>{dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'));};
  if(scenario==='迟到的摘要') await vi.waitFor(()=>expect(deliverLate).toBeDefined());
  else await vi.waitFor(()=>expect(tab.getAttribute('aria-label')).toContain('恢复前的正文'));
  if(scenario==='旧撤销') {
    turnPage();
    await vi.waitFor(()=>expect(toast.hidden).toBe(false));
  }
  click('settings-button');click('backup-import');
  await vi.waitFor(()=>expect(document.getElementById('archive-panel')!.hidden).toBe(false));
  click('archive-confirm');click('confirm-accept');
  await vi.waitFor(()=>expect(restored&&document.getElementById('archive-panel')!.hidden).toBe(true));
  deliverLate?.();
  expect(toast.hidden).toBe(true);
  undo.click();
  await new Promise(resolve=>setTimeout(resolve,0));
  expect(restores).toHaveLength(0);
  expect(tab.getAttribute('aria-label')).toContain('恢复的正文1');
  tab.dispatchEvent(new MouseEvent('pointerenter'));
  expect(document.querySelector('#page-preview')!.textContent).toContain('恢复的正文1');
});

test('Windows 设置排队写入时保留最新的托盘开关和窗口置顶状态', async () => {
  const sent: Record<string, unknown>[] = [];
  let release: (() => void) | undefined;
  const media = window.matchMedia;
  Object.defineProperty(window, 'chrome', { configurable: true, value: { webview: {
    addEventListener() {},
    postMessage(value: unknown) { window.webkit!.messageHandlers.notes.postMessage(value); }
  }}});
  window.matchMedia = () => ({matches:false,addEventListener(){}} as unknown as MediaQueryList);
  try {
    await openNote(null, message => {
      if (message.type !== 'setSettings') return false;
      sent.push(message.payload as Record<string, unknown>);
      if (release) return false;
      release = () => window.totNotes.receive({ type:'settingsResult', requestID:message.requestID, ok:true });
      return true;
    });
    document.querySelector<HTMLButtonElement>('[data-font="18"]')!.click();
    await vi.waitFor(() => expect(release).toBeDefined());
    document.querySelector<HTMLButtonElement>('[data-font="16"]')!.click();
    window.totNotes.receive({type:'nativeSettings',settings:{...sent[0], edgeEnabled:false, pinned:true}});
    release!();
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({fontSize:16,edgeEnabled:false,pinned:true});
  } finally {
    Reflect.deleteProperty(window,'chrome');
    window.matchMedia = media;
  }
});
