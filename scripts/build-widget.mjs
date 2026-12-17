import { mkdir, copyFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// macOS 使用以团队 ID 开头的共享容器。临时签名构建只做编译验证，不授予容器权限。
export async function buildWidget({root, contents, sdk, env, architectures, identity, preview, team, timestamp}) {
  const exec = (name,args) => execFileSync(name,args,{env,encoding:'utf8'}).trim();
  const bundleID = preview ? 'local.totnotes.preview' : 'local.totnotes.core';
  const group = team ? team + '.' + bundleID : '';
  if (group && (!/^[A-Z0-9]{10}$/.test(team) || identity === '-')) throw Error('小组件共享要求匹配的签名身份和团队 ID');
  const work = path.join(root,'.build','widget');
  const target = path.join(contents,'PlugIns/JotWidget.appex');
  const resources = path.join(target,'Contents/Resources');
  const binary = path.join(target,'Contents/MacOS/JotWidget');
  for (const dir of [work,resources,path.dirname(binary)]) await mkdir(dir,{recursive:true});
  const parent = path.join(contents,'Info.plist');
  const info = path.join(target,'Contents/Info.plist');
  await copyFile(path.join(root,'Native/Widget/Info.plist'),info);
  if (preview) {
    exec('plutil',['-replace','CFBundleIdentifier','-string',bundleID+'.widget',info]);
    exec('plutil',['-replace','CFBundleDisplayName','-string','Jot 体验版',info]);
  }
  for (const key of ['CFBundleShortVersionString','CFBundleVersion']) {
    const value = exec('plutil',['-extract',key,'raw','-o','-',parent]);
    exec('plutil',['-insert',key,'-string',value,info]);
  }
  if (group) for (const file of [parent,info]) exec('plutil',['-insert','JotGroup','-string',group,file]);
  const skins = path.join(root,'Web/assets/skins');
  for (const name of await readdir(skins)) if (name.endsWith('.webp')) await copyFile(path.join(skins,name),path.join(resources,name));
  const sources = ['Core/PageDigest','Core/WidgetSnapshot','Widget/JotWidget'].map(n=>path.join(root,'Native',n+'.swift'));
  const binaries = [];
  const protocols = path.join(work,'protocols.json');
  const values = path.join(work,'JotWidget.swiftconstvalues');
  await writeFile(protocols,JSON.stringify(['AppIntent','WidgetConfigurationIntent','AppEntity','EntityQuery','AppEnum','AppIntentsPackage','AppShortcutsProvider']));
  for (const arch of architectures) {
    const output = path.join(work,'JotWidget-'+arch);
    binaries.push(output);
    // 由系统扩展入口建立 XPC 会话，再交给 SwiftUI 的 @main 描述组件。
    exec('xcrun',['swiftc','-swift-version','5','-O','-whole-module-optimization','-module-name','JotWidget','-application-extension',
      '-Xlinker','-e','-Xlinker','_NSExtensionMain','-lextension',
      '-D','JOT_WIDGET','-parse-as-library','-target',arch+'-apple-macos14.0','-sdk',sdk,
      '-emit-const-values-path',values,'-const-gather-protocols-list',protocols,...sources,'-o',output]);
  }
  exec('lipo',['-create',...binaries,'-output',binary]);
  // AppIntentConfiguration 需要配置元数据，单独链接 Swift 二进制无法在图库内选择页。
  await writeFile(path.join(work,'sources'),sources.join('\n')+'\n');
  await writeFile(path.join(work,'values'),values+'\n');
  const version = exec('xcodebuild',['-version']).split(/\s+/).at(-1);
  const toolchain = path.resolve(exec('xcrun',['--find','swiftc']),'../../..');
  exec('xcrun',['appintentsmetadataprocessor','--output',resources,'--toolchain-dir',toolchain,'--module-name','JotWidget',
    '--sdk-root',sdk,'--xcode-version',version,'--platform-family','macOS','--deployment-target','14.0',
    '--target-triple',architectures.at(-1)+'-apple-macos14.0','--source-file-list',path.join(work,'sources'),
    '--swift-const-vals-list',path.join(work,'values')]);
  const entitlements = async widget => {
    const file = path.join(work,widget?'widget.plist':'app.plist');
    exec('plutil',['-create','xml1',file]);
    if (widget) exec('plutil',['-insert','com\\.apple\\.security\\.app-sandbox','-bool','YES',file]);
    if (group) exec('plutil',['-insert','com\\.apple\\.security\\.application-groups','-json',JSON.stringify([group]),file]);
    return ['--entitlements',file];
  };
  exec('codesign',['--force','--sign',identity,...timestamp,...await entitlements(true),target]);
  if (group) {
    const details = exec('codesign',['-d','--entitlements','-',target]);
    if (!details.includes(group)) throw Error('小组件缺少共享容器授权');
  }
  return group ? await entitlements(false) : [];
}
