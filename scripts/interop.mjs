import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,mkdtempSync,rmSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const onlyWin = process.argv.includes('--windows');
const run = (cmd,args) => execFileSync(cmd,args,{stdio:'inherit'});
const dir = mkdtempSync(join(tmpdir(),'jot-interop-'));
const read = path => JSON.parse(readFileSync(path,'utf8'));
const write = (name,value) => {
  const file = join(dir,name+'.json');
  writeFileSync(file,JSON.stringify(value));
  return file;
};
const date = '2026-12-21T05:45:00.1234567+00:00';
const text = value => ({type:'text',text:value});
const para = value => ({type:'paragraph',content:[text(value)]});
const doc = {type:'doc',content:[
  {type:'heading',attrs:{level:2},content:[text('一念闪 ✨')]},
  {type:'paragraph',content:[{...text('中文 é 👩🏻‍💻'),marks:[{type:'bold'},{type:'underline'}]}]},
  {type:'taskList',content:[{type:'taskItem',attrs:{checked:false},content:[para('买咖啡'),
    {type:'taskList',content:[{type:'taskItem',attrs:{checked:true},content:[para('带杯子')]}]}]}]},
  {type:'codeBlock',content:[text('print("hello")')]}
]};
const notes = Array.from({length:7},(_,i)=>({pageID:'page-'+(i+1),schemaVersion:1,revision:i+1,updatedAt:date,
  selection:{anchor:1,head:1,scrollTop:12.5},document:i===0 ? doc : {type:'doc',content:[i===6?{type:'paragraph'}:para('第 '+(i+1)+' 页')]}}));
const sample = {format:'tot-notes-backup',version:1,createdAt:date,pageNames:{'page-1':'出行 🌸','page-7':'留白'},notes,
  filedPages:[{id:'fc160730-38c0-4bcc-86a4-f215cad9120f',title:'上周计划',date,snapshot:notes[0]}]};
// 恢复后本机可生成新修订号、时间和大小写不同的 UUID。
function comparable(backup) {
  const note = ({schemaVersion,pageID,selection,document}) => ({schemaVersion,pageID,selection,document});
  return {format:backup.format,version:backup.version,pageNames:backup.pageNames,
    notes:backup.notes.map(note).sort((a,b)=>a.pageID.localeCompare(b.pageID)),
    filedPages:backup.filedPages?.map(f=>({id:f.id.toLowerCase(),title:f.title,date:Math.floor(Date.parse(f.date)/1000),snapshot:note(f.snapshot)}))};
}
try {
  const mac = [join(dir,'mac')];
  if (!onlyWin) run('xcrun',['swiftc','-parse-as-library',...readdirSync('Native/Core').filter(f=>f.endsWith('.swift')).map(f=>'Native/Core/'+f),'Tests/Interop/Archive.swift','-o',mac[0]]);
  run('dotnet',['build','Windows/Interop','-c','Release','--nologo']);
  const win = ['dotnet','Windows/Interop/bin/Release/net10.0/Interop.dll'];
  const seed = write('seed',sample);
  const out = 'dist/interop';
  mkdirSync(out,{recursive:true});
  function check(command,source,label,expected=sample,reject=false) {
    const dest = join(dir,label+'.json');
    const [tool,...args] = command;
    const result = spawnSync(tool,[...args,join(dir,command===mac?'swift':'csharp','notes'),source,dest],{encoding:'utf8'});
    if (result.error) throw result.error;
    assert.equal(result.status,reject?1:0,label+' '+result.stderr+result.stdout);
    if (!reject) assert.deepEqual(comparable(read(dest)),comparable(expected));
    console.log('通过 '+label);
    return dest;
  }
  const a = onlyWin ? (process.argv[3] || seed) : check(mac,seed,'Mac');
  const b = check(win,a,onlyWin && !process.argv[3] ? 'Windows-seed' : 'Mac-to-Windows');
  const c = check(win,seed,'Windows');
  if (!onlyWin) {
    check(mac,b,'Mac-Windows-Mac');
    const d = check(mac,c,'Windows-to-Mac');
    check(win,d,'Windows-Mac-Windows');
    copyFileSync(a,out+'/mac-backup.json');
  }
  copyFileSync(c,out+'/windows-backup.json');
  const legacy = write('legacy',{...sample,filedPages:undefined});
  const empty = {...sample,filedPages:[]};
  const changed = structuredClone(sample);
  changed.notes[0].document.content[2].content[0].attrs.checked = true;
  changed.pageNames['page-1']='已完成';
  for (const [name,cmd] of onlyWin ? [['Windows',win]] : [['Mac',mac],['Windows',win]]) {
    check(cmd,legacy,name+'-旧备份保留本地归档');
    check(cmd,write('empty',empty),name+'-空数组清空归档',empty);
    check(cmd,write('change',changed),name+'-改名与勾选待办',changed);
    check(cmd,write('bad',{...sample,notes:notes.slice(1)}),name+'-拒绝缺页',null,true);
    check(cmd,write('new',{...sample,version:2}),name+'-拒绝未来版本',null,true);
  }
} finally {
  rmSync(dir,{recursive:true,force:true});
}
