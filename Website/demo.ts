import { createDemoStore } from './demo-store';
import { skins } from '../Web/src/skinPicker';
import type { AppSettings } from '../Web/src/pages';
import type { NoteSnapshot } from '../Web/src/types';

const english = new URLSearchParams(location.search).has('en');
if (english) document.documentElement.lang = 'en';
const desktop = new URLSearchParams(location.search).has('desktop');
const initialSkin = new URLSearchParams(location.search).get('skin');
const store = createDemoStore(skins.find(skin => skin.id === initialSkin)?.id,english);
const notify = (type: string, extra = {}) => parent.postMessage({type,...extra},location.origin);
function updatePreview() {
 const { pageID,skin,decorations,theme,hoverDelay } = store.settings;
 notify('jot-preview',{pages:store.digests(),pageID,skin,decorations,theme,hoverDelay});
}
function ready() {
 const samples = skins.map(({id,name}) => {
  const swatch = document.querySelector('.swatch-' + id);
  return {id,name,background:swatch && getComputedStyle(swatch).background};
 });
 notify('jot-demo-ready', {skins:samples,skin:store.settings.skin});
 updatePreview();
}
// 隐藏和折叠前用编辑器自身的保存流程提交尚未落入内存的输入。
function flush(action:'hide'|'fold') {
 window.totNotes.receive({type:'requestFlush',requestID:action});
}
function download(text: string, name: string): void {
 const url = URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
 const link = document.createElement('a'); link.href=url; link.download=name; link.click();
 setTimeout(() => URL.revokeObjectURL(url),1000);
}
window.webkit = {messageHandlers:{notes:{postMessage:raw => {
 const message = raw as {type:string;requestID:string;payload:any;ok?:boolean};
 const reply = (payload?: unknown, error?: string) => queueMicrotask(() => window.totNotes.receive({type:'result',requestID:message.requestID,ok:!error,payload,error}));
 try {
  switch(message.type) {
   case 'ready': reply({...store.load(store.settings.pageID),settings:store.settings}); break;
   case 'loadPage': reply(store.load(message.payload.pageID)); break;
   case 'listPages': reply(store.list()); break;
   case 'save': reply(store.save(message.payload as NoteSnapshot)); updatePreview(); break;
   case 'setSettings':
    reply(store.configure(message.payload as AppSettings));
    notify('jot-skin', {skin:store.settings.skin}); updatePreview(); break;
   case 'toggleWindowMode': if (desktop) notify('jot-toggle'); reply(); break;
   case 'listHistory': reply(store.history(message.payload.pageID)); break;
   case 'listFiledPages': reply(store.listFiledPages()); break;
   case 'deleteFiledPage': store.deleteFiledPage(message.payload.id); reply(); break;
   case 'turnPage': {
    const {pageID,expectedRevision,title} = message.payload;
    reply(store.turnPage(pageID,expectedRevision,title)); updatePreview(); break;
   }
   case 'restoreFiledPage': {
    const {pageID,id,expectedRevision,undo} = message.payload;
    reply(store.restoreFiledPage(pageID,id,expectedRevision,undo)); updatePreview(); break;
   }
   case 'restoreHistory': reply(store.restore(message.payload.pageID,message.payload.backupID,message.payload.expectedRevision)); updatePreview(); break;
   case 'exportMarkdown': download(message.payload.text,message.payload.name); reply(); break;
   case 'loginStatus': reply({enabled:false,qa:true,message:'登录后启动仅适用于 Mac 应用'}); break;
   case 'hide': case 'quit': flush('hide'); reply(); break;
   case 'collapseNote': flush('fold'); reply(); break;
   case 'flushResult':
    if (message.ok) {
     updatePreview();
     notify(message.requestID === 'fold' ? 'jot-fold' : 'jot-demo-hidden');
    }
    break;
   case 'editorReady': ready(); reply(); break;
   case 'refreshWidget': updatePreview(); reply(); break;
   case 'usageActivity': case 'checkpoint': case 'windowDragRegion': case 'previewSkin': reply(); break;
   default: reply(undefined,'此功能需要在 Mac 应用中使用');
  }
 } catch(error) { reply(undefined,error instanceof Error ? error.message : '演示操作失败'); }
}}}};
let externalPreview = false;
window.addEventListener('message',event => {
 if (event.source !== parent || event.origin !== location.origin || !event.data) return;
 const {type,index,panel} = event.data;
 if (type === 'jot-request-state') {
  ready();
 } else if (type === 'jot-appearance') {
  window.totNotes?.receive({type:'environment',dark:event.data.dark});
 } else if (type === 'jot-mode' && desktop) {
  window.totNotes.receive({type:'windowMode',floating:event.data.floating});
 } else if (type === 'jot-quick-panel') {
  window.totNotes.receive({type:'quickPanel',mode:event.data.mode});
 } else if (type === 'jot-widget-toggle') {
  const {pageID,revision,index} = event.data;
  if (store.load(pageID).snapshot.revision === revision) {
   window.totNotes.receive({type:'widgetToggle',pageID,revision,index});
  } else updatePreview();
 } else if (type === 'jot-preview-skin' && !desktop) {
  const palette = document.getElementById('skins')!;
  const button = document.getElementById('skins-button')!;
  const skin = skins.find(item => item.id === event.data.skin);
  if (skin) {
   if (palette.hidden) { button.click(); externalPreview = !palette.hidden; }
   palette.querySelector('[data-preview-skin="' + skin.id + '"]')?.dispatchEvent(new Event('pointerenter'));
  } else {
   palette.dispatchEvent(new Event('pointerleave'));
   if (externalPreview && !palette.hidden) button.click();
   externalPreview = false;
  }
 } else if (type === 'jot-select-skin') {
  externalPreview = false;
  const skin = skins.find(item => item.id === event.data.skin);
  if (skin) document.querySelector<HTMLButtonElement>(`[data-preview-skin="${skin.id}"]`)?.click();
 } else if (type === 'jot-demo-open') {
  // 空白页没有归档入口，此时让用户查看已经收好的内容。
  const panels: Record<string,string>={
   archive:document.getElementById('turn-page')!.hidden ? 'history-button' : 'turn-page',
   history:'history-button',guide:'guide-replay',fold:'collapse-note'
  };
  if(panels[panel]) document.getElementById(panels[panel])?.click();
  else window.totNotes.receive(typeof index === 'number' ? {type:'selectPage',index} : {type:'focusEditor'});
 } else if(type === 'jot-demo-reset') location.reload();
 else if(type === 'jot-demo-skins') document.querySelector<HTMLButtonElement>('#skins-button')?.click();
});
void import('../Web/src/main').then(() => {
 // 原生专属能力不伪装成网页成功操作；普通编辑与格式快捷键保持原实现。
 for (const selector of ['#window-mode','#pin-button','#check-updates','#backup-export','#backup-import']) {
  if (desktop && selector === '#window-mode') continue;
  const button=document.querySelector<HTMLButtonElement>(selector)!; button.disabled=true;
  button.setAttribute('aria-description','仅在 Mac 应用中可用');
  new MutationObserver(() => {if(!button.disabled) button.disabled=true;}).observe(button,{attributes:true,attributeFilter:['disabled']});
 }
 const shortcutPanel=document.querySelector('#help-panel')!;
 const updateShortcuts=() => {
  shortcutPanel.querySelectorAll<HTMLButtonElement>('[data-shortcut],.shortcut-reset,.shortcut-key').forEach(button => { button.disabled=true; button.setAttribute('aria-description','快捷键修改仅在 Mac 应用中可用'); });
 };
 updateShortcuts(); new MutationObserver(updateShortcuts).observe(document.querySelector('#editable-shortcuts')!,{childList:true,subtree:true});
 document.querySelector('.shortcut-section-title span')!.textContent='Mac 应用支持修改';
 document.querySelector('#shortcut-message')!.textContent='网页使用默认编辑快捷键；部分组合可能由浏览器保留。';
 document.querySelector('#quit')!.childNodes.forEach(node => {if(node.nodeType===Node.TEXT_NODE) node.textContent='收起演示 ';});
 const historyMessage=document.querySelector('#history-message')!;
 const clarifyHistory=() => {
  if(historyMessage.textContent?.startsWith('还没有历史备份。')) historyMessage.textContent='正文修改后会留下临时版本；刷新网页后清空。';
 };
 new MutationObserver(clarifyHistory).observe(historyMessage,{childList:true});
 document.querySelector('.history-summary span')!.textContent='当前网页 · 最近 10 个临时版本';
 const status=document.querySelector<HTMLElement>('#status')!;
 const markTemporary=() => {
  if(status.dataset.error === 'false' && status.textContent === '已保存') status.textContent='本页暂存';
 };
 new MutationObserver(markTemporary).observe(status,{childList:true,characterData:true,subtree:true});markTemporary();

});

