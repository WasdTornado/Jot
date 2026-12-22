import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {verifyWindows,verifyWindowsDirectory,verifyMac,verifyMacGroup,readDualPreview,versions} from './release.mjs';

test('双端版本及更新说明一致', () => versions());
function windowsFixture() {
  const {publicKey, privateKey} = generateKeyPairSync('ec',{namedCurve:'P-256'});
  const config = {version:'1.2.3',winKey:publicKey};
  const bytes = Buffer.from('本地测试');
  const sha256 = createHash('sha256').update(bytes).digest('hex').toUpperCase();
  const message = Buffer.from(['Jot-Windows-x64',config.version,bytes.length,sha256].join('\n'));
  const signature = sign('sha256',message,{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64');
  const json = {version:config.version,size:bytes.length,sha256,signature};
  return {config,bytes,json};
}
test('Windows 安装包、长度、版本或签名变动时停止交付', () => {
  const {config,bytes,json}=windowsFixture();
  verifyWindows(json,bytes,config);
  assert.throws(()=>verifyWindows(json,Buffer.from('包已损坏'),config),/校验和/);
  for (const change of [{version:'0.4.7'},{size:0},{signature:Buffer.alloc(64).toString('base64')}]) {
    assert.throws(()=>verifyWindows({...json,...change},bytes,config));
  }
});
test('Windows 拒绝客户端无法解码的签名', () => {
  const {config,bytes,json}=windowsFixture();
  assert.throws(()=>verifyWindows({...json,signature:json.signature.slice(0,-2)+'!!'},bytes,config),/签名/);
});
test('Windows 合包前核对独立摘要、文件名和客户端清单长度限制', t => {
  const {config,bytes,json}=windowsFixture();
  const dir=mkdtempSync(join(tmpdir(),'jot-release-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const name='Jot-Windows-x64.msi';
  const manifest=join(dir,'windows-v2.json');
  const sums=join(dir,'SHA256SUMS.txt');
  writeFileSync(join(dir,name),bytes);
  const check=()=>verifyWindowsDirectory(dir,config);
  writeFileSync(join(dir,'windows.json'),JSON.stringify(json));
  assert.throws(check,/windows-v2.json/);
  writeFileSync(manifest,JSON.stringify(json));
  assert.throws(check,/SHA256SUMS/);
  for (const line of ['过期摘要',json.sha256.toLowerCase()+'  old.msi']) {
    writeFileSync(sums,line);
    assert.throws(check,/校验和/);
  }
  writeFileSync(sums,json.sha256.toLowerCase()+'  '+name+'\r\n');
  check();
  writeFileSync(manifest,JSON.stringify(json)+' '.repeat(16384));
  assert.throws(check,/清单/);
});
test('Mac 共享容器必须出现在应用组授权数组中，且主程序和扩展一致', () => {
  const group='ABC1234567.local.totnotes.core';
  const value='<string>'+group+'</string>';
  const plist=content=>'<plist version="1.0"><dict><key>com.apple.application-identifier</key>'+value+
    '<key>com.apple.security.application-groups</key>'+content+'</dict></plist>';
  const valid=plist('<array>'+value+'</array>');
  verifyMacGroup(valid,group,group,'ABC1234567');
  assert.throws(()=>verifyMacGroup(valid,group,group,'OTHER12345'),/共享容器/);
  assert.throws(()=>verifyMacGroup(valid,group,group,undefined),/共享容器/);
  for (const bad of [plist('<array/>'),plist(value),plist('<array><string>other</string></array>')]) {
    assert.throws(()=>verifyMacGroup(bad,group,group,'ABC1234567'),/共享容器/);
  }
  assert.throws(()=>verifyMacGroup(valid,group,'OTHER12345.local.totnotes.core','ABC1234567'),/共享容器/);
});
test('Mac 拒绝错包、错误路径、旧构建以及混合更新源', () => {
  const {publicKey,privateKey} = generateKeyPairSync('ed25519');
  const config = {version:'1.2.3',build:'9',base:'https://example.org/',macKey:publicKey.export({format:'jwk'}).x};
  const bytes = Buffer.from('demo');
  const xml = '<rss xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle"><channel>' +
    '<item><sparkle:version>9</sparkle:version><sparkle:shortVersionString>1.2.3</sparkle:shortVersionString>' +
    '<enclosure url="https://example.org/downloads/file.dmg" length="4" sparkle:edSignature="' + sign(null,bytes,privateKey).toString('base64') + '"/></item></channel></rss>';
  const check = (feed,data=bytes)=>verifyMac(feed,data,config,'file.dmg');
  check(xml);
  assert.throws(()=>check(xml,Buffer.from('test')),/签名/);
  for (const feed of [xml+ xml,xml.replace('>9<','>8<'),xml.replace('/downloads/','/bad/'),
    xml.replace('url=', 'data-url='),xml.replace('</item>', ''),xml.replace('andymatuschak.org','example.org'),
    xml.replace('<enclosure','<!--<enclosure').replace('/></item>','/>--></item>'),
    xml.replace('<enclosure','</item><enclosure').replace('/></item>','/>')]) assert.throws(()=>check(feed));
  check(xml.replace('<enclosure','<description><![CDATA[<item>示例</item>]]></description><enclosure'));
});

test('双端官网只接收同版本且两端都通过验签的候选文件', t=>{
  const dir=mkdtempSync(join(tmpdir(),'jot-site-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'downloads'));
  const win=windowsFixture();
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const config={...win.config,v2Key:win.config.winKey,build:'9',base:'https://example.org/',macKey:publicKey.export({format:'jwk'}).x};
  const mac=Buffer.from('demo');
  const name='Jot-1.2.3-preview.dmg';
  const xml='<rss xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle"><channel><item>'+
    '<sparkle:version>9</sparkle:version><sparkle:shortVersionString>1.2.3</sparkle:shortVersionString>'+
    '<enclosure url="https://example.org/downloads/'+name+'" length="4" sparkle:edSignature="'+sign(null,mac,privateKey).toString('base64')+'"/></item></channel></rss>';
  const sums=createHash('sha256').update(mac).digest('hex')+'  '+name+'\n'+win.json.sha256.toLowerCase()+'  Jot-Windows-x64.msi\n';
  const put=(file,data)=>writeFileSync(join(dir,file),data);
  put('appcast.xml',xml);
  put('downloads/'+name,mac);
  mkdirSync(join(dir,'downloads/1.2.3'));
  put('downloads/1.2.3/Jot-Windows-x64.msi',win.bytes);
  put('downloads/SHA256SUMS.txt',sums);
  const check=()=>readDualPreview(dir,config);
  assert.throws(check,/windows-v2.json/);
  put('windows-v2.json',JSON.stringify(win.json));
  assert.equal(check().files.size,5);
  put('downloads/SHA256SUMS.txt',sums.split('\n')[0]);
  assert.throws(check,/校验和/);
  put('downloads/SHA256SUMS.txt',sums);
  put('windows-v2.json',JSON.stringify({...win.json,version:'1.2.4'}));
  assert.throws(check,/版本/);
  put('windows-v2.json',JSON.stringify(win.json));
  put('downloads/'+name,Buffer.from('test'));
  assert.throws(check,/签名/);
});

test('新站使用带版本的 MSI，旧客户端的清单和固定下载路径不受预置影响', async () => {
  const {windowsLayout} = await import('./release.mjs');
  assert.deepEqual(windowsLayout('0.3.1'), {feed:'windows.json', msi:'downloads/Jot-Windows-x64.msi'});
  assert.deepEqual(windowsLayout('0.3.2'), {feed:'windows-v2.json', msi:'downloads/0.3.2/Jot-Windows-x64.msi'});
  assert.throws(()=>windowsLayout('../test'),/版本/);
});

test('只接受目标工作流成功构建的当前提交，拒绝同名旧附件和篡改',async()=>{
  const {validateBuild}=await import('./cloud-windows.mjs');
  const {validateRun}=await import('./preview.mjs');
  const commit='a'.repeat(40), branch='build/windows/'+commit;
  const job={head_sha:commit,head_branch:branch,event:'push',path:'.github/workflows/windows-build.yml',
    head_repository:{full_name:'WasdTornado/Jot'},conclusion:'success'};
  validateRun(job,commit,branch);
  for(const change of [{event:'pull_request'},{head_sha:'b'.repeat(40)},{head_branch:'main'},{conclusion:'failure'},{path:'unrelated'}])
    assert.throws(()=>validateRun({...job,...change},commit,branch));
  const data=Buffer.from('d0cf11e0a1b11ae100','hex');
  const info={commit,version:'1.2.3',size:data.length,sha256:createHash('sha256').update(data).digest('hex').toUpperCase()};
  assert.equal(validateBuild(data,info,commit,info.version).size,data.length);
  for(const change of [{commit:'c'.repeat(40)},{version:'1.2.2'},{size:0},{sha256:'bad'}])
    assert.throws(()=>validateBuild(data,{...info,...change},commit,info.version));
});

test('首次切换无需旧账号签名，后续发布保持 0.3.1 和所有历史下载不变',async t=>{
  const {planSwitch}=await import('./preview-pages.mjs');
  const {readFileSync}=await import('node:fs');
  const base=mkdtempSync(join(tmpdir(),'jot-baseline-'));
  const dual=mkdtempSync(join(tmpdir(),'jot-next-'));
  t.after(()=>{for(const f of [base,dual])rmSync(f,{recursive:true,force:true});});
  const old=generateKeyPairSync('ec',{namedCurve:'P-256'});
  const next=generateKeyPairSync('ec',{namedCurve:'P-256'});
  const mac=generateKeyPairSync('ed25519');
  const cfg={version:'0.3.2',build:'10',base:'https://example.org/',winKey:old.publicKey,v2Key:next.publicKey,
    macKey:mac.publicKey.export({format:'jwk'}).x};
  const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
  function manifest(version,data,pair) {
    const sha256=hash(data).toUpperCase();
    const msg=Buffer.from(['Jot-Windows-x64',version,data.length,sha256].join('\n'));
    return Buffer.from(JSON.stringify({version,size:data.length,sha256,
      signature:sign('sha256',msg,{key:pair.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')}));
  }
  const first=Buffer.from('first'), dmg=Buffer.from('dmg');
  mkdirSync(join(base,'downloads'));
  writeFileSync(join(base,'windows.json'),manifest('0.3.1',first,old));
  writeFileSync(join(base,'downloads/Jot-Windows-x64.msi'),first);
  const info=(v,b)=>'<sparkle:shortVersionString>'+v+'</sparkle:shortVersionString><sparkle:version>'+b+'</sparkle:version>';
  writeFileSync(join(base,'appcast.xml'),info('0.3.1',9));
  const fixed='downloads/Jot-Windows-x64.msi';
  const oldManifest=readFileSync(join(base,'windows.json'));
  function candidate(version,build) {
    const name='Jot-'+version+'-preview.dmg';
    const body=Buffer.from('msi-'+version);
    const xml='<rss xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle"><channel><item>'+info(version,build)+
      '<enclosure url="https://example.org/downloads/'+name+'" length="3" sparkle:edSignature="'+
      sign(null,dmg,mac.privateKey).toString('base64')+'"/></item></channel></rss>';
    mkdirSync(join(dual,'downloads',version),{recursive:true});
    writeFileSync(join(dual,'appcast.xml'),xml);
    writeFileSync(join(dual,'windows-v2.json'),manifest(version,body,next));
    writeFileSync(join(dual,'downloads',version,'Jot-Windows-x64.msi'),body);
    writeFileSync(join(dual,'downloads',name),dmg);
    writeFileSync(join(dual,'downloads/SHA256SUMS.txt'),hash(dmg)+'  '+name+'\n'+hash(body)+'  Jot-Windows-x64.msi\n');
    return ()=>planSwitch(base,dual,{...cfg,version,build});
  }
  function deploy({files,staged}) {
    for (const [name,bytes] of [...staged,...files]) {
      assert.ok(!['windows.json',fixed].includes(name));
      mkdirSync(dirname(join(base,name)),{recursive:true});
      writeFileSync(join(base,name),bytes);
    }
    assert.deepEqual(readFileSync(join(base,'windows.json')),oldManifest);
    assert.deepEqual(readFileSync(join(base,fixed)),first);
    assert.deepEqual(readFileSync(join(base,'downloads/0.3.1/Jot-Windows-x64.msi')),first);
  }
  const check=candidate('0.3.2','10');
  const initial=check();
  assert.deepEqual([...initial.staged.keys()].sort(),['downloads/0.3.1/Jot-Windows-x64.msi','downloads/0.3.2/Jot-Windows-x64.msi','downloads/Jot-0.3.2-preview.dmg']);
  const nextFeed=initial.files.get('windows-v2.json');
  const msiName='downloads/0.3.2/Jot-Windows-x64.msi';
  assert.throws(()=>verifyWindows(JSON.parse(nextFeed),initial.files.get(msiName),cfg),/签名/);
  writeFileSync(join(base,fixed),Buffer.from('wrong'));
  assert.throws(check,/校验和/);
  writeFileSync(join(base,fixed),first);
  writeFileSync(join(base,'windows.json'),manifest('0.3.2',first,old));
  assert.throws(check,/版本/);
  writeFileSync(join(base,'windows.json'),oldManifest);
  writeFileSync(join(base,'windows-v2.json'),nextFeed);
  assert.throws(check,/基线/);
  rmSync(join(base,'windows-v2.json'));
  const name=join(base,'downloads/Jot-0.3.2-preview.dmg');
  writeFileSync(name,'other');
  assert.throws(check,/同名/);
  rmSync(name);
  deploy(initial);
  assert.throws(check,/递增/);
  const again=candidate('0.3.3','11');
  const subsequent=again();
  assert.equal(subsequent.staged.size,2);
  writeFileSync(join(base,msiName),'broken');
  assert.throws(again,/长度|校验和/);
  writeFileSync(join(base,msiName),initial.files.get(msiName));
  writeFileSync(join(base,'downloads/0.3.1/Jot-Windows-x64.msi'),'broken');
  assert.throws(again,/历史/);
  deploy(initial);
  deploy(subsequent);
  assert.deepEqual(readFileSync(join(base,msiName)),initial.files.get(msiName));
  assert.equal(JSON.parse(readFileSync(join(base,'windows-v2.json'))).version,'0.3.3');
});
