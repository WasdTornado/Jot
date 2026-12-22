import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => readFileSync(path.resolve(root, file), 'utf8');
const installer = 'Jot-Windows-x64.msi';
const digest = data => createHash('sha256').update(data).digest('hex');
function check(ok, why) { if (!ok) throw Error(why); }
function signatureBytes(value, label) {
  // Node 的 Base64 解码会忽略非法字符，客户端只接受完整的标准编码。
  check(typeof value === 'string' && value.length === 88, label + '签名格式错误');
  const bytes = Buffer.from(value, 'base64');
  check(bytes.length === 64 && bytes.toString('base64') === value, label + '签名格式错误');
  return bytes;
}
function extract(text, re) {
  const matches = [...text.matchAll(new RegExp(re, 'g'))];
  check(matches.length === 1, '字段缺失或重复 ' + re);
  return matches[0][1];
}
// 0.3.1 只认识固定路径。升级后的客户端使用独立清单和每版唯一的路径。
export function windowsLayout(version, v2 = version!=='0.3.1') {
  check(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version), '下载版本无效');
  return !v2
    ? {feed:'windows.json',msi:'downloads/'+installer}
    : {feed:'windows-v2.json',msi:'downloads/'+version+'/'+installer};
}

export function versions() {
  const info = read('Native/App/Info.plist');
  const plist = key => extract(info, '<key>' + key + '</key>\\s*<string>([^<]+)</string>');
  const version = plist('CFBundleShortVersionString');
  const build = plist('CFBundleVersion');
  check(/^\d+\.\d+\.\d+$/.test(version) && /^[1-9]\d*$/.test(build), 'Mac 版本格式错误');
  const base = 'https://wasdtornado.github.io/Jot/';
  check(plist('SUFeedURL') === base + 'appcast.xml' && read('Windows/Jot/Updates.cs').includes('"' + base + '"'), '更新源地址不一致');
  check(extract(read('Windows/Jot/Jot.csproj'), /<Version>([^<]+)<\/Version>/) === version, 'Windows 客户端版本不匹配');
  check(extract(read('Windows/Jot.wxs'), /<Package\b[^>]*\bVersion="([^"]+)"/) === version, 'MSI 版本不匹配');
  check(extract(read('Windows/Jot/app.manifest'), /<assemblyIdentity\b[^>]*version="([^"]+)"/) === version + '.0', 'Windows 清单版本不匹配');
  check(read('Website/releases/' + version + '.html').includes('Jot ' + version), '缺少对应更新说明');
  return {version, build, base, macKey:plist('SUPublicEDKey'), winKey:read('Windows/update-public.pem'),v2Key:read('Windows/update-v2-public.pem')};
}

export function verifyWindows(manifest, data, {version,winKey}) {
  const {size,sha256,signature} = manifest;
  check(manifest.version === version, 'Windows 包版本不匹配');
  check(size === data.length && size > 0 && size <= 268435456, 'MSI 长度错误');
  check(sha256 === digest(data).toUpperCase(), 'MSI 校验和错误');
  const message = Buffer.from(['Jot-Windows-x64',version,size,sha256].join('\n'));
  check(verify('sha256', message, {key:winKey,dsaEncoding:'ieee-p1363'}, signatureBytes(signature,'Windows 更新')), 'Windows 更新签名错误');
}

function parseXml(xml) {
  // 延迟加载 Web 已有的 XML 解析器，版本预检可以在 npm ci 之前执行。
  const {JSDOM} = createRequire(new URL('../Web/package.json',import.meta.url))('jsdom');
  return new JSDOM(xml,{contentType:'application/xml'}).window.document;
}

