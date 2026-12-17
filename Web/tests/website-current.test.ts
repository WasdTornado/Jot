// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { createDemoStore } from '../../Website/demo-store';
import { pages } from '../src/pages';
import { parseMarkdown, serializeMarkdown } from '../src/markdown';

test('官网内存桥隔离七页、保存版本及历史恢复，不写浏览器存储', () => {
 const storage=vi.spyOn(Storage.prototype,'setItem');
 const store=createDemoStore('cream'), id=pages[2].id;
 const initial=store.load(id).snapshot;
 expect(store.list()).toHaveLength(7);
 const edited={...initial,revision:1,document:parseMarkdown('- [ ] 官网待办\n\n> 引用')};
 expect(store.save(edited)).toEqual({pageID:id,revision:1,ignored:false});
 edited.document=parseMarkdown('修改调用方对象');
 expect(serializeMarkdown(store.load(id).snapshot.document)).toContain('官网待办');
 expect(store.save({...initial,revision:0}).ignored).toBe(true);
 expect(store.load(pages[0].id).snapshot.document).not.toEqual(store.load(id).snapshot.document);
 expect(store.history(id)).toHaveLength(1);
 expect(store.restore(id,'0',1).revision).toBe(2);
 expect(store.load(id).snapshot.document).toEqual(initial.document);
 expect(store.settings.skin).toBe('cream');
 expect(createDemoStore().load(id).snapshot.document).toEqual(initial.document);
 expect(storage).not.toHaveBeenCalled();storage.mockRestore();
});

test('网页归档后沿用页名和颜色，恢复时保留新内容，重开试写不留归档', () => {
 const store=createDemoStore(), id=pages[2].id;
 store.configure({...store.settings, pageNames:{[id]:'周六'}});
 const original=store.load(id).snapshot;
 const turn=store.turnPage(id,0,'周末清单');
 expect(serializeMarkdown(turn.snapshot.document)).toBe('');
 expect(store.settings.pageID).toBe(id);
 expect(store.settings.pageNames[id]).toBe('周六');
 expect(store.listFiledPages()[0]).toMatchObject({title:'周末清单',snapshot:original});
 expect(() => store.turnPage(id,1,'空白页')).toThrow();
 store.save({...turn.snapshot,revision:2,document:parseMarkdown('刚记下的事')});
 expect(() => store.restoreFiledPage(id,turn.id,1,true)).toThrow();
 expect(store.restoreFiledPage(id,turn.id,2,false).document).toEqual(original.document);
 expect(store.listFiledPages()).toHaveLength(2);
 expect(serializeMarkdown(store.listFiledPages()[0].snapshot.document)).toBe('刚记下的事');
 const second=store.turnPage(id,3,'临时');
 expect(store.restoreFiledPage(id,second.id,4,true).document).toEqual(original.document);
 expect(store.listFiledPages()).toHaveLength(2);
 expect(createDemoStore().listFiledPages()).toEqual([]);
});

test('桌面预览按七页顺序同步页名、正文和未完成数，保留待办在正文中的序号', () => {
 const store=createDemoStore(), id=pages[2].id;
 store.configure({...store.settings,pageNames:{[id]:'采购'}});
 store.save({...store.load(id).snapshot,revision:1,document:parseMarkdown('# 明天\n\n- [x] 纸\n- [ ] 笔')});
 const digest=store.digests();
 expect(digest.map(page=>page.id)).toEqual(pages.map(page=>page.id));
 expect(digest[2]).toMatchObject({name:'采购',revision:1,lines:['明天'],remaining:1,
  tasks:[{index:0,text:'纸',done:true},{index:1,text:'笔',done:false}]});
 expect(digest[2].widgetTasks).toEqual([{index:1,text:'笔',done:false},{index:0,text:'纸',done:true}]);
 store.turnPage(id,1,'采购单');
 expect(store.digests()[2]).toMatchObject({lines:[],tasks:[],remaining:0});
});

test('中号小组件先选未完成的三项，保留任务原序号和正文顺序', () => {
 const store = createDemoStore(), id = pages[2].id;
 store.save({...store.load(id).snapshot,revision:1,
  document:parseMarkdown('- [x] 纸\n- [ ] 笔\n- [x] 卡片\n- [ ] 墨水\n- [ ] 颜料')});
 const page = store.digests()[2];
 expect(page.widgetTasks.map(task => task.index)).toEqual([1,3,4]);
 expect(page.tasks.map(task => task.index)).toEqual([0,1,2,3,4]);
});

const editors=vi.hoisted(()=>({all:[] as import('@tiptap/core').Editor[]}));
vi.mock('../src/editor',async original=>{
 const actual=await original<typeof import('../src/editor')>();
 return {...actual,createNoteEditor:(...args:Parameters<typeof actual.createNoteEditor>)=>{
  const editor=actual.createNoteEditor(...args);editors.all.push(editor);return editor;
 }};
});
test('官网真实界面完成加载、切页、换肤，并明确禁用原生专属操作',async()=>{
 const html=(await import('../index.html?raw')).default;
 document.body.innerHTML=html;
 Range.prototype.getClientRects=()=>Object.assign([],{item:()=>null});
 Range.prototype.getBoundingClientRect=()=>new DOMRect();
 await import('../../Website/demo');
 try {
  await vi.waitFor(()=>expect(document.querySelector('#status')?.textContent).toBe('本页暂存'));
  expect(document.querySelectorAll('.page-tab')).toHaveLength(7);
  editors.all[0].commands.setContent('<p>官网输入验收</p>');
  (document.querySelector('[data-page="page-3"]') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(document.querySelector('#current-page-name')?.textContent).toBe('工作'));
  (document.querySelector('[data-page="page-1"]') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(document.querySelector('#editor>div:not([hidden])')?.textContent).toBe('官网输入验收'));
  (document.querySelector('#skins-button') as HTMLButtonElement).click();
  (document.querySelector('[data-preview-skin="sea"]') as HTMLButtonElement).click();
  await vi.waitFor(()=>expect(document.body.dataset.skin).toBe('sea'));
  const dialog = document.querySelector<HTMLDialogElement>('#turn-dialog')!;
  dialog.showModal = () => dialog.setAttribute('open','');
  dialog.close = () => dialog.removeAttribute('open');
  document.getElementById('turn-page')!.click();
  document.querySelector<HTMLButtonElement>('#turn-form .primary')!.click();
  await vi.waitFor(()=>expect(document.getElementById('turn-toast')!.hidden).toBe(false));
  expect(document.querySelector('#editor>div:not([hidden])')?.textContent).toBe('');
  document.getElementById('turn-undo')!.click();
  await vi.waitFor(()=>expect(document.querySelector('#editor>div:not([hidden])')?.textContent).toBe('官网输入验收'));
  document.getElementById('history-button')!.click();
  await vi.waitFor(()=>expect(document.getElementById('filed-list')?.textContent).toContain('还没有归档'));
  expect((document.querySelector('#window-mode') as HTMLButtonElement).disabled).toBe(true);
  expect((document.querySelector('#backup-export') as HTMLButtonElement).disabled).toBe(true);
  expect((document.querySelector('#backup-import') as HTMLButtonElement).disabled).toBe(true);
  expect((document.querySelector('#login-toggle') as HTMLInputElement).disabled).toBe(true);
  expect((document.querySelector('[data-shortcut="search"]') as HTMLButtonElement).disabled).toBe(true);
 }finally{editors.all.forEach(editor=>editor.destroy());}
});
