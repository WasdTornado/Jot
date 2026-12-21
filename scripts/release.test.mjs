import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {verifyWindows,verifyMac,versions} from './release.mjs';

test('双端版本及更新说明一致', () => versions());
test('Windows 安装包、长度、版本或签名变动时停止交付', () => {
  const {publicKey, privateKey} = generateKeyPairSync('ec',{namedCurve:'P-256'});
  const config = {version:'1.2.3',winKey:publicKey};
  const bytes = Buffer.from('本地测试');
  const sha256 = createHash('sha256').update(bytes).digest('hex').toUpperCase();
  const message = Buffer.from(['Jot-Windows-x64',config.version,bytes.length,sha256].join('\n'));
  const signature = sign('sha256',message,{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64');
  const json = {version:config.version,size:bytes.length,sha256,signature};
  verifyWindows(json,bytes,config);
  assert.throws(()=>verifyWindows(json,Buffer.from('包已损坏'),config),/校验和/);
  for (const change of [{version:'0.4.7'},{size:0},{signature:Buffer.alloc(64).toString('base64')}]) {
    assert.throws(()=>verifyWindows({...json,...change},bytes,config));
  }
});
test('Mac 拒绝错包、错误路径、旧构建以及混合更新源', () => {
  const {publicKey,privateKey} = generateKeyPairSync('ed25519');
  const config = {version:'1.2.3',build:'9',base:'https://example.org/',macKey:publicKey.export({format:'jwk'}).x};
  const bytes = Buffer.from('demo');
  const xml = '<item><sparkle:version>9</sparkle:version><sparkle:shortVersionString>1.2.3</sparkle:shortVersionString>' +
    '<enclosure url="https://example.org/downloads/file.dmg" length="4" sparkle:edSignature="' + sign(null,bytes,privateKey).toString('base64') + '"/></item>';
  const check = (feed,data=bytes)=>verifyMac(feed,data,config,'file.dmg');
  check(xml);
  assert.throws(()=>check(xml,Buffer.from('test')),/签名/);
  for (const feed of [xml+ xml,xml.replace('>9<','>8<'),xml.replace('/downloads/','/bad/')]) assert.throws(()=>check(feed));
});
