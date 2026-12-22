import {phrase} from './language.js';
import {desktopMotion} from './motion.js';
import {createPlacement} from './placement.js';
import {setupRing,railSettings} from './ring.js';
import {setupQuickPanels,setupWidget} from '../quick-panels.js';
import {setupEdge} from './rail.js';
import {createCoast} from './coast.js';
import {createMovie} from './story-player.js';
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const stage=$('#stage'), root=document.documentElement, desk=$('#desk'), panel=$('#panel'), live=$('#live-demo'), tray=$('#tray');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const compact=matchMedia('(max-width:780px)');
const url=new URLSearchParams(location.search);
const english=root.lang==='en';
const demoSource=(english?'demo/en.html?en&':'demo/index.html?')+'desktop&showcase&skin=sea';
let platform=url.get('platform')||(/^win/i.test(navigator.userAgentData?.platform||navigator.platform)?'windows':'mac');
// 内容只在同一标签页的站内跳转之间短暂传递，刷新页面仍清空试写。
const cacheKey='jot-trial:'+new URL('.',location.href).pathname;
let returning;
try{
 const cached=sessionStorage.getItem(cacheKey);
 sessionStorage.removeItem(cacheKey);
 const nav=performance.getEntriesByType('navigation')[0]?.type;
 if(cached&&nav!=='reload'&&(nav==='back_forward'||url.has('resume')||document.referrer.startsWith(new URL('.',location.href).href))){
  const prior=JSON.parse(cached);
  if(Date.now()-prior.time<1800000){
   returning=prior;window.resumeJot=prior.trial;
   if(nav==='back_forward')platform=prior.platform;
  }
 }
}catch{}
window.addEventListener('pageshow',e=>{
 if(e.persisted){try{sessionStorage.removeItem(cacheKey);}catch{}}
});
document.addEventListener('click',e=>{
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||!e.target.closest('a[data-page]'))return;
 try{
  const trial=live.contentWindow.currentTrial?.();
  if(trial)sessionStorage.setItem(cacheKey,JSON.stringify({trial,platform,skin,time:Date.now()}));
 }catch{}
});
const win=()=>platform==='windows';
const send=(type,extra={})=>live.contentWindow.postMessage({type,...extra},location.protocol==='file:'?'*':location.origin);
const app=s=>live.contentDocument?.querySelector(s);
let scene='editor', board=false, valid=false, autoplay=!url.has('tour')&&!returning&&!location.hash&&!reduced.matches, edgeEnabled=true;
let x=0,y=0,drag,edgeTimer;
const edge=setupEdge($('#desk .windows-dots'),open,finish);
// 试写沿用草莓样例，切换外观只影响本次网页体验。
let skin=returning?.skin||'strawberry',palette=[],paintChoices;
const placement=createPlacement(desk,panel,win,floating=>send('jot-mode',{floating}),app);
const ring=setupRing(desk,edge,finish,()=>skin,placement.follow);
const movie=createMovie(desk,win,()=>legend(),edge,ring);
const labels={
 editor:phrase('一页记灵感，一页列待办。点彩色圆点换页。','A note for ideas, another for tasks. Click a dot to switch.'),strip:phrase('停在小条上勾掉待办，点圆点或放大按钮继续写。','Hover to check off tasks. Click a dot or expand to keep writing.'),
 archive:phrase('确认归档，原来的内容就收进了「历史与归档」。','Confirm to move this page to History & archive.'),search:phrase('输入「海」，找找写过的周末计划。','Search for “sea” to find your weekend plans.'),
 theme:phrase('滑过纸样试色，点击选定。写下的内容会保留。','Hover to preview a paper, then click to keep it.'),menu:phrase('滑过圆点或滚轮翻页，点击摘要继续写。','Hover over a dot or scroll to browse. Click a preview to write.'),
 widget:phrase('点圆点选页，勾掉一项待办，再回便签看看。','Pick a note, check off a task and return to see the change.'),edge:phrase('拖动圆点，便签会跟着走。松手就能贴到左、上或右边。','Drag the dots and the note follows. Dock on the left, top or right.'),
 tray:phrase('点击任务栏图标打开便签，右键可以开关贴边浮窗。','Click the tray icon to open Jot. Right-click to toggle the edge bar.'),
 help:phrase('看看这个系统里有哪些顺手的快捷键。','Explore shortcuts for your platform.'),format:phrase('选中文字改格式，也可以在行首输入 / 。','Select text to format it or type / on a new line.'),
 guide:phrase('跟着便签里的引导走一遍。','Follow the tour inside the note.'),history:phrase('在这里找回归档和当前页的历史版本。','Find archived notes and earlier versions of this page.'),settings:phrase('换个字号或字体，看看哪种更顺手。','Try another font or change the text size.'),closed:phrase('点击 Jot 图标，回到刚才的便签。','Click the Jot icon to return to your note.')
};
const samples=all('#ring-options button');
function syncSamples(){
 for(const sample of samples)sample.setAttribute('aria-pressed',String(sample.dataset.skin===skin));
}
for(const sample of samples)sample.onclick=()=>{
 skin=sample.dataset.skin;syncSamples();paintChoices?.(skin,palette);ring.preview();
};
function legend(){
 const options=win()&&board&&scene==='ring'&&!movie.active;
 $('#ring-options').hidden=!options;
 $('#caption').hidden=options;
 if(movie.active||options||!valid)return;
 const text=['editor','ring'].includes(scene)&&!board?phrase('直接在便签里试写，刷新网页后清空。','Type in the note. Reloading clears your trial.'):labels[scene];
 if($('#caption').textContent!==text)$('#caption').textContent=text;
}
function mark(next){
 scene=next;
 for(const btn of all('[data-use]'))btn.setAttribute('aria-pressed',String(btn.dataset.use===next));
 legend();
}
function finish(){
 autoplay=false; movie.finish();ring.stopPreview();
 clearTimeout(edgeTimer);
 if(edgeTimer){edge.clear();edgeTimer=null;}
}
function reveal(open){
 quick.hide(); $('#widget').hidden=true;$('#tray-menu').hidden=true;
 panel.classList.toggle('closed',!open);panel.inert=!open;
 tray.setAttribute('aria-expanded',String(open));
 $('.reopen').hidden=open;
}
function open(index,nearTray=false){
 placement.open(nearTray);
 finish();closePanels();reveal(true);mark('editor');send('jot-demo-open',{index});
}
function move(left,top){
 const margin=(desk.clientWidth-panel.offsetWidth)/2;
 // 窄屏 Windows 在样式中已经为右侧圆点预留了 15 像素。
 const inset=win()&&compact.matches?15:0;
 const edge=win()&&edgeEnabled?30:0;
 x=Math.max(-margin+inset,Math.min(left,margin+inset-edge));
 y=Math.min(Math.max(win()?0:-2,top),win()?6:(board&&!compact.matches?12:24));
 panel.style.transform='translate('+x+'px,'+y+'px)';
 const float=!!(x||y);
 if(float!==panel.classList.contains('floating')){
  panel.classList.toggle('floating',float);send('jot-mode',{floating:float});
 }
}
const toggle=data=>send('jot-widget-toggle',data);
const quick=setupQuickPanels(desk,{open,toggle,reposition:(a,b)=>placement.full()?placement.relocate(a,b):move(a,b),interact:finish,
 present(mode){$('.reopen').hidden=true;send('jot-quick-panel',{mode});mark(mode);},
 dismiss(){reveal(false);mark('closed');}
});
const widget=setupWidget(open,toggle);
const paper=createCoast(live,send);
const exampleWidget=setupWidget(visitPage,toggle,'example-');
const exampleEdge=setupEdge($('#edge-demo .windows-dots'),visitPage);
const albumRail=setupRing($('#worktop'),exampleEdge,()=>{},()=>skin);
function visitPage(index){
 paper.open(index);
}

