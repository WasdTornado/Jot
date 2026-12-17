// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { createNoteEditor } from '../src/editor';
import { searchDocument } from '../src/search';
test('跨行内格式查找中文，定位到实际编辑器位置且保留大小写搜索', () => {
  const editor = createNoteEditor(document.createElement('div'), () => {});
  editor.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'text', text: '会议' }, { type: 'text', text: '记录', marks: [{ type: 'bold' }] }, { type: 'text', text: ' API api' },
  ] }] });
  const matches = searchDocument(editor.getJSON(), '会议记录');
  expect(matches).toHaveLength(1);
  editor.commands.setTextSelection(matches[0]);
  expect(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to)).toBe('会议记录');
  expect(searchDocument(editor.getJSON(), 'api')).toHaveLength(2); editor.destroy();
});

test('查找支持方向键选择下一条并 Enter 打开，内容含特殊字符仍按文本显示', async () => {
  const { setupSearch } = await import('../src/search');
  const { vi } = await import('vitest');
  document.body.innerHTML = '<section id="search-panel" hidden><input id="search-input"><select id="search-scope"><option value="all">全部</option></select><p id="search-status"></p><div id="search-results"></div><button id="search-close"></button></section>';
  const jump = vi.fn(async () => {});
  const documentJSON = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
  const search = setupSearch(async () => [{ id:'a',name:'日常',document:documentJSON('会议 <script>') },{id:'b',name:'工作',document:documentJSON('会议纪要')}],jump,()=>{});
  const input = document.querySelector<HTMLInputElement>('#search-input')!; input.value='会议'; search.open();
  await vi.waitFor(() => expect(document.querySelectorAll('#search-results button')).toHaveLength(2));
  input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
  input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  await vi.waitFor(() => expect(jump).toHaveBeenCalledWith('b',expect.objectContaining({text:'会议'})));
  expect(document.querySelector('#search-results script')).toBeNull();
});

test('改词立即回车只打开新查询，关闭搜索后不再跳转', async () => {
  const { setupSearch } = await import('../src/search');
  const { vi } = await import('vitest');
  document.body.innerHTML = '<section id="search-panel" hidden><input id="search-input"><select id="search-scope"></select><p id="search-status"></p><div id="search-results"></div><button id="search-close"></button></section>';
  const input = document.querySelector<HTMLInputElement>('#search-input')!;
  const jump = vi.fn(async () => {});
  const search = setupSearch(async () => [{ id:'a',name:'日常',document:{type:'doc',content:[
    {type:'paragraph',content:[{type:'text',text:'会议纪要'}]}]} }], jump, () => {});
  const enter = () => input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  input.value = '会议'; search.open();
  await vi.waitFor(() => expect(document.querySelector('#search-results mark')?.textContent).toBe('会议'));
  input.value = '纪要'; input.dispatchEvent(new Event('input')); enter();
  await vi.waitFor(() => expect(jump).toHaveBeenCalledTimes(1));
  expect(jump).toHaveBeenCalledWith('a',expect.objectContaining({text:'纪要'}));
  search.open(); enter(); search.close();
  await Promise.resolve(); await Promise.resolve();
  expect(jump).toHaveBeenCalledTimes(1);
});

test('搜索支持在已归档中匹配正文与标题，点击结果直接打开对应归档', async () => {
  const { setupSearch } = await import('../src/search');
  const { vi } = await import('vitest');
  document.body.innerHTML = '<section id="search-panel" hidden><input id="search-input"><div role="group"><button data-search-scope="all" aria-pressed="true"></button><button data-search-scope="current" aria-pressed="false"></button><button data-search-scope="filed" aria-pressed="false"></button></div><select id="search-scope"><option value="all"></option><option value="current"></option><option value="filed"></option></select><p id="search-status"></p><div id="search-results"></div><button id="search-close"></button></section>';
  const openFiled = vi.fn();
  const filedEntry = {
    id: 'f-1', title: '九月复盘', date: '2026-10-01T00:00:00Z', pageName: '工作',
    snapshot: { pageID: 'page-3', document: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '复盘里的关键决定' }] }] } }
  };
  const search = setupSearch(async () => [], async () => {}, () => {}, () => {}, async () => [filedEntry], openFiled);
  search.open();
  document.querySelector<HTMLButtonElement>('[data-search-scope="filed"]')!.click();
  const input = document.querySelector<HTMLInputElement>('#search-input')!;
  input.value = ' 关键决定 '; input.dispatchEvent(new Event('input'));
  await vi.waitFor(() => expect(document.querySelector('#search-results mark')?.textContent).toBe('关键决定'));
  document.querySelector<HTMLButtonElement>('#search-results button')!.click();
  expect(openFiled).toHaveBeenCalledWith(filedEntry,[filedEntry]);
  expect(document.querySelector<HTMLElement>('#search-panel')!.hidden).toBe(true);
});
