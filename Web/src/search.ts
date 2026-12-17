import { getSchema, type JSONContent } from '@tiptap/core';
import { Node } from '@tiptap/pm/model';
import { noteExtensions } from './editor';
const schema = getSchema(noteExtensions());
export interface SearchMatch { from: number; to: number; text: string; snippet: string }
export function searchDocument(content: JSONContent, query: string): SearchMatch[] {
  if (!query.trim()) return [];
  const expression = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
  const doc = Node.fromJSON(schema, content); const matches: SearchMatch[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock || matches.length >= 100) return;
    const text = node.textBetween(0, node.content.size, '\n', '\n');
    for (const match of text.matchAll(expression)) {
      if (matches.length >= 100) break;
      const from = pos + 1 + match.index;
      matches.push({ from, to: from + match[0].length, text: match[0], snippet:
        Array.from(text.slice(0, match.index)).slice(-16).join('') + match[0] + Array.from(text.slice(match.index + match[0].length)).slice(0, 24).join('') });
    }
    return false;
  });
  return matches;
}
export interface SearchPage { id: string; name: string; document?: JSONContent; error?: string }
export interface FiledSearchItem { id: string; title: string; date: string; pageName: string; snapshot: { pageID: string; document: JSONContent } }
function snippetAround(text: string, query: string): { text: string; snippet: string } | undefined {
  const needle = query.trim();
  if (!needle) return undefined;
  const index = text.toLocaleLowerCase().indexOf(needle.toLocaleLowerCase());
  if (index < 0) return undefined;
  const matched = text.slice(index, index + needle.length);
  return {
    text: matched,
    snippet: Array.from(text.slice(0, index)).slice(-16).join('') + matched + Array.from(text.slice(index + matched.length)).slice(0, 24).join(''),
  };
}
export function setupSearch<T extends FiledSearchItem = FiledSearchItem>(
  load: (all: boolean) => Promise<SearchPage[]>,
  jump: (pageID: string, match: SearchMatch) => Promise<void>,
  onError: (error: unknown) => void,
  onClose: (jumped: boolean) => void = () => {},
  loadFiled: () => Promise<T[]> = async () => [],
  openFiled: (entry: T) => void = () => {}
) {
  const panel = document.querySelector<HTMLElement>('#search-panel')!;
  const input = document.querySelector<HTMLInputElement>('#search-input')!;
  const scope = document.querySelector<HTMLSelectElement>('#search-scope')!;
  const results = document.querySelector<HTMLElement>('#search-results')!;
  const status = document.querySelector<HTMLElement>('#search-status')!;
  let generation = 0, selected = 0, jumping = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let loading = false, enterPending = false;
  const close = (jumped = false): void => {
    generation++; clearTimeout(timer); timer = undefined; enterPending = false; loading = false;
    const wasOpen = !panel.hidden; panel.hidden = true;
    if (wasOpen) onClose(jumped);
  };
  const select = (index: number): void => {
    const rows = [...results.querySelectorAll<HTMLButtonElement>('button')];
    selected = Math.max(0, Math.min(index, rows.length - 1));
    rows.forEach((row, i) => { row.classList.toggle('selected', i === selected); row.setAttribute('aria-pressed', String(i === selected)); });
    rows[selected]?.scrollIntoView?.({ block:'nearest' });
  };
  const openSelected = (): void => results.querySelectorAll<HTMLButtonElement>('button')[selected]?.click();
  const appendRow = (index: number, label: string, snippetText: string, matchedText: string, onClick: () => void): void => {
    const button = document.createElement('button'); button.type = 'button';
    const name = document.createElement('small'); name.textContent = label;
    const snippet = document.createElement('p');
    // 原文以文本节点加入，搜索内容不能作为 HTML 执行。
    const offset = snippetText.toLocaleLowerCase().indexOf(matchedText.toLocaleLowerCase());
    if (offset >= 0) {
      snippet.append(document.createTextNode(snippetText.slice(0, offset)));
      const mark = document.createElement('mark'); mark.textContent = snippetText.slice(offset, offset + matchedText.length);
      snippet.append(mark, document.createTextNode(snippetText.slice(offset + matchedText.length)));
    } else {
      snippet.textContent = snippetText;
    }
    button.append(name, snippet); button.onfocus = () => select(index);
    button.onclick = onClick;
    results.append(button);
  };
  const refresh = async (openFirst = false): Promise<void> => {
    clearTimeout(timer); timer = undefined;
    enterPending = openFirst; loading = false;
    const current = ++generation, query = input.value;
    results.replaceChildren(); selected = 0;
    if (!query.trim()) { status.textContent = '输入想找的文字'; return; }
    loading = true; status.textContent = '正在查找…';
    try {
      let count = 0; const unavailable: string[] = [];
      if (scope.value === 'filed') {
        const filed = await loadFiled();
        if (current !== generation || panel.hidden) return;
        for (const entry of filed) {
          if (count >= 100) break;
          const docMatches = searchDocument(entry.snapshot.document, query);
          if (docMatches.length) {
            for (const match of docMatches) {
              if (count >= 100) break; const index = count++;
              appendRow(index, entry.title, match.snippet, match.text, () => {
                if (jumping || current !== generation || panel.hidden) return;
                close(false); openFiled(entry);
              });
            }
          } else {
            const titleMatch = snippetAround(entry.title, query);
            const pageMatch = snippetAround(entry.pageName, query);
            if (titleMatch || pageMatch) {
              const index = count++;
              const hit = titleMatch ?? pageMatch!;
              appendRow(index, entry.pageName, titleMatch ? hit.snippet : entry.title, hit.text, () => {
                if (jumping || current !== generation || panel.hidden) return;
                close(false); openFiled(entry);
              });
            }
          }
        }
      } else {
        const pages = await load(scope.value === 'all');
        if (current !== generation || panel.hidden) return;
        for (const page of pages) {
          if (page.error) { unavailable.push(page.name); continue; }
          if (!page.document) continue;
          for (const match of searchDocument(page.document, query)) {
            if (count >= 100) break; const index = count++;
            appendRow(index, page.name, match.snippet, match.text, () => {
              if (jumping || current !== generation || panel.hidden) return; jumping = true; results.inert = true;
              void jump(page.id, match).then(() => { if (current === generation) close(true); })
                .catch(error => { if (current === generation && !panel.hidden) { onError(error); void refresh(); } })
                .finally(() => { jumping = false; results.inert = false; });
            });
          }
        }
      }
      select(0);
      status.textContent = `${count >= 100 ? '前 100' : count} 处匹配${unavailable.length ? '；无法读取：' + unavailable.join('、') : ''}`;
      if (!count) { const empty = document.createElement('p'); empty.className = 'small-note'; empty.textContent = `没有找到“${query}”，换个关键词试试。`; results.append(empty); }
      if (enterPending) openSelected();
    } catch (error) { if (current === generation && !panel.hidden) { status.textContent = '查找失败，请重新输入重试'; onError(error); } }
    finally { if (current === generation) loading = enterPending = false; }
  };
  input.addEventListener('input', () => {
    generation++; clearTimeout(timer); loading = enterPending = false;
    results.replaceChildren(); selected = 0;
    status.textContent = input.value.trim() ? '正在查找…' : '输入想找的文字';
    timer = setTimeout(() => { void refresh(); }, 120);
  });
  scope.addEventListener('change', () => { void refresh(); });
  document.querySelectorAll<HTMLButtonElement>('[data-search-scope]').forEach(button => button.addEventListener('click', () => {
    scope.value = button.dataset.searchScope!;
    document.querySelectorAll('[data-search-scope]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    void refresh(); input.focus();
  }));
  panel.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!jumping) close(); }
    if (['ArrowDown','ArrowUp'].includes(event.key)) { event.preventDefault(); select(selected + (event.key === 'ArrowDown' ? 1 : -1)); }
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      if (jumping) return;
      if (timer !== undefined) void refresh(true);
      else if (loading) enterPending = true;
      else openSelected();
    }
  });
  document.querySelector('#search-close')!.addEventListener('click', () => { if (!jumping) close(); });
  return { close, get isOpen() { return !panel.hidden; }, open() { panel.hidden = false; input.focus(); input.select(); void refresh(); } };
}