function closePanels(){
 if(!valid)return;
 const doc=live.contentDocument;
 for(let i=0;i<5;i++){
  const dlg=doc.querySelector('dialog[open]');
  if(dlg){dlg.close();continue;}
  if(!doc.querySelector('.popover:not([hidden]),.content-pane:not([hidden]),#guide:not([hidden])'))break;
  doc.dispatchEvent(new live.contentWindow.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 }
}
function pick(name){
 if(scene==='tray'&&name==='editor'){open(undefined,true);return;}
 finish();closePanels();reveal(true);mark(name);if(placement.full())placement.refresh();else move(0,0);
 const click=id=>app('#'+id)?.click();
 if(name==='ring'){
  if(!edgeEnabled)setEdge(true);
  syncSamples();ring.preview();return;
 }
 if(name==='edge'){
  if(!edgeEnabled)setEdge(true);
  if(!reduced.matches){
   const idx=Array.from(desk.querySelectorAll('.windows-dots button')).findIndex(el=>el.getAttribute('aria-pressed')==='true');
   edge.point(idx<0?2:idx);
   edgeTimer=setTimeout(()=>{edge.point(-1);edgeTimer=null;},960);
  }
  return;
 }
 if(name==='editor')return;
 if(name==='strip'){click('collapse-note');return;}
 if(name==='archive'){
  if(app('#turn-page')?.hidden){mark('history');click('history-button');}else click('turn-page');
  return;
 }
 if(['menu','tray','widget'].includes(name)){
  reveal(false);$('.reopen').hidden=true;
  if(name==='menu')quick.show('menu',-100);
  if(name==='widget'){
   $('#widget').hidden=false;
   const idx=all('#desk .windows-dots button').findIndex(el=>el.getAttribute('aria-pressed')==='true');
   $('#widget-pages').children[idx]?.click();
  }
  if(name==='tray')$('#tray-menu').hidden=false;

  return;
 }
 const ids={theme:'skins-button',history:'history-button',guide:'guide-replay'};
 click(ids[name]||name+'-button');
}
function setEdge(on){
 placement.edge(on);edgeEnabled=on;edge.clear();$('#desk .paper-rail').hidden=!on;$('#edge-toggle').setAttribute('aria-pressed',String(on));
}
function selectPlatform(value){
 finish();edge.clear();exampleEdge.clear();
 placement.reset();albumRail.reset();
 const swap={menu:'tray',tray:'menu',widget:'edge',edge:'widget',ring:'editor'};
 platform=value==='windows'?'windows':'mac';
 root.dataset.platform=platform;
 layout();
 ring.resize();
 $('.try').classList.toggle('button',win()&&!$('.actions a.win-only'));
 for(const button of all('[data-os]'))button.setAttribute('aria-pressed',String(button.dataset.os===platform));
 for(const a of all('[data-page]')){
  const link=new URL(a.href);
  link.searchParams.set('platform',platform);
  if(a.id==='language')link.hash=location.hash;
  if(['#installation','#windows-installation'].includes(link.hash))link.hash=win()?'windows-installation':'installation';
  a.setAttribute('href',link.pathname.split('/').pop()+link.search+link.hash);
 }
 send('jot-platform',{windows:win()});
 paper.sync();
 if(swap[scene])pick(swap[scene]);
 else{if(placement.full())placement.refresh();else move(0,0);mark(scene);}
}
for(const btn of all('[data-os]'))btn.onclick=()=>{
 if(btn.dataset.os===platform)return;
 const restart=movie.active&&!board;
 selectPlatform(btn.dataset.os);
 const target=new URL(location.href);
 target.searchParams.set('platform',platform);
 history.replaceState(history.state,'',target);
 if(restart)movie.play();
};
function updateAppearance(){
 paper.sync();
}
$('#mode').onclick=()=>{root.dataset.theme=root.dataset.theme==='light'?'dark':'light';updateAppearance();};
for(const b of all('[data-use]'))b.onclick=()=>pick(b.dataset.use);
// 动画与跳转都以画板展开的位置为准，后续内容增减不影响两屏之间的距离。
const journey=$('#journey'),demo=$('#demo');
function boardTop(){
 // 使用锚点作为转场终点，末尾的停留距离不参与过渡。
 return journey.offsetTop + demo.offsetTop;
}
// 专用预览入口只自动走一遍。滚轮、触摸、键盘和点击都能即时接管。
let shotFrame=0,previewPending=url.get('tour')==='1';
function stopShot(){
 previewPending=false;clearTimeout(shotFrame);shotFrame=0;
}
for(const ev of ['wheel','touchstart','keydown','pointerdown','pagehide'])addEventListener(ev,stopShot,{passive:true,capture:true});
function travelTo(top,preview=false){
 stopShot();
 if(reduced.matches||compact.matches||scrollY>boardTop()+20){
  if(!preview)scrollTo({top,behavior:reduced.matches?'instant':'smooth'});
  return;
 }
 // 将按钮跳转交给浏览器合成线程，让触控板手势可以立即打断。
 const glide=()=>{shotFrame=0;scrollTo({top,behavior:'smooth'});};
 if(preview)shotFrame=setTimeout(glide,1050);
 else glide();
}
function toBoard(){travelTo(boardTop());}
function clearSection(){
 if(location.hash){history.replaceState(history.state,'',location.href.split('#')[0]);syncHash();}
}
for(const b of all('[data-go],[data-try]'))b.onclick=()=>{
 if(!movie.active||compact.matches)finish();clearSection();
 const target=b.dataset.go||b.dataset.try;
 if(target!=='resume'&&(target!=='editor'||panel.inert||b.closest('#shortcuts')))pick(target);
 toBoard();
};
$('.go-back').onclick=()=>{clearSection();travelTo(0);};
$('.reopen').onclick=()=>open();
tray.onclick=()=>{
 finish();
 if(panel.inert)open(undefined,win());else{reveal(false);mark('closed');}
};
tray.onpointerenter=e=>{if(!win()&&!movie.active&&scene==='closed'&&e.pointerType!=='touch')quick.hover();};
tray.onpointerleave=quick.away;
tray.oncontextmenu=e=>{if(win()){e.preventDefault();pick('tray');}};
$('#edge-toggle').onclick=()=>setEdge(!edgeEnabled);
// 点击桌面空白处等同切回别的应用，已置顶的便签保留。
desk.addEventListener('click',e=>{
 if(placement.full()&&e.target===desk){
  if(scene==='tray'){reveal(false);mark('closed');return;}
  if(!panel.inert&&app('#pin-button')?.ariaPressed!=='true'&&!app('dialog[open]')){
   closePanels();reveal(false);mark('closed');
  }
 }
 if(scene==='strip'&&e.target.closest('.quick-head')&&e.pointerType==='touch'&&!e.target.closest('button')){
  const summary=desk.querySelector('.quick-summary');summary.hidden=!summary.hidden;
 }
});
$('#reset').onclick=()=>$('#confirm').showModal();
$('#confirm').onclose=()=>{
 if($('#confirm').returnValue!=='reset')return;
 $('#confirm').returnValue='';
 paper.clear();finish();skin='strawberry';paintChoices=null;valid=false;reveal(true);mark('editor');placement.reset();ring.reset();if(!placement.full())move(0,0);setEdge(true);
 loadEditor();
};
function boardKeys(e){
 if(!placement.full()||e.repeat||e.metaKey||e.shiftKey||!e.ctrlKey||!e.altKey||$('#confirm').open)return;
 if(e.code!==(win()?'KeyJ':'Space'))return;
 const box=desk.getBoundingClientRect();
 if(box.top>innerHeight/3||box.bottom<innerHeight*2/3)return;
 e.preventDefault();e.stopImmediatePropagation();finish();
 if(panel.inert)open();else if(!app('dialog[open]')){closePanels();reveal(false);mark('closed');}
}
document.addEventListener('keydown',boardKeys,true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){finish();}
});
document.addEventListener('pointerdown',e=>{
 if(e.target.closest('#desk'))finish();
},true);

