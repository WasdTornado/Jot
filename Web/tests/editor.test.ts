// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import type { Editor, JSONContent } from '@tiptap/core';
import { createNoteEditor, insertTask, toggleCurrentTask } from '../src/editor';

let editor: Editor;
afterEach(() => editor?.destroy());

function setup(): Editor {
  const host = document.createElement('div'); document.body.replaceChildren(host);
  editor = createNoteEditor(host, () => {}); return editor;
}
function json(): JSONContent { return editor.getJSON() as JSONContent; }
function key(name: string, modifiers: KeyboardEventInit = {}): boolean {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...modifiers });
  editor.view.dom.dispatchEvent(event);
  return event.defaultPrevented;
}
function type(text: string): void {
  for (const ch of text) {
    const { from, to } = editor.state.selection;
    let handled = false;
    editor.view.someProp('handleTextInput', handler => { handled = handler(editor.view, from, to, ch, () => editor.state.tr.insertText(ch)) || handled; return handled; });
    if (!handled) editor.view.dispatch(editor.state.tr.insertText(ch));
  }
}

test.each(['[] ', '[ ] ', '- [ ] '])('输入 %s 直接创建任务，允许撤销', prefix => {
  setup(); type(prefix);
  expect(json().content?.[0].type).toBe('taskList');
  expect(editor.commands.undo()).toBe(true);
  if (prefix.startsWith('-')) {
    // 撤销任务转换后恢复此前已形成的普通列表。
    expect(json().content?.[0].type).toBe('bulletList');
    expect(editor.getText().trim()).toBe('[ ]');
  } else expect(editor.getText()).toBe(prefix);
});
test('待办续写、退出空项与完成状态可撤销', () => {
  setup(); type('[] 今天整理会议记录');
  expect(toggleCurrentTask(editor)).toBe(true);
  expect(json().content?.[0].content?.[0].attrs?.checked).toBe(true);
  editor.commands.undo();
  expect(json().content?.[0].content?.[0].attrs?.checked).toBe(false);
  key('Enter');
  expect(json().content?.[0].content).toHaveLength(2);
  key('Enter');
  expect(json().content?.at(-1)?.type).toBe('paragraph');
});
test('子待办缩进反缩进与当前条目内换行', () => {
  setup(); type('[] 父任务'); key('Enter'); type('子任务');
  expect(editor.commands.sinkListItem('taskItem')).toBe(true);
  expect(json().content?.[0].content?.[0].content?.[1].type).toBe('taskList');
  expect(editor.commands.liftListItem('taskItem')).toBe(true);
  editor.commands.setHardBreak();
  expect(json().content?.[0].content?.[1].content?.[0].content?.at(-1)?.type).toBe('hardBreak');
});
test('Tab 和 Shift-Tab 通过快捷键调整待办层级', () => {
  setup(); type('[] 父任务'); key('Enter'); type('子任务');
  key('Tab');
  expect(json().content?.[0].content?.[0].content?.[1].type).toBe('taskList');
  key('Tab', { shiftKey: true });
  expect(json().content?.[0].content).toHaveLength(2);
  expect(json().content?.[0].content?.[1].content?.[0].content?.[0].text).toBe('子任务');
});
test.each([['ul','bulletList'], ['ol','orderedList']])('Tab 和 Shift-Tab 也适用于 %s 列表', (tag, list) => {
  setup();
  editor.commands.setContent(`<${tag}><li><p>父项目</p></li><li><p>子项目</p></li></${tag}>`);
  editor.commands.setTextSelection(editor.state.doc.content.size - 3);
  key('Tab');
  expect(json().content?.[0].content?.[0].content?.[1].type).toBe(list);
  key('Tab', { shiftKey: true });
  expect(json().content?.[0].content).toHaveLength(2);
});
test('Shift-Enter 在当前待办内插入软换行，保留同一个任务项', () => {
  setup(); type('[] 第一行');
  key('Enter', { shiftKey: true }); type('第二行');
  const list = json().content?.[0];
  expect(list?.type).toBe('taskList');
  expect(list?.content).toHaveLength(1);
  const paragraph = list?.content?.[0].content?.[0];
  expect(paragraph?.content?.map(node => node.type)).toEqual(['text', 'hardBreak', 'text']);
  expect(paragraph?.content?.[0].text).toBe('第一行');
  expect(paragraph?.content?.[2].text).toBe('第二行');
});
test('Shift-Enter 在普通段落内也只插入软换行', () => {
  setup(); type('第一行'); key('Enter', { shiftKey: true }); type('第二行');
  expect(json().content).toHaveLength(1);
  expect(json().content?.[0].content?.map(node => node.type)).toEqual(['text', 'hardBreak', 'text']);
});
test('代码块及输入法组合期间不转换待办', async () => {
  setup(); editor.commands.setCodeBlock(); type('[] ');
  expect(json().content?.[0].type).toBe('codeBlock');
  editor.commands.clearContent();
  editor.view.dom.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
  type('[] ');
  expect(json().content?.[0].type).toBe('paragraph');
  editor.view.dom.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 30));
});
test('任务行提供布局样式与中文可访问名称', () => {
  setup(); type('[] 写测试');
  const checkbox = editor.view.dom.querySelector('li[data-type="taskItem"] input[type="checkbox"]');
  expect(checkbox).not.toBeNull();
  expect(checkbox?.getAttribute('aria-label')).toContain('待办');
});

