// Mac 发起的双端预览打包。只在 --start 时推送构建分支，永不推送发布标签或官网。
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {createHash,X509Certificate} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {signCloudBuild} from './cloud-windows.mjs';
import {readDualPreview,versions} from './release.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const repo='WasdTornado/Jot';
const run=(tool,args,opts={})=>execFileSync(tool,args,{cwd:root,encoding:'utf8',...opts}).trim();
const git=(...args)=>run('git',args);
const json=path=>JSON.parse(run('gh',['api','repos/'+repo+'/'+path],{timeout:30000}));
const lastLine=s=>s.trim().split('\n').at(-1);
function requireClean(commit) {
  if(git('rev-parse','HEAD')!==commit || git('status','--porcelain')) throw Error('源码已变化，请在与云构建一致的干净提交上运行');
}

export function validateRun(r,sha,branch) {
  if(r?.head_sha!==sha || r.head_branch!==branch || r.event!=='push' ||
     r.path!=='.github/workflows/windows-build.yml' || r.head_repository?.full_name!==repo ||
     r.conclusion!=='success') throw Error('Windows 构建未成功或来自其他来源');
}
async function build(sha,out) {
  // 只使用已有 GitHub 登录。下载权限不可用时不要先创建远端引用。
  json('actions/workflows?per_page=1');
  if(!/^(?:git@github\.com:|https:\/\/github\.com\/)WasdTornado\/Jot(?:\.git)?$/i.test(git('remote','get-url','--push','origin')))
    throw Error('请核实 origin 推送目标');
  const branch='build/windows/'+sha;
  const ref='refs/heads/'+branch;
  const prev=git('ls-remote','origin',ref);
  if(!prev) git('push','origin',sha+':'+ref);
  else if(prev.split(/\s/)[0]!==sha) throw Error('构建分支已有不匹配的提交');
  console.log('等待 Windows 构建',branch);
  const deadline=Date.now()+35*60000;
  while(Date.now()<deadline) {
    const runs=json('actions/runs?event=push&head_sha='+sha).workflow_runs;
    const r=runs.find(x=>x.head_branch===branch && x.path==='.github/workflows/windows-build.yml');
    if(!r || r.status!=='completed') { await delay(15000); continue; }
    validateRun(r,sha,branch);
    const artifacts=json('actions/runs/'+r.id+'/artifacts').artifacts.filter(a=>!a.expired && a.name==='jot-windows-x64-'+sha);
    if(artifacts.length!==1) throw Error('未找到唯一的对应产物，请核对 Actions 任务 '+r.id);
    const a=artifacts[0], zip=join(out,'artifact.zip');
    writeFileSync(zip,execFileSync('gh',['api','repos/'+repo+'/actions/artifacts/'+a.id+'/zip'],{
      timeout:240000,maxBuffer:300*1024*1024,stdio:['ignore','pipe','inherit']
    }),{flag:'wx'});
    return {zip,digest:a.digest};
  }
  throw Error('等待超时，请先核对已触发的 Windows 构建，重复执行会复用同一提交');
}
export function unpack(zip,digest,out) {
  const bytes=readFileSync(zip);
  if(createHash('sha256').update(bytes).digest('hex')!==digest?.replace(/^sha256:/,'').toLowerCase())
    throw Error('压缩包与 Actions 提供的摘要不一致');
  // 仅取固定文件内容，不展开归档路径或链接。读取与验摘要使用同一份副本。
  const copy=join(out,'verified.zip');
  writeFileSync(copy,bytes,{flag:'wx'});
  for(const name of ['build.json','Jot-Windows-x64.msi']) {
    const data=execFileSync('/usr/bin/unzip',['-p',copy,name],{maxBuffer:name==='build.json'?16384:268435456});
    writeFileSync(join(out,name),data,{flag:'wx'});
  }
}
function macEnv() {
  const env={...process.env,JOTLET_UNIVERSAL:'1'};
  if(env.JOTLET_SIGN_IDENTITY) throw Error('此命令仅用于预览，请勿混入正式发行签名配置');
  const security=(...args)=>run('security',args);
  const identities=security('find-identity','-v','-p','codesigning');
  const certs=security('find-certificate','-a','-p','-c','Apple Development').match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)??[];
  const matches=new Map();
  for(const pem of certs) {
    const cert=new X509Certificate(pem);
    const id=cert.fingerprint.replaceAll(':','');
    const team=cert.subject.match(/^OU=([A-Z0-9]{10})$/m)?.[1];
    if(!team || !identities.includes(id))continue;
    if(env.JOT_LOCAL_SIGN_IDENTITY && !identities.split('\n').some(l=>l.includes(id) && l.includes(env.JOT_LOCAL_SIGN_IDENTITY)))continue;
    if(env.JOT_WIDGET_TEAM && env.JOT_WIDGET_TEAM!==team)continue;
    matches.set(id,team);
  }
  if(matches.size!==1) throw Error('没有唯一的可用开发证书，请指定正确的 JOT_LOCAL_SIGN_IDENTITY 和 JOT_WIDGET_TEAM');
  const [[id,team]]=matches;
  return {...env,JOT_LOCAL_SIGN_IDENTITY:id,JOT_WIDGET_TEAM:team};
}
async function main() {
  const {values:args}=parseArgs({options:{start:{type:'boolean'},zip:{type:'string'},sha256:{type:'string'},mac:{type:'string'}}});
  if((args.start && (args.zip||args.sha256))||(!args.start && !(args.zip&&args.sha256)))
    throw Error('用法 node scripts/preview.mjs (--start | --zip 构建包 --sha256 Actions摘要) [--mac 已验证的Mac打包目录]');
  if(process.platform!=='darwin')throw Error('请在持有更新密钥的 Mac 上运行');
  const commit=git('rev-parse','HEAD');
  requireClean(commit);
  const {version}=versions();
  mkdirSync(join(root,'dist'),{recursive:true});
  const out=mkdtempSync(join(root,'dist','preview-'+version+'-'));
  const {zip,digest}=args.start ? await build(commit,out) : {zip:resolve(args.zip),digest:args.sha256};
  unpack(zip,digest,out);
  requireClean(commit);
  const win=signCloudBuild(out);
  console.log('Windows 更新清单已在 Mac 签名并验签',win);
  const local=(args,env=process.env)=>run(process.execPath,args,{env,stdio:['ignore','pipe','inherit'],maxBuffer:16*1024*1024});
  const mac=args.mac ? resolve(args.mac) : resolve(root,lastLine(local(['scripts/release.mjs','mac-preview'],macEnv())).replace(/^本地预览包通过校验 /,'')+'/..');
  requireClean(commit);
  const dual=resolve(root,lastLine(local(['scripts/release.mjs','assemble-cloud',mac,win])).replace(/^仅生成离线候选文件 /,''));
  const site=lastLine(local(['scripts/build-site.mjs','--candidate',dual],{...process.env,JOT_ANALYTICS_URL:''}));
  const signed=readDualPreview(dual);
  for(const [name,data] of signed.files) if(!data.equals(readFileSync(join(site,name)))) throw Error('候选站资源不一致 '+name);
  requireClean(commit);
  const record={version,commit,digest,win,mac,dual,site};
  writeFileSync(join(out,'result.json'),JSON.stringify(record,null,2)+'\n');
  console.log('隔离预览完成，未发布',join(out,'result.json'));
  console.log(record);
}
if(import.meta.main) main().catch(error=>{console.error(error.message);process.exitCode=1;});