window.addEventListener('message',e=>{
 if(e.source!==live.contentWindow||e.origin!==location.origin||!e.data)return;
 const {type,index,left,top}=e.data;
 if(type==='jot-demo-ready'&&!paintChoices){
  paper.prepare(e.data.skins);
  paintChoices=railSettings(live.contentDocument,value=>{skin=value;syncSamples();});
  paintChoices(skin,palette);
  send('jot-platform',{windows:win()});send('jot-appearance',{dark:false});
  // 在内部滚动区域达到边缘时让浏览器继续滚动外层页面。
  const style=live.contentDocument.createElement('style');
  style.textContent='#search-panel .search-body{overscroll-behavior-y:auto}';
  live.contentDocument.head.append(style);
  live.contentDocument.addEventListener('pointerdown',()=>{finish();},true);
  live.contentWindow.addEventListener('keydown',boardKeys,true);
  live.contentDocument.addEventListener('keydown',()=>{finish();},true);
  const watch=()=>{
   const paper=getComputedStyleForNote();
   if(paper)panel.style.setProperty('--paper',paper);
   if(!valid||panel.inert)return;
   const current=['skins','format','help-panel','history-panel','search-panel','settings','guide','turn-dialog'].find(id=>{
    const el=app('#'+id);return el&&el.getClientRects().length;
   });
   if(current)mark(({skins:'theme','turn-dialog':'archive'})[current]||current.replace('-panel',''));
   else if(!['editor','edge','ring'].includes(scene))mark('editor');
  };
  new MutationObserver(watch).observe(live.contentDocument.body,{subtree:true,attributes:true,attributeFilter:['hidden','open','data-skin']});
 }
 if(type==='jot-preview'){
  quick.update(e.data);widget(e.data);edge.update(e.data);ring.update(e.data.pages);
  albumRail.update(e.data.pages);
  const colors=e.data.pages.map(page=>page.color);
  if(colors.join()!==palette.join()){palette=colors;paintChoices?.(skin,palette);}
  exampleWidget(e.data);exampleEdge.update(e.data);paper.update(e.data);
  if(!valid&&paintChoices){
   valid=true;
   // 确认第一帧要显示演示还是试写，再让浏览器绘制编辑器。
   if(autoplay&&!board&&scrollY<10)movie.play();
   autoplay=false;
   legend();
   panel.removeAttribute('aria-busy');
  }
  if(previewPending&&scrollY<2)travelTo(boardTop(),true);
 }
 if(type==='jot-interact')finish();
 if(type==='jot-demo-hidden'){finish();reveal(false);mark('closed');}
 if(type==='jot-fold'){finish();reveal(false);quick.show('strip',...placement.strip());}
 if(placement.full()&&['jot-toggle','jot-start','jot-move','jot-end'].includes(type)){
  if(type==='jot-toggle'){finish();placement.toggle();}
  if(type==='jot-start'){finish();placement.start(left,top);}
  if(type==='jot-move')placement.move(left,top);
  if(type==='jot-end')placement.end();
  return;
 }
 if(type==='jot-toggle'){finish();if(x||y)move(0,0);else move(-desk.clientWidth*.18,20);}
 if(type==='jot-start'){finish();drag={left:left-x,top:top-y};panel.classList.add('dragging');}
 if(type==='jot-move'&&drag)move(left-drag.left,top-drag.top);
 if(type==='jot-end'){drag=null;panel.classList.remove('dragging');if(Math.abs(x)<17&&y<14)move(0,0);}
});
function getComputedStyleForNote(){return live.contentWindow.getComputedStyle(live.contentDocument.body).getPropertyValue('--paper');}