test('插入待办保留子层级，新增同级空项且可撤销', () => {
  setup(); type('[] 父项'); key('Enter'); type('子项');
  editor.commands.sinkListItem('taskItem');
  const original = editor.getJSON();
  expect(insertTask(editor)).toBe(true);
  type('第二个子项');
  const children = json().content![0].content![0].content![1].content!;
  expect(children).toHaveLength(2);
  expect(children[0].content![0].content![0].text).toBe('子项');
  expect(children[1].content![0].content![0].text).toBe('第二个子项');
  expect(json().content).toHaveLength(1);
  editor.commands.undo();
  expect(editor.getJSON()).toEqual(original);
});

test('普通段落插入待办保留文字，空待办插入不会退出列表', () => {
  setup(); type('已有正文'); insertTask(editor);
  expect(json().content![0].type).toBe('taskList');
  expect(json().content![0].content![0].content![0].content![0].text).toBe('已有正文');
  insertTask(editor); insertTask(editor);
  expect(json().content![0].content).toHaveLength(3);
  expect(editor.isActive('taskItem')).toBe(true);
  expect(editor.state.selection.$from.parent.textContent).toBe('');
});

test('行内代码末尾连续两个空格退出样式，保留分隔空格和普通续写', () => {
  setup(); editor.commands.setContent('<p><code>hello</code></p>'); editor.commands.setTextSelection(6);
  type('  正文');
  expect(json().content?.[0].content).toEqual([
    { type: 'text', marks: [{ type: 'code' }], text: 'hello' },
    { type: 'text', text: '  正文' },
  ]);
});

test('行内代码内部和末尾单空格保持原格式', () => {
  setup(); editor.commands.setContent('<p><code>hello world</code></p>'); editor.commands.setTextSelection(6);
  type('  '); expect(json().content?.[0].content?.[0].text).toBe('hello   world');
  expect(json().content?.[0].content?.[0].marks?.[0].type).toBe('code');
  editor.commands.setTextSelection(14); type(' '); expect(editor.isActive('code')).toBe(true);
});
test('行内代码双空格退出可撤销，普通段落和代码块不受影响', () => {
  setup(); editor.commands.setContent('<p><code>hello</code></p>');editor.commands.setTextSelection(6);
  type(' ');const before=editor.getJSON();type(' 普通');editor.commands.undo();expect(editor.getJSON()).toEqual(before);
  editor.commands.setContent('<pre><code>hello</code></pre>');editor.commands.setTextSelection(6);type('  more');
  expect(json().content?.[0].type).toBe('codeBlock');expect(editor.getText()).toBe('hello  more');
  editor.commands.setContent('<p>hello</p>');editor.commands.setTextSelection(6);type('  more');expect(editor.getText()).toBe('hello  more');
});
test('输入法组词期间不通过空格退出行内代码', () => {
  setup();editor.commands.setContent('<p><code>hello </code></p>');editor.commands.setTextSelection(7);
  editor.view.dom.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));type(' ');
  expect(editor.isActive('code')).toBe(true);
});

