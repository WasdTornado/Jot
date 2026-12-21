import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyWindows,verifyWindowsDirectory,verifyMac,verifyMacGroup,versions} from './release.mjs';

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
  verifyMacGroup(valid,group,group);
  for (const bad of [plist('<array/>'),plist(value),plist('<array><string>other</string></array>')]) {
    assert.throws(()=>verifyMacGroup(bad,group,group),/共享容器/);
  }
  assert.throws(()=>verifyMacGroup(valid,group,'OTHER12345.local.totnotes.core'),/共享容器/);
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
