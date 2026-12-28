import { Extension, markInputRule, wrappingInputRule, type Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import type { ResolvedPos } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { insertPlainParagraphAfterBlock } from './dailyEditing';
import { selectAllNoteText } from './editorInput';

function itemDepth(pos: ResolvedPos): number {
  for (let depth = pos.depth; depth > 0; depth--) {
    const name = pos.node(depth).type.name;
    if (name === 'taskItem' || name === 'listItem') return depth;
  }
  return 0;
}

export function toggleCurrentTask(editor: Editor): boolean {
  if (!editor.isEditable || editor.view.composing) return false;
  const { $head } = editor.state.selection;
  const depth = itemDepth($head);
  const task = $head.node(depth);
  if (task.type.name !== 'taskItem') return false;
  // 只改光标所在的那个复选框，选区跨越父子项时也不连带勾选。
  const tr = closeHistory(editor.state.tr);
  tr.setNodeAttribute($head.before(depth), 'checked', !task.attrs.checked);
  editor.view.dispatch(tr);
  return true;
}

const maxIndent = 8;
function level(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? Math.min(maxIndent, value) : 0;
}

// 正文和标题没有列表容器，按段落记录缩进，避免在文本中混入空格。
function indentText(editor: Editor, outdent: boolean): void {
  const { selection, tr } = editor.state;
  const { $from, $to } = selection;
  if (!$from.sameParent($to) && $from.node(-1) !== $to.node(-1)) return;
  const parent = $from.node(-1);
  const start = $from.index(-1);
  const end = $to.indexAfter(-1);
  const current = level($from.parent.attrs.indent);
  if (!outdent && (!start || current > level(parent.child(start-1).attrs.indent))) return;
  if (outdent && !current) return;
  closeHistory(tr);
  let position = $from.before();
  for (let i = start; i < parent.childCount; i++) {
    const node = parent.child(i);
    if (!['paragraph', 'heading'].includes(node.type.name)) break;
    const indent = level(node.attrs.indent);
    // 整组升降时带上末尾的下级正文。
    if (i >= end && indent <= current) break;
    if (outdent ? !indent : indent >= maxIndent) return;
    tr.setNodeAttribute(position, 'indent', indent + (outdent ? -1 : 1));
    position += node.nodeSize;
  }
  if (tr.docChanged) editor.view.dispatch(tr.scrollIntoView());
}

function changeIndent(editor: Editor, outdent: boolean): boolean {
  if (!editor.isEditable || editor.view.composing) return false;
  const { selection } = editor.state;
  if (!(selection instanceof TextSelection)) return true;
  const { $from, $to } = selection;
  if ($from.parent.type.spec.code) return !$from.sameParent($to);
  const depth = itemDepth($from);
  if (!depth) {
    indentText(editor, outdent);
    return true;
  }
  // 只处理最近一层列表。首项无父项、顶层无法退级时也消费按键，
  // 防止默认行为把焦点送到工具栏，或把顶层待办拆成无复选框的正文。
  if ($to.depth < depth || $to.node(depth-1) !== $from.node(depth-1)) return true;
  const item = $from.node(depth).type;
  if (outdent && $from.node(depth-2).type !== item) return true;
  if (!outdent && $from.index(depth-1) === 0) return true;
  const chain = editor.chain().command(({ tr }) => { closeHistory(tr); return true; });
  if (outdent) chain.liftListItem(item).run();
  else chain.sinkListItem(item).run();
  return true;
}

export const WritingKeys = Extension.create({
  name: 'noteKeys', priority: 1000,
  addGlobalAttributes() {
    return [{ types: ['paragraph', 'heading'], attributes: {
      indent: {
        default: 0,
        parseHTML: element => level(Number(element.dataset.indent)),
        renderHTML: attrs => {
          const indent = level(attrs.indent);
          return indent ? { 'data-indent': indent, style: `margin-inline-start: ${indent * 1.5}em` } : {};
        },
      },
    } }];
  },
  addInputRules() {
    const { nodes, marks } = this.editor.schema;
    return [
      wrappingInputRule({ find: /^"\s$/, type: nodes.blockquote }),
      wrappingInputRule({ find: /^([ai])\.\s$/, type: nodes.orderedList,
        getAttributes: match => ({ type: match[1] }),
        joinPredicate: (match, node) => node.attrs.type === match[1] }),
      markInputRule({ find: /(?:^|\s)(~([^~\s](?:[^~]*[^~\s])?)~)$/, type: marks.strike }),
    ];
  },
  addKeyboardShortcuts() {
    const editor = this.editor;
    return {
      'Mod-a': () => selectAllNoteText(editor, editor.view.dom),
      'Mod-Enter': () => toggleCurrentTask(editor) || insertPlainParagraphAfterBlock(editor),
      'Mod-Shift-Enter': () => toggleCurrentTask(editor),
      'Tab': () => changeIndent(editor, false),
      'Shift-Tab': () => changeIndent(editor, true),
      'Shift-Enter': () => {
        if (editor.view.composing || !editor.isEditable) return false;
        // 代码块只能存纯文本，通用换行命令会先尝试退出代码块。
        return editor.state.selection.$from.parent.type.spec.code
          ? editor.commands.newlineInCode() : editor.commands.setHardBreak();
      },
      'Mod-Alt-4': () => editor.commands.toggleTaskList(),
      'Mod-Alt-5': () => editor.commands.toggleBulletList(),
      'Mod-Alt-6': () => editor.commands.toggleOrderedList(),
      'Mod-Alt-8': () => editor.commands.toggleCodeBlock(),
    };
  },
});
