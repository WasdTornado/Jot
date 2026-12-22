import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,cpSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {versions,verifyWindows,readDualPreview,windowsLayout} from './release.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const legacy='downloads/Jot-Windows-x64.msi';
const sums='downloads/SHA256SUMS.txt';
const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8'}).trim();
const read=(dir,file)=>readFileSync(join(dir,file));
const ensure=(ok,why)=>{if(!ok)throw Error(why);};
const put=(dir,name,bytes)=>{
  const file=join(dir,name);
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,bytes);
};
function newer(next,current) {
  windowsLayout(current);
  const before=current.split('.').map(Number);
  const diff=next.split('.').map((n,i)=>Number(n)-before[i]);
  return diff.find(n=>n!==0)>0;
}

// 0.3.1 客户端只接受原账号签署的清单。兼容包只切一次，以后保持不变。
export function legacyFiles(previous,msi,bridge,config) {
  const current=JSON.parse(previous.manifest);
  verifyWindows(current,previous.msi,{winKey:config.winKey,version:current.version});
  if(current.version!=='0.3.1') {
    ensure(!bridge,'旧通道已固定，不得再次覆盖');
    return previous;
  }
  ensure(bridge,'首次切换需要原 Windows 账号对本次 MSI 签出的 legacy-windows.json');
  ensure(bridge.length<=16384,'旧清单过大');
  verifyWindows(JSON.parse(bridge),msi,config);
  return {manifest:bridge,msi};
}

export function planSwitch(baseline,dual,bridge,config=versions()) {
  const {version,files,msi,feed}=readDualPreview(dual,config);
  const oldXml=read(baseline,'appcast.xml').toString();
  const oldVersion=oldXml.match(/<sparkle:shortVersionString>([\d.]+)</)?.[1];
  const oldBuild=oldXml.match(/<sparkle:version>(\d+)</)?.[1];
  ensure(feed==='windows-v2.json' && oldVersion && newer(version,oldVersion) && Number(config.build)>Number(oldBuild),
    '必须同时递增版本和 Build，禁止覆盖现网版本');
  const previous={manifest:read(baseline,'windows.json'),msi:read(baseline,legacy)};
  const old=JSON.parse(previous.manifest);
  if(oldVersion==='0.3.1') ensure(old.version===oldVersion,'首轮兼容基线不匹配');
  else {
    const win=JSON.parse(read(baseline,feed));
    ensure(old.version!=='0.3.1' && win.version===oldVersion,'双端基线不匹配');
    verifyWindows(win,read(baseline,windowsLayout(win.version).msi),{version:win.version,winKey:config.v2Key});
  }
  const compatible=legacyFiles(previous,files.get(msi),bridge,config);
  const staged=new Map();
  for (const name of [msi,'downloads/Jot-'+version+'-preview.dmg']) {
    const data=files.get(name);
    ensure(!existsSync(join(baseline,name)) || read(baseline,name).equals(data),'禁止覆盖同名不同内容的安装包 '+name);
    staged.set(name,data);
  }
  // 固定路径首次切换前也保存原版 MSI，供复查和回退。
  if(oldVersion==='0.3.1') {
    const saved='downloads/0.3.1/Jot-Windows-x64.msi';
    ensure(!existsSync(join(baseline,saved)) || read(baseline,saved).equals(previous.msi),'历史 Windows 文件不一致');
    staged.set(saved,previous.msi);
  }
  files.set('windows.json',compatible.manifest);
  files.set(legacy,compatible.msi);
  return {version,files,staged};
}

