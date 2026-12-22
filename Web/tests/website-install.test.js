// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import page from '../../Website/download.html?raw';
import { setupPlatform } from '../../Website/platform-preview';
import { setupInstallGuides } from '../../Website/install-guide';

function openGuide(hash) {
  document.body.innerHTML = page.split('<body class="download-page">')[1].split('</body>')[0];
  history.replaceState(null, '', '/download.html'+hash);
  const stop = setupInstallGuides();
  setupPlatform(stop);
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

test('安装链接打开对应平台，切换系统时保留安装锚点', () => {
  openGuide('#windows-installation');
  expect(document.documentElement.dataset.platform).toBe('windows');
  document.querySelector('[data-platform=mac]').click();
  expect(location.hash).toBe('#installation');
  expect(location.search).toBe('?platform=mac');
});

test.each(['installation','windows-installation'])('%s 可以逐步查看、播放和停止演示', id => {
  vi.useFakeTimers();
  openGuide('#'+id);
  const section = document.getElementById(id);
  const buttons = [...section.querySelectorAll('[aria-controls]')];
  const play = section.querySelector('.guide-play');
  const current = () => section.querySelector('figure:not([hidden])').id;
  expect(buttons).toHaveLength(3);
  for (const button of buttons) {
    button.click();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(current()).toBe(button.getAttribute('aria-controls'));
  }
  play.click();
  expect(current()).toBe(buttons[0].getAttribute('aria-controls'));
  vi.advanceTimersByTime(id === 'installation' ? 5000 : 7500);
  expect(current()).toBe(buttons[1].getAttribute('aria-controls'));
  buttons[0].click();
  vi.runAllTimers();
  expect(current()).toBe(buttons[0].getAttribute('aria-controls'));
  play.click();
  vi.runAllTimers();
  expect(current()).toBe(buttons[2].getAttribute('aria-controls'));
  expect(play.getAttribute('aria-pressed')).toBe('false');
});

test('多次切换平台后语言入口仍指向当前安装说明', () => {
  openGuide('#installation');
  const language = document.createElement('a');
  language.id = 'language';
  language.setAttribute('href','download-en.html#installation');
  document.body.append(language);
  for (const system of ['windows','mac','windows']) {
    document.querySelector('[data-platform='+system+']').click();
    expect(new URL(language.href).searchParams.get('platform')).toBe(system);
    expect(language.hash).toBe(location.hash);
  }
});

test('Mac 设置引导依次标出三个位置，可以停在任意位置并重播', () => {
  vi.useFakeTimers();
  openGuide('#install-permission');
  const frame = document.getElementById('mac-permission');
  const current = () => frame.querySelector('button[aria-pressed=true]')?.textContent;
  expect(frame.hidden).toBe(false);
  expect(current()).toContain('隐私与安全性');
  vi.advanceTimersByTime(3100);
  expect(current()).toContain('安全性');
  expect(current()).not.toContain('隐私');
  vi.advanceTimersByTime(3100);
  expect(current()).toContain('仍要打开');
  frame.querySelector('button').click();
  vi.runAllTimers();
  expect(current()).toContain('隐私与安全性');
  document.querySelector('[aria-controls="mac-permission"]').click();
  vi.runAllTimers();
  expect(current()).toContain('仍要打开');
});

test('播放 Mac 安装流程时留足三个标记的时间，手选标记停止播放', () => {
  vi.useFakeTimers();
  openGuide('#installation');
  const play = document.querySelector('#installation .guide-play');
  const frame = document.getElementById('mac-permission');
  play.click();
  vi.advanceTimersByTime(11500);
  expect(frame.hidden).toBe(false);
  expect(frame.querySelector('button[aria-pressed=true]').textContent).toContain('仍要打开');
  frame.querySelector('button').click();
  vi.runAllTimers();
  expect(play.getAttribute('aria-pressed')).toBe('false');
  expect(frame.hidden).toBe(false);
  expect(frame.querySelector('button').getAttribute('aria-pressed')).toBe('true');
});

test('Windows 三段引导可逐项查看，手选、停止与切换平台均中止计时', () => {
  vi.useFakeTimers();
  openGuide('#windows-installation');
  const section = document.getElementById('windows-installation');
  const play = section.querySelector('.guide-play');
  const current = () => section.querySelector('figure:not([hidden]) .settings-path [aria-pressed=true]').textContent;
  const points = [...section.querySelectorAll('.settings-path button')];
  expect(points).toHaveLength(7);
  play.click();
  for (const [i,point] of points.entries()) {
    expect(current()).toBe(point.textContent);
    vi.advanceTimersByTime([1,4,6].includes(i) ? 4000 : 3000);
  }
  expect(play.getAttribute('aria-pressed')).toBe('false');
  play.click();
  points[1].click();
  vi.runAllTimers();
  expect(current()).toBe(points[1].textContent);
  expect(play.getAttribute('aria-pressed')).toBe('false');
  play.click();
  play.click();
  vi.runAllTimers();
  expect(current()).toBe(points[0].textContent);
  section.querySelector('[aria-controls="win-screen"]').click();
  vi.advanceTimersByTime(3000);
  document.querySelector('[data-platform=mac]').click();
  vi.runAllTimers();
  document.querySelector('[data-platform=windows]').click();
  expect(current()).toBe(points[3].textContent);
});

test('减少动态效果时 Windows 单步停在首个标记，仍能手选安全提示', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({matches:true}));
  try {
    openGuide('#windows-installation');
    document.querySelector('[aria-controls="win-screen"]').click();
    vi.runAllTimers();
    const points = document.querySelectorAll('#win-screen .settings-path button');
    expect(points[0].getAttribute('aria-pressed')).toBe('true');
    points[2].click();
    expect(points[2].getAttribute('aria-pressed')).toBe('true');
  } finally {
    vi.unstubAllGlobals();
  }
});
