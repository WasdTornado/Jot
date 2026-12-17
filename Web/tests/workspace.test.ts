// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { TextSelection } from '@tiptap/pm/state';
import { NoteWorkspace } from '../src/workspace';
import type { NoteSnapshot } from '../src/types';
let workspace: NoteWorkspace;
afterEach(() => workspace?.dispose());
function setup(failSave = false) {
  const files = new Map<string, NoteSnapshot>();
  const host = document.createElement('div'); document.body.replaceChildren(host);
  workspace = new NoteWorkspace(host, async id => ({ snapshot: files.get(id) ?? null, recovered: false }), async note => {
    if (failSave) throw Error('只读目录'); files.set(note.pageID, structuredClone(note));
    return { pageID: note.pageID, revision: note.revision, ignored: false };
  });
  return files;
}
test('切页先确认旧页写盘，独立恢复内容、光标和撤销历史', async () => {
  const files = setup(); await workspace.activate('page-1');
  const first = workspace.active!.editor; first.commands.insertContent('第一页中文');
  const caret = first.state.selection.anchor;
  await workspace.activate('page-2');
  expect(files.get('page-1')?.document.content?.[0].content?.[0].text).toBe('第一页中文');
  workspace.active!.editor.commands.insertContent('第二页');
  await workspace.activate('page-1');
  expect(workspace.active!.editor).toBe(first); expect(first.state.selection.anchor).toBe(caret);
  first.commands.undo(); expect(first.getText()).toBe('');
  await workspace.activate('page-2'); expect(workspace.active!.editor.getText()).toBe('第二页');
});
test('保存失败时拒绝切页，保留可编辑正文，不加载目标页', async () => {
  setup(true); await workspace.activate('page-1');
  workspace.active!.editor.commands.insertContent('还没有保存');
  await expect(workspace.activate('page-2')).rejects.toThrow('只读目录');
  expect(workspace.active!.pageID).toBe('page-1'); expect(workspace.active!.editor.isEditable).toBe(true);
  expect(workspace.active!.editor.getText()).toBe('还没有保存');
});
test('切页等待组合输入结束，保存最终中文后才加载另一页', async () => {
  const files = setup(); await workspace.activate('page-1');
  const session = workspace.active!; session.coordinator.compositionStarted();
  session.editor.commands.insertContent('中文');
  let done = false; const switching = workspace.activate('page-2').then(() => { done = true; });
  await Promise.resolve(); expect(done).toBe(false); expect(files.size).toBe(0);
  session.editor.commands.insertContent('选词完成'); session.coordinator.compositionEnded(); await switching;
  expect(files.get('page-1')?.document.content?.[0].content?.[0].text).toBe('中文选词完成');
  expect(workspace.active!.pageID).toBe('page-2');
});
test('新页加载损坏时仍保留旧页及其正文', async () => {
  setup(); await workspace.activate('page-1'); workspace.active!.editor.commands.insertContent('保留');
  await vi.waitFor(() => expect(workspace.active!.editor.isFocused).toBe(true));
  await expect(workspace.activate('page-3', { snapshot: { pageID: 'page-3', revision: 1, document: { type: 'doc', content: [{ type: 'unknownBrokenNode' }] }, selection: { anchor: 1, head: 1 } } as NoteSnapshot, recovered: false })).rejects.toThrow();
  expect(workspace.active!.pageID).toBe('page-1'); expect(workspace.active!.editor.isEditable).toBe(true);
  await vi.waitFor(() => expect(workspace.active!.editor.isFocused).toBe(true));
});
test('滚动位置随当前页保存，重新加载后恢复', async () => {
  const files = setup(); await workspace.activate('page-1');
  const container = workspace.active!.host.parentElement!;
  container.scrollTop = 84; container.dispatchEvent(new Event('scroll')); await workspace.flush();
  expect(files.get('page-1')?.selection.scrollTop).toBe(84);
  workspace.dispose();
  workspace = new NoteWorkspace(container, async id => ({ snapshot: files.get(id) ?? null, recovered: false }), async note => ({ pageID: note.pageID, revision: note.revision, ignored: false }));
  await workspace.activate('page-1'); expect(container.scrollTop).toBe(84);
});

test('保存期间连续切页最终打开最后点击的页，不丢掉后续请求', async () => {
  const host = document.createElement('div'); document.body.replaceChildren(host);
  let finishSave!: () => void;
  let saving = false;
  const files = new Map<string, NoteSnapshot>();
  workspace = new NoteWorkspace(host, async () => ({ snapshot: null, recovered: false }), async note => {
    if (!saving) {
      saving = true; await new Promise<void>(resolve => { finishSave = resolve; });
    }
    files.set(note.pageID, note);
    return { pageID: note.pageID, revision: note.revision, ignored: false };
  });
  await workspace.activate('page-1'); workspace.active!.editor.commands.insertContent('不能丢失的正文');
  const first = workspace.activate('page-2');
  await vi.waitFor(() => expect(saving).toBe(true));
  const last = workspace.activate('page-3');
  finishSave(); await Promise.all([first, last]);
  expect(workspace.active!.pageID).toBe('page-3');
  expect(files.get('page-1')?.document.content?.[0].content?.[0].text).toBe('不能丢失的正文');
});