// 只有显式 --publish 才会进入远端写操作。已推送的阶段发生异常时保留现场。
async function verifyPublic(base,files) {
  for(const [name,bytes] of files) {
    const url=base+name;
    let checked=false;
    for(let attempt=0;attempt<24;attempt++){
      try {
        const result=execFileSync('curl',['--fail','--location','--silent','--max-time','90',url],
          {maxBuffer:300*1024*1024,stdio:['ignore','pipe','ignore']});
        if(result.equals(bytes)){checked=true;break;}
        // CDN 缓存尚未更新，等待下一次回读。
      } catch { /* 部署初期地址可能尚未生成。 */ }
      await delay(10000);
    }
    ensure(checked,'公网文件不一致，停止切换 '+name);
  }
}
async function main() {
  const {values:args}=parseArgs({options:{result:{type:'string'},bridge:{type:'string'},publish:{type:'boolean'}}});
  ensure(args.result,'用法 node scripts/preview-pages.mjs --result result.json [--bridge legacy-windows.json] [--publish]');
  const info=JSON.parse(readFileSync(args.result));
  const source=(...a)=>git(root,...a);
  const config=versions(), version=config.version, tag='v'+version+'-preview';
  ensure(info.version===version && info.commit===source('rev-parse','HEAD') && !source('status','--porcelain'),'构建提交与当前源码不一致');
  ensure(read(root,'Website/releases/'+version+'.md').length>0,'缺少 GitHub 更新说明');
  const branch=source('branch','--show-current');
  if(args.publish) {
    ensure(branch==='release/'+version,'只能从对应 release/版本号 分支正式发布');
    ensure(/^(?:git@github\.com:|https:\/\/github\.com\/)WasdTornado\/Jot(?:\.git)?$/i.test(source('remote','get-url','--push','origin')),'推送目标错误');
    ensure(!source('ls-remote','origin','refs/tags/'+tag) && !source('tag','-l',tag),'标签已存在，请核对原发布任务');
    source('fetch','--no-tags','origin','gh-pages');
  }
  const base=source('rev-parse','origin/gh-pages');
  const out=mkdtempSync(join(root,'dist','pages-'+version+'-'));
  const pages=join(out,'pages');
  source('archive','--format=tar','-o',join(out,'rollback.tar'),base);
  mkdirSync(pages);
  execFileSync('tar',['-xf',join(out,'rollback.tar'),'-C',pages]);
  const {files,staged}=planSwitch(pages,info.dual,args.bridge && readFileSync(args.bridge),config);
  const env={...process.env};delete env.JOT_ANALYTICS_URL;
  const site=execFileSync(process.execPath,['scripts/build-site.mjs','--candidate',info.dual],{cwd:root,encoding:'utf8',env}).trim().split('\n').at(-1);
  for(const [name,data] of files) {
    if(name!=='windows.json' && name!==legacy)ensure(read(site,name).equals(data),'站点与候选不一致 '+name);
  }
  for(const [name,data] of staged)put(pages,name,data);
  cpSync(site,pages,{recursive:true});
  for(const [name,data] of files)put(pages,name,data);
  console.log('切换前基线和本地部署目录',base,out);
  if(!args.publish)return;
  const work=join(out,'deploy');
  source('worktree','add','--detach',work,base);
  const deploy=(...a)=>git(work,...a);
  for(const [name,data] of staged)put(work,name,data);
  deploy('add','--','downloads');
  if(deploy('status','--porcelain')) {
    deploy('commit','-m','预置双端安装包 '+version);
    deploy('push','origin','HEAD:refs/heads/gh-pages');
  }
  console.log('回退时可恢复到预置提交',deploy('rev-parse','HEAD'));
  await verifyPublic(config.base,staged);
  ensure(!source('status','--porcelain') && source('rev-parse','HEAD')===info.commit,'发布过程中源码变化');
  for(const file of ['appcast.xml','windows-v2.json','windows.json',sums])put(root,'Website/'+file.split('/').at(-1),files.get(file));
  source('add','--','Website/appcast.xml','Website/windows-v2.json','Website/windows.json','Website/SHA256SUMS.txt');
  source('commit','-m','同步双端公开更新源 '+version);
  source('tag',tag);
  source('push','--atomic','origin','HEAD:refs/heads/'+branch,'refs/tags/'+tag);
  await verifyPublic('https://github.com/WasdTornado/Jot/releases/download/'+tag+'/',new Map([
    ['Jot-'+version+'-preview.dmg',files.get('downloads/Jot-'+version+'-preview.dmg')],
    ['Jot-Windows-x64.msi',files.get(windowsLayout(version).msi)],['SHA256SUMS.txt',files.get(sums)]
  ]));
  cpSync(pages,work,{recursive:true});
  deploy('add','-A');
  deploy('commit','-m','切换官网和双端更新源 '+version);
  deploy('push','origin','HEAD:refs/heads/gh-pages');
  for(const name of ['index.html','en.html','download.html','download-en.html','changelog.html','changelog-en.html'])files.set(name,read(work,name));
  await verifyPublic(config.base,files);
  source('worktree','remove',work);
  console.log('上线并回读完成',tag);
}
if(import.meta.main)main().catch(error=>{console.error(error.message);process.exitCode=1;});
