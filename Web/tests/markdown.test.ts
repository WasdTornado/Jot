// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { parseMarkdown, serializeMarkdown } from '../src/markdown';

test('中文嵌套任务与 Markdown 特殊字符往返保留语义', () => {
  const source = '# 今日\n\n- [x] 整理会议记录\n  - [ ] 跟进接口😀\n\n**加粗** 和 *斜体*、~~删除~~、`代码`\n\n> 引用\n\n1. 顺序\n\n```js\n[] 不转换\n```\n\n字面 \\*星号\\* 与 \\`反引号\\` 和 \\\\ 路径';
  const doc = parseMarkdown(source);
  const exported = serializeMarkdown(doc);
  expect(exported).toContain('- [x] 整理会议记录');
  expect(exported).toContain('- [ ] 跟进接口😀');
  expect(parseMarkdown(exported)).toEqual(doc);
});

test.each(['# 普通正文', '- 普通正文', '+ 普通正文', '1. 普通正文', '1) 普通正文', '---', '- - -', '==='])('普通段落 %s 导出后不变成 Markdown 块', text => {
  const document = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
  expect(parseMarkdown(serializeMarkdown(document))).toEqual(document);
});

test.each([['taskList', 'taskItem', '- [ ] ', '  '], ['bulletList', 'listItem', '- ', '  '], ['orderedList', 'listItem', '1. ', '   ']])('导出 %s 内的换行仍在同一项下，下一行的列表符号是原文', (type, item, prefix, spaces) => {
  const doc = { type: 'doc', content: [{ type, content: [{ type: item, content: [{ type: 'paragraph', content: [
    { type: 'text', text: '第一行' }, { type: 'hardBreak' }, { type: 'text', text: '- 补充' },
  ] }] }] }] };
  const source = serializeMarkdown(doc);
  expect(source).toBe(prefix + '第一行  \n' + spaces + '\\- 补充');
});

test('嵌套待办各自续行，既不重复缩进也不改变下一条的层级', () => {
  const item = (a: string, b: string) => ({ type: 'paragraph', content: [
    { type: 'text', text: a }, { type: 'hardBreak' }, { type: 'text', text: b }
  ] });
  const doc = { type: 'doc', content: [{ type: 'taskList', content: [
    { type: 'taskItem', content: [item('父项','备注'), { type: 'taskList', content: [
      { type: 'taskItem', attrs: {checked:true}, content: [item('子项','补充')] }
    ] }] }, { type: 'taskItem', content: [item('同级','继续')] }
  ] }] };
  expect(serializeMarkdown(doc)).toBe('- [ ] 父项  \n  备注\n  - [x] 子项  \n    补充\n- [ ] 同级  \n  继续');
});
