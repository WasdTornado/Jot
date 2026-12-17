import { build } from '../Web/node_modules/esbuild/lib/main.js';
import { mkdir, cp, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const dir = '.build/windows/Web';
await mkdir(dir, {recursive:true});
const bundle = await build({ entryPoints:['Web/src/main.ts'], bundle:true, minify:true, target:'chrome120',
  metafile:true, outfile:dir+'/editor.js' });
const version = (await readFile('Windows/Jot/Jot.csproj','utf8')).match(/<Version>([^<]+)<\/Version>/)[1];
const html = (await readFile('Web/index.html','utf8')).replaceAll('__APP_VERSION__',version+' · Windows')
  .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'">`)
  .replace('</head>', '<link rel="stylesheet" href="windows.css"></head>');
await writeFile(dir+'/index.html', html);
for (const css of ['style','appearance','windows']) await cp('Web/src/'+css+'.css',dir+'/'+css+'.css');
await cp('Web/assets',dir+'/assets',{recursive:true});

// 从编辑器读取页序、颜色和快捷键，避免原生和网页各维护一份。
const module = await build({ stdin:{contents:"export {pages, defaultSettings} from './Web/src/pages';export {windowsDefaults} from './Web/src/platform'",resolveDir:process.cwd()},
  write:false, bundle:true, format:'esm' });
const {pages,defaultSettings,windowsDefaults} = await import('data:text/javascript;base64,'+Buffer.from(module.outputFiles[0].contents).toString('base64'));
await writeFile(dir+'/defaults.json',JSON.stringify({pages,settings:{...defaultSettings,...windowsDefaults}}));

const png = await readFile('Assets/AppIcon/preview-256.png');
const ico = Buffer.from([0,0,1,0,1,0,0,0,0,0,1,0,32,0,0,0,0,0,22,0,0,0]);
ico.writeUInt32LE(png.length,14);
await writeFile('.build/windows/Jot.ico',Buffer.concat([ico,png]));

const packages = new Set();
for (const input of Object.keys(bundle.metafile.inputs)) {
  const parts = input.split('/node_modules/');
  if (parts.length < 2) continue;
  const tail = parts.at(-1).split('/');
  packages.add(path.resolve(parts.slice(0,-1).join('/node_modules/'),'node_modules',...tail.slice(0,tail[0].startsWith('@')?2:1)));
}
const notices = [];
for (const pkg of [...packages].sort()) {
  const info = JSON.parse(await readFile(path.join(pkg,'package.json'),'utf8'));
  const names = (await readdir(pkg)).filter(name => /^(licen[sc]e|copying|notice)(\.|$)/i.test(name));
  if (!names.length) throw Error('缺失许可证 '+info.name);
  notices.push(info.name+' '+info.version,...await Promise.all(names.map(name=>readFile(path.join(pkg,name),'utf8'))));
}
await writeFile(dir+'/ThirdPartyLicenses.txt',notices.join('\n\n'));
