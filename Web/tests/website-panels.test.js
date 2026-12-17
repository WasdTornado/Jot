// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { setupQuickPanels } from '../../Website/quick-panels';
import { createDemoStore } from '../../Website/demo-store';

test('折叠摘要可完成待办并保持折叠，菜单栏摘要仅打开原页', () => {
  vi.useFakeTimers();
  try {
    const store = createDemoStore(), pages = store.digests();
    const container = document.createElement('div');
    const toggle = vi.fn(), open = vi.fn();
    const panels = setupQuickPanels(container, {open,toggle,present:vi.fn(),interact:vi.fn()});
    panels.update({...store.settings,pages});
    panels.show('strip');
    const strip = container.querySelector('.quick-panel');
    strip.dispatchEvent(new PointerEvent('pointerenter', {pointerType:'mouse'}));
    vi.advanceTimersByTime(180);
    const summary = container.querySelector('.quick-summary');
    expect(summary.hidden).toBe(false);
    const tasks = summary.querySelectorAll('button');
    expect([...tasks].map(t => t.textContent)).toEqual(['读完书里的一个章节','下班路上，买一束花']);
    tasks[0].click();
    expect(toggle).toHaveBeenCalledWith({pageID:'page-1',revision:0,index:1});
    expect(open).not.toHaveBeenCalled();
    expect(strip.hidden).toBe(false);
    panels.show('menu');
    expect(summary.querySelector('button')).toBeNull();
    summary.click();
    expect(open).toHaveBeenCalledWith(2);
  } finally { vi.useRealTimers(); }
});

test('在悬停延迟内拖动并松手，折叠摘要要等重新进入才显示', () => {
  vi.useFakeTimers();
  const capture = HTMLElement.prototype.setPointerCapture;
  try {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    const store = createDemoStore();
    const container = document.createElement('div');
    document.body.append(container);
    const panels = setupQuickPanels(container, {open:vi.fn(),toggle:vi.fn(),present:vi.fn(),interact:vi.fn()});
    panels.update({...store.settings,pages:store.digests()});
    panels.show('strip');
    const box = container.querySelector('.quick-panel'), head = container.querySelector('.quick-head');
    const summary = container.querySelector('.quick-summary');
    const event = (name,x=0) => new PointerEvent(name,{pointerId:5,isPrimary:true,pointerType:'mouse',clientX:x,bubbles:true});
    box.dispatchEvent(event('pointerenter'));
    head.dispatchEvent(event('pointerdown'));
    window.dispatchEvent(event('pointermove',8));
    window.dispatchEvent(event('pointerup',8));
    vi.advanceTimersByTime(200);
    expect(summary.hidden).toBe(true);
    box.dispatchEvent(event('pointerleave'));
    box.dispatchEvent(event('pointerenter'));
    vi.advanceTimersByTime(180);
    expect(summary.hidden).toBe(false);
    panels.hide(); container.remove();
  } finally { HTMLElement.prototype.setPointerCapture = capture; vi.useRealTimers(); }
});