// 将滚动距离映射到两个布局位置，编辑器节点从不换父级。
const clamp=v=>Math.min(1,Math.max(0,v));
const ease=v=>v*v*(3-2*v);
const mix=(a,b,t)=>a+(b-a)*t;
const frameSwitch=$('#frame-toggle');
let framed=url.get('frame')!=='off';
frameSwitch.ariaChecked=String(framed);
frameSwitch.onclick=()=>{
 framed=!framed;
 frameSwitch.ariaChecked=String(framed);
 ring.stopPreview();
 layout();
};
const motion=desktopMotion({stage,desk,panel,placement,win,ring,heroOffset:()=>({x,y}),film:movie,
 change(next){board=next;legend();}
});
let mobileMode,origin=0,distance=1,queued=false;
function updateScroll(){
 if(mobileMode){mobileLayout();return;}
 const raw=clamp((scrollY-origin)/distance);
 if(raw>0)autoplay=false;
 motion.draw(reduced.matches?Number(raw>.5):raw);
}
function layout(){
 const mobile=compact.matches;
 if(mobile&&mobileMode!==true)motion.clear();
 mobileMode=mobile;
 origin=journey.offsetTop;distance=Math.max(1,boardTop()-origin);
 if(!mobile)motion.measure(framed);
 updateScroll();
}
function mobileLayout(){
 const h=stage.clientHeight,w=stage.clientWidth,width=$('#top').offsetWidth;
 const note=parseFloat(getComputedStyle($('#sheet')).height);
 const raw=clamp((scrollY-origin)/distance);
 if(raw>.04&&movie.active)finish();
 const progress=reduced.matches?Number(raw>.48):ease(clamp(raw/.91));
 stage.classList.remove('framed');
 const head=Math.min(87,h*.095),foot=Math.min(78,h*.086);
 const rim=Math.max(14,Math.min(42,w*.024));
 const deskY=Math.max(239,h*.365);
 const scenes=$('.scenes');
 const finalY=scenes.offsetTop+scenes.offsetHeight+(h<=700?8:Math.max(10,h*.019));
 const first=1-ease(clamp(progress*2.15)),second=ease(clamp((progress-.24)*1.45));
 const styles={'--gain':progress,'--rim':rim+'px','--boardTop':head+'px','--boardBottom':foot+'px',
 '--displayH':mix(note+60,h-head-foot,progress)+'px','--first':first,'--second':second,
 '--center':w*.5+'px','--switchX':w*.5+'px','--deskY':mix(deskY,finalY,progress)+'px',
 '--switchY':mix(deskY-45,h*.079,progress)+'px',
 '--deskW':mix(Math.min(width*.984,540),Math.min(width*.953,550),progress)+'px'};
 for(const [key,value] of Object.entries(styles))stage.style.setProperty(key,value);

 if(board&&progress<=.48)ring.stopPreview();
 board=progress>.48;
 stage.classList.toggle('on-board',board);
 $('#board').inert=!board;
 for(const id of ['#top','#intro','#chapters'])$(id).inert=board;
 legend();
}

