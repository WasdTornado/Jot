import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { renderAppIcon } from '../../scripts/build-icons.mjs';

// 从唯一正式原稿同步应用预览和官网资源；所有路径相对脚本，不依赖当前目录。
const file = relative => fileURLToPath(new URL(relative, import.meta.url));
const source = file('Jot.svg');
await renderAppIcon(source, file('Jot.png'));
await renderAppIcon(source, file('preview-256.png'), 256);
await copyFile(source, file('../../Website/assets/jot.svg'));
await copyFile(file('preview-256.png'), file('../../Website/assets/jot.png'));
console.log('灵感星光图标已同步到应用预览与官网。');
