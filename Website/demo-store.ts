import { defaultSettings, pages, pageName, type AppSettings } from '../Web/src/pages';
import type { NoteSnapshot } from '../Web/src/types';
import { parseMarkdown } from '../Web/src/markdown';
import { describeNote } from '../Web/src/notePresentation';

const englishSamples = [
 '# A little project\n\nA pocket guide to the quietest spots in the city.\n\n> Start with the riverside bookshop.',
 '# Today’s priorities\n\n- [x] Recap our three decisions\n- [ ] Sketch the launch page\n- [ ] Share the draft with Ada',
 '# A slow Saturday\n\n- [x] Water the plants by the window\n- [ ] Pick up the film from the lab\n- [ ] Buy tulips on the way home\n\n> Leave room for a little detour.',
 '# A line worth keeping\n\n> Notice the light on the windowsill.\n\nPick up a collection of essays next time.',
 '# A letter to an old friend\n\nIt’s been a while. I was just thinking about our walk by the lake…',
 '# In passing\n\nA patch of sunlight fell across the open book.',
 '# The weekend\n\n- [ ] Try the new café\n- [ ] Walk a different route\n- [ ] Call home',
];
const samples = [
 '# 把一闪而过的念头留下\n\n一本关于日常小事的书。\n\n> 有些想法，写下来才会长大。',
 '# 今天，专注这几件事\n\n- [x] 整理会议里的三个决定\n- [ ] 把新想法写进方案\n- [ ] 下班前收好今天的尾巴',
 '# 今天，慢慢来。\n\n- [x] 给窗边的绿植浇水\n- [ ] 读完书里的一个章节\n- [ ] 下班路上，买一束花\n\n> 也记得给自己留一点空白。',
 '# 读到这里，想记一句\n\n> 生活的细节，值得慢慢读。\n\n下次去书店，挑一本没读过的散文。',
 '# 还没写完，也没关系\n\n嗨，好久不见。\n\n突然想起上次一起散步的那个傍晚……',
 '# 不急着整理的想法\n\n窗外的光，刚好落在书页上。\n\n> 留一页，给没有名字的念头。',
 '# 把周末留给自己\n\n- [ ] 去附近的新咖啡店\n- [ ] 找条没走过的散步路线\n- [ ] 给家里打个电话',
];
// 对齐 Mac 的 PageDigest，标题不包含待办，待办序号按原文顺序计数。
export function digest(snapshot:NoteSnapshot) {
 type JSONContent = NoteSnapshot['document'];
 const lines:string[] = [];
 const tasks:{index:number;text:string;done:boolean}[] = [];
 let remaining = 0, index = 0;
 const text = (node:JSONContent):string => node.text ?? node.content?.map(text).join('') ?? '';
 function visit(node:JSONContent, inTask = false) {
  if (node.type === 'taskItem') {
   const done = node.attrs?.checked === true;
   if (!done) remaining++;
   const item = {index:index++,done,text:Array.from(text(node.content?.[0] ?? {})).slice(0,96).join('') || '未命名待办'};
   if (tasks.length === 8 && !done) {
    const completed = tasks.map(task => task.done).lastIndexOf(true);
    if (completed >= 0) tasks.splice(completed,1);
   }
   if (tasks.length < 8) tasks.push(item);
   inTask = true;
  }
  if (['paragraph','heading','codeBlock'].includes(node.type ?? '')) {
   if (!inTask && lines.length < 3) {
    const line = text(node).trim();
    if (line) lines.push(Array.from(line).slice(0,100).join(''));
   }
   return;
  }
  node.content?.forEach(child => visit(child,inTask));
 }
 visit(snapshot.document);
 // 中号小组件先展示未完成项，保留正文中的原始索引供勾选回写。
 const pending = tasks.filter(task => !task.done);
 const widgetTasks = pending.concat(tasks.filter(task => task.done)).slice(0,3);
 return {lines,tasks,widgetTasks,remaining,revision:snapshot.revision};
}

// 网页沿用应用的编辑与保存协议，数据只存内存，不访问本机便签。
export interface Trial {
 language:'en'|'zh-CN';
 settings:AppSettings;
 notes:[string,NoteSnapshot][];
 history:[string,NoteSnapshot[]][];
 archives:[string,{id:string; title:string; date:string; snapshot:NoteSnapshot}][];
 nextID:number;
}