test.each(['[] ', '- ', '1. '])('列表边界 %s 不让焦点跳走，也不移除顶层标记', prefix => {
  setup(); type(prefix + '只有一项');
  const before = json();
  expect(key('Tab')).toBe(true);
  expect(key('Tab', { shiftKey: true })).toBe(true);
  expect(json()).toEqual(before);
});

test('嵌套待办的换行、勾选、退级和撤销独立生效', () => {
  setup(); type('[] 父'); key('Enter'); type('子'); key('Tab');
  key('Enter', { shiftKey: true }); type('补充');
  const before = json();
  key('Enter', { ctrlKey: true });
  const parent = json().content![0].content![0];
  expect(parent.attrs?.checked).toBe(false);
  expect(parent.content![1].content![0].attrs?.checked).toBe(true);
  expect(json().content).toHaveLength(1);
  editor.commands.undo(); expect(json()).toEqual(before);
  key('Tab', { shiftKey: true });
  expect(json().content![0].content![1].content![0].content?.map(n=>n.type)).toEqual(['text','hardBreak','text']);
  editor.commands.undo(); expect(json()).toEqual(before);
});

test('选中连续两项时一起缩进并退回，选区和勾选状态不变', () => {
  setup(); type('[] 一'); key('Enter'); type('二'); key('Enter'); type('三'); toggleCurrentTask(editor);
  const before = json();
  const end=editor.state.selection.to;
  editor.commands.setTextSelection({from:end-6,to:end});
  key('Tab');
  expect(json().content![0].content![0].content![1].content).toHaveLength(2);
  key('Tab', {shiftKey:true});
  expect(json()).toEqual(before);
  expect(editor.state.selection.to).toBe(end);
});

test('混合列表优先处理内层普通列表，不改外层待办', () => {
  setup();
  editor.commands.setContent('<ul data-type="taskList"><li data-type="taskItem"><p>父</p><ul><li><p>一</p></li><li><p>二</p></li></ul></li></ul>');
  editor.commands.focus('end'); editor.commands.setTextSelection(editor.state.doc.content.size-5);
  const before=json();
  key('Tab'); expect(editor.view.dom.querySelector('li[data-type=taskItem] ul li ul li')?.textContent).toBe('二');
  key('Tab',{shiftKey:true}); expect(json()).toEqual(before);
});

test('普通段落在前一块下缩进，Shift Tab 还原，保留原文和样式', () => {
  setup(); type('父'); key('Enter'); type('子');
  const before=json();
  expect(key('Tab')).toBe(true);
  expect(editor.state.selection.$from.parent.attrs.indent).toBe(1);
  expect(editor.state.selection.$from.parent.textContent).toBe('子');
  key('Tab',{shiftKey:true}); expect(json()).toEqual(before);
});

test('代码块内 Tab 缩进、Shift Tab 退回、Shift Enter 继续代码', () => {
  setup(); editor.commands.setCodeBlock();
  key('Tab'); type('a'); expect(editor.getText()).toBe('  a');
  key('Tab',{shiftKey:true}); expect(editor.getText()).toBe('a');
  key('Enter',{shiftKey:true}); type('b');
  expect(editor.getText()).toBe('a\nb');
  expect(json().content?.map(n=>n.type)).toEqual(['codeBlock']);
});

test.each([['4','taskList'],['5','bulletList'],['6','orderedList'],['8','codeBlock']])('格式组合键 %s 保留原文', (digit, typeName) => {
  setup(); type('待处理');
  key(digit, {ctrlKey:true,altKey:true,code:'Digit'+digit});
  expect(json().content![0].type).toBe(typeName);
  expect(editor.state.doc.textContent).toBe('待处理');
});

