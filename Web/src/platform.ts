import { NativeBridge } from './bridge';
import { pages, type AppSettings, type HotKeySettings } from './pages';

interface Host {
  webkit?: { messageHandlers: { notes: { postMessage(message: unknown): void } } };
  chrome?: { webview?: {
    postMessage(message: unknown): void;
    addEventListener(type: 'message', receive: (event: { data: unknown }) => void): void;
  } };
}

export function connectNative(host: Host): NativeBridge {
  const channel = host.chrome?.webview;
  const bridge = new NativeBridge(message => {
    if (channel) channel.postMessage(message);
    else if (host.webkit) host.webkit.messageHandlers.notes.postMessage(message);
    else throw Error('请从 Jot 应用中打开便签');
  });
  channel?.addEventListener('message', event => bridge.receive(event.data));
  return bridge;
}

export const windows = typeof window !== 'undefined' && !!(window as Host).chrome?.webview;

export function windowsKey(keyCode: number, modifiers: number): HotKeySettings {
  const key = keyCode === 37 ? '←' : keyCode === 39 ? '→' : String.fromCharCode(keyCode);
  return { keyCode, modifiers, label: [modifiers & 2 && 'Ctrl', modifiers & 1 && 'Alt', modifiers & 4 && 'Shift', key].filter(Boolean).join('+') };
}
export function matchesWindowsKey(event: KeyboardEvent, key: HotKeySettings): boolean {
  const modifiers = (event.ctrlKey ? 2 : 0) | (event.shiftKey ? 4 : 0) | (event.altKey ? 1 : 0);
  const code = key.keyCode === 37 ? 'ArrowLeft' : key.keyCode === 39 ? 'ArrowRight' : 'Key' + String.fromCharCode(key.keyCode);
  return !event.metaKey && (event.code ? event.code === code : event.keyCode === key.keyCode) && modifiers === key.modifiers;
}

export const edgeSkins = [
  {id:'classic', name:'经典圆环', base:'#dad8d5', glaze:'#fffefa'},
  {id:'strawberry', name:'草莓糖霜', base:'#dd8d48', glaze:'#ffb6ca'},
  {id:'vanilla', name:'香草糖霜', base:'#dd8d48', glaze:'#fff0cd'},
] as const;

export function edgeSkin(value: unknown): NonNullable<AppSettings['edgeSkin']> {
  return edgeSkins.find(item => item.id === value)?.id ?? 'classic';
}

export const windowsDefaults = {
  windowHeight: 468,
  autoUpdate: false,
  guideSeen: false,
  edgeEnabled: true,
  edgeSkin: edgeSkin('classic'),
  hotKey: windowsKey(74, 3), usageStatistics: false,
  shortcuts: { search: windowsKey(70, 2), previous: windowsKey(37, 3), next: windowsKey(39, 3), export: windowsKey(69, 6) },
};

export function keyLabel(label: string): string {
  return windows ? label.replaceAll('⇧⌘','⌘⇧').replaceAll('⌘','Ctrl+').replaceAll('⇧','Shift+').replaceAll('⌥','Alt+').replaceAll('↵','Enter') : label;
}

