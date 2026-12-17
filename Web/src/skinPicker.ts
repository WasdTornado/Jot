import type { AppSettings } from './pages';

export type Skin = AppSettings['skin'];
export const skins: { id: Skin; name: string; font: 'system' | 'hand' | 'serif' }[] = [
  { id: 'default', name: '默认', font: 'system' },
  { id: 'grid', name: '方格手账', font: 'hand' },
  { id: 'cream', name: '奶油贴纸', font: 'hand' },
  { id: 'marker', name: '荧光清单', font: 'system' },
  { id: 'mint', name: '薄荷花园', font: 'hand' },
  { id: 'sakura', name: '樱花信笺', font: 'hand' },
  { id: 'manuscript', name: '复古稿纸', font: 'serif' },
  { id: 'sea', name: '海盐蓝调', font: 'system' },
  { id: 'moon', name: '月相手册', font: 'serif' },
  { id: 'ink', name: '远山水墨', font: 'hand' },
  { id: 'citrus', name: '橘子汽水', font: 'system' },
];

// 组合键和输入法选词交由系统或应用快捷键处理。
export function isSkinArrow(event: KeyboardEvent): boolean {
  return !event.isComposing && !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey &&
    ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key);
}

/** 预览和选定分开：鼠标与键盘都能试穿，只有点击/Enter 才保存。 */
export function setupSkinPicker(preview: (skin?: Skin) => void, choose: (skin: Skin) => void): () => void {
  const picker = document.querySelector<HTMLElement>('#skins')!;
  const list = picker.querySelector<HTMLElement>('.skin-samples')!;
  for (const skin of skins) {
    const card = document.createElement('button'); card.type = 'button'; card.className = 'skin-card'; card.dataset.previewSkin = skin.id;
    card.setAttribute('aria-pressed', 'false');
    card.setAttribute('aria-label', skin.name);
    const sample = document.createElement('i');
    sample.className = 'skin-swatch swatch-' + skin.id;
    card.append(sample);
    card.addEventListener('pointerenter', () => preview(skin.id));
    card.addEventListener('focus', () => preview(skin.id));
    card.addEventListener('mousedown', event => event.preventDefault());
    card.addEventListener('click', () => choose(skin.id));
    list.append(card);
  }
  list.addEventListener('pointerleave', () => preview());
  picker.addEventListener('pointerleave', () => preview());
  // 仅接管纵向滚轮，触控板横向滑动和缩放保留系统行为。
  list.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) || list.scrollWidth <= list.clientWidth) return;
    let unit = 1;
    if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) unit = list.clientWidth;
    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) unit = list.firstElementChild?.clientWidth || 24;
    event.preventDefault();
    list.scrollLeft += event.deltaY * unit;
  }, { passive: false });
  list.addEventListener('focusout', event => { if (!list.contains(event.relatedTarget as Node | null)) preview(); });
  picker.addEventListener('keydown', event => {
    if (!isSkinArrow(event) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const cards = Array.from(list.querySelectorAll<HTMLButtonElement>('button'));
    const index = cards.indexOf(document.activeElement as HTMLButtonElement);
    const backwards = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
    // 关闭键在最后一个纸样右侧，向左应从最后一款开始。
    let next: number;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = cards.length - 1;
    else if (backwards) next = index <= 0 ? cards.length - 1 : index - 1;
    else next = (index + 1) % cards.length;
    cards[next].focus({ preventScroll: true });
    cards[next].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });
  return () => {
    list.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
}