test.each([['a. ', 'orderedList'],['i. ', 'orderedList'],['" ', 'blockquote'],['> ', 'blockquote'],['### ', 'heading']])('行首 %s 转换为对应块', (prefix, block) => {
  setup(); type(prefix+'内容'); expect(json().content![0].type).toBe(block);
  expect(editor.state.doc.textContent).toBe('内容');
});
test.each(['~删除~','~~删除~~'])('%s 切换删除线，不保留定界符', source => {
  setup(); type(source);
  expect(json().content![0].content?.[0]).toEqual({type:'text',text:'删除',marks:[{type:'strike'}]});
});
test('组合输入和只读期间编辑快捷键不改动正文', () => {
  setup(); type('[] 父'); key('Enter'); type('子');
  const before = json();
  function keys() {
    key('Tab'); key('Tab',{shiftKey:true}); key('Enter',{shiftKey:true}); key('Enter',{ctrlKey:true});
    expect(json()).toEqual(before);
  }
  editor.setEditable(false); keys();
  editor.setEditable(true); editor.view.dom.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true})); keys();
});

test('无缩进属性的旧文档可编辑，正文续写保留缩进，父段落退级带动子段落，重新载入能恢复', () => {
  setup();
  editor.commands.setContent({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'原文'}]}]});
  key('Tab'); expect(editor.state.selection.$from.parent.attrs.indent).toBe(0);
  editor.commands.setTextSelection(3);
  key('Enter'); type('子'); key('Tab');
  key('Enter'); type('孙'); expect(editor.state.selection.$from.parent.attrs.indent).toBe(1);
  key('Tab'); key('Tab');
  const doc = json();
  editor.commands.clearContent(); editor.commands.setContent(doc);
  expect(json().content!.map(n => n.attrs?.indent)).toEqual([0,1,2]);
  editor.commands.setTextSelection(6);
  key('Tab',{shiftKey:true});
  expect(json().content!.map(n => n.attrs?.indent)).toEqual([0,0,1]);
  editor.commands.undo(); expect(json()).toEqual(doc);
});

test('已勾选待办内 Shift Enter 保留状态，再按 Enter 只新建未勾选的同级项', () => {
  setup(); type('[] 一'); key('Enter', {ctrlKey:true});
  key('Enter', {shiftKey:true}); type('补充'); key('Enter'); type('二');
  const tasks=json().content![0].content!;
  expect(tasks.map(task=>task.attrs?.checked)).toEqual([true,false]);
  expect(tasks[0].content![0].content?.map(node=>node.type)).toEqual(['text','hardBreak','text']);
});

test.each([{isComposing:true},{keyCode:229}])('输入法候选键 %j 不触发便签快捷键', modifiers => {
  setup(); type('[] 父'); key('Enter'); type('子');
  const before=json();
  key('Tab',modifiers); key('Enter',{...modifiers,shiftKey:true}); key('Enter',{...modifiers,ctrlKey:true});
  expect(json()).toEqual(before);
});

test.each([['0','paragraph'], ['1','heading'], ['2','heading'], ['3','heading'], ['8','codeBlock']])('格式键 %s 能把当前待办切换为指定块，保留相邻项和撤销', (digit, block) => {
  setup(); type('[] 前'); key('Enter'); type('当前'); key('Enter'); type('后');
  const before = json();
  editor.commands.setTextSelection(9);
  key(digit, {ctrlKey:true,altKey:true,code:'Digit'+digit});
  expect(json().content!.map(n => n.type)).toEqual(['taskList',block,'taskList']);
  expect(editor.state.doc.textContent).toBe('前当前后');
  if (block==='heading') expect(json().content![1].attrs?.level).toBe(Number(digit));
  editor.commands.undo(); expect(json()).toEqual(before);
});

test('正文跨段选择缩进不误改选区末尾之后的段落', () => {
  setup(); editor.commands.setContent('<p>父</p><p>甲</p><p>乙</p><p>丙</p>');
  editor.commands.setTextSelection({from:4,to:8}); key('Tab');
  expect(json().content!.map(n => n.attrs?.indent)).toEqual([0,1,1,0]);
  key('Tab',{shiftKey:true});
  expect(json().content!.map(n => n.attrs?.indent)).toEqual([0,0,0,0]);
});

