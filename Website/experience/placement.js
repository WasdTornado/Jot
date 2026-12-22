// 两端都用桌面内的可用工作区计算位置。编辑器保留客户端逻辑尺寸，所有坐标使用网页像素。
export function createPlacement(desk,panel,win,mode,app){
 const stage=desk.closest('#stage'),menu=stage.querySelector('.scenes');
 const bar=desk.querySelector('.bar'),tray=desk.querySelector('#tray');
 let free=false,oldPin=false,nearTray=false,point,drag,anchor,edgeOn=true;
 let position={x:0,y:0},moving=false;
 function commitPosition(){
  panel.style.transform='translate3d('+Math.round(position.x)+'px,'+Math.round(position.y)+'px,0)';
 }
 function travelling(value){
  if(moving&&!value&&full())commitPosition();
  moving=value;
 }
 const full=()=>stage.classList.contains('on-board')&&innerWidth>780;
 const limit=(x,a,b)=>Math.min(Math.max(a,x),Math.max(a,b));
 function dimensions(){
  const windows=win(),width=desk.clientWidth,height=desk.clientHeight;
  const top=windows?0:bar.offsetHeight,bottom=windows?height-bar.offsetHeight:height;
  const w=panel.offsetWidth,h=panel.offsetHeight,ratio=w/480;
  return {width,height,top,bottom,w,h,ratio};
 }
 function setFloating(value){
  if(value===free)return;
  free=value;
  const pin=app('#pin-button');
  if(value)oldPin=pin?.getAttribute('aria-pressed')==='true';
  if(pin&&(pin.getAttribute('aria-pressed')==='true')!==(value||oldPin))pin.click();
  panel.classList.toggle('floating',free);
  mode(free);
 }
 function constrain({x,y},d,pad=0){
  return {x:limit(x,pad,d.width-d.w-pad),y:limit(y,d.top+pad,d.bottom-d.h-pad)};
 }
 function dock(a,d){
  const {width,w,h,bottom,ratio,top}=d;
  if(!win()){
   const rect=tray.getBoundingClientRect();
   const bounds=desk.getBoundingClientRect();
   const cx=(rect.left+rect.width/2-bounds.left)*width/bounds.width;
   const x=limit(cx-w/2,8,width-w-8);
   panel.style.setProperty('--tip',limit(cx-x,32,w-32)+'px');
   return {x,y:top+9};
  }
  if(nearTray||!edgeOn)return {x:width-w-(nearTray?14:24)*ratio,y:nearTray?bottom-h-12*ratio:(bottom-h)/2};
  const gap=Math.round(20*ratio);
  const side=a?.side||'右';
  return constrain({
   x:side==='上'?a.x-w/2:side==='左'?gap:width-gap-w,
   y:side==='上'?gap:(a?.y??bottom/2)-h/2
  },d);
 }
 function adjustMenu(x,w,d){
  const edge=menu.offsetWidth+42;
  const left=x<edge,right=x+w>d.width-edge;
  if(!left||!right)menu.classList.toggle('across',left);
 }
 function place(p,d,tracking=false){
  position=constrain(p,d,free?7:0);
  let {x,y}=position;
  x=Math.round(x);y=Math.round(y);
  panel.style.setProperty('--px',x+'px');panel.style.setProperty('--py',y+'px');
  if(!moving)commitPosition();
  panel.classList.toggle('tracking',tracking);
  if(!tracking&&!drag)adjustMenu(x,d.w,d);
 }
 function refresh(){
  if(!full()){
   panel.style.removeProperty('transform');panel.classList.remove('tracking');menu.classList.remove('across');
   return;
  }
  const d=dimensions();
  place(free&&point?point:dock(anchor,d),d);
  if(free)point=position;
 }
 function follow(a,held,target,t=0){
  anchor=a;
  if(!full()||!win()||free||!edgeOn)return;
  if(!held){refresh();return;}
  nearTray=false;
  const d=dimensions();
  const start=dock(a,d),horizontal=a.side==='上';
  // 与 Windows RailPose.Follow 一致，拖动时随重心平移，松手时过渡到目标边。
  const p=constrain({
   x:horizontal?held.x-d.w/2:start.x+held.x-a.x,
   y:horizontal?start.y+held.y-a.y:held.y-d.h/2
  },d);
  if(target){
   const end=dock(target,d);
   p.x+=(end.x-p.x)*t;p.y+=(end.y-p.y)*t;
  }
  place(p,d,true);
 }
 function start(x,y){
  if(!full())return;
  drag={x,y,from:position};panel.classList.add('dragging');
 }
 function move(x,y){
  if(!drag||!full())return;
  const dx=x-drag.x,dy=y-drag.y,d=dimensions();
  if(win()||dy>=112*d.ratio||Math.abs(dx)>=150*d.ratio)setFloating(true);
  place({x:drag.from.x+dx,y:drag.from.y+(free?dy:Math.max(0,dy))},d,true);
  if(free)point=position;
 }
 function end(){
  if(!drag)return;
  drag=null;panel.classList.remove('dragging');refresh();
 }
 function toggle(){
  nearTray=false;
  if(free){setFloating(false);point=null;}
  else{
   const d=dimensions();
   point={x:position.x,y:position.y+(win()?0:132*d.ratio)};setFloating(true);
  }
  refresh();
 }
 function strip(){
  if(!full())return [0,Math.max(14,desk.clientHeight*.26)];
  const d=dimensions();
  return [position.x+(d.w-d.width)/2,Math.max(0,position.y-parseFloat(getComputedStyle(desk).getPropertyValue('--top')))];
 }
 function relocate(x,y){
  if(!full())return;
  const d=dimensions();
  setFloating(true);point={x:x+(d.width-d.w)/2,y:y+parseFloat(getComputedStyle(desk).getPropertyValue('--top'))};
  refresh();
 }
 return {travelling,current:()=>position,refresh,follow,full,start,move,end,toggle,strip,relocate,
  open(tray=false){nearTray=tray;refresh();},
  edge(on){edgeOn=on;nearTray=false;refresh();},
  reset(){end();point=null;nearTray=false;setFloating(false);refresh();}
 };
}
