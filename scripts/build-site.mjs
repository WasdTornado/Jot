import { readDualPreview, windowsLayout } from './release.mjs';
import { buildPlayground } from './build-playground.mjs';
import { analyticsEndpoint } from './analytics-config.mjs';
const statisticsEndpoint = analyticsEndpoint();
import {mkdir,mkdtemp,rm,readFile,writeFile,copyFile,cp,readdir} from 'node:fs/promises';
import {build} from '../Web/node_modules/esbuild/lib/main.js';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('..',import.meta.url));
const args=process.argv.slice(2);
if(args.length && (args.length!==2 || args[0]!=='--candidate' || !args[1]))throw Error('用法 node scripts/build-site.mjs [--candidate 双端合包目录]');
const candidate=args.length?readDualPreview(args[1]):null;
await mkdir(path.join(root,'dist'),{recursive:true});
const output=candidate?await mkdtemp(path.join(root,'dist','site-'+candidate.version+'-')):path.join(root,'dist/site');
if(!candidate)await rm(output,{recursive:true,force:true});
await mkdir(output+'/assets',{recursive:true});
const canonical='https://wasdtornado.github.io/Jot/';
// 官网下载跟随已发布的更新源，避免本地开发版号提前切换公开链接。
const feed=await readFile(path.join(root,'Website/appcast.xml'),'utf8');
const version=candidate?.version ?? feed.match(/<sparkle:shortVersionString>([0-9]+\.[0-9]+\.[0-9]+)<\/sparkle:shortVersionString>/)?.[1];
if(!version) throw new Error('更新源中缺少有效的公开版本号');
const layout=candidate ?? windowsLayout(version);
const windowsFeed=candidate ? null : await readFile(path.join(root,'Website',layout.feed),'utf8');
if(!candidate && JSON.parse(windowsFeed).version!==version) throw Error('已发布的双端清单版本不一致');
const counterScript=statisticsEndpoint?'<script type="module" src="download-count.js"></script>':'';
const statisticsScript='<script type="module" src="analytics-entry.js"></script>';
await copyFile(path.join(root,'Website/analytics.js'),output+'/analytics.js');
await writeFile(output+'/analytics-entry.js', `import {installDownloadStatistics} from './analytics.js';\ninstallDownloadStatistics(document,navigator,${JSON.stringify(statisticsEndpoint)},${JSON.stringify(version)});`);
// 为两种语言生成可独立访问的静态页面，共用同一套结构和资源。
const website=path.join(root,'Website');
const wordmark=(await readFile(path.join(website,'wordmark.svg'),'utf8')).trim();
const navigation=await readFile(path.join(website,'nav.html'),'utf8');
const english=JSON.parse(await readFile(path.join(website,'english.json'),'utf8'));
const published=[];
const experience=path.join(website,'experience');
const styleFiles=['story.css','desktop.css','rail.css','ring.css','coast.css','coast-paper.css'];
for(const name of styleFiles)await copyFile(path.join(experience,name),path.join(output,name));
for(const name of ['screens','coast'])await cp(path.join(experience,name),path.join(output,name),{recursive:true,filter:file=>!file.endsWith('.txt')});
for(const name of ['appearance.js','viewer.js','download-count.js','handoff.css'])await copyFile(path.join(website,name),path.join(output,name));
await build({entryPoints:[path.join(experience,'scene.js')],bundle:true,format:'iife',target:'safari17',outfile:path.join(output,'experience.js')});
await build({entryPoints:[path.join(experience,'mini.js')],bundle:true,format:'iife',target:'safari17',outfile:path.join(output,'mini-edit.js')});
await build({entryPoints:[path.join(website,'jot.js')],bundle:true,format:'iife',target:'safari17',outfile:path.join(output,'jot.js')});
for (const file of ['jot.css','assets/day.webp','assets/night.webp']) {
 await copyFile(path.join(website,file),path.join(output,file));
}
for (const source of ['home','download','changelog']) {
 const home=source==='home';
 const template=(await readFile(path.join(website,source+'.html'),'utf8')).replace('<!-- NAV -->',navigation).replaceAll('<!-- WORDMARK -->',wordmark);
 const zh=home?'index.html':source+'.html';
 const en=home?'en.html':source+'-en.html';
 for(const lang of ['zh-CN','en']) {
  const isEnglish=lang==='en';
  const file=isEnglish?en:zh;
  published.push(file);
  let html=template.replace(/<link rel="canonical"[^>]*>/,'');
  // 移动版单独维护在 gh-pages，未带移动资源的本地预览仍可访问桌面版。
  if (home) {
    if (!process.env.JOT_MOBILE_BASE) html=html.replace(/<script>if\(matchMedia.*location\.replace.*<\/script>/,'');
    else if(isEnglish) html=html.replace("location.replace('mobile.html'", "location.replace('mobile-en.html'");
  }
  if(isEnglish) {
   html=html.replace(/"([^"<>]*)"|>([^<>]+)</g,(match,attr,text)=>{
    const key=(attr??text).trim();
    if(!/[一-龥]/.test(key))return match;
    if(!Object.hasOwn(english,key))throw new Error('缺少英文文案 '+key);
    return match.replace(key,english[key]);
   }).replace('<html lang="zh-CN"','<html lang="en"')
     .replace('aria-label="Switch to English" lang="en"','aria-label="切换中文" lang="zh-CN"')
     .replace('>EN</a>','>中文</a>')
     .replaceAll('href="index.html','href="en.html').replaceAll('href="download.html','href="download-en.html')
     .replaceAll('href="changelog.html','href="changelog-en.html')
     .replaceAll('demo/index.html?', 'demo/en.html?en&amp;')
     .replace('support.apple.com/zh-cn/','support.apple.com/en-us/');
  }
  html=html.replaceAll('__DOWNLOADS__/Jot-Windows-x64.msi',(candidate?'':canonical)+layout.msi).replaceAll('__DOWNLOADS__',candidate?'downloads':canonical+'downloads').replaceAll('__VERSION__',version).replace('__OTHER__',isEnglish?zh:en);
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
  await writeFile(path.join(output,file),html.replace('</body>',statisticsScript+(source==='changelog'?'':counterScript)+'</body>'));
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
const englishDemoPlugins=[{name:'english-demo',setup(builder) {
  builder.onLoad({filter:/\.ts$/},async ({path:file})=>{
   if(!file.startsWith(website+path.sep)&&!file.startsWith(path.join(root,'Web/src')+path.sep))return;
   const source=await readFile(file,'utf8');
   return {loader:'ts',contents:localize(source)};
  });
 }}];
