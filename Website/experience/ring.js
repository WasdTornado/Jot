import {phrase} from './language.js';
import {drawing} from './ring-geometry.js';
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const skins=[['classic',phrase('经典圆环','Classic')],['strawberry',phrase('草莓糖霜','Strawberry')],['vanilla',phrase('香草糖霜','Vanilla')]];

// 在便签的显示设置中换皮肤，主画板和相册桌面共用同一个选择。
export function railSettings(doc,select){
 const row=doc.createElement('div');
 row.className='setting-row edge-skins';
 row.innerHTML='<span>'+phrase('悬浮条皮肤','Edge bar style')+'</span><div role="group" aria-label="'+phrase('悬浮条皮肤','Edge bar style')+'" class="segmented"></div>';
 const group=row.lastElementChild;
 const controls=skins.map(([id,name])=>{
  const button=doc.createElement('button');
  button.type='button';button.dataset.edgeSkin=id;
  const canvas=doc.createElement('canvas');
  canvas.width=canvas.height=84;canvas.style.cssText='width:26px;height:26px';
  canvas.setAttribute('aria-hidden','true');
  button.append(canvas,name);
  button.onclick=()=>{select(id);sync(id);};
  group.append(button);
  return button;
 });
 function sync(id){
  for(const button of controls)button.setAttribute('aria-pressed',String(button.dataset.edgeSkin===id));
 }
 doc.querySelector('#solid-toggle').closest('label').before(row);
 const style=doc.createElement('style');
 style.textContent='body:not(.windows) .edge-skins{display:none}.windows .edge-skins{flex-wrap:wrap;gap:6px}.windows .edge-skins button{display:grid;gap:3px;justify-items:center;font-size:12px;padding:5px 8px}';
 doc.head.append(style);
 return (id,colors)=>{
  sync(id);
  const g=drawing(100,100,colors);
  for(const button of controls){
   const context=button.firstChild.getContext('2d');
   context.setTransform(1.2,0,0,1.2,-18,-18);
   context.clearRect(0,0,100,100);
   g.rail(context,g.held(g.dock(),30,50,0,1),button.dataset.edgeSkin);
  }
 };
}

