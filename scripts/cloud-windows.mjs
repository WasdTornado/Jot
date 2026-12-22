import {createHash,createPublicKey} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {versions,verifyWindows,verifyWindowsDirectory} from './release.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const file='Jot-Windows-x64.msi';
const run=(cmd,args)=>execFileSync(cmd,args,{cwd:root,encoding:'utf8'}).trim();
const keychain=(...args)=>run('xcrun',['swift','-swift-version','6','scripts/windows-sign.swift',...args]);
export function cloudConfig() {
  const config=versions();
  return {...config,winKey:config.v2Key};
}
export function validateBuild(data,info,commit,version) {
  if(!/^[0-9a-f]{40}$/.test(commit) || info.commit!==commit) throw Error('云构建源码提交不匹配');
  if(info.version!==version) throw Error('云构建版本不匹配');
  if(!data.subarray(0,8).equals(Buffer.from('d0cf11e0a1b11ae1','hex')) ||
     data.length!==info.size || info.size>268435456) throw Error('MSI 格式或大小错误');
  const sha256=createHash('sha256').update(data).digest('hex').toUpperCase();
  if(sha256!==info.sha256) throw Error('云构建摘要不一致');
  return {version,size:data.length,sha256};
}
export function signCloudBuild(dir) {
  const config=cloudConfig();
  const commit=run('git',['rev-parse','HEAD']);
  if(run('git',['status','--porcelain','--untracked-files=normal'])) throw Error('请在与云构建对应的干净源码检出中签名');
  const data=readFileSync(join(dir,file));
  const info=JSON.parse(readFileSync(join(dir,'build.json'),'utf8'));
  const manifest=validateBuild(data,info,commit,config.version);
  if(!createPublicKey(config.winKey).equals(createPublicKey(keychain('public'))))
    throw Error('钥匙串和新客户端嵌入的更新公钥不匹配');
  manifest.signature=keychain('sign',manifest.version,String(manifest.size),manifest.sha256);
  verifyWindows(manifest,data,config);
  mkdirSync(join(root,'dist'),{recursive:true});
  const out=mkdtempSync(join(root,'dist','cloud-windows-'+config.version+'-'));
  writeFileSync(join(out,file),data);
  writeFileSync(join(out,'windows-v2.json'),JSON.stringify(manifest,null,2)+'\n');
  writeFileSync(join(out,'SHA256SUMS.txt'),manifest.sha256.toLowerCase()+'  '+file+'\n');
  verifyWindowsDirectory(out,config);
  return out;
}
if(import.meta.main) {
  if(process.argv.length!==3) throw Error('用法 node scripts/cloud-windows.mjs <可信 Actions 构建目录>');
  console.log(signCloudBuild(resolve(process.argv[2])));
}
