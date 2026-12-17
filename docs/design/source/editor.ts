// 设计稿专用内存宿主。编辑、排版、切页和引导均使用产品入口。
import { defaultSettings, pages, pageName, type AppSettings } from '../../../Web/src/pages';
import { parseMarkdown } from '../../../Web/src/markdown';
import { digest } from '../../../Website/demo-store';
import { describeNote } from '../../../Web/src/notePresentation';
import { skins } from '../../../Web/src/skinPicker';
import type { NoteSnapshot } from '../../../Web/src/types';

declare const platformDefaults: Partial<AppSettings>;
const copy = structuredClone;
const sample = [
  '# 光影练习\n\n清早去拍码头边的渔船。\n\n> 记得留一张给水面的倒影。',
  '# 本周交付\n\n- [x] 确定封面照片\n- [ ] 整理第二批样片\n- [ ] 发给设计师',
  '# 海边的周六\n\n06:40 在东岸码头集合，等一场日出。\n\n- [x] 给相机充电\n- [ ] 带上长焦镜头\n- [ ] 路上买两份早餐',
  '# 读到这里\n\n> 水面很平，天光一点点漫了进来。', '',
  '# 展览的名字\n\n潮汐来信，或者，岛屿的早晨。', '# 采购清单\n\n- [ ] 咖啡豆\n- [ ] 一束白色洋桔梗',
];
const timestamp = () => new Date().toISOString();
const notes = new Map<string, NoteSnapshot>();
pages.forEach(({id},i) => notes.set(id, {
  schemaVersion:1, pageID:id, revision:1, updatedAt:timestamp(), selection:{anchor:1,head:1},
  document:sample[i] ? parseMarkdown(sample[i]) : blank()
}));
function blank() { return {type:'doc',content:[{type:'paragraph'}]}; }
let settings: AppSettings = copy({...defaultSettings,...platformDefaults,theme:'light',guideSeen:true});
const history = new Map<string, NoteSnapshot[]>();
const filed = new Map<string,{id:string;date:string;title:string;snapshot:NoteSnapshot}>();
let serial = 0;
function preserve(title:string, snapshot:NoteSnapshot) {
  const id = String(++serial);
  filed.set(id, {id,date:timestamp(),title,snapshot:copy(snapshot)});
  return id;
}
history.set('page-1',[{...notes.get('page-1')!, revision:0, document:parseMarkdown('# 海边的周六\n\n早晨在东岸码头集合。')}]);
preserve('第一次出海',{...notes.get('page-1')!, document:parseMarkdown('# 第一次出海\n\n海上起雾了。下次早点到。')});
function save(note:NoteSnapshot) {
  const last = notes.get(note.pageID)!;
  if (last.revision > note.revision) return {pageID:last.pageID,revision:last.revision,ignored:true};
  if (JSON.stringify(last.document)!==JSON.stringify(note.document)) {
    history.set(note.pageID,[last,...history.get(note.pageID)??[]].slice(0,10));
  }
  notes.set(note.pageID,copy(note));
  return {pageID:note.pageID,revision:note.revision,ignored:false};
}
function restore(next:NoteSnapshot,current:NoteSnapshot) {
  const note = {...next,revision:current.revision+1,updatedAt:timestamp()};
  save(note);
  return note;
}
// 备份演示只使用本页样例，与客户端共用预览、确认和编辑器切换流程。
function archive() {
  return copy({format:'tot-notes-backup', version:1, createdAt:timestamp(),
    notes:[...notes.values()], pageNames:settings.pageNames, filedPages:[...filed.values()]});
}
let exported=archive(), preview:ReturnType<typeof archive>|undefined;
const send = (type:string,data={}) => parent.postMessage({type,...data},'*');
const load = (id:string) => ({snapshot:copy(notes.get(id)),recovered:false});
function handle({type,payload:p}:any) {
  const current = notes.get(p?.pageID);
  switch(type) {
    case 'ready': return {...load(settings.pageID),settings};
    case 'editorReady': send('ready',{skins,pages}); return;
    case 'loadPage': return load(p.pageID);
    case 'listPages': return pages.map(({id})=>({pageID:id,...load(id)}));
    case 'save': return save(p);
    case 'setSettings': settings=copy(p); return settings;
    case 'beginDrag': case 'keyCapture': return;
    case 'checkForUpdates': send('updates'); return;
    case 'setShortcut':
      if (p.action==='global') settings.hotKey=copy(p.key);
      else settings.shortcuts[p.action as keyof AppSettings['shortcuts']]=copy(p.key);
      return settings;
    case 'turnPage':
    case 'restoreFiledPage': {
      if (!current || current.revision!==p.expectedRevision) throw Error('请返回原页重试');
      if (type==='turnPage') {
        if (!describeNote(current.document).hasContent) throw Error('空白页无需归档');
        return {id:preserve(p.title,current),snapshot:restore({...current,document:blank(),selection:{anchor:1,head:1}},current)};
      }
      const entry=filed.get(p.id);
      if (entry?.snapshot.pageID!==current.pageID) throw Error('归档已变化');
      if (describeNote(current.document).hasContent) preserve('恢复前 · '+entry.title,current);
      if (p.undo) filed.delete(p.id);
      return restore(entry.snapshot,current);
    }
    case 'exportArchive': exported=archive(); send('exported'); return;
    case 'chooseArchive': preview=copy(exported); return {token:'sample',archive:preview};
    case 'discardArchive': preview=undefined; return;
    case 'restoreArchive': {
      if (!preview || p.token!=='sample') throw Error('请重新预览备份');
      const restored=preview;
      preview=undefined;
      history.clear(); filed.clear();
      for (const note of restored.notes) notes.set(note.pageID,copy(note));
      for (const entry of restored.filedPages) filed.set(entry.id,copy(entry));
      settings.pageNames=copy(restored.pageNames);
      return restored;
    }
    case 'deleteFiledPage':
      if (!filed.delete(p.id)) throw Error('找不到该归档');
      return;
    case 'listFiledPages': return [...filed.values()].reverse();
    case 'listHistory': return (history.get(p.pageID)??[]).map((snapshot,i)=>({id:String(i),snapshot}));
    case 'restoreHistory': return restore(history.get(p.pageID)![Number(p.backupID)],current!);
    case 'loginStatus': return {enabled:false,qa:true};
    case 'toggleWindowMode': send('float'); return;
    case 'hide': case 'quit': case 'collapseNote':
      window.totNotes.receive({type:'requestFlush',requestID:type}); return;
    case 'previewSkin': case 'windowDragRegion': case 'usageActivity': case 'checkpoint': return;
    case 'refreshWidget': send('refresh'); return;
    default: send('native'); return;
  }
}
window.webkit={messageHandlers:{notes:{postMessage:(raw:unknown)=>{
  const message=raw as {type:string;requestID:string;ok?:boolean};
  if(message.type==='flushResult') {
    if(message.ok) send(message.requestID==='collapseNote'?'strip':'hide');
    return;
  }
  const reply=(payload?:unknown,error?:string)=>queueMicrotask(()=>window.totNotes.receive({
    type:'result',requestID:message.requestID,ok:!error,payload:copy(payload),error
  }));
  try { reply(handle(message)); } catch(error) { reply(undefined,String(error)); }
}}}};
Object.assign(window,{samplePages:()=>pages.map(page=>({
  ...page,name:pageName(settings,page.id),...digest(notes.get(page.id)!)
}))});
void import('../../../Web/src/main');
