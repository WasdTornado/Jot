import { expect, test, vi } from 'vitest';
import { connectNative, windowsKey, matchesWindowsKey, windowsDefaults, edgeSkins, edgeSkin, recordWindowsKey } from '../src/platform';

test('录制面板接收系统截获的追加键，并在完成或取消时结束录制', async () => {
  const postMessage = vi.fn();
  const bridge = connectNative({ chrome: { webview: { postMessage, addEventListener: () => {} } } });
  const win = new EventTarget();
  vi.stubGlobal('window', win);
  try {
    const recording = recordWindowsKey(bridge);
    expect(postMessage).toHaveBeenCalledWith({type:'keyCapture',payload:{active:true}});
    win.dispatchEvent(new CustomEvent('jot-registered-key',{detail:{keyCode:74,modifiers:7}}));
    await expect(recording).resolves.toEqual(windowsKey(74,7));
    expect(postMessage).toHaveBeenLastCalledWith({type:'keyCapture',payload:{active:false}});
    const next = recordWindowsKey(bridge);
    win.dispatchEvent(new Event('blur'));
    await expect(next).resolves.toBeNull();
    expect(postMessage).toHaveBeenCalledTimes(4);
  } finally { vi.unstubAllGlobals(); }
});

test('Windows 悬浮条皮肤独立于便签，旧设置或未知款式回退到经典圆环', async () => {
  expect(windowsDefaults.edgeSkin).toBe('classic');
  expect((await import('../src/pages')).defaultSettings).not.toHaveProperty('edgeSkin');
  expect(edgeSkin(undefined)).toBe('classic');
  expect(edgeSkin('mint')).toBe('classic');
  expect(edgeSkins.map(item => edgeSkin(item.id))).toEqual(['classic','strawberry','vanilla']);
});

test('贴边开关仅由 Windows 提供且首次启用', async () => {
  expect(windowsDefaults.windowHeight).toBe(468);
  expect(windowsDefaults.edgeEnabled).toBe(true);
  expect((await import('../src/pages')).defaultSettings).not.toHaveProperty('edgeEnabled');
});

test('WebView2 与 WKWebView 分别收发同一保存协议', async () => {
  const postMessage = vi.fn();
  let receive: (event: { data: unknown }) => void = () => {};
  const bridge = connectNative({ chrome: { webview: {
    postMessage, addEventListener: (_, fn) => { receive = fn; },
  } } });
  const save = bridge.request('save', { revision: 12 });
  const requestID = postMessage.mock.calls[0][0].requestID;
  expect(requestID).toEqual(expect.stringMatching(/^web-.+$/));
  expect(postMessage).toHaveBeenCalledWith({ type:'save', requestID, payload:{ revision:12 } });
  receive({ data:{ type:'saveResult', requestID, ok:true, payload:12 } });
  await expect(save).resolves.toBe(12);
  connectNative({ webkit:{ messageHandlers:{ notes:{ postMessage } } } }).send({type:'ready'});
  expect(postMessage).toHaveBeenLastCalledWith({type:'ready'});
});

test('Windows 快捷键只在修饰键准确匹配时生效', () => {
  const event = { code:'KeyF', key:'f', ctrlKey:true } as KeyboardEvent;
  expect(matchesWindowsKey(event, windowsKey(70, 2))).toBe(true);
  expect(matchesWindowsKey({ ...event, code: '', keyCode: 70 } as KeyboardEvent, windowsKey(70, 2))).toBe(true);
  expect(matchesWindowsKey(event, windowsKey(70, 3))).toBe(false);
  expect(windowsKey(74, 3).label).toBe('Ctrl+Alt+J');
});
