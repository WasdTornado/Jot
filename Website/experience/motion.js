// 显示区坐标只转换一次，始终以便签左上角为变换原点。反向滚动使用同一条曲线。
export function notePath(progress,from,to){
 const u=Math.max(0,Math.min(1,(progress-.205)/.69));
 const k=u*u*(3-2*u);
 const interpolate=(a,b)=>a+(b-a)*k;
 return {px:interpolate(from.x,Math.round(to.x)),py:interpolate(from.y,Math.round(to.y)),ratio:interpolate(from.scale,to.scale)/to.scale};
}
// 桌面只在尺寸、系统、机身或布局端点变化时排版。滚动帧只写入合成属性。
export function desktopMotion({stage,desk,panel,placement,win,ring,heroOffset,change,film}) {
 const el=s=>stage.querySelector(s);
 const machine=el('.machine'),wall=el('.wall16'),paper=el('#sheet'),board=el('#board');
 const bar=el('#desk .bar'),rail=el('#desk .paper-rail'),movie=el('#movie');
 const nav=el('#switch'),caption=el('.narration'),scenes=el('.scenes');
 const front=[el('#top'),el('#intro'),el('#chapters')];
 const status=[bar,rail,el('#desk .quick-panel'),el('#desk #tray-menu'),el('#desk #widget'),el('#desk .reopen'),el('#desk .rail-motion')].filter(Boolean);
 const smooth=t=>t*t*(3-2*t);
 const ramp=(v,l,r)=>smooth(Math.max(0,Math.min(1,(v-l)/(r-l))));
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const native=CSS.supports('animation-timeline:view()')&&CSS.supports('animation-range:contain 20% contain 80%');

 const set=(node,key,value)=>{if(node.style[key]!==String(value))node.style[key]=value;};
 const prop=(k,v)=>stage.style.setProperty('--'+k,String(v));
 const pixels=(k,v)=>prop(k,v+'px');
 let g,atDesk,prev=-1,filmPending=false,resetFrame=0,source;
 function measure(framed){
  const h=stage.clientHeight,w=stage.clientWidth;
  const width=el('#top').offsetWidth;
  const windows=win(),macImage=framed&&!windows;
  stage.classList.toggle('native-path',native);
  stage.classList.toggle('framed',framed);
  stage.classList.toggle('mac16',macImage);
  stage.classList.toggle('slim',framed&&windows);
  stage.classList.add('measuring');
  const note=parseFloat(getComputedStyle(paper).height);
  stage.classList.remove('measuring');
  const upper=Math.min(80,Math.max(56,h*.085));
  const lower=Math.min(74,Math.max(50,h*.078));
  const usable=h-upper-lower;
  // 16 英寸 PNG 保留全部原始像素。透明显示区横向从 394 到 3866，纵向从 287 到 2553。
  const aspect=macImage?3472/2266:windows?1.68:1.6;
  const deck=macImage?225/3472:.031;
  const border=macImage?0:21;
  const maxWidth=Math.min(w*(macImage ? .786 : .84),(usable-border)/(1/aspect+deck+(macImage?46/3472:0)));
  const caseRim=(w-maxWidth)*.5;
  const dw=framed?maxWidth:w-2*Math.max(14,Math.min(42,w*.024));
  const dh=framed?dw/aspect:usable;
  const rim=(w-dw)*.5;
  const top=framed?upper+(usable-dh-deck*dw-border-(macImage?46*dw/3472:0))*.5+(macImage?46*dw/3472:10):upper;
  const scale=Math.max(.62,Math.min(1,dw/1490,dh/830,(dh-62)/468));
  const heroWidth=Math.min(width*.549,690);
  const start=w*.5+width*.222;
  const sy=Math.max(130,(h-note-60)*.491+12);
  const from=Math.min(1,note/468,(heroWidth-(windows?68:6))/480);
  g={w,h,windows,dw,dh,top,rim,scale,upper,start,sy,from,note,heroWidth};
  for(const [k,v] of Object.entries({rim,'control-inset':caseRim-rim,boardTop:top,boardBottom:h-top-dh,topTools:upper,bottomTools:lower,caseH:dw*deck,rowH:Math.floor((dh-112)/13),paperW:480*scale,paperH:468*scale,heroW:480*from,heroH:468*from,screenW:dw,screenH:dh}))pixels(k,v);
  prop('ratio',scale);prop('hero-scale',from);
  prev=-1;atDesk=undefined;source=undefined;
 }
 function suppressSnap(){
  stage.classList.add('placing');
  cancelAnimationFrame(resetFrame);
  resetFrame=requestAnimationFrame(()=>{resetFrame=requestAnimationFrame(()=>stage.classList.remove('placing'));});
 }
 function switchLayout(next){
  const {dw,dh,top,w,start,sy,upper,note,heroWidth}=g;
  if(atDesk===next)return;
  if(next&&atDesk===false&&!panel.inert){
   // 仅在换布局前取实际位置，覆盖首屏拖动、超宽屏和非整数缩放。
   const bounds=panel.getBoundingClientRect(),viewport=stage.getBoundingClientRect();
   source={x:bounds.left-viewport.left-g.rim,y:bounds.top-viewport.top-g.top,scale:bounds.width/480};
  }
  if(!next&&atDesk)ring.stopPreview();
  atDesk=next;
  // 快速甩动会跳过中间帧。直接换布局时也关闭吸附动画，避免从左上角飞入。
  suppressSnap();
  stage.classList.toggle('on-board',next);
  for(const [key,n] of Object.entries({displayH:next?dh:note+60,center:next?w*.5:start,deskY:next?top:sy,deskW:next?dw:heroWidth,switchX:next?w*.5:start,switchY:next?upper*.5-21:sy-65}))pixels(key,n);
  change(next);
  if(next)ring.resize();
  placement.refresh();
  if(!next){
   const {x,y}=heroOffset();
   panel.style.transform='translate3d('+x+'px,'+y+'px,0)';
  }
 }
 function draw(t){
  if(t===prev)return;
  prev=t;
  const {windows,start,sy,from,rim,top,scale}=g;
  const first=1-ramp(t,.02,.34),second=ramp(t,.64,.95);
  const ui=1-ramp(t,.015,.18)+ramp(t,.53,.86);
  const next=t>=.19;
  const moving=t>0&&t<.93;
  // 从中间直接滚到终点，同一帧不要再补一段 CSS 吸附动画。
  if(!moving&&stage.classList.contains('travelling'))suppressSnap();
  stage.classList.toggle('travelling',moving);
  // 当首屏动画仍在播放时，保留其最后一帧，等编辑器显现后再撤掉。
  if(film.active&&t>0){
   if(t<.19){
    film.hold();filmPending=true;
    const a=ramp(t,0,.17);
    set(movie,'opacity',1-a);
    set(panel,'opacity',a);
   }else{
    film.finish();filmPending=false;movie.style.removeProperty('opacity');panel.style.removeProperty('opacity');
   }
  }else if(filmPending){
   filmPending=false;movie.style.removeProperty('opacity');panel.style.removeProperty('opacity');
   if(film.active)film.resume();
  }
  placement.travelling(next&&moving&&!panel.inert);
  switchLayout(next);
  // 编辑器内部始终是相同的逻辑像素。只变换便签外层，途中的坐标永远由起点和落点算出。
  if(next&&moving&&!panel.inert){
   const pos=placement.current(),origin=heroOffset();
   const a=start-240*from+origin.x-rim,b=sy+(windows?0:60)+origin.y-top;
   const {px,py,ratio}=notePath(t,source??{x:a,y:b,scale:from},{...pos,scale});
   panel.style.transform='translate3d('+px+'px,'+py+'px,0) scale('+ratio+')';
  }
  const appear=ramp(t,.15,.77);
  if(!native||reduced.matches){set(machine,'opacity',appear);set(wall,'opacity',appear);}
  set(board,'opacity',second);
  for(const node of front){set(node,'opacity',first);if(node.inert!==(first<.45))node.inert=first<.45;}
  set(nav,'opacity',ui);set(caption,'opacity',ui);
  for(const node of status)set(node,'opacity',ui);
  set(el('.world'),'opacity',1-.93*appear);
  set(scenes,'transform','translate3d('+(-18*(1-second))+'px,0,0)');
  set(el('.board-head'),'transform','translate3d(0,'+(10*(1-second))+'px,0)');
  set(el('.board-tools'),'transform','translate3d(0,'+(10*(1-second))+'px,0)');
  const tip=String(ui);if(panel.style.getPropertyValue('--tip-visible')!==tip)panel.style.setProperty('--tip-visible',tip);
  if(board.inert!==(second<.68))board.inert=second<.68;
  if(nav.inert!==(ui<.7))nav.inert=ui<.7;
 }
 function clear(){
  if(filmPending){film.finish();filmPending=false;}
  for(const node of [...front,...status,machine,wall,movie,nav,caption,board,el('.world'),panel])node.style.removeProperty('opacity');
  for(const node of [scenes,el('.board-head'),el('.board-tools')])node.style.removeProperty('transform');
  stage.classList.remove('travelling','mac16','slim','native-path');
  placement.travelling(false);panel.style.removeProperty('--tip-visible');
  nav.inert=false;prev=-1;atDesk=undefined;
 }
 return {measure,draw,clear};
}