const toolbar = document.querySelector<HTMLElement>('#window-drag-region')!;
toolbar.addEventListener('dblclick', event => {
 if (!(event.target as Element).closest('button,nav,input')) document.querySelector<HTMLButtonElement>('#collapse-note')?.click();
});
if (desktop) {
 document.documentElement.classList.add('desktop-demo');
 document.addEventListener('pointerdown', () => notify('jot-interact'), true);
 document.addEventListener('keydown', () => notify('jot-interact'), true);
 // 指针捕获让跨窗口移动连续，使用屏幕坐标避免便签移动导致坐标抖动。
 let start: {x:number;y:number} | undefined;
 let dragged = false;
 toolbar.addEventListener('pointerdown', event => {
  const target = event.target as Element;
  if (!event.isPrimary || event.button !== 0) return;
  dragged = false;
  if (target.closest('button:not(#window-mode),nav,input')) return;
  start = {x:event.screenX,y:event.screenY};
  (target.closest('#window-mode') ?? toolbar).setPointerCapture(event.pointerId);
 });
 toolbar.addEventListener('pointermove', event => {
  if (!start || !event.isPrimary || !event.buttons) return;
  if (!dragged) {
   if (Math.hypot(event.screenX-start.x,event.screenY-start.y)<4) return;
   dragged = true;
   notify('jot-start',{left:start.x,top:start.y});
  }
  notify('jot-move',{left:event.screenX,top:event.screenY});
 });
 toolbar.addEventListener('lostpointercapture', () => {
  if (dragged) notify('jot-end');
  start = undefined;
 });
 toolbar.addEventListener('click', event => {
  if (dragged && event.detail) event.stopImmediatePropagation();
 },true);
}
