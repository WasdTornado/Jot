import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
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
  const manifest=join(dir,'windows.json');
  const sums=join(dir,'SHA256SUMS.txt');
  writeFileSync(join(dir,name),bytes);
  writeFileSync(manifest,JSON.stringify(json));
  const check=()=>verifyWindowsDirectory(dir,config);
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

test('只有原 Windows 密钥为同一份过渡安装包签名才允许首次切换，此后冻结兼容文件',async()=>{
  const {legacyFiles}=await import('./preview-pages.mjs');
  const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'});
  const config={version:'0.3.2',winKey:publicKey};
  const signed=(version,msi,key=privateKey)=>{
    const sha256=createHash('sha256').update(msi).digest('hex').toUpperCase();
    const payload=Buffer.from(['Jot-Windows-x64',version,msi.length,sha256].join('\n'));
    const signature=sign('sha256',payload,{key,dsaEncoding:'ieee-p1363'}).toString('base64');
    return Buffer.from(JSON.stringify({version,size:msi.length,sha256,signature}));
  };
  const msi=Buffer.from('old'), next=Buffer.from('new');
  const old={msi,manifest:signed('0.3.1',msi)};
  const bridge=signed(config.version,next);
  assert.throws(()=>legacyFiles(old,next,null,config),/原 Windows/);
  assert.throws(()=>legacyFiles(old,msi,bridge,config),/校验和/);
  const different=generateKeyPairSync('ec',{namedCurve:'P-256'});
  assert.throws(()=>legacyFiles(old,next,signed(config.version,next,different.privateKey),config),/签名/);
  const frozen=legacyFiles(old,next,bridge,config);
  assert.deepEqual(frozen,{manifest:bridge,msi:next});
  assert.equal(legacyFiles(frozen,Buffer.from('0.3.3'),null,{...config,version:'0.3.3'}),frozen);
  assert.throws(()=>legacyFiles(frozen,next,bridge,config),/不得再次覆盖/);
});

test('过渡演练：预置时只添版本化文件，重复发布被拦截，旧版和新版各自验签',async t=>{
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
  const first=Buffer.from('first'), msi=Buffer.from('msi'), dmg=Buffer.from('dmg');
  mkdirSync(join(base,'downloads'));
  mkdirSync(join(dual,'downloads/0.3.2'),{recursive:true});
  writeFileSync(join(base,'windows.json'),manifest('0.3.1',first,old));
  writeFileSync(join(base,'downloads/Jot-Windows-x64.msi'),first);
  const info=(v,b)=>'<sparkle:shortVersionString>'+v+'</sparkle:shortVersionString><sparkle:version>'+b+'</sparkle:version>';
  writeFileSync(join(base,'appcast.xml'),info('0.3.1',9));
  const update='<rss xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle"><channel><item>'+info('0.3.2',10)+
    '<enclosure url="https://example.org/downloads/Jot-0.3.2-preview.dmg" length="3" sparkle:edSignature="'+
    sign(null,dmg,mac.privateKey).toString('base64')+'"/></item></channel></rss>';
  writeFileSync(join(dual,'appcast.xml'),update);
  writeFileSync(join(dual,'windows-v2.json'),manifest('0.3.2',msi,next));
  writeFileSync(join(dual,'downloads/0.3.2/Jot-Windows-x64.msi'),msi);
  writeFileSync(join(dual,'downloads/Jot-0.3.2-preview.dmg'),dmg);
  writeFileSync(join(dual,'downloads/SHA256SUMS.txt'),hash(dmg)+'  Jot-0.3.2-preview.dmg\n'+hash(msi)+'  Jot-Windows-x64.msi\n');
  const bridge=manifest('0.3.2',msi,old);
  const {files,staged}=planSwitch(base,dual,bridge,cfg);
  assert.deepEqual([...staged.keys()].sort(),['downloads/0.3.1/Jot-Windows-x64.msi','downloads/0.3.2/Jot-Windows-x64.msi','downloads/Jot-0.3.2-preview.dmg']);
  assert.deepEqual(readFileSync(join(base,'downloads/Jot-Windows-x64.msi')),first);
  verifyWindows(JSON.parse(files.get('windows.json')),files.get('downloads/Jot-Windows-x64.msi'),cfg);
  assert.throws(()=>verifyWindows(JSON.parse(files.get('windows-v2.json')),msi,cfg),/签名/);
  writeFileSync(join(base,'downloads/Jot-0.3.2-preview.dmg'),'other');
  assert.throws(()=>planSwitch(base,dual,bridge,cfg),/同名/);
  writeFileSync(join(base,'appcast.xml'),update);
  assert.throws(()=>planSwitch(base,dual,bridge,cfg),/递增/);
});