export function setupRing(desk,edge,interrupt,style,follow=()=>{}){
 const surface=desk.querySelector('.rail-motion'),canvas=surface.querySelector('canvas'),ctx=canvas.getContext('2d');
 const track=desk.querySelector('.windows-dots'),bar=track.parentElement;
 const note=desk.querySelector('#panel');
 let colors=[],W,H,geo,pose,gesture,raf,skipClick=false,previewing=false;
 function update(pages){
  const palette=pages.map(page=>page.color);
  if(palette.join()===colors.join())return;
  colors=palette;geo=drawing(W,H,colors);
 }
 // 以最后一次真实停靠的位置为准。首屏较小，不能把首屏的边界限制写回桌面。
 let fraction=.5;
 function place(p,remember=true){
  if(remember)fraction=p.side==='上'?p.x/W:p.y/H;
  pose=p;bar.dataset.side=p.side;
  bar.style.right=(p.side==='右'?0:p.side==='左'?W:W-p.x)+'px';
  bar.style.top=(p.side==='上'?0:p.y)+'px';
  bar.style.visibility='';
  surface.hidden=true;desk.classList.remove('rolling');
  follow(p);
 }
 function resize(reset=false){
  cancelAnimationFrame(raf);gesture=null;previewing=false;
  const side=reset?'右':(pose?.side||'右');
  if(reset)fraction=.5;
  W=desk.clientWidth;H=note?(desk.closest('.on-board')&&innerWidth>780?desk.clientHeight-desk.querySelector('.bar').offsetHeight:note.offsetHeight):desk.clientHeight-desk.querySelector('.desktop-line').offsetHeight;
  if(!W||!H)return;
  surface.style.height=H+'px';
  const d=Math.min(devicePixelRatio||1,3);
  canvas.width=Math.round(W*d);canvas.height=Math.round(H*d);
  ctx.setTransform(d,0,0,d,0,0);
  geo=drawing(W,H,colors);
  place(geo.dock(side,(side==='上'?W:H)*fraction),false);
 }
 function paint(p){
  surface.hidden=false;bar.style.visibility='hidden';
  ctx.clearRect(0,0,W,H);
  geo.rail(ctx,p,style());
  // 以七个页点的重心计算窗口位置，抓住两端拖动也不会跳位。
  if(!desk.classList.contains('showing')){
   const [x,y]=geo.center(p.from||p);
   follow(pose,{x,y},p.to,p.travel);
  }
 }
 // 演示只临时借用圆点的位置，不改变读者的停靠选择或当前便签。
 function stopPreview(){
  if(!previewing)return;
  cancelAnimationFrame(raf);previewing=false;place(pose);
 }
 function preview(){
  if(!geo||!pose||gesture)return;
  stopPreview();edge.clear();cancelAnimationFrame(raf);
  previewing=true;
  const from=pose,started=performance.now();
  const dx=from.side==='上'?0:(from.side==='左'?1:-1)*Math.min(W*.19,114);
  const dy=from.side==='上'?Math.min(H*.23,88):0;
  const held=geo.held(from,from.x+dx,from.y+dy,0);
  function tick(now){
   const ms=now-started;
   if(ms>1650){stopPreview();return;}
   if(reduced.matches)paint(held);
   else if(ms<430){
    const t=geo.smooth(ms/430);
    paint(geo.held(from,from.x+dx*t,from.y+dy*t,0,geo.smooth(t*1.35)));
   }else if(ms<1120)paint(held);
   else paint(geo.fit(geo.settle(held,from,ms-1120)));
   raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
 }
 function release(p){
  const to=geo.nearest(p);
  if(reduced.matches){place(to);return;}
  const start=performance.now();
  function tick(now){
   const ms=Math.max(0,now-start);
   if(ms>=530){place(to);return;}
   paint(geo.fit(geo.settle(p,to,ms)));
   raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
 }
 // 第三幕把圆点往上挪，再从新的位置切页。指针和圆点沿用手动拖动的抓取点。
 function movie(t){
  const from=geo.dock(),to=geo.dock('右',H*.31);
  const a=7470,b=8160,c=b+340;

  if(t<a||t>=c||reduced.matches){
   const end=t<b?from:to;
   if(!surface.hidden||pose.y!==end.y||pose.side!==end.side)place(end);
   return [end.x,end.y];
  }
  const progress=geo.smooth((t-a)/(b-a));
  const x=from.x-Math.min(92,W*.18)*Math.sin(Math.PI*progress*.83);
  const y=geo.mix(from.y,to.y,progress);
  const held=geo.held(from,x,y,0);
  if(t<b){
   paint(held);
   return geo.pathPoint(0,held);
  }
  paint(geo.fit(geo.settle(held,to,t-b)));
  return [geo.mix(x,to.x,geo.smooth((t-b)/340)),to.y];
 }
 function endMovie(){
  if(!surface.hidden&&geo)place(geo.dock('右',H*.31));
 }
 track.addEventListener('pointerdown',e=>{
  if(e.button!==0||gesture||!geo)return;
  interrupt();cancelAnimationFrame(raf);edge.clear();
  const rect=desk.getBoundingClientRect();
  const grip=geo.clamp(pose.side==='上'?e.clientX-rect.left-pose.x:e.clientY-rect.top-pose.y,-54,54);
  gesture={x:e.clientX,y:e.clientY,id:e.pointerId,rect,grip};
  e.target.setPointerCapture(e.pointerId);
 });
 desk.addEventListener('pointermove',e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const {x,y,grip,rect}=gesture;
  if(!gesture.p&&Math.hypot(e.clientX-x,e.clientY-y)<5)return;
  if(!gesture.p){
   desk.setPointerCapture(e.pointerId);edge.clear();desk.classList.add('rolling');
  }
  gesture.p=geo.held(pose,e.clientX-rect.left,e.clientY-rect.top,grip);
  paint(gesture.p);
 });
 desk.addEventListener('pointerup',e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const p=gesture.p;gesture=null;
  if(p){skipClick=true;release(p);}
 },true);
 desk.addEventListener('pointerdown',()=>{skipClick=false;},true);
 desk.addEventListener('click',e=>{if(skipClick&&e.detail){e.stopPropagation();skipClick=false;}},true);
 function cancel(){if(gesture){skipClick=true;gesture=null;place(pose);}}
 desk.addEventListener('pointercancel',cancel);
 window.addEventListener('blur',cancel);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')cancel();});
 resize();
 new ResizeObserver(()=>{if(!gesture&&!desk.classList.contains('showing'))resize();}).observe(desk);
 return {position:()=>pose,reset:()=>resize(true),resize:()=>resize(),update,movie,endMovie,preview,stopPreview};
}
