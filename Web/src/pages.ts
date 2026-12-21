import { defaultShortcuts, type ShortcutAction } from './shortcuts';
export const pages = [
  { id: 'page-2', name: '灵感', color: '#b58d29', dark: '#dfbd67', rgb: '181,141,41' },
  { id: 'page-3', name: '工作', color: '#bd7647', dark: '#e5a779', rgb: '189,118,71' },
  { id: 'page-1', name: '日常', color: '#b74760', dark: '#e69ab1', rgb: '183,71,96' },
  { id: 'page-4', name: '阅读', color: '#9a78ac', dark: '#bba6d0', rgb: '154,120,172' },
  { id: 'page-5', name: '草稿', color: '#87838c', dark: '#b9b4c1', rgb: '135,131,140' },
  { id: 'page-6', name: '随想', color: '#438b98', dark: '#8ac1c9', rgb: '67,139,152' },
  { id: 'page-7', name: '生活', color: '#758d5d', dark: '#b3c59a', rgb: '117,141,93' },
];
export interface HotKeySettings { keyCode: number; modifiers: number; label: string }
// fontSize 保留旧版存储档位 15 / 16 / 18；紧凑排版按档位映射为 13 / 14 / 16 pt。
// 与 Mac 原生固定值保持一致，旧版桥接消息不再恢复已移除的开关。
export const fixedSettings = {
  hoverPreview: true, hoverDelay: 240, hidePreviewText: false, foldPreview: true,
  widgetEnabled: true, widgetPrivate: false, usageStatistics: true,
} as const;
export interface AppSettings {
  // 仅 Windows 宿主注入贴边偏好，Mac 不写入此字段。
  guideSeen?: boolean;
  hoverPreview?: boolean;
  hoverDelay?: number;
  hidePreviewText?: boolean;
  foldPreview?: boolean;
  widgetEnabled?: boolean;
  widgetPrivate?: boolean;
  autoUpdate?: boolean;
  edgeEnabled?: boolean;
  edgeSkin?: 'classic' | 'strawberry' | 'vanilla';
  pageNames: Record<string, string>; hideCompleted: boolean; pageID: string; theme: 'system' | 'light' | 'dark'; skin: 'default' | 'grid' | 'cream' | 'marker' | 'mint' | 'sakura' | 'manuscript' | 'sea' | 'moon' | 'ink' | 'citrus'; fontFamily: 'auto' | 'system' | 'hand' | 'serif'; decorations: boolean; fontSize: 15 | 16 | 18; pinned: boolean; reduceTransparency: boolean; usageStatistics: boolean; hotKey: HotKeySettings; shortcuts: Record<ShortcutAction, HotKeySettings>; windowWidth: number; windowHeight: number
}
export const defaultSettings: AppSettings = {
  ...fixedSettings, guideSeen: false,
  pageNames: {}, hideCompleted: false, pageID: 'page-1', theme: 'system', skin: 'default', fontFamily: 'auto', decorations: true, fontSize: 16, pinned: false, reduceTransparency: false, hotKey: { keyCode: 49, modifiers: 6144, label: '⌃⌥空格' }, shortcuts: defaultShortcuts, windowWidth: 480, windowHeight: 478,
};

export function pageName(settings: AppSettings, id: string): string { return settings.pageNames[id] || pages.find(page => page.id === id)?.name || id; }