export function createDemoStore(skin: AppSettings['skin'] = 'default', english = false, showcase = false, trial?:Trial) {
 const language=english?'en':'zh-CN';
 let settings: AppSettings = structuredClone({ ...defaultSettings, skin });
 const notes = new Map(pages.map((page, index) => [page.id, {
  schemaVersion:1, pageID:page.id, revision:0, updatedAt:new Date().toISOString(),
  document:parseMarkdown((english ? englishSamples : samples)[index]), selection:{anchor:1,head:1,scrollTop:0},
 } as NoteSnapshot]));
 const history = new Map<string, NoteSnapshot[]>();
 const filed = new Map<string, {id:string; title:string; date:string; snapshot:NoteSnapshot}>();
 let nextID = 0;
 if(showcase){
  settings.pageID=pages[2].id;
  notes.get(settings.pageID)!.document=parseMarkdown(english
    ? '# Saturday by the sea\n\n- [x] Charge the camera\n- [ ] Pack the telephoto lens\n- [ ] Check the sunrise time'
    : '# 周六，去海边。\n\n- [x] 给相机充电\n- [ ] 带上长焦镜头\n- [ ] 看看日出时间');
 }
 // 仅恢复同语言的试写。换语言时七页正文、待办、历史和归档一起回到新语言的样例。
 if(trial?.language===language && trial.notes.length===pages.length && notes.has(trial.settings.pageID)){
  settings=trial.settings;
  for(const [id,note] of trial.notes)if(notes.has(id))notes.set(id,note);
  for(const [id,list] of trial.history)history.set(id,list);
  for(const [id,entry] of trial.archives)filed.set(id,entry);
  nextID=trial.nextID;
 }
 function preserve(snapshot:NoteSnapshot, title:string) {
  const id = String(++nextID);
  filed.set(id,{id,title,date:new Date().toISOString(),snapshot});
  return id;
 }
 return {
  capture():Trial {
   return structuredClone({language,settings,notes:[...notes],history:[...history],archives:[...filed],nextID});
  },
  get settings() { return structuredClone(settings); },
  configure(value: AppSettings) { settings = structuredClone(value); return this.settings; },
  load(id: string) { if (!notes.has(id)) throw Error('无效演示页'); return {snapshot:structuredClone(notes.get(id)!),recovered:false}; },
  list() { return pages.map(page => ({pageID:page.id,...this.load(page.id)})); },
  digests() {
   return pages.map(({id,color}) => ({id,color,name:pageName(settings,id),...digest(notes.get(id)!)}));
  },
  save(snapshot: NoteSnapshot) {
   const previous = this.load(snapshot.pageID).snapshot;
   if (snapshot.revision < previous.revision) return {pageID:snapshot.pageID,revision:previous.revision,ignored:true};
   if (JSON.stringify(previous.document) !== JSON.stringify(snapshot.document)) {
    history.set(snapshot.pageID,[previous,...(history.get(snapshot.pageID) ?? [])].slice(0,10));
   }
   notes.set(snapshot.pageID,structuredClone(snapshot));
   return {pageID:snapshot.pageID,revision:snapshot.revision,ignored:false};
  },
  history(id: string) { return structuredClone((history.get(id) ?? []).map((snapshot,index) => ({id:String(index),snapshot}))); },
  listFiledPages() { return structuredClone([...filed.values()].reverse()); },
  deleteFiledPage(id: string) { if (!filed.delete(id)) throw Error('找不到该归档'); },
  turnPage(pageID:string, revision:number, title:string) {
   const current = this.load(pageID).snapshot;
   if (current.revision !== revision || !describeNote(current.document).hasContent ||
       !title.trim() || title.trim().length > 80) throw Error('无法归档此页');
   const id = preserve(current,title.trim());
   const snapshot = {...current,revision:revision+1,updatedAt:new Date().toISOString(),
    document:{type:'doc',content:[{type:'paragraph'}]},selection:{anchor:1,head:1,scrollTop:0}};
   this.save(snapshot);
   return {id,snapshot};
  },
  restoreFiledPage(pageID:string, id:string, revision:number, undo:boolean) {
   const entry = filed.get(id);
   const current = this.load(pageID).snapshot;
   if (entry?.snapshot.pageID !== pageID || current.revision !== revision) throw Error('归档或原页已变化');
   // 撤销时也要保留刚在空白页写下的内容，只移除本次撤销的归档。
   if (describeNote(current.document).hasContent) preserve(current,'恢复前 · ' + entry.title.slice(0,60));
   const snapshot = {...structuredClone(entry.snapshot),revision:revision+1,updatedAt:new Date().toISOString()};
   this.save(snapshot);
   if (undo) filed.delete(id);
   return snapshot;
  },
  restore(id: string, backupID: string, revision: number) {
   const snapshot = this.history(id).find(entry => entry.id === backupID)?.snapshot;
   if (!snapshot) throw Error('演示历史已失效');
   snapshot.revision = revision+1; snapshot.updatedAt = new Date().toISOString();
   this.save(snapshot); return snapshot;
  },
 };
}