export function verifyMacGroup(signed, group, appGroup, team) {
  // 应用标识也可能与组名同名，只有应用组数组中的值才授予共享容器访问权。
  const keys = [...parseXml(signed).querySelectorAll('plist > dict > key')]
    .filter(key => key.textContent === 'com.apple.security.application-groups');
  const groups = keys[0]?.nextElementSibling;
  check(group === appGroup && group === team + '.local.totnotes.core' && /^[A-Z0-9]{10}\.local\.totnotes\.core$/.test(group) &&
    keys.length === 1 && groups?.localName === 'array' &&
    [...groups.children].some(value => value.localName === 'string' && value.textContent === group),
    '主程序和小组件必须具有相同的共享容器授权');
}

export function verifyMac(xml, data, {version,build,base,macKey}, filename) {
  const doc = parseXml(xml);
  const ns = 'http://www.andymatuschak.org/xml-namespaces/sparkle';
  function unique(parent, name, namespace = null) {
    const nodes = parent.getElementsByTagNameNS(namespace,name);
    check(nodes.length === 1 && nodes[0].parentNode === parent, '更新源节点缺失、重复或位置错误 ' + name);
    return nodes[0];
  }
  const channel = unique(unique(doc,'rss'),'channel');
  const item = unique(channel,'item');
  const entry = unique(item,'enclosure');
  check(unique(item,'version',ns).textContent === build &&
    unique(item,'shortVersionString',ns).textContent === version, 'Mac 版本不匹配');
  check(entry.getAttribute('url') === base + 'downloads/' + filename, 'Mac 下载地址错误');
  check(entry.getAttribute('length') === String(data.length), 'DMG 长度错误');
  const signature = signatureBytes(entry.getAttributeNS(ns,'edSignature'),'Sparkle 更新');
  const key = createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:Buffer.from(macKey,'base64').toString('base64url')},format:'jwk'});
  check(verify(null, data, key, signature), 'Sparkle 更新签名错误');
}

