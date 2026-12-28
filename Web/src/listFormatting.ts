import { commands, Extension, getNodeType, type RawCommands } from '@tiptap/core';
import type { Node, ResolvedPos } from '@tiptap/pm/model';
import { TextSelection, type Transaction } from '@tiptap/pm/state';
import { canJoin } from '@tiptap/pm/transform';
import { closeHistory } from '@tiptap/pm/history';

function isList(node: Node): boolean {
  return ['bulletList', 'orderedList', 'taskList'].includes(node.type.name);
}

// 混合列表要看光标所在的最近一层，外层的待办不能代替内层普通列表。
export function currentList(pos: ResolvedPos) {
  return pos.blockRange(pos, isList);
}

function joinAdjacent(tr: Transaction, pos: number): void {
  const { nodeBefore, nodeAfter } = tr.doc.resolve(pos);
  if (nodeBefore && nodeAfter && nodeBefore.sameMarkup(nodeAfter) && canJoin(tr.doc, pos)) {
    tr.join(pos);
  }
}

const toggleList: RawCommands['toggleList'] = (listName, itemName, keepMarks, attrs) => props => {
  const { tr, dispatch } = props;
  const { $from, $to } = tr.selection;
  const range = $from.blockRange($to, isList);
  const listType = getNodeType(listName, tr.doc.type.schema);
  if (!range || range.parent.type === listType || !(tr.selection instanceof TextSelection)) {
    return commands.toggleList(listName, itemName, keepMarks, attrs)(props);
  }

  // 只替换选中条目的外壳，段落、行内样式和所有下级列表按原样保留。
  const { parent, startIndex, endIndex, start, end, depth } = range;
  const itemType = getNodeType(itemName, tr.doc.type.schema);
  const items = Array.from({ length: endIndex - startIndex }, (_, index) => {
    const item = parent.child(startIndex + index);
    return itemType.createChecked(null, item.content, item.marks);
  });
  const converted = listType.createChecked(attrs, items);
  if (!dispatch) return true;
  closeHistory(tr);

  // 先切后边界再切前边界，前面的坐标不会失效。后半段保留原来的编号。
  if (endIndex < parent.childCount) {
    const tail = parent.type.name === 'orderedList'
      ? [{ type: parent.type, attrs: { ...parent.attrs, start: parent.attrs.start + endIndex } }]
      : undefined;
    tr.split(end, 1, tail);
  }
  if (startIndex > 0) tr.split(start);
  const { anchor, head, $from: cursor } = tr.selection;
  const pos = cursor.before(depth);
  tr.replaceWith(pos, cursor.after(depth), converted);
  // 新旧条目的正文位置一致，保留反向选择和行内光标。
  tr.setSelection(TextSelection.create(tr.doc, anchor, head));
  joinAdjacent(tr, pos + converted.nodeSize);
  joinAdjacent(tr, pos);
  return true;
};

// 在默认命令注册后接管列表类型切换，让菜单、快捷键、输入规则共用同一选区语义。
export const ListFormatting = Extension.create({
  name: 'listFormatting',
  priority: 90,
  addCommands: () => ({ toggleList }),
});