test('重新加载便签保留反向选区方向', async () => {
  const files = setup(); await workspace.activate('page-1');
  const editor = workspace.active!.editor;
  editor.commands.insertContent('反向选区测试');
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 5, 2)));
  await workspace.flush();
  const saved = files.get('page-1')!;
  workspace.dispose(); setup();
  await workspace.activate('page-1', { snapshot: saved, recovered: false });
  expect(workspace.active!.editor.state.selection.anchor).toBe(5);
  expect(workspace.active!.editor.state.selection.head).toBe(2);
});

test('连续切页遇到保存失败时全部停止，重试可选择新的目标', async () => {
  const host = document.createElement('div'); document.body.replaceChildren(host);
  let failing = true;
  workspace = new NoteWorkspace(host, async () => ({ snapshot: null, recovered: false }), async note => {
    if (failing) throw Error('写盘失败');
    return { pageID: note.pageID, revision: note.revision, ignored: false };
  });
  await workspace.activate('page-1'); workspace.active!.editor.commands.insertContent('失败后仍保留');
  const requests = await Promise.allSettled([workspace.activate('page-2'), workspace.activate('page-3')]);
  expect(requests.map(result => result.status)).toEqual(['rejected', 'rejected']);
  expect(workspace.active!.pageID).toBe('page-1');
  expect(workspace.active!.editor.isEditable).toBe(true);
  expect(workspace.active!.editor.getText()).toBe('失败后仍保留');
  failing = false; await workspace.activate('page-4');
  expect(workspace.active!.pageID).toBe('page-4');
});

test('恢复先保存当前内容，再替换为新版本；失败保持当前编辑器', async () => {
  const files = setup(); await workspace.activate('page-1');
  workspace.active!.editor.commands.insertContent('当前内容');
  const previous = workspace.active!;
  await expect(workspace.restoreActive(async () => { throw Error('恢复失败'); })).rejects.toThrow('恢复失败');
  expect(workspace.active).toBe(previous); expect(previous.editor.isEditable).toBe(true);
  await workspace.restoreActive(async (pageID, revision) => {
    expect(files.get(pageID)?.revision).toBe(revision);
    expect(files.get(pageID)?.document.content?.[0].content?.[0].text).toBe('当前内容');
    return { ...files.get(pageID)!, revision: revision + 1, document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '历史内容' }] }] } };
  });
  expect(previous.editor.isDestroyed).toBe(true);
  expect(workspace.active!.editor.getText()).toBe('历史内容');
  expect(workspace.active!.revision).toBeGreaterThan(previous.revision);
});

test('整套恢复先保存当前页，清掉旧页缓存；失败时原编辑器仍可用', async () => {
  const files = setup(); await workspace.activate('page-1'); workspace.active!.editor.commands.insertContent('当前页');
  await workspace.activate('page-2'); workspace.active!.editor.commands.insertContent('第二页');
  const old = workspace.active!;
  await expect(workspace.replaceAll(async () => { throw Error('准备失败'); })).rejects.toThrow('准备失败');
  expect(workspace.active).toBe(old); expect(old.editor.isEditable).toBe(true);
  await workspace.replaceAll(async () => {
    expect(files.get('page-2')?.document.content?.[0].content?.[0].text).toBe('第二页');
    return Array.from({ length: 7 }, (_, i) => ({ schemaVersion: 1 as const, pageID: `page-${i + 1}`, revision: 100,
      updatedAt: new Date().toISOString(), document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `恢复页${i + 1}` }] }] }, selection: { anchor: 1, head: 1 } }));
  });
  expect(old.editor.isDestroyed).toBe(true); expect(workspace.active!.editor.getText()).toBe('恢复页2');
  await workspace.activate('page-1'); expect(workspace.active!.editor.getText()).toBe('恢复页1');
});
test('滚动与框选只保存浏览位置，不显示正文保存中；实际输入仍提示保存', async () => {
  const files=setup();await workspace.activate('page-1');
  const session=workspace.active!;session.editor.commands.insertContent('测试正文');await workspace.flush();
  const states:string[]=[];workspace.onStatus=s=>states.push(s);
  const container=session.host.parentElement!;container.scrollTop=120;container.dispatchEvent(new Event('scroll'));
  session.editor.commands.setTextSelection({from:1,to:3});await workspace.flush();
  expect(states).not.toContain('dirty');expect(states).not.toContain('saving');
  expect(files.get('page-1')?.selection).toEqual({anchor:1,head:3,scrollTop:120});
  session.editor.commands.insertContent('修改');expect(states).toContain('dirty');await workspace.flush();expect(states).toContain('saving');
});

test('桌面勾选写回正确的便签，拒绝过期操作且不切走当前页',async () => {
  const files = setup();
  await workspace.activate('page-1');
  workspace.active!.editor.commands.setContent({type:'doc',content:[{type:'taskList',content:[{type:'taskItem',attrs:{checked:false},content:[{type:'paragraph',content:[{type:'text',text:'买花'}]}]}]}]});
  await workspace.activate('page-3');
  const revision = files.get('page-1')!.revision;
  await workspace.toggleFromWidget('page-1',revision,0);
  expect(workspace.active?.pageID).toBe('page-3');
  expect(files.get('page-1')!.document.content![0].content![0].attrs!.checked).toBe(true);
  await expect(workspace.toggleFromWidget('page-1',revision,0)).rejects.toThrow();
});