export function verifyWindowsDirectory(dir, config, feed='windows-v2.json') {
  const json = readFileSync(path.join(dir,feed),'utf8');
  // 与 Windows 客户端下载清单的缓冲区上限保持一致。
  check(Buffer.byteLength(json) <= 16384, 'Windows 更新清单超过 16 KB');
  const manifest = JSON.parse(json);
  const data = readFileSync(path.join(dir,installer));
  verifyWindows(manifest,data,config);
  const sums = readFileSync(path.join(dir,'SHA256SUMS.txt'),'utf8').trim();
  check(sums === manifest.sha256.toLowerCase() + '  ' + installer, 'MSI 校验和文件与安装包不一致');
  return {json,data};
}
// 官网预览只打入白名单文件，写盘时复用已验签的字节，避免复制到同名旧包。
export function readDualPreview(dir,config=versions()) {
  const name='Jot-'+config.version+'-preview.dmg';
  const modern=config.version!=='0.3.1' || existsSync(path.join(dir,'windows-v2.json'));
  const {feed,msi}=windowsLayout(config.version,modern);
  const files=new Map(['appcast.xml',feed,'downloads/'+name,msi,'downloads/SHA256SUMS.txt']
    .map(file=>[file,readFileSync(path.join(dir,file))]));
  const dm=files.get('downloads/'+name),win=files.get(msi);
  const xml=files.get('appcast.xml').toString('utf8');
  verifyMac(xml,dm,config,name);
  const manifest=files.get(feed);
  check(manifest.length<=16384,'Windows 更新清单超过 16 KB');
  verifyWindows(JSON.parse(manifest.toString('utf8')),win,modern ? {...config,winKey:config.v2Key} : config);
  const expected=digest(dm)+'  '+name+'\n'+digest(win)+'  '+installer;
  check(files.get('downloads/SHA256SUMS.txt').toString('utf8').trim().replaceAll('\r\n','\n')===expected,'双端校验和文件与安装包不一致');
  return {files,version:config.version,feed,msi};
}
function mac(dir, config) {
  const xml = read(path.join(dir,'appcast.xml'));
  const names = ['.dmg','-preview.dmg'].map(suffix => 'Jot-' + config.version + suffix)
    .filter(name => existsSync(path.join(dir,name)));
  check(names.length === 1, 'Mac 独立打包目录必须包含一个对应版本的 DMG');
  const [name] = names;
  const data = readFileSync(path.join(dir,name));
  verifyMac(xml,data,config,name);
  check(read(path.join(dir,'SHA256SUMS.txt')).trim() === digest(data) + '  ' + name, 'DMG 校验和错误');
  return {xml,name,data};
}
function run() {
  const [action, first, second] = process.argv.slice(2);
  const config = versions();
  console.log('Jot ' + config.version + ' · Mac Build ' + config.build + ' · Windows x64');
  if (action === 'check') return;
  if (action === 'mac-preview') {
    check(process.platform === 'darwin', '请在 Mac 上打包');
    const env = {...process.env, JOTLET_UNIVERSAL:'1', JOTLET_UPDATE_DOWNLOAD_URL:config.base+'downloads/'};
    check(env.JOT_WIDGET_TEAM && (env.JOTLET_SIGN_IDENTITY || env.JOT_LOCAL_SIGN_IDENTITY), '请指定签名身份和 JOT_WIDGET_TEAM');
    for (const file of ['scripts/test.mjs','scripts/build.mjs']) {
      execFileSync(process.execPath,[file],{env,stdio:'inherit'});
    }
    const log = execFileSync(process.execPath,['scripts/package-dmg.mjs','--isolated','--preview','--sign-updates'],
      {env,encoding:'utf8',stdio:['ignore','pipe','inherit']});
    const dmg = log.trim().split('\n').at(-1);
    mac(path.dirname(dmg),config);
    execFileSync('hdiutil',['verify',dmg],{stdio:'pipe'});
    return console.log('本地预览包通过校验 '+dmg);
  }
  if (action === 'windows') {
    verifyWindowsDirectory(first || 'dist',{...config,winKey:config.v2Key});
    return console.log('Windows 更新签名和安装包通过校验');
  }
  if (['mac','assemble','assemble-cloud'].includes(action)) {
    check(first, '请指定本次 Mac 独立打包目录');
    const m = mac(first,config);
    if (process.platform === 'darwin') execFileSync('hdiutil',['verify',path.join(first,m.name)],{stdio:'pipe'});
    console.log(m.name + ' 更新签名和安装包通过校验');
    if (action === 'mac') return;
    check(second,'缺少 Windows 交接目录，未组装双端文件');
    const modern = action === 'assemble-cloud';
    check(modern || config.version==='0.3.1','新版请使用 assemble-cloud，assemble 仅供核对 0.3.1 历史原件');
    const {feed,msi}=windowsLayout(config.version,modern);
    const w = verifyWindowsDirectory(second,modern ? {...config,winKey:config.v2Key} : config,feed);
    // 验签所用字节直接写入，避免检查后又复制到另一个同名包。
    mkdirSync('dist',{recursive:true});
    const out = mkdtempSync('dist/dual-' + config.version + '-');
    mkdirSync(path.dirname(path.join(out,msi)),{recursive:true});
    writeFileSync(out + '/downloads/' + m.name,m.data);
    writeFileSync(path.join(out,msi),w.data);
    writeFileSync(out + '/downloads/SHA256SUMS.txt',digest(m.data)+'  '+m.name+'\n'+digest(w.data)+'  '+installer+'\n');
    writeFileSync(out + '/appcast.xml',m.xml);
    writeFileSync(path.join(out,feed),w.json);
    return console.log('仅生成离线候选文件 ' + out);
  }
  throw Error('用法 node scripts/release.mjs check | mac-preview | mac <目录> | windows <目录> | assemble <旧版Mac目录> <旧版Windows目录> | assemble-cloud <Mac目录> <已签名Windows目录>');
}
if (import.meta.main) {
  process.chdir(root);
  try { run(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
