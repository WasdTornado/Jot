import {phrase} from './language.js';
// 只在场景里演出示例，绝不把剧情文字写进访客正在编辑的便签。
export function setupChat(showNote){
 const $=s=>document.querySelector(s);
 const desk=$('#worktop'),note=$('#scene-note'),album=$('.album'),chat=$('.conversation');
 const play=$('#play-scene'),replay=$('#replay-scene'),cue=$('.scene-cue'),progress=$('.scene-progress i');
 const key=$('#keychord'),reply=$('.reply'),draft=$('.compose span');
 const reduce=matchMedia('(prefers-reduced-motion:reduce)');
 const title=note.querySelector('strong'),list=[...note.querySelectorAll('.scene-lines div')];
 const lines=[phrase('给相机充电','Charge the camera'),phrase('带上长焦镜头','Pack the telephoto lens'),phrase('看看日出时间','Check the sunrise time')];
 const pointer=$('#pointer svg').cloneNode(true);
 pointer.classList.add('story-pointer');desk.append(pointer);
 const duration=15700;
 // 取真实控件的位置，分辨率变化时仍然对准折叠按钮与任务圆圈。
 function movePointer(){
  if(time<8800||time>=15100||manual){pointer.style.opacity='0';return;}
  const box=desk.getBoundingClientRect();
  const position=(el,x=.5,y=.5)=>{
   const r=el.getBoundingClientRect();
   return [r.left-box.left+r.width*x,r.top-box.top+r.height*y];
  };
  const points=[
   [8810,position(title,.53)],[9540,position(note.querySelector('.glyph'))],[9870,position(note.querySelector('.glyph'))],
   [10400,position(draft.parentNode,.35)],[11470,position(draft.parentNode,.93)],[11900,position(draft.parentNode,.93)],
   [12790,position(note.querySelector('.scene-head'),.65)],[13240,position(note.querySelector('.scene-head'),.62)],
   [13890,position(list[0],.03)],[14400,position(list[0],.03)],[15100,position(list[0],.42)]
  ];
  const k=Math.max(1,points.findIndex(([t])=>t>=time));
  const [a,pos]=points[k-1],[b,end]=points[k],mix=ramp(a,b);
  const [x,y]=pos.map((v,i)=>v+(end[i]-v)*mix);
  const press=[9760,11800,14080].some(t=>Math.abs(time-t)<95);
  pointer.style.transform='translate('+(x-3)+'px,'+(y-2)+'px) scale('+(press?.77:1)+')';
  pointer.style.opacity=ramp(8810,9160)*(1-ramp(14400,15060));
 }

 let time=0,frame=0,base=0,inView=false,paused=false,manual=false;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const ramp=(a,b)=>{const v=clamp((time-a)/(b-a));return v*v*(3-2*v)};
 const write=(node,value,start,end)=>{
  const text=value.slice(0,Math.floor(value.length*clamp((time-start)/(end-start))));
  if(node.textContent!==text)node.textContent=text;
  node.classList.toggle('typing',time>=start&&time<end);
 };
 function say(text){if(cue.textContent!==text)cue.textContent=text;}
 function control(){
  const ended=time>=duration;
  play.hidden=ended;
  play.setAttribute('aria-label',paused?phrase('继续场景演示','Resume scene'):phrase('暂停场景演示','Pause scene'));
  play.querySelector('path').setAttribute('d',paused?'M7 5v14l11-7Z':'M8 5v14M16 5v14');
  replay.classList.toggle('ended',ended);
 }
 function draw(){
  const folded=time>=9780;
  chat.style.setProperty('--invited',ramp(220,650));
  chat.style.setProperty('--reminded',ramp(1470,1880));
  chat.style.setProperty('--answered',ramp(11870,12230));
  write(draft,time>=11870?'':reply.textContent,10550,11600);
  key.classList.toggle('struck',time>=2900&&time<3350);
  const appear=ramp(3100,3570);
  note.style.opacity=appear;
  note.style.transform='translateY('+((1-appear)*-18)+'px) scale('+(.91+.09*appear)+')';
  note.classList.toggle('folded',folded);
  note.querySelector('use').setAttribute('href',folded?'#expand':'#i-collapse');
  note.style.setProperty('--fold',ramp(9760,10150));
  note.style.setProperty('--summary',ramp(12750,13100));
  const body=note.querySelector('.scene-paper');
  body.style.opacity=1-ramp(9570,9900)+ramp(12750,13100);
  write(title,phrase('周六，去海边。','Saturday by the sea'),3750,4960);
  list.forEach((el,index)=>{
   const start=5240+index*1270;
   el.style.visibility=time<start?'hidden':'visible';
   write(el,lines[index],start+115,start+1040);
  });
  list[0].classList.toggle('checked',time>=14080);
  note.classList.toggle('check',time>=13860&&time<14260);
  movePointer();
  progress.style.transform='scaleX('+time/duration+')';
  say(time<2850?phrase('小满发来一张海边的照片。','Mia sends a photo of the coast.'):time<5100?phrase('按下快捷键，叫出 Jot。','Press the shortcut to open Jot.'):time<9720?phrase('顺手列好出发清单。','Make a quick packing list.'):time<12750?phrase('折叠便签，接着回消息。','Fold the note and get back to the chat.'):time<14080?phrase('悬停查看待办。','Hover to check the list.'):phrase('相机充好电了，勾掉一项。','Camera charged. Check it off.'));
  if(time>=duration){
   control();
   if(manual) say(phrase('这里和上方共用同一页便签。','You’re writing on the same page as above.'));
  }
 }
 function stop(){cancelAnimationFrame(frame);frame=0;}
 function run(){
  stop();
  if(!inView||document.hidden||paused||manual||time>=duration)return;
  base=performance.now()-time;
  const tick=now=>{
   time=Math.min(duration,Math.max(0,now-base));draw();
   if(time<duration)frame=requestAnimationFrame(tick);else frame=0;
  };
  frame=requestAnimationFrame(tick);
 }
 function manualMode(){
  if(manual)return;
  stop();manual=true;desk.classList.add('exploring');
  time=duration;draw();
 }
 function photos(on){
  album.hidden=!on;chat.hidden=on;
  desk.querySelectorAll('.app-name').forEach(el=>el.textContent=on?phrase('照片','Photos'):phrase('信息','Messages'));
 }
 $('.shared-shot').onclick=()=>{manualMode();showNote(false);photos(true);};
 $('.chat-back').onclick=()=>{photos(false);$('.shared-shot').focus({preventScroll:true});};
 desk.addEventListener('keydown',e=>{if(e.key==='Escape'&&!album.hidden)photos(false);});
 play.onclick=()=>{paused=!paused;control();run();};
 function start(){
  showNote(false);photos(false);manual=false;paused=false;
  desk.classList.remove('exploring');

  time=reduce.matches?duration:0;
  draw();control();run();
 }
 replay.onclick=()=>{
  if(reduce.matches)return;
  start();
 };
 document.addEventListener('visibilitychange',run);
 reduce.addEventListener('change',()=>{if(!manual)start();});
 new IntersectionObserver(entries=>{
  const entry=entries[entries.length-1];
  inView=entry.intersectionRatio>=.43;
  run();
 },{threshold:[0,.43]}).observe(desk);
 start();
 return {manualMode,reset:start};
}