export function prepareWindows(bridge: NativeBridge): void {
  document.body.classList.add('windows');
  const element = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  element('#solid-toggle').closest('label')!.insertAdjacentHTML('beforebegin',
    '<label class="setting-row"><span>贴边浮窗</span><input id="edge-toggle" type="checkbox" role="switch"></label>');
  const dots = pages.map(({color},i) =>
    `<circle cx="5" cy="14" r="1.4" transform="rotate(${i*360/7} 14 14)" fill="${color}"/>`).join('');
  const buttons = edgeSkins.map(({id,name,base,glaze}) =>
    `<button type="button" data-edge-skin="${id}"><svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
    <circle cx="14" cy="14" r="9" stroke="${base}" stroke-width="9" fill="none"/>
    <circle cx="14" cy="14" r="9" stroke="${glaze}" stroke-width="7" fill="none"/>${dots}</svg>${name}</button>`).join('');
  element('#edge-toggle').closest('label')!.insertAdjacentHTML('afterend',
    `<div class="setting-row edge-skins"><span>悬浮条皮肤</span><div role="group" class="segmented" aria-label="悬浮条皮肤">${buttons}</div></div>`);
  element('.update-row').insertAdjacentHTML('beforebegin',
    '<label class="setting-row"><span>启动时检查更新</span><input id="auto-update" type="checkbox" role="switch"></label>');
  element('#shortcut-message').textContent = '按 Ctrl+Alt 或 Ctrl+Shift 加字母，Esc 取消';
  document.querySelectorAll<HTMLElement>('kbd, #quit span').forEach(item => { item.textContent = keyLabel(item.textContent); });
  const header = element('#window-drag-region');
  // 超过拖动阈值才把捕获交给系统，保留空白处双击折叠。
  let lastTap: PointerEvent | undefined;
  const hand = element('#window-mode');
  let draggedHand = false;
  hand.addEventListener('click', event => {
    // 系统移动可能吞掉 pointerup，下一次按下或键盘激活仍需可用。
    if (draggedHand && event.detail) event.stopImmediatePropagation();
    draggedHand = false;
  },true);
  header.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const onHand = hand.contains(event.target as Node);
    draggedHand = false;
    if (event.target !== header) {
      lastTap = undefined;
      if (!onHand) return;
    }
    const capture = new AbortController();
    const stop = () => capture.abort();
    const options = { signal: capture.signal };
    window.addEventListener('pointerup', up => {
      stop();
      if (onHand || up.target !== header || up.button !== 0) return;
      if (lastTap && up.timeStamp-lastTap.timeStamp < 480 &&
          Math.hypot(up.screenX-lastTap.screenX,up.screenY-lastTap.screenY) < 5) {
        lastTap = undefined;
        element('#collapse-note').click();
      } else lastTap = up;
    },options);
    window.addEventListener('pointercancel',stop,options);
    window.addEventListener('blur',stop,options);
    window.addEventListener('pointermove', move => {
      if (!(move.buttons & 1)) return stop();
      if (Math.hypot(move.clientX-event.clientX,move.clientY-event.clientY) < 4) return;
      stop();
      lastTap = undefined;
      draggedHand = onHand;
      bridge.send({type:'beginDrag'});
    },options);
  });
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  system.addEventListener('change', () => bridge.receive({type:'environment', dark:system.matches}));
}

// 在网页捕获按键，避免把浏览器的虚拟键值与 Mac 键码混在同一份偏好里。
export function recordWindowsKey(bridge: NativeBridge): Promise<HotKeySettings | null> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      window.removeEventListener('keydown', capture, true);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('jot-registered-key', registered);
      bridge.send({type:'keyCapture',payload:{active:false}});
    };
    const registered = (event: Event) => {
      stop();
      const { keyCode, modifiers } = (event as CustomEvent<HotKeySettings>).detail;
      resolve(windowsKey(keyCode, modifiers));
    };
    const cancel = () => { stop(); resolve(null); };
    const capture = (event: KeyboardEvent) => {
      event.stopImmediatePropagation(); event.preventDefault();
      if (event.key === 'Escape') return cancel();
      if (/^(Shift|Control|Alt|Meta)$/.test(event.key)) return;
      stop();
      if (event.metaKey || !event.ctrlKey || (!event.altKey && !event.shiftKey) || event.keyCode < 65 || event.keyCode > 90) {
        reject(Error('请使用 Ctrl+Alt 或 Ctrl+Shift 加字母')); return;
      }
      resolve(windowsKey(event.keyCode, 2 | (event.altKey ? 1 : 0) | (event.shiftKey ? 4 : 0)));
    };
    window.addEventListener('keydown', capture, true);
    window.addEventListener('blur', cancel);
    window.addEventListener('jot-registered-key', registered);
    bridge.send({type:'keyCapture',payload:{active:true}});
  });
}