// 试写和小窗共用编辑器，待办的读屏标签也要与当前页面语言一致。
await build({entryPoints:[path.join(website,'demo.ts')],bundle:true,format:'iife',target:'safari17',outfile:path.join(demo,'demo-en.js'),plugins:englishDemoPlugins});
await build({entryPoints:[path.join(experience,'mini.js')],bundle:true,format:'iife',target:'safari17',outfile:path.join(output,'mini-edit-en.js'),plugins:englishDemoPlugins});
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
if(!candidate)await copyFile(path.join(root,'Website/appcast.xml'),output+'/appcast.xml');
await writeFile(output+'/.nojekyll','');
await writeFile(output+'/robots.txt',`User-agent: *\nAllow: /\nSitemap: ${canonical}sitemap.xml\n`);
await writeFile(output+'/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${published.map(file=>'<url><loc>'+canonical+(file==='index.html'?'':file)+'</loc></url>').join('')}</urlset>`);
// 下载包仅进入网站构建产物，不混入源码；缺少本地产物时保留线上下载地址。
await mkdir(output+'/downloads',{recursive:true});
if(candidate){
 await mkdir(path.dirname(path.join(output,layout.msi)),{recursive:true});
 for(const [file,data] of candidate.files)await writeFile(path.join(output,file),data);
}else{
 // 普通构建不混入同名旧包，下载地址继续指向已发布的文件。
 await writeFile(path.join(output,layout.feed),windowsFeed);
 if(layout.feed!=='windows.json')await copyFile(path.join(website,'windows.json'),output+'/windows.json');
 await copyFile(path.join(website,'SHA256SUMS.txt'),output+'/downloads/SHA256SUMS.txt');
}
// 让浏览过老版本的用户同时取得配套的页面、桥接脚本与样式。
async function assetHash(file) {
 return createHash('sha256').update(await readFile(file)).digest('hex').slice(0,12);
}
async function stamp(entry, files) {
 const target=path.join(output,entry);
 let source=await readFile(target,'utf8');
 for(const file of files) {
  const hash=await assetHash(path.join(path.dirname(target),file));
  source=source.replaceAll('"'+file+'"','"'+file+'?v='+hash+'"');
 }
 await writeFile(target,source);
}
await buildPlayground(root,output);
const installImages=(await readdir(output+'/assets/install')).map(file=>'assets/install/'+file);
for (const page of ['download.html','download-en.html']) {
  await stamp(page,[...installImages,'viewer.js']);
}
await stamp('design/index.html',['board.css','board.js','windows/board.js','playground.css','playground.js','generated/editor.js','generated/windows-editor.js']);
await stamp('demo/en.html',['demo-en.js','demo.css','style.css','appearance.css','windows.css']);
await stamp('demo/index.html',['demo.js','demo.css','style.css','appearance.css','windows.css']);
// 首页内嵌的编辑器和纸张预览也需要一起更新缓存。
const script=path.join(output,'experience.js');
let bundle=await readFile(script,'utf8');
for(const file of ['demo/index.html','demo/en.html']){
 bundle=bundle.replaceAll(file+'?',file+'?v='+await assetHash(path.join(output,file))+'&');
}
await writeFile(script,bundle);
await stamp('experience.js',['demo/style.css','demo/appearance.css','coast-paper.css','mini-edit.js','mini-edit-en.js']);
for(const file of published) await stamp(file,['jot.css','jot.js','appearance.js','install.css','assets/jot.svg','analytics-entry.js','download-count.js','handoff.css']);
for(const file of ['index.html','en.html'])await stamp(file,[...styleFiles,'experience.js']);
console.log(output);

// 发布时从已校验的官网基线继承移动页与内容寻址资源，避免丢失手机试写和安装分享。
if (process.env.JOT_MOBILE_BASE) {
  const base=process.env.JOT_MOBILE_BASE;
  for (const file of ['mobile','mobile.js','mobile-en.js','mobile.css']) {
    await cp(path.join(base,file),path.join(output,file),{recursive:true});
  }
  for (const page of ['mobile.html','mobile-en.html']) {
    const html=(await readFile(path.join(base,page),'utf8'))
      .replace(/(analytics-entry\.js|download-count\.js|handoff\.css)\?v=[a-f0-9]+/g,'$1');
    await writeFile(path.join(output,page),html);
    await stamp(page,['analytics-entry.js','download-count.js','handoff.css']);
  }
}
