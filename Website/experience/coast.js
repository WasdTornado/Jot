import {phrase} from './language.js';
import {setupChat} from './chat.js';
// 三个区域共用画板的当前页，刷新或重置时一起丢弃本次试写。
export function createCoast(live,send){
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const root=document.documentElement, section=$('#themes'),samples=$('#samples');
 const windowNote=$('#local-note'), key=$('#keychord'),tray=$('#local-tray');
 const ids=['moon','sea','citrus','mint','sakura','manuscript','grid','ink','cream','marker','default'];
 const tints=['#6262b0','#64b4ec','#f08e43','#6fb69a','#ee91b7','#d4a36b','#8dadbc','#8f9d94','#e6c582','#cdd863','#d7bdc4'];
 const frames=all('#local-note iframe,.sheets iframe');
 const primary=$('#theme-demo');
 const editorScript=phrase('mini-edit.js','mini-edit-en.js');
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const current=()=>live.contentWindow.sharedNote?.();
 let state, tracking, active='sea', palette=[], platform, photo=0;
 const at=delta=>ids[(ids.indexOf(active)+delta+ids.length)%ids.length];
 const title=id=>palette.find(item=>item.id===id)?.name||'';
 let focusPage=null;
 const visible=on=>{
  if(!on)focusPage=null;
  windowNote.hidden=!on;
  key.setAttribute('aria-expanded',String(on));
  tray.setAttribute('aria-expanded',String(on));
  $('#key-action').textContent=on?phrase('点按收起便签','Click to hide Jot'):phrase('点按唤起便签','Click to open Jot');
  $('#worktop').classList.toggle('opened',on);
 };
 const chat=setupChat(visible);
 function open(index){
  chat.manualMode();
  focusPage=state?.pages[index]?.id??state?.pageID;
  if(Number.isInteger(index)&&state?.pages[index]?.id!==state?.pageID){
   send('jot-demo-open',{index});
  }
  visible(true);
  render();
 }
 key.onclick=tray.onclick=()=>windowNote.hidden?open():visible(false);
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!windowNote.hidden)visible(false);
 });
 function showPhoto(i){
  const list=all('.film button'),main=$('#photo-switch img');
  photo=i;
  list.forEach((item,num)=>item.setAttribute('aria-pressed',String(num===photo)));
  main.src=list[i].firstChild.src;
  main.alt=list[i].getAttribute('aria-label');
  $('#photo-num').textContent=(photo+1)+' / '+list.length;
  if(!reduced.matches)main.animate([{opacity:.5,scale:1.03},{opacity:1,scale:1}],{duration:350,easing:'ease-out'});
 }
 all('.film button').forEach((button,i)=>button.onclick=()=>showPhoto(i));
 $('#photo-switch').onclick=()=>showPhoto((photo+1)%3);
 $('#worktop').addEventListener('click',e=>{
  if(!e.target.closest('button,#local-note,.quick-card'))visible(false);
 });
 // 直接导出当前编辑中的版本，无需等待定时保存，也不用用户再回到画板。
 const take=$('#take-note');
 take.onclick=()=>{
  const file=live.contentWindow.takeNote?.();
  if(!file)return;
  const a=document.createElement('a');
  a.download=file.name;
  a.href=URL.createObjectURL(new Blob([file.text],{type:'text/markdown;charset=utf-8'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 const expand=$('#all-questions');
 expand.onclick=()=>{
  const more=$('#further');
  more.hidden=!more.hidden;
  expand.setAttribute('aria-expanded',String(!more.hidden));
  expand.querySelector('span').textContent=more.hidden?phrase('查看更多问题','More questions'):phrase('收起更多问题','Fewer questions');
  if(more.hidden)expand.scrollIntoView({block:'nearest'});
 };
 function save(pageID,json){
  const source=current();
  if(!source||source.pageID!==pageID||source.editor.isDestroyed||source.editor.view.composing)return;
  if(JSON.stringify(source.editor.getJSON())!==JSON.stringify(json))source.editor.commands.setContent(json);
 }
 function render(){
  const source=current();
  if(!state||!source||source.editor.isDestroyed||source.pageID!==state.pageID)return;
  if(tracking!==source.editor){
   tracking?.off('update',render);
   tracking=source.editor;
   tracking.on('update',render);
  }
  const index=state.pages.findIndex(page=>page.id===source.pageID);
  if(index<0)return;
  const page=state.pages[index],doc=tracking.getJSON();
  take.disabled=!tracking.getText().trim();
  take.innerHTML=take.disabled?phrase('当前页还没写内容','This page is empty'):'<svg aria-hidden="true" class="glyph"><use href="#down"/></svg>'+phrase('导出刚才试写的这一页','Export your note');
  for(const frame of frames){
   const sample=frame.parentElement.classList.contains('wing');
   if(!frame.contentDocument?.querySelector('header'))continue;
   const body=frame.contentDocument.body;
   const id=at(Number(frame.parentElement.dataset.delta||0));
   body.dataset.skin=id;
   body.classList.toggle('dark',state.theme==='dark');
   body.style.setProperty('--accent',page.color);
   body.style.setProperty('--note-font-family',['grid','cream','mint','sakura','ink'].includes(id)?'"Jot WenKai",var(--font-ui)':(['moon','manuscript'].includes(id)?'"Songti SC","STSong",serif':'var(--font-ui)'));
   if(sample){
    body.querySelector('header strong').textContent=title(id);
    continue;
   }
   if(!frame.contentWindow.showNote)continue;
   body.querySelector('header strong').textContent=page.name;
   const num=body.querySelector('header span');
   if(num)num.textContent='0'+(index+1)+' / 07';
   frame.contentWindow.showNote(page.id,doc,save);
   if(windowNote.contains(frame)&&!windowNote.hidden&&focusPage===page.id){
    focusPage=null;
    // 换页完成后，把输入焦点留在眼前的便签里。
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(windowNote.hidden||state?.pageID!==page.id||document.activeElement===primary)return;
     const area=frame.contentDocument.querySelector('.tiptap');
     if(area&&frame.contentDocument.activeElement!==area)area.focus({preventScroll:true});
    }));
   }
  }
 }
 function showSkin(id){
  if(!ids.includes(id))return;
  active=id;
  section.style.setProperty('--wash',tints[ids.indexOf(id)]);
  $('#skin-name').textContent=title(id);
  for(const btn of samples.children)btn.setAttribute('aria-pressed',String(btn.dataset.skin===id));
  for(const wing of all('.wing'))wing.setAttribute('aria-label',phrase('换成','Switch to ')+title(at(+wing.dataset.delta)));
  render();
 }
 function choose(id){
  if(!state||active===id||!live.contentWindow.setPaper)return;
  const dir=((ids.indexOf(id)-ids.indexOf(active)+ids.length)%ids.length)<=5?1:-1;
  showSkin(id);
  live.contentWindow.setPaper(id);
  if(!reduced.matches){
   primary.getAnimations().forEach(a=>a.cancel());
   primary.animate([{opacity:.7,transform:'translateX('+(dir*44)+'px) rotate('+(dir*3)+'deg) scale(.965)'},{opacity:1,transform:'none'}],{duration:400,easing:'cubic-bezier(.2,.84,.23,1)'});
  }
 }
 function prepare(skins){
  palette=skins;
  samples.replaceChildren(...ids.map(id=>{
   const item=skins.find(s=>s.id===id);
   const button=document.createElement('button');
   button.dataset.skin=id;button.title=item.name;
   button.setAttribute('aria-label',item.name);
   button.style.setProperty('--sample',(item.background||tints[ids.indexOf(id)]).replace(/url\("[^"]*\/skins\/([a-z]+\.webp)"\)/g,'url("demo/assets/skins/$1")'));
   button.onclick=()=>choose(id);
   return button;
  }));
  showSkin(active);
 }
 for(const btn of all('[data-delta]'))btn.onclick=()=>choose(at(+btn.dataset.delta));
 section.addEventListener('keydown',e=>{
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();
  choose(at(e.key==='ArrowLeft'?-1:1));
  if(samples.contains(e.target))samples.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 });
 // 只响应明确的横向操作。编辑正文时保留原本的选择、复制和纵向滚动。
 let wheelTime=-Infinity,travel=0,prevTime=0;
 function wheel(e){
  if(e.ctrlKey||Math.abs(e.deltaY)>=Math.abs(e.deltaX))return;
  const now=performance.now();
  if(now-prevTime>180)travel=0;
  prevTime=now;travel+=e.deltaX;
  if(now-wheelTime<450||Math.abs(travel)<42)return;
  wheelTime=now;choose(at(Math.sign(travel)));travel=0;
 }
 section.addEventListener('wheel',wheel,{passive:true});
 const deck=$('.sheets');
 let drag,block=false;
 deck.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  block=false;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId};
 });
 deck.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(Math.abs(e.clientX-drag.x)>10){deck.setPointerCapture(e.pointerId);block=true;}
 });
 deck.addEventListener('pointercancel',()=>{drag=null;block=false;});
 deck.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x;
  if(Math.abs(dx)>Math.max(34,Math.abs(e.clientY-drag.y)*1.4))choose(at(-Math.sign(dx)));
  drag=null;
 });
 deck.addEventListener('click',e=>{if(block&&e.detail){block=false;e.stopPropagation();}},true);
 for(const frame of frames){
  const local=windowNote.contains(frame),sample=frame.parentElement.classList.contains('wing');
  frame.onload=()=>{
   const doc=frame.contentDocument;
   if(local){
    const close=()=>{visible(false);key.focus({preventScroll:true});};
    doc.querySelector('#dismiss').onclick=close;
    doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented)close();});
   }
   if(frame===primary){
    doc.addEventListener('wheel',wheel,{passive:true});
    // 在纸张顶边滑动也可翻纸，编辑区保留拖选文字的原生手势。
    const band=doc.querySelector('header');
    let from=null;
    band.onpointerdown=e=>{from=e.clientX;band.setPointerCapture(e.pointerId);};
    band.onpointercancel=()=>{from=null;};
    band.onpointerup=e=>{
     if(from!==null&&Math.abs(e.clientX-from)>30)choose(at(Math.sign(from-e.clientX)));
     from=null;
    };
   }
   render();
  };
  frame.srcdoc='<!doctype html><html lang="'+root.lang+'"><meta charset="utf-8"><link rel="stylesheet" href="demo/style.css"><link rel="stylesheet" href="demo/appearance.css"><link rel="stylesheet" href="coast-paper.css"><body class="solid '+(sample?'sample '+(frame.parentElement.classList.contains('next')?'right':'left'):local?'local':'main')+'"><div class="note-window"><header><strong></strong>'+(local?'<button id="dismiss" aria-label="'+phrase('关闭桌面便签','Close desktop note')+'">×</button>':'<span></span>')+'</header><main id="editor" class="editor-shell"></main></div>'+(sample?'':'<script src="'+editorScript+'"></script>')+'</body></html>';
 }
 return {open,prepare,
  sync(){
   if(platform!==root.dataset.platform)chat.reset();
   platform=root.dataset.platform;
  },
  clear(){
   tracking?.off('update',render);tracking=null;state=null;visible(false);take.disabled=true;
   for(const frame of frames)frame.contentWindow.resetNote?.();
  },
  update(data){state=data;showSkin(data.skin);if(!tracking||tracking.isDestroyed)requestAnimationFrame(render);}
 };
}
