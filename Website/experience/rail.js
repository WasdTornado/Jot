// 右侧贴边按 Windows 的 EdgeWindow 和 EdgeMotion 绘制。每条只创建一个可见纸角。
const easeIn = t => 1 - (1-t)**3.7;
const easeOut = t => 1 - t*t*(2-t);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export function setupEdge(group,open,interrupt=()=>{}){
 const rail=group.parentElement;
 const paper=document.createElement('button');
 paper.className='rail-paper';
 paper.tabIndex=-1;
 paper.innerHTML='<span></span><b></b>';
 paper.hidden=true;
 rail.prepend(paper);
 let pages=[],visible=-1,target=-1,amount=0,initial=0,start=0,phase='',raf=0,leave;
 let manual=false,pressed=null;
 const dots=group.children;
 function aim(index){
  if(index===target)return;
  dots[target]?.classList.remove('pointed');
  target=index;
  dots[target]?.classList.add('pointed');
  rail.classList.toggle('spread',target>=0);
 }
 function label(){
  const page=pages[visible];
  if(!page)return;
  paper.style.setProperty('--dot',page.color);
  paper.firstElementChild.textContent=String(visible+1).padStart(2,'0');
  paper.lastElementChild.textContent=page.name;
  paper.setAttribute('aria-label',(document.documentElement.lang==='en'?'Open ':'打开')+page.name);
 }
 function draw(index,value){
  const changed=visible!==index;
  visible=index;amount=value;
  paper.hidden=visible<0||value<=0;
  if(changed)label();
  if(paper.hidden)return;
  const x=12-81*amount,y=(visible-3)*18-53-17*amount,angle=-25+7*amount;
  paper.style.transform='translate('+x+'px,'+y+'px) rotate('+angle+'deg)';
  paper.style.opacity=Math.min(1,amount*2.5);
  paper.style.pointerEvents=target===visible?'auto':'none';
 }
 function begin(next,now){
  initial=amount;phase=next;start=now;
  if(!raf)raf=requestAnimationFrame(advance);
 }
 function advance(now){
  raf=0;
  const t=Math.max(0,Math.min(1,(now-start)/(phase==='out'?78:165)));
  if(phase==='out'){
   draw(visible,initial*easeOut(t));
   if(t===1){
    draw(target,0);
    if(target>=0)begin('in',now);else phase='';
    return;
   }
  }else{
   draw(visible,initial+(1-initial)*easeIn(t));
   if(t===1){phase='';return;}
  }
  raf=requestAnimationFrame(advance);
 }
 function stop(){
  cancelAnimationFrame(raf);raf=0;phase='';
 }
 function clear(){
  clearTimeout(leave);stop();manual=false;aim(-1);draw(-1,0);
 }
 function point(index){
  clearTimeout(leave);
  if(target===index)return;
  aim(index);
  if(reduce.matches){stop();draw(index,index<0?0:1);return;}
  if(amount===0||visible===index){
   draw(index,amount);
   if(index<0)stop();else begin('in',performance.now());
  }else if(phase!=='out'){
   paper.style.pointerEvents='none';
   begin('out',performance.now());
  }
 }
 // 播放、暂停和跳转使用演示自身的时间，与鼠标预览共用同一组位移曲线。
 function movie(time){
  if(manual||raf)clear();
  // 点条移到手边后，先露出第一页的纸角，随后点击打开。
  if(time>=8590&&time<8960){
   aim(0);draw(0,reduce.matches?1:easeIn(Math.min(1,(time-8590)/165)));return;
  }
  const n=time<480||time>=1940?-1:time<940?0:time<1380?1:2;
  aim(n);
  if(n<0){draw(-1,0);return;}
  if(reduce.matches){draw(n,1);return;}
  const elapsed=time-[480,940,1380][n];
  if(n>0&&elapsed<78)draw(n-1,easeOut(elapsed/78));
  else draw(n,easeIn(Math.min(1,(elapsed-(n?78:0))/165)));
 }
 function visit(index){
  if(!pages[index])return;
  interrupt();clear();open(index);
 }
 function hover(index){
  interrupt();manual=true;point(index);
 }
 paper.onclick=()=>{if(visible===target)visit(visible);};
 rail.addEventListener('pointerenter',()=>clearTimeout(leave));
 rail.addEventListener('pointerleave',()=>{
  if(manual)leave=setTimeout(()=>{manual=false;point(-1);},55);
 });
 rail.addEventListener('focusout',e=>{
  if(!rail.contains(e.relatedTarget)&&!rail.matches(':hover')){manual=false;point(-1);}
 });
 rail.addEventListener('pointerdown',e=>{pressed=[e.clientX,e.clientY];});
 rail.addEventListener('click',e=>{
  if(pressed&&e.detail&&Math.max(Math.abs(e.clientX-pressed[0]),Math.abs(e.clientY-pressed[1]))>5)e.stopPropagation();
  pressed=null;
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&manual)clear();});
 function update(next){
  pages=next.pages;
  pages.forEach((page,i)=>{
   let dot=dots[i];
   if(!dot){
    dot=document.createElement('button');
    dot.onpointerenter=e=>{if(!e.buttons&&e.pointerType!=='touch')hover(i);};
    dot.onfocus=()=>{if(dot.matches(':focus-visible'))hover(i);};
    dot.onclick=()=>visit(i);
    group.append(dot);
   }
   dot.style.setProperty('--dot',page.color);
   dot.setAttribute('aria-pressed',String(page.id===next.pageID));
   dot.setAttribute('aria-label',page.name);
  });
  label();
 }
 return {update,clear,point,movie};
}
