import { buildPlayground } from './build-playground.mjs';
import { analyticsEndpoint } from './analytics-config.mjs';
const statisticsEndpoint = analyticsEndpoint();
import {mkdir,rm,readFile,writeFile,copyFile,cp,readdir} from 'node:fs/promises';
import {build} from '../Web/node_modules/esbuild/lib/main.js';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const output=path.join(root,'dist/site');
await rm(output,{recursive:true,force:true});await mkdir(output+'/assets',{recursive:true});
const canonical='https://wasdtornado.github.io/Jot/';
// 官网下载跟随已发布的更新源，避免本地开发版号提前切换公开链接。
const feed=await readFile(path.join(root,'Website/appcast.xml'),'utf8');
const version=feed.match(/<sparkle:shortVersionString>([0-9]+\.[0-9]+\.[0-9]+)<\/sparkle:shortVersionString>/)?.[1];
if(!version) throw new Error('更新源中缺少有效的公开版本号');
const previewName=`Jot-${version}-preview.dmg`;
const statisticsScript='<script type="module" src="analytics-entry.js"></script>';
await copyFile(path.join(root,'Website/analytics.js'),output+'/analytics.js');
await writeFile(output+'/analytics-entry.js', `import {installDownloadStatistics} from './analytics.js';\ninstallDownloadStatistics(document,navigator,${JSON.stringify(statisticsEndpoint)},${JSON.stringify(version)});`);
// 为两种语言生成可独立访问的静态页面，共用同一套结构和资源。
const website=path.join(root,'Website');
const navigation=await readFile(path.join(website,'nav.html'),'utf8');
const english=JSON.parse(await readFile(path.join(website,'english.json'),'utf8'));
const published=[];
await build({entryPoints:[path.join(website,'jot.js')],bundle:true,format:'iife',target:'safari17',outfile:path.join(output,'jot.js')});
for (const file of ['jot.css','assets/day.webp','assets/night.webp']) {
 await copyFile(path.join(website,file),path.join(output,file));
}
for (const source of ['home','download','changelog']) {
 const home=source==='home';
 const template=(await readFile(path.join(website,source+'.html'),'utf8')).replace('<!-- NAV -->',navigation);
 const zh=home?'index.html':source+'.html';
 const en=home?'en.html':source+'-en.html';
 for(const lang of ['zh-CN','en']) {
  const isEnglish=lang==='en';
  const file=isEnglish?en:zh;
  published.push(file);
  let html=template.replace(/<link rel="canonical"[^>]*>/,'');
  if(isEnglish) {
   html=html.replace(/"([^"<>]*)"|>([^<>]+)</g,(match,attr,text)=>{
    const key=(attr??text).trim();
    if(!/[一-龥]/.test(key))return match;
    if(!Object.hasOwn(english,key))throw new Error('缺少英文文案 '+key);
    return match.replace(key,english[key]);
   }).replace('<html lang="zh-CN"','<html lang="en"')
     .replace('aria-label="Switch to English" lang="en"','aria-label="切换中文" lang="zh-CN"')
     .replace('</svg>EN</a>','</svg>中文</a>')
     .replaceAll('href="index.html','href="en.html').replaceAll('href="download.html','href="download-en.html')
     .replaceAll('href="changelog.html','href="changelog-en.html')
     .replaceAll('demo/index.html?', 'demo/en.html?en&amp;')
     .replace('support.apple.com/zh-cn/','support.apple.com/en-us/');
  }
  html=html.replaceAll('__VERSION__',version).replace('__OTHER__',isEnglish?zh:en);
  if(home)html=html.replaceAll('href="'+file+'#','href="#');
  const url=canonical+(file==='index.html'?'':file);
  const title=html.match(/<title>(.+?)<\/title>/)[1];
  const description=html.match(/name="description" content="([^"]+)"/)[1];
  const structured=JSON.stringify({'@context':'https://schema.org','@type':'SoftwareApplication',name:'Jot',operatingSystem:['macOS 14+','Windows x64'],applicationCategory:'ProductivityApplication',url,description});
  html=html.replace('</head>',`<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${canonical+en}">
<link rel="alternate" hreflang="zh-CN" href="${canonical+(home?'':zh)}">
<meta property="og:type" content="website"><meta property="og:title" content="${title}">
<meta property="og:description" content="${description}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${canonical}assets/jot.svg">
<script type="application/ld+json">${structured}</script></head>`);
  await writeFile(path.join(output,file),html.replace('</body>',statisticsScript+'</body>'));
 }
}
await copyFile(path.join(root,'Website/install.css'),output+'/install.css');
await cp(path.join(root,'Website/assets/install'),output+'/assets/install',{recursive:true});
for(const file of ['themes.css','themes.js','window-motion.html','window-motion.css','window-motion.js']) await copyFile(path.join(root,'Website',file),path.join(output,file));
for(const file of ['theme-font.woff2','theme-font-OFL.txt','theme-cat.svg','theme-leaf.svg']) await copyFile(path.join(root,'Website/assets',file),path.join(output,'assets',file));
// 官网直接构建当前应用界面，只有原生桥替换为独立的内存演示。
const demo=path.join(output,'demo');
await mkdir(demo,{recursive:true});
const bundled=await build({entryPoints:[path.join(root,'Website/demo.ts')],bundle:true,format:'iife',target:'safari17',metafile:true,outfile:path.join(demo,'demo.js')});
const appHTML=(await readFile(path.join(root,'Web/index.html'),'utf8')).replaceAll('__APP_VERSION__','网页试写')
 .replace('src="editor.js"','src="demo.js"').replace('</head>','<link rel="stylesheet" href="windows.css"><link rel="stylesheet" href="demo.css"></head>');
