// 同页查看安装图片，缩放中心跟随鼠标或双指中点。
(()=>{
 const links=[...document.querySelectorAll('.install-zoom')];
 if(!links.length)return;
 const en=document.documentElement.lang.startsWith('en');
 const names=en?['Installation screenshots','Previous','Next','Zoom out','Zoom in','Fit','Close']:['安装截图','上一张','下一张','缩小','放大','适应窗口','关闭'];
 const dialog=document.createElement('dialog');
 dialog.className='shots';dialog.setAttribute('aria-label',names[0]);
 const icon=(i,path)=>'<button type="button" data-n="'+i+'" title="'+names[i]+'" aria-label="'+names[i]+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg></button>';
 dialog.innerHTML='<div class="shot-top"><strong></strong>'+icon(6,'M5 5l14 14M19 5 5 19')+'</div><div class="shot-space"><img draggable="false"></div><div class="shot-tools">'+icon(1,'M15 5l-7 7 7 7')+'<span aria-live="polite"></span>'+icon(2,'M9 5l7 7-7 7')+'<i></i>'+icon(3,'M5 12h14')+'<button type="button" data-n="5" title="'+names[5]+'" aria-label="'+names[5]+'"></button>'+icon(4,'M5 12h14M12 5v14')+'</div>';
 document.body.append(dialog);
 const $=s=>dialog.querySelector(s),space=$('.shot-space'),img=$('img'),buttons=[...dialog.querySelectorAll('button')];
 let n=0,z=1,x=0,y=0,source,click,gesture;
 const touches=new Map();
 const limit=(v,m)=>Math.max(-m,Math.min(m,v));
 function draw(){
  x=limit(x,Math.max(0,(img.offsetWidth*z-space.clientWidth)/2));
  y=limit(y,Math.max(0,(img.offsetHeight*z-space.clientHeight)/2));
  img.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+z+')';
  img.style.cursor=z===1?'zoom-in':'grab';
  $('[data-n="5"]').textContent=Math.round(100*z)+'%';
  $('[data-n="3"]').disabled=z<=1;$('[data-n="4"]').disabled=z>=5;
 }
 function zoom(level,event){
  const a=Math.min(5,Math.max(1,level)),r=space.getBoundingClientRect();
  const cx=event?event.clientX-r.x-r.width/2:0,cy=event?event.clientY-r.y-r.height/2:0;
  x=cx+(x-cx)*a/z;y=cy+(y-cy)*a/z;z=a;draw();
 }
 function show(index){
  n=(index+links.length)%links.length;
  const original=links[n].querySelector('img');
  const label=original.alt;
  $('.shot-top strong').textContent=label;$('.shot-tools span').textContent=(n+1)+' / '+links.length;
  img.alt=original.alt;img.src=original.src;x=y=0;z=1;draw();
 }
 links.forEach((button,i)=>button.onclick=e=>{
  e.preventDefault();source=button;dialog.showModal();show(i);$('[data-n="6"]').focus({preventScroll:true});
 });
 img.onload=draw;
 const actions=[null,()=>show(n-1),()=>show(n+1),()=>zoom(z/1.4),()=>zoom(z*1.4),()=>zoom(1),()=>dialog.close()];
 for(const b of buttons)b.onclick=()=>actions[b.dataset.n]();
 dialog.addEventListener('keydown',e=>{
  const i={ArrowLeft:1,ArrowRight:2,'-':3,'=':4,'+':4,'0':5}[e.key];
  if(i&&!e.metaKey&&!e.ctrlKey){e.preventDefault();actions[i]();}
 });
 dialog.onclose=()=>{touches.clear();click=gesture=null;source?.focus({preventScroll:true});};
 dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
 space.addEventListener('wheel',e=>{e.preventDefault();zoom(z*Math.exp(-e.deltaY*.002),e);},{passive:false});
 function pair(){
  const [a,b]=touches.values();
  return {clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2,d:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
 }
 space.onpointerdown=e=>{
  if(e.button!==0)return;
  space.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);
  click=touches.size===1?e:null;if(touches.size===2)gesture=pair();
 };
 space.onpointermove=e=>{
  const prev=touches.get(e.pointerId);if(!prev)return;
  touches.set(e.pointerId,e);
  if(click&&Math.hypot(e.clientX-click.clientX,e.clientY-click.clientY)>4)click=null;
  if(touches.size===2&&gesture){
   const next=pair();zoom(z*next.d/gesture.d,next);gesture=next;
  }else if(z>1){x+=e.clientX-prev.clientX;y+=e.clientY-prev.clientY;draw();}
 };
 function end(e){
  if(!touches.delete(e.pointerId))return;
  if(e.type==='pointerup'&&click){
   if(click.target===img)zoom(z===1?2:1,e);else if(click.target===space)dialog.close();
  }
  click=gesture=null;
 }
 space.onpointerup=space.onpointercancel=end;
 addEventListener('resize',()=>{if(dialog.open)draw();});
})();