test.each(['菜单','快捷键','旧快捷键','输入规则'])('%s 将单个有序项改为待办，保留前后编号和文字', method => {
  setup();
  editor.commands.setContent('<ol start="5" type="a"><li><p>甲</p></li><li><p><strong>乙</strong></p></li><li><p>丙</p></li></ol>');
  editor.commands.setTextSelection(8);
  if (method === '菜单') insertTask(editor);
  else if (method === '输入规则') type('[x] ');
  else if (method === '旧快捷键') key('9', {ctrlKey:true,shiftKey:true});
  else key('4', {ctrlKey:true,altKey:true});
  const blocks = json().content!;
  expect(blocks.map(b=>b.type)).toEqual(['orderedList','taskList','orderedList']);
  expect(blocks[0].attrs).toMatchObject({start:5,type:'a'});
  expect(blocks[2].attrs).toMatchObject({start:7,type:'a'});
  expect(blocks[1].content![0].attrs?.checked).toBe(method==='输入规则');
  expect(editor.state.doc.textContent).toBe('甲乙丙');
  expect(editor.state.selection.$from.parent.textContent).toBe('乙');
  expect(editor.state.doc.child(1).firstChild!.firstChild!.firstChild!.marks[0].type.name).toBe('bold');
});

test('切换父项保留子列表类型及勾选状态，切回时合并相邻的无序列表', () => {
  setup();
  editor.commands.setContent('<ul><li><p>甲</p></li><li><p>乙</p><ol><li><p>编号</p></li></ol><ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>已办</p></li></ul></li><li><p>丙</p></li></ul>');
  editor.commands.setTextSelection(9);
  const before=json();
  key('4', {ctrlKey:true,altKey:true});
  const item=json().content![1]?.content![0];
  expect(item?.content).toEqual(before.content![0].content![1].content);
  expect(editor.state.selection.$from.parentOffset).toBe(1);
  key('5', {ctrlKey:true,altKey:true});
  expect(json()).toEqual(before);
});

test('反向选择两个同级列表项时只转换选区，保留选择方向和光标偏移', () => {
  setup();
  editor.commands.setContent('<ul><li><p>甲</p></li><li><p>乙</p></li><li><p>丙</p></li><li><p>丁</p></li></ul>');
  editor.commands.setTextSelection({from:14,to:8});
  const before=editor.state.selection;
  key('4', {ctrlKey:true,altKey:true});
  expect(json().content!.map(n=>n.type)).toEqual(['bulletList','taskList','bulletList']);
  expect(editor.state.doc.child(1).textContent).toBe('乙丙');
  expect(editor.state.selection.anchor).toBe(before.anchor+2);
  expect(editor.state.selection.head).toBe(before.head+2);
});

test('待办内的普通子项通过菜单转换时不追加父级同级待办，格式高亮只看当前层', async () => {
  const { formatActive } = await import('../src/formatting');
  setup();
  editor.commands.setContent('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>父</p><ul><li><p>子</p></li><li><p>邻</p></li></ul></li></ul>');
  editor.commands.setTextSelection(8);
  expect(formatActive(editor, 'bulletList')).toBe(true);
  expect(insertTask(editor)).toBe(true);
  const list=editor.state.doc.firstChild!;
  expect(list.childCount).toBe(1);
  expect(list.firstChild!.attrs.checked).toBe(true);
  expect(list.firstChild!.child(1).type.name).toBe('taskList');
  expect(list.firstChild!.child(2).type.name).toBe('bulletList');
  expect(formatActive(editor, 'bulletList')).toBe(false);
});

test.each([0,1,2])('只修改列表第 %i 项，转换回原类型后能继续缩进、撤销和重做', index => {
  setup();
  editor.commands.setContent('<ul><li><p>甲</p></li><li><p>乙</p></li><li><p>丙</p></li></ul>');
  editor.commands.setTextSelection(3+index*5);
  const initial=json();
  key('4',{ctrlKey:true,altKey:true});
  const converted=json();
  expect(editor.view.dom.querySelectorAll('input[type=checkbox]')).toHaveLength(1);
  expect(editor.state.selection.$from.parent.textContent).toBe('甲乙丙'[index]);
  key('5',{ctrlKey:true,altKey:true});
  expect(json()).toEqual(initial);
  editor.commands.undo(); expect(json()).toEqual(converted);
  editor.commands.redo(); expect(json()).toEqual(initial);
  key('Tab');
  if (index>0) expect(editor.state.selection.$from.depth).toBe(5);
  else expect(json()).toEqual(initial);
});