function schedule(){
 if(queued)return;
 queued=true;
 requestAnimationFrame(()=>{queued=false;updateScroll();});
}
addEventListener('scroll',schedule,{passive:true});
addEventListener('resize',()=>{layout();if(!placement.full())move(x,y);movie.resize();});
reduced.onchange=()=>{stopShot();finish();layout();};
const legacy={'#questions':'faq','#window-motion':'demo','#shortcuts':'features'};
function syncHash(){
 const link=new URL($('#language').href);
 link.hash=location.hash;
 $('#language').setAttribute('href',link.pathname.split('/').pop()+link.search+link.hash);
 if(legacy[location.hash])document.getElementById(legacy[location.hash])?.scrollIntoView({behavior:'instant'});
}
window.addEventListener('hashchange',syncHash);
const auto=autoplay;
selectPlatform(platform);autoplay=auto;syncHash();
stage.classList.add('positioned');
function loadEditor(){
 panel.setAttribute('aria-busy','true');
 live.src=demoSource;
}
loadEditor();
for(let i=0;i<53;i++){
 const dot=document.createElement('i');
 dot.style.cssText='left:'+(i*47.39%100)+'%;top:'+(i*83.52%98)+'%;opacity:'+(i%5*.1+.16);
 $('#stars').append(dot);
}
for(const [left,top] of [[8,76],[41,17],[90,74],[47,67],[16,13]]){
 $('#stars').insertAdjacentHTML('beforeend','<svg style="top:'+top+'%;left:'+left+'%"><use href="#sparkle"/></svg>');
}
