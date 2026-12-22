import {phrase} from './language.js';
// 这段演示只使用独立的样例。计时、暂停和跳转共享同一条时间轴。
const $=s=>document.querySelector(s);
const clamp=x=>Math.min(1,Math.max(0,x));
const step=(x,a,b)=>clamp((x-a)/(b-a));
const ease=t=>t*t*(3-2*t);
const ramp=(x,a,b)=>ease(step(x,a,b));
const lerp=(a,b,t)=>a+(b-a)*t;
const timeline=[0,2800,7100,10000,14800];
const pages=[
 [phrase('灵感','Ideas'),phrase('海边的光影','Coastal light'),phrase('清早去拍码头的渔船。','Catch the boats at first light.'),phrase('给水面的倒影留一张。','Photograph the reflections.')],
 [phrase('工作','Work'),phrase('周五收尾','Friday wrap-up'),phrase('提交本周的设计稿','Send the latest designs'),phrase('整理讨论记录','Review meeting notes')],
 [phrase('日常','Daily'),phrase('周六，去海边。','Saturday by the sea'),phrase('给相机充电','Charge the camera'),phrase('带上长焦镜头','Pack the telephoto lens'),phrase('看看日出时间','Check the sunrise time')]
];
const colors=['#b58d29','#bd7647','#b74760','#9a78ac','#87838c','#438b98','#758d5d'];
export function createMovie(desk,win,ended,rail,ring){
 const movie=$('#movie'),sheet=$('#sheet'),peek=$('#peek'),fold=$('#fold'),list=$('#fold-list'),pointer=$('#pointer'),bar=$('#transport');
 const body=$('.film-body'),chapters=[...document.querySelectorAll('[data-step]')];
 const pearls=[...document.querySelectorAll('.pearls')];
 for(const group of pearls)group.innerHTML=colors.map((c,i)=>'<i class="'+(i===2?'on':'')+'" style="--dot:'+c+'"></i>').join('');
 let t=0,start,raf,active=false,playing=false,previous,geo,pausedByVisibility=false;
 function measure(){
  const parent=desk.getBoundingClientRect(),w=desk.clientWidth,h=sheet.offsetHeight;
  const top=sheet.offsetTop,left=sheet.offsetLeft-sheet.offsetWidth/2;
  const coords=el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2-parent.left,r.top+r.height/2-parent.top]};
  const dots=[...sheet.querySelectorAll('.pearls i')].map(i=>[left+i.offsetLeft+i.offsetWidth/2,top+26]);
  const tray=coords($('#tray'));
  const edge=[...$('#desk .windows-dots').children].map(coords);
  const shift=-Math.min(67,Math.max(2,left-5));
  const fx=Math.min((w-fold.offsetWidth)/2,Math.max((fold.offsetWidth-w)/2,shift*.6)),fy=top+h*.27;
  const px=Math.max(-(w-peek.clientWidth)/2+2,tray[0]-w/2);
  geo={w,h,top,left,dots,tray,edge,shift,fx,fy,px};
 }
 function transport(state,label){bar.dataset.state=state;bar.setAttribute('aria-label',label);bar.title=label;}
 function content(page){
  const sample=pages[page];
  let txt='',typed=t>=2800&&t<7050;
  if(page===2){
   const heading=sample[1].slice(0,Math.floor(step(t,2920,3690)*sample[1].length));
   const events=[4270,5080,5980];
   txt='<b>'+heading+'</b>';
   if(t>=3740&&t<4270)txt+='<div class="raw">'+(t<3910?'[':t<4140?'[]':'[]　')+'</div>';
   for(const [i,time] of events.entries()){
    if(t<time)continue;
    const task=sample[i+2];
    txt+='<div class="'+(i===0&&t>12930?'done':'')+'">'+task.slice(0,Math.floor(step(t,time+75,time+730)*task.length))+'</div>';
   }
  }else txt='<b>'+sample[1]+'</b>'+sample.slice(2).map(x=>page?'<div>'+x+'</div>':'<p>'+x+'</p>').join('');
  const key=page+txt+typed;
  if(previous===key)return;
  previous=key;
  body.innerHTML=txt;
  if(typed)body.lastElementChild.classList.add('caret');
  for(const [i,node] of [...sheet.querySelectorAll('.pearls i')].entries())node.classList.toggle('on',i===page);
  $('.film-head small').textContent='0'+(page+1)+'　 '+sample[0];
 }
 function render(){
  if(!geo)measure();
  const {w,h,top,left,dots,tray,edge,shift,fx,fy,px}=geo;
  const os=win(),index=timeline.findLastIndex(v=>t>=v);
  const a=Math.min(3,index);
  const cue=[os?phrase('沿着贴边圆点，找到今天的便签。','Hover over the dots to find today’s note.'):phrase('停在菜单栏图标上，先看一眼。','Hover over the menu bar icon for a peek.'),t>=3700?phrase('输入 [] 和空格，随手列个待办。','Type [] and a space to start a task.'):phrase('想到什么，就记什么。','Catch a thought while it’s fresh.'),os?phrase('把圆点拖到手边，点一下切页。','Drag the dots closer. Click to switch notes.'):phrase('滑过七颗圆点，预览不同的页。','Glide over the seven dots to preview each note.'),t<11450?phrase('拖到手边，双击顶部折成小条。','Drag it closer. Double-click the top to fold it.'):phrase('悬停就能勾选，不用展开便签。','Hover to check off a task while folded.')][a];
  if($('#caption').textContent!==cue)$('#caption').textContent=cue;
  chapters.forEach(btn=>{
   const i=Number(btn.dataset.step);
   const current=i===a;
   if(btn.getAttribute('aria-current')!==String(current))btn.setAttribute('aria-current',current);
   btn.style.setProperty('--fill',step(t,timeline[i],timeline[i+1]));
  });
  const moving=os?ring.movie(t):null;
  const spot=os?(t>=8930&&t<9540?0:2):(t<7550?2:t<8190?0:t<8870?1:2);
  content(spot);
  const emerge=ramp(t,1840,2470),detach=ramp(t,10270,10970);
  const squeeze=ramp(t,11260,11660)-ramp(t,14000,14540);
  const slide=detach-ramp(t,14000,14540);
  const floatY=slide*25+squeeze*(fy-top-h/2-2);
  const initial=os?[w-24,top+h/2-28]:tray;
  const pull=1-emerge;
  // 折叠时按小条的尺寸裁去四周，纸面文字始终保持原比例。
  const insetX=Math.max(0,(sheet.offsetWidth-fold.offsetWidth)/2)*squeeze;
  const insetY=(h-46)*squeeze/2;
  sheet.style.clipPath=squeeze?'inset('+insetY+'px '+insetX+'px round 16px)':'none';
  const tx=shift*slide+(fx-shift)*squeeze+pull*(initial[0]-sheet.offsetLeft);
  const ty=floatY+pull*(initial[1]-top-h/2);
  sheet.style.transform='translate('+tx+'px,'+ty+'px) scale('+(1-pull*.7)+')';
  sheet.style.opacity=clamp(emerge*2)*(1-step(squeeze,.76,1));
  peek.style.opacity=os?0:ramp(t,700,995)*(1-ramp(t,1790,2060));
  peek.style.transform='translateX('+px+'px) scale('+(.87+.13*ramp(t,680,1000))+')';
  if(os)rail.movie(t);
  $('#tray').classList.toggle('pointed',t>560&&t<1910&&!os);
  fold.style.top=fy+'px';fold.style.transform='translateX('+fx+'px)';
  fold.style.opacity=step(squeeze,.72,.95);
  list.style.top=(fy+51)+'px';
  const shown=ramp(t,11900,12120)-ramp(t,13490,13760);
  list.style.opacity=shown;
  list.style.transform='translateX('+fx+'px) scaleY('+(.86+.14*shown)+')';
  $('#fold-list div').classList.toggle('done',t>12930);
  $('#fold small').textContent=t>12930?phrase('2 项','2 left'):phrase('3 项','3 left');
  const grip=[left+Math.max(73,sheet.offsetWidth*.24),top+25];
  const center=[w/2+fx,fy+22];
  const first=os&&edge.length===7?[[490,...edge[0]],[760,...edge[0]],[960,...edge[1]],[1190,...edge[1]],[1390,...edge[2]],[1820,...edge[2]]]
   :[[560,...tray],[1040,...tray],[1490,w/2+px,top+61],[1810,w/2+px,top+61]];
  const switching=os?[[7470,w-7,h/2],[8500,w-7,h*.31],[8600,w-7,h*.31-54],[8930,w-7,h*.31-54],[9530,...dots[2]],[9750,...dots[2]]]:
   [[7590,...dots[0]],[8020,...dots[0]],[8260,...dots[1]],[8650,...dots[1]],[8950,...dots[2]],[9680,...dots[2]]];
  const path=[[0,w*.76,h*.46],...first,[2520,left+64,top+108],[2950,left+64,top+108],[3710,w*.71,top+190],[6960,w*.71,top+190],
   ...switching,
   [10270,...grip],[10970,grip[0]+shift,grip[1]+25],[11280,grip[0]+shift,grip[1]+25],
   [11650,...center],[12100,...center],[12780,w/2+fx-list.offsetWidth/2+25,fy+101],
   [13210,w/2+fx-list.offsetWidth/2+25,fy+101],[13800,w/2+fx+fold.offsetWidth/2-26,fy+21],
   [14050,w/2+fx+fold.offsetWidth/2-26,fy+21],[14810,w*.79,top+110]];
  const dest=path.findIndex(p=>p[0]>t);
  const from=path[dest-1],to=path[dest];
  if(!from||!to)return;
  const pos=ramp(t,from[0],to[0]);
  const click=[1790,2650,...(os?[7470,8930,9530]:[]),10270,11050,11230,12900,13990].findLast(n=>t>=n)??-1000;
  const pulse=step(t,click,click+290);
  const [pxNow,pyNow]=os&&t>=7470&&t<8500?moving:[lerp(from[1],to[1],pos),lerp(from[2],to[2],pos)];
  pointer.style.transform='translate('+(pxNow-2)+'px,'+(pyNow-2)+'px) scale('+(1-.13*Math.sin(Math.PI*pulse))+')';
  pointer.style.opacity=(1-ramp(t,14060,14530))*(1-.75*(ramp(t,3580,3800)-ramp(t,6840,7110)));
  pointer.lastElementChild.style.opacity=1-pulse;
  pointer.lastElementChild.style.transform='scale('+(.25+pulse)+')';
 }
 function tick(now){
  t=Math.max(0,now-start);
  if(t>=timeline.at(-1))return finish(true);
  render();raf=requestAnimationFrame(tick);
 }
 function play(index){
  cancelAnimationFrame(raf);
  if(!active||index!==undefined){
   t=timeline[index??0];
   rail.clear();ring.reset();
  }
  active=playing=true;pausedByVisibility=false;movie.hidden=false;
  desk.classList.add('showing');measure();render();start=performance.now()-t;
  transport('play',phrase('暂停演示','Pause demo'));raf=requestAnimationFrame(tick);
 }
 function pause(){cancelAnimationFrame(raf);playing=false;transport('pause',phrase('继续演示','Resume demo'));}
 function finish(complete=false){
  if(!active)return;
  pause();held=false;active=false;pausedByVisibility=false;movie.hidden=true;
  desk.classList.remove('showing');$('#tray').classList.remove('pointed');
  ring.endMovie();rail.clear();
  for(const btn of chapters){btn.setAttribute('aria-current','false');btn.style.setProperty('--fill',complete?1:0);}
  transport('idle',phrase('重播演示','Replay demo'));ended();
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&playing){pausedByVisibility=true;pause();}
  else if(!document.hidden&&pausedByVisibility)play();
 });
 bar.onclick=()=>playing?pause():play();
 chapters.forEach(btn=>btn.onclick=()=>play(Number(btn.dataset.step)));
 let held=false;
 return {get active(){return active},
  hold(){if(playing){held=true;pause();}},
  resume(){if(held&&active){held=false;play();}},
  finish,play,resize(){if(active){ring.resize();measure();render();}}};
}
