import { build } from '../Web/node_modules/esbuild/lib/main.js';
import { ensureSparkle } from './sparkle.mjs';
import { mkdtempSync, readdirSync, cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const temp = mkdtempSync(path.join(tmpdir(),'jot-features-'));
const env = {...process.env, DEVELOPER_DIR:process.env.DEVELOPER_DIR ?? '/Applications/Xcode.app/Contents/Developer', TOT_NOTES_DATA_DIR:path.join(temp,'notes')};
try {
  const sparkle = await ensureSparkle();
  const sources = ['Native/Core','Native/App'].flatMap(dir=>readdirSync(dir).filter(f=>f.endsWith('.swift')&&f!=='main.swift').map(f=>path.join(dir,f)));
  const contents = path.join(temp,'FeaturesCheck.app/Contents');
  const resources = path.join(contents,'Resources');
  const executable = path.join(contents,'MacOS/FeaturesCheck');
  mkdirSync(path.dirname(executable),{recursive:true});
  mkdirSync(resources,{recursive:true});
  const version = execFileSync('plutil',['-extract','CFBundleShortVersionString','raw','-o','-','Native/App/Info.plist'],{encoding:'utf8'}).trim();
  writeFileSync(path.join(resources,'index.html'),readFileSync('Web/index.html','utf8').replaceAll('__APP_VERSION__',version));
  for (const file of ['src/style.css','src/appearance.css','assets']) {
    cpSync('Web/'+file,path.join(resources,path.basename(file)),{recursive:true});
  }
  await build({entryPoints:['Web/src/main.ts'],bundle:true,format:'iife',target:'safari17',outfile:path.join(resources,'editor.js')});
  execFileSync('xcrun',['swiftc','-F',sparkle,'-framework','Sparkle','-Xlinker','-rpath','-Xlinker',sparkle,...sources,'Tests/FeaturesHarness/main.swift','-o',executable],{env,stdio:'inherit'});
  execFileSync(executable,[],{env,stdio:'inherit',timeout:40000});
} finally { rmSync(temp,{recursive:true,force:true}); }