await writeFile(path.join(demo,'index.html'),appHTML);
// 仅在构建英文演示时翻译界面常量，不读取或替换用户键入的文字。
const words=JSON.parse(await readFile(path.join(website,'demo-en.json'),'utf8'));
const terms=Object.keys(words).sort((a,b)=>b.length-a.length).map(key=>key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
const matches=new RegExp(terms.join('|'),'gu');
const localize=text=>text.replace(matches,key=>words[key]);
await build({
 entryPoints:[path.join(website,'demo.ts')],bundle:true,format:'iife',target:'safari17',outfile:path.join(demo,'demo-en.js'),
 plugins:[{name:'english-demo',setup(builder) {
  builder.onLoad({filter:/\.ts$/},async ({path:file})=>{
   if(!file.startsWith(website+path.sep)&&!file.startsWith(path.join(root,'Web/src')+path.sep))return;
   const source=await readFile(file,'utf8');
   return {loader:'ts',contents:localize(source)};
  });
 }}],
});
await writeFile(path.join(demo,'en.html'),localize(appHTML).replace('lang="zh-CN"','lang="en"').replace('src="demo.js"','src="demo-en.js"'));
// 动效稿的工具图标直接取自应用，保持尺寸之外的路径也完全一致。
let motionHTML=await readFile(path.join(root,'Website/window-motion.html'),'utf8');
// 独立动效演示与客户端共用两种窗口状态的图形。
for (const mode of ['docked','floating']) {
 const icon=appHTML.match(new RegExp('<symbol id="i-'+mode+'".*?</symbol>'))?.[0];
 if (!icon) throw Error('缺少窗口图标 '+mode);
 motionHTML=motionHTML.replace(new RegExp('<symbol id="'+mode+'".*?</symbol>'), icon.replace('id="i-', 'id="'));
}
let actions=appHTML.match(/<div class="footer-actions">([\s\S]*?)<\/div>/)[1];
for(const [from,to] of [['skins-button','motion-skins'],['format-button','motion-format'],['help-button','motion-help'],['notes-button','more']]) actions=actions.replace(`id="${from}"`,`id="${to}"`);
actions=actions.replaceAll('<button ','<button disabled ').replace(/ aria-(expanded|controls)="[^"]*"/g,'');
for(const id of ['i-keyboard','i-more']) {
 const symbol=appHTML.match(new RegExp(`<symbol id="${id}"[^>]*>([\\s\\S]*?)</symbol>`))[1];
 actions=actions.replace(`<use href="#${id}"/>`,symbol);
}
actions=actions.replace(/<svg(?![^>]*viewBox)/g,'<svg viewBox="0 0 24 24"');
motionHTML=motionHTML.replace(/<!-- APP_FOOTER_START -->[\s\S]*?<!-- APP_FOOTER_END -->/,`<div class="footer-actions">${actions}</div>`);
await writeFile(path.join(output,'window-motion.html'),motionHTML);

for(const file of ['style.css','appearance.css','windows.css']) await copyFile(path.join(root,'Web/src',file),path.join(demo,file));
await copyFile(path.join(root,'Website/demo.css'),path.join(demo,'demo.css'));
await cp(path.join(root,'Web/assets'),path.join(demo,'assets'),{recursive:true});
const packages=new Set();
for(const input of Object.keys(bundled.metafile.inputs)) {
 const parts=input.split('/node_modules/');if(parts.length<2)continue;
 const tail=parts.at(-1).split('/');const name=tail[0].startsWith('@')?tail.slice(0,2).join('/'):tail[0];
 packages.add(path.resolve(parts.slice(0,-1).join('/node_modules/'),'node_modules',name));
}
const notices=[];
for(const directory of [...packages].sort()) {
 const info=JSON.parse(await readFile(path.join(directory,'package.json'),'utf8'));
 const licenses=(await readdir(directory)).filter(name=>/^(licen[sc]e|copying|notice)(\.|$)/i.test(name));
 if(!licenses.length)throw Error(`缺少依赖许可证：${info.name}`);
 notices.push(`${info.name} ${info.version}\n${(await Promise.all(licenses.map(file=>readFile(path.join(directory,file),'utf8')))).join('\n')}`);
}
await writeFile(path.join(demo,'ThirdPartyLicenses.txt'),notices.join('\n\n'));
await copyFile(path.join(root,'Website/assets/jot.svg'),output+'/assets/jot.svg');
await copyFile(path.join(root,'Website/appcast.xml'),output+'/appcast.xml');
await writeFile(output+'/.nojekyll','');
await writeFile(output+'/robots.txt',`User-agent: *\nAllow: /\nSitemap: ${canonical}sitemap.xml\n`);
await writeFile(output+'/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${published.map(file=>'<url><loc>'+canonical+(file==='index.html'?'':file)+'</loc></url>').join('')}</urlset>`);
// 下载包仅进入网站构建产物，不混入源码；缺少本地产物时保留线上下载地址。
await mkdir(output+'/downloads',{recursive:true});
for(const file of [previewName,'SHA256SUMS.txt']) {
 try { await copyFile(path.join(root,`dist/release-${version}`,file),path.join(output,'downloads',file)); }
 catch(error) { if(error.code!=='ENOENT') throw error; }
}
// 让浏览过老版本的用户同时取得配套的页面、桥接脚本与样式。
async function stamp(entry, files) {
 const target=path.join(output,entry);
 let source=await readFile(target,'utf8');
 for(const file of files) {
  const hash=createHash('sha256').update(await readFile(path.join(path.dirname(target),file))).digest('hex').slice(0,12);
  source=source.replaceAll('"'+file+'"','"'+file+'?v='+hash+'"');
 }
 await writeFile(target,source);
}
await buildPlayground(root,output);
const installImages=(await readdir(output+'/assets/install')).map(file=>'assets/install/'+file);
for (const page of ['download.html','download-en.html']) {
  await stamp(page,installImages);
}
await stamp('design/index.html',['board.css','board.js','windows/board.js','playground.css','playground.js','generated/editor.js','generated/windows-editor.js']);
await stamp('demo/en.html',['demo-en.js','demo.css','style.css','appearance.css','windows.css']);
await stamp('demo/index.html',['demo.js','demo.css','style.css','appearance.css','windows.css']);
for(const file of published) await stamp(file,['jot.css','jot.js','install.css','assets/jot.svg']);
console.log(output);