test('退出要等小组件读完后台页，写盘失败后能重试且只勾选一次', async () => {
  const host = document.createElement('div'); document.body.replaceChildren(host);
  const note: NoteSnapshot = {schemaVersion:1, pageID:'page-2', revision:3, updatedAt:new Date().toISOString(),
    selection:{anchor:3,head:3}, document:{type:'doc',content:[{type:'taskList',content:[
      {type:'taskItem',attrs:{checked:false},content:[{type:'paragraph',content:[{type:'text',text:'买花'}]}]}
    ]}]}};
  let resume!: () => void;
  const delayed = new Promise<void>(resolve => { resume = resolve; });
  let writable = false;
  const writes: NoteSnapshot[] = [];
  workspace = new NoteWorkspace(host, async id => {
    if (id === 'page-2') await delayed;
    return {snapshot:id === 'page-2' ? note : null, recovered:false};
  }, async snapshot => {
    if (!writable) throw Error('只读目录');
    writes.push(snapshot);
    return {pageID:snapshot.pageID,revision:snapshot.revision,ignored:false};
  });
  await workspace.activate('page-1');
  const toggle = workspace.toggleFromWidget('page-2',3,0);
  let closed = false;
  const closing = workspace.flush().then(() => { closed = true; });
  await new Promise(resolve => setTimeout(resolve,15));
  expect(closed).toBe(false);
  resume();
  await Promise.all([expect(toggle).rejects.toThrow('只读目录'),expect(closing).rejects.toThrow('只读目录')]);
  await expect(workspace.flush()).rejects.toThrow('只读目录');
  writable = true;
  await workspace.flush();
  expect(workspace.active?.pageID).toBe('page-1');
  expect(writes).toHaveLength(1);
  expect(writes[0].pageID).toBe('page-2');
  expect(writes[0].document.content![0].content![0].attrs!.checked).toBe(true);
});

test('连续两次小组件勾选串行落盘，不触发版本冲突且二次勾选正常生效', async () => {
  const host = document.createElement('div');
  const note: NoteSnapshot = {
    schemaVersion: 1, pageID: 'page-2', revision: 3, updatedAt: new Date().toISOString(),
    selection: { anchor: 3, head: 3 }, document: { type: 'doc', content: [{ type: 'taskList', content: [
      { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '第一项' }] }] },
      { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '第二项' }] }] }
    ] }] }
  };
  const writes: NoteSnapshot[] = [];
  workspace = new NoteWorkspace(host, async id => ({ snapshot: id === 'page-2' ? note : null, recovered: false }), async snapshot => {
    await new Promise(resolve => setTimeout(resolve, 10));
    writes.push(snapshot);
    return { pageID: snapshot.pageID, revision: snapshot.revision, ignored: false };
  });
  await workspace.activate('page-1');
  await Promise.all([
    workspace.toggleFromWidget('page-2', 3, 0),
    workspace.toggleFromWidget('page-2', 4, 1),
  ]);
  expect(writes).toHaveLength(2);
  expect(writes[1].revision).toBe(5);
  expect(writes[1].document.content![0].content!.map(item => item.attrs?.checked)).toEqual([true, true]);
});

test('打开已保存的便签后，撤销只回退刚才的输入，不会撤销载入整页正文', async () => {
  const files = setup();
  await workspace.activate('page-1');
  workspace.active!.editor.commands.insertContent('已经保存的正文');
  await workspace.flush();
  const saved = files.get('page-1')!;
  workspace.dispose(); setup();
  await workspace.activate('page-1', { snapshot: saved, recovered: false });
  const editor = workspace.active!.editor;
  expect(editor.can().undo()).toBe(false);
  editor.commands.insertContent('新增');
  expect(editor.commands.undo()).toBe(true);
  expect(editor.getText()).toBe('已经保存的正文');
  expect(editor.commands.undo()).toBe(false);
});

test('等待归档写盘时旧页面的滚动和选区变化不能让恢复结果失效', async () => {
  const files = setup();
  await workspace.activate('page-1');
  const previous = workspace.active!;
  previous.editor.commands.insertContent('即将归档的内容');
  const host = previous.host.parentElement!;
  await workspace.restoreActive(async (pageID,revision) => {
    expect(previous.editor.isEditable).toBe(false);
    host.scrollTop = 24;
    host.dispatchEvent(new Event('scroll'));
    previous.editor.commands.setTextSelection(1);
    const saved = { ...files.get(pageID)!, revision:revision+1, document:{type:'doc',content:[{type:'paragraph'}]} };
    files.set(pageID,saved);
    return saved;
  });
  await workspace.flush();
  expect(workspace.active!.editor.getText()).toBe('');
  expect(files.get('page-1')!.document.content![0].content).toBeUndefined();
});
