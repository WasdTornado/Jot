// 用锁定的 Web 依赖生成离线编辑器。原生宿主与官网都不参与构建。
import {build} from '../../../Web/node_modules/esbuild/lib/main.js';
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const out=path.join(root,'docs/design/generated');
const read=(file)=>readFile(path.resolve(root,file),'utf8');
const app=await build({absWorkingDir:root,entryPoints:['docs/design/source/editor.ts'],bundle:true,
  format:'iife',target:'safari17',minify:true,write:false,metafile:true,legalComments:'none'});
const css=(await read('Web/src/style.css')+'\n'+await read('Web/src/appearance.css'))
  .replaceAll("url('assets/","url('../../Web/assets/");
const version=(await read('Native/App/Info.plist')).match(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)/)?.[1];
if(!version) throw Error('请检查客户端版本号');
const html=(await read('Web/index.html')).replaceAll('__APP_VERSION__',version)
  .replace('<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="appearance.css">',()=>'<style>'+css+'</style>')
  .replace('<script src="editor.js"></script>',()=>'<script>'+app.outputFiles[0].text.replace(/<\/script/ig,'<\\/script')+'</script>');
if(html.includes('src="editor.js"')||!html.includes('<style>')) throw Error('客户端入口已变化，请同步设计稿');
const dirs=new Set();
for (const input of Object.keys(app.metafile.inputs)) {
  const parts=input.split('/node_modules/');
  if (parts.length<2) continue;
  const sub=parts.at(-1).split('/');
  dirs.add(path.join(parts.slice(0,-1).join('/node_modules/'),'node_modules',...sub.slice(0,sub[0].startsWith('@')?2:1)));
}
const notices=[];
for(const dir of [...dirs].sort()) {
  const info=JSON.parse(await read(path.join(dir,'package.json')));
  const licences=(await readdir(path.join(root,dir))).filter(name=>/^(licen[sc]e|copying|notice)(\.|$)/i.test(name)).sort();
  if(!licences.length) throw Error('缺少许可文件 '+info.name);
  notices.push(info.name+' '+info.version+'\n'+(await Promise.all(licences.map(file=>read(path.join(dir,file))))).join('\n'));
}
await mkdir(out,{recursive:true});
await writeFile(path.join(out,'editor.js'),'// 由 docs/design/source/build.mjs 生成，第三方许可见同目录。\nwindow.editorHTML='+JSON.stringify(html)+';\n');
await writeFile(path.join(out,'ThirdPartyLicenses.txt'),notices.join('\n\n').split('\n').map(line=>line.trimEnd()).join('\n').trimEnd()+'\n');
