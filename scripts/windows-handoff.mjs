import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, copyFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {versions} from './release.mjs';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const {version} = versions();
const doc = 'WINDOWS.md';
mkdirSync('dist',{recursive:true});
const archive = resolve(mkdtempSync('dist/windows-handoff-'),'Jot-' + version + '-Windows-Handoff.zip');
const temp = mkdtempSync(join(tmpdir(),'jot-source-'));
try {
  // 使用白名单，仅包含本次构建所需的跟踪文件与明确列出的新文件。
  const files = execFileSync('git',['ls-files','-z','Web','Windows','Analytics/schema.sql','scripts/analytics-config.mjs','Analytics/worker.mjs','Analytics/worker.test.mjs','scripts/windows.ps1','scripts/build-windows.mjs','Native/App/Info.plist',
    'Assets/AppIcon/preview-256.png','AGENTS.md','WINDOWS.md','Website/analytics.js','Website/quick-panels.js','Website/demo-store.ts','Website/demo.ts'],{encoding:'utf8'}).split('\0').filter(Boolean);
  files.push('scripts/interop.mjs','Windows/Interop/Interop.csproj','Windows/Interop/Program.cs',
    'scripts/release.mjs','scripts/release.test.mjs','scripts/preview.mjs','scripts/preview-pages.mjs',
    'scripts/cloud-windows.mjs','docs/preview-automation.md','scripts/windows-release.ps1','scripts/package-windows.cmd',
    'Website/releases/'+version+'.html','Website/download.html','Website/platform-preview.js',
    'Website/install-guide.js','Website/experience/motion.js','Website/experience/placement.js');
  const put = (from,to=from)=>{
    mkdirSync(dirname(join(temp,to)),{recursive:true});
    copyFileSync(from,join(temp,to));
  };
  for (const file of new Set(files)) put(file);
  put(doc,'START-HERE.md');
  put('fixtures/mac-backup.json');
  writeFileSync(join(temp,'BASELINE.txt'),execFileSync('git',['rev-parse','HEAD']));
  const zip = temp+'.zip';
  execFileSync('zip',['-q','-X','-r',zip,'.'],{cwd:temp});
  try {
    execFileSync('unzip',['-tq',zip]);
    copyFileSync(zip,archive);
  } finally { rmSync(zip,{force:true}); }
  console.log(archive);
  console.log(createHash('sha256').update(readFileSync(archive)).digest('hex'));
} finally { rmSync(temp,{recursive:true,force:true}); }
