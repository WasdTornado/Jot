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
