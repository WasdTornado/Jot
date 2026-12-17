// 只在 Windows 视图下装配系统入口。所有设置和样例页都经由离线编辑器更新。
const windowsScenes = [
  ['edge','贴边圆点','M4 4h16v16H4zM15 4v16M18 8h.1M18 12h.1M18 16h.1',
   '沿画板右侧的七颗圆点下滑。上一页纸角收回后下一页再探出。点击圆点或纸角打开，关闭回到贴边。',
   {'命中区':'16 × 126','圆点 / 步距':'5 / 18','纸角倾斜':'−18°','探出 / 收回':'165 / 78 ms'}],
  ['systray','系统托盘','M3 5h18v14H3zM3 15h18M16 17h2',
    '左击右下角图标打开，再点收起。右击切换菜单，试试关闭贴边浮窗。置顶也能主动收起。',
    {'最小宽度':'211','行高':'≥ 34','中心偏右':'14','距任务栏':'4'}],
];
function initWindowsBoard(scenes) {
  const item=id=>scenes.find(s=>s[0]===id);
  item('help')[3]='使用 Ctrl 组合键。点击键帽录制，Esc 取消。样例只记录按键，不向系统注册。';
  item('editor')[3]='滑过圆点试读，点击切页。拖动贴边浮窗，便签会跟随。拖动顶栏进入自由移动后，便签留在原位。点图钉左侧的四向箭头归位。';
  item('strip')[4]['折叠 / 展开']='185 / 205 ms';
  item('settings')[3]='贴边浮窗默认开启，可选三种皮肤。启动时检查更新为独立开关。';
  item('updates')[3]='体验检查、下载确认和校验后的安装确认。离线演示使用虚构版本，不联网、不写入系统。';
  item('updates')[4]={'手动入口':'设置 / 托盘','启动时检查':'默认关闭','安装前':'先保存'};
  const tray=$('#win-tray'),desktop=$('#desktop'),menu=$('#win-menu');
  const toggle=()=>{menu.hidden=true;if($('#frame').hidden)openPage(currentPage());else click('close');};
  function menuOpen(){
    const checked=app('#edge-toggle').checked;
    const entries=[
      ['M4 5h16v14H4zM4 9h16',$('#frame').hidden?'打开便签':'收起便签',toggle,app('[data-shortcut=global]').textContent],
      ['M4 4h16v16H4zM15 4v16','贴边浮窗',()=>click('edge-toggle'),checked?'✓':''],
      [item('settings')[2],'设置',()=>choose('settings')],
      [item('updates')[2],'检查更新',()=>update()],
      ['M10 4H4v16h6M9 12h12m-5-5 5 5-5 5','退出 Jot',()=>{desktop.hidden=true;$('#message').textContent='已退出演示 · 重新选择系统托盘可恢复';if(!$('#frame').hidden)click('close');}]
    ];
    menu.replaceChildren();
    entries.forEach(([path,label,fn,hint],i)=>{
      if(i===4)menu.append(document.createElement('hr'));
      const row=button(label,()=>{menu.hidden=true;fn();});
      const glyph=['\uE7C3','\uE90C','\uE713','\uE895','\uE7E8'][i];
      if(navigator.platform.startsWith('Win'))row.prepend(text('i',glyph));
      else row.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>');
      if(hint)row.append(text('small',hint));
      menu.append(row);
    });
    menu.hidden=false;
  }
  tray.onclick=toggle;
  tray.oncontextmenu=e=>{e.preventDefault();menuOpen();};
  document.addEventListener('pointerdown',e=>{if(!desktop.contains(e.target))menu.hidden=true;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.hidden=true;});
  const dialog=$('#win-dialog');
  function update(step=0) {
    const prompts=['发现 Jot 0.4.8（示例版本）。现在下载吗？','Jot 0.4.8 已校验。现在保存便签、安装并重启吗？',
      '演示结束。客户端收到保存成功的回执后才会启动安装。','已是最新版本。','Windows 更新源尚未发布。当前版本仍可正常使用。'];
    dialog.querySelector('p').textContent=prompts[step];
    const footer=dialog.querySelector('footer');
    footer.replaceChildren(button(step<2?'是':'确定',()=>{dialog.close();if(step<2)update(step+1);}));
    if(step<2)footer.append(button('否',()=>dialog.close()));
    dialog.showModal();
  }
  const dock=windowsDock();
  function syncRail(){
    const visible=app('#edge-toggle').checked;
    const overlay=!$('#frame').hidden;
    $('#preview').hidden=overlay&&!visible;
    $('#preview').classList.toggle('over-editor',overlay&&visible);
    $('#rail').hidden=!visible;
    if(visible)dock.attach();
    else {dock.reset();point(-1,true);}
  }
  function show(id,fromWindow){
    dock.reset();
    menu.hidden=true;
    app('#edge-toggle').addEventListener('change',syncRail);
    if(id!=='edge')syncRail();
    else $('#preview').classList.remove('over-editor');
    desktop.hidden=id!=='systray'&&!(fromWindow&&id==='editor'&&!desktop.hidden);
    if(id==='systray'){
      if(!fromWindow)menuOpen();
      action('打开便签',toggle);
      action('右键菜单',menuOpen);
      return true;
    }
    if(id==='edge')dock.start();
    if(id==='updates'){
      action('发现新版',()=>update());
      action('已是最新',()=>update(3));
      action('尚未发布',()=>update(4));
    }
    return false;
  }
  function transfer(origin,opening){
    const strip=$('#quick'),panel=$('#frame'),canvas=$('#canvas').getBoundingClientRect();
    if(!opening){
      const left=Math.max(0,Math.min(canvas.width-310,origin.left+origin.width/2-canvas.left-155));
      const top=Math.max(0,Math.min(canvas.height-46,origin.top-canvas.top));
      strip.style.transform='translate('+(left-(canvas.width-310)/2)+'px,'+(top-canvas.height/2+82)+'px)';
      strip.classList.toggle('above',top+181>canvas.height);
    }
    if(reduced.matches)return;
    // 同一张纸从主窗裁到折叠条，避免切换时闪现桌面或重叠两排圆点。
    const target=opening?panel:strip;
    const dest=target.getBoundingClientRect();
    const from=opening?origin:dest, to=opening?dest:origin;
    const layer=document.createElement('div');
    layer.style.cssText='position:absolute;pointer-events:none;z-index:1;box-shadow:0 8px 20px #0002;background:'+getComputedStyle(panel).backgroundColor;
    $('#canvas').append(layer);
    const key=(r,radius)=>({left:r.left-canvas.left+'px',top:r.top-canvas.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:radius+'px'});
    const duration=opening?205:185;
    const motion=layer.animate([key(from,15),key(to,22)],{duration,direction:opening?'normal':'reverse',easing:'cubic-bezier(.65,0,.35,1)'});
    motion.onfinish=motion.oncancel=()=>layer.remove();
    target.style.zIndex=2;
    target.animate([{opacity:0},{opacity:0,offset:opening?.30:.56},{opacity:1,offset:opening?.65:.88},{opacity:1}],{duration});
  }
  return {show,update,anchor:dock.anchor,transfer,align:dock.align};
}

// 与糖霜原型共用按弧长排点的几何关系。停靠时交回纸角和按钮的命中区。
function windowsDock(){
  const canvas=$('#curl'),ctx=canvas.getContext('2d'),bar=$('#rail'),track=$('#edge');
  let W,H,state,gesture,raf,variant,colors,moving;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
  function smooth(n){const t=clamp(n);return t*t*(3-2*t);}
  function dock(side='右',track=H/2){
    const top=side==='上'
    return {side,x:top?clamp(track,65,W-65):side==='右'?W-7:7,y:top?7:clamp(track,65,H-65),
      angle:top?-Math.PI/2:0,bend:0,grip:0}
  }
  // 沿同一条中心线画烘焙外沿、糖霜和七个页色圆点。点距沿弧长保持 18。
  function pathPoint(s,p,normal=0){
    const k=p.bend*2*Math.PI/126
    const u=n=>k<.00001?0:(1-Math.cos(k*n))/k
    const v=n=>k<.00001?n:Math.sin(k*n)/k
    const dx=(u(s)-u(p.grip)+normal*Math.cos(k*s))*(p.side==='左'?-1:1)
    const dy=v(s)-v(p.grip)-normal*Math.sin(k*s)
    return [p.x+dx*Math.cos(p.angle)-dy*Math.sin(p.angle),p.y+dx*Math.sin(p.angle)+dy*Math.cos(p.angle)]
  }
  function center(p){
    let x=0,y=0
    for(let i=-3;i<=3;i++){
      const pt=pathPoint(i*18,p)
      x+=pt[0]/7;y+=pt[1]/7
    }
    return [x,y]
  }
  function fit(p){
    if(p.from){
      const [x0,y0]=center(p.from),[cx,cy]=center(p)
      p={...p,x:p.x+mix(x0,p.to.x,p.travel)-cx,y:p.y+mix(y0,p.to.y,p.travel)-cy}
    }
    // 靠边迅速成环时，优先让七点都留在屏幕内。
    const margin=7+4*p.bend
    let xs=[],ys=[]
    for(let i=-63;i<=63;i+=3){
      const [x,y]=pathPoint(i,p)
      xs.push(x);ys.push(y)
    }
    return {...p,x:p.x+clamp(0,margin-Math.min(...xs),W-margin-Math.max(...xs)),
      y:p.y+clamp(0,margin-Math.min(...ys),H-margin-Math.max(...ys))}
  }
  function rail(c,pose,variant){
    const p=fit(pose),[cx,cy]=center(p)
    const icing=variant==='classic'?0:smooth((p.bend-.12)/.78),length=57+6*smooth((p.bend-.82)/.18)
    const pink=variant==='strawberry'
    c.save()
    const pulse=p.pulse||0
    c.translate(cx,cy)
    const horizontal=(p.to||p).side==='上'
    c.scale(1+pulse*(horizontal?.66:-1),1+pulse*(horizontal?-1:.66))
    c.translate(-cx,-cy)
    c.lineCap=c.lineJoin='round'
    function strip(width,color,dy=0,wiggle=0){
      c.beginPath()
      for(let i=0;i<=100;i++){
        const s=length*(i/50-1)
        const [x,y]=pathPoint(s,p,wiggle*(.78*Math.sin(.45*s)+.38*Math.sin(.8*s)))
        if(i)c.lineTo(x,y+dy);else c.moveTo(x,y+dy)
      }
      if(p.bend>=.999)c.closePath()
      c.strokeStyle=color;c.lineWidth=width;c.stroke()
    }
    c.shadowColor='#16203252';c.shadowBlur=10;c.shadowOffsetY=4
    strip(15+6*icing,'#3f34484a',icing)
    c.shadowColor='transparent'
    strip(14+6*icing,'#fffcf8')
    if(icing>0){
      c.globalAlpha=icing
      strip(14+6*icing,'#b65d2b',1.25*icing)
      strip(14+6*icing,'#e79347')
      strip(14+5*icing,'#ffc675',-.75*icing)
      strip(14+1.5*icing,pink?'#dc6b85':'#e9ac62',.35,icing)
      strip(14+1.5*icing,pink?'#ff9db6':'#ffe5b3',-1.2,icing)
      strip(13,pink?'#ffbdcc':'#fff2d9',-1.8,icing)
      for(let i=0;i<14;i++){
        let s=-49.5+i*9,offset=(i%2?1:-1)*(i%3?4:3.2)
        let [x,y]=pathPoint(s,p,offset)
        c.beginPath()
        c.moveTo(x-.95,y-1.6);c.lineTo(x+1,y+(i%3?-2.8:-.25))
        c.strokeStyle=i%3?'#fffef5':pink?'#ffeb89':'#f29b82';c.lineWidth=1.35;c.stroke()
      }
      c.globalAlpha=1
    }
    colors.forEach((color,i)=>{
      const [x,y]=pathPoint((i-3)*18,p)
      const dot=(x,y,r,color)=>{c.beginPath();c.arc(x,y, r,0,2*Math.PI);c.fillStyle=color;c.fill()}
      if(icing>0)dot(x,y+.65*icing,2.8,'rgba(104,49,22,'+icing*.29+')')
      dot(x,y-.48*icing,2.5,color)
      if(icing>0)dot(x-.8,y-1.55*icing,.8,'rgba(255,255,255,'+icing*.62+')')
    })
    c.restore()
  }
  function curvature(start,x,y){
    const away=start.side==='上'?y-7:start.side==='左'?x-7:W-7-x
    return smooth((away-4)/20)
  }
  function held(start,x,y,grip,bend=curvature(start,x,y)){
    return fit({...start,x,y,grip,bend})
  }
  function nearest(p){
    const [x,y]=center(p)
    return y<Math.min(x,W-x)?dock('上',x):dock(x<W/2?'左':'右',y)
  }
  // 按住时由距离控制，松手后由时间控制。回弹只改变形状，停靠点不参与振荡。
  function spring(ms){
    if(ms<=0||ms>=210)return 0
    return Math.sin(ms*.047)*Math.exp(-ms/80)*(1-smooth((ms-155)/55))
  }
  function settle(p,to,ms){
    if(ms>=530)return to
    const t=clamp(ms/340),turn=smooth(t/.91)
    const bend=p.bend*(1-.55*t-.45*smooth(t))
    const pulse=(p.pulse||0)*(1-smooth(ms/100))+.21*spring(ms-320)*p.bend
    return {...p,from:p,to,travel:smooth(t),angle:mix(p.angle,to.angle,turn),bend,pulse}
  }

  // 和客户端 Dock.Place、RailPose.Follow 一样，以画板作为可用桌面。
  const panel=$('#frame');
  function align(p=state){
    if(!p||floating||panel.hidden||bar.hidden)return;
    const w=panel.offsetWidth,h=panel.offsetHeight;
    const maxX=Math.max(0,W-w),maxY=Math.max(0,H-h);
    function position(pose){
      const [cx,cy]=center(pose);
      const [middleX,middleY]=pathPoint(0,pose);
      // 第四个点位于卷曲条带的内侧，给糖霜留出空隙。
      const inset=13+5*pose.bend;
      const x=pose.side==='上'?cx-w/2:pose.side==='左'?middleX+inset:middleX-inset-w;
      const y=pose.side==='上'?middleY+inset:cy-h/2;
      return [clamp(x,0,maxX),clamp(y,0,maxY)];
    }
    const [x,y]=position(p.from||p);
    const [endX,endY]=p.to?position(p.to):[x,y];
    const left=mix(x,endX,p.travel||0),top=mix(y,endY,p.travel||0);
    panel.style.translate=(left-maxX/2)+'px '+(top-maxY/2)+'px';
    // 靠近画板左侧或顶部时，标尺让到对侧。
    panel.classList.toggle('measure-right',left<35);
    panel.classList.toggle('measure-below',top<35);
  }
  function place(to) {
    moving=null;
    state=to;
    align();
    bar.dataset.side=to.side;
    bar.style.left=(to.side==='上'?to.x:to.side==='左'?0:W)+'px';
    bar.style.top=(to.side==='上'?0:to.y)+'px';
    bar.style.visibility='';
    canvas.hidden=true;
  }
  function reset(){
    cancelAnimationFrame(raf);
    gesture=moving=null;
    canvas.hidden=true;
    bar.style.visibility='';
  }
  function size(){
    W=$('#canvas').clientWidth; H=$('#canvas').clientHeight;
    canvas.width=W*devicePixelRatio; canvas.height=H*devicePixelRatio;
    ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
    const side=state?.side||'右';
    place(dock(side,side==='上'?state.x:state?.y??H/2));
  }
  new ResizeObserver(()=>{if(!bar.hidden&&!gesture)size();}).observe($('#canvas'));
  function paint(p){
    moving=fit(p);
    align(moving);
    bar.style.visibility='hidden';
    canvas.hidden=false;
    const [x,y]=center(moving);
    canvas.style.clipPath='circle(86px at '+x+'px '+y+'px)';
    ctx.clearRect(0,0,W,H);
    rail(ctx,p,variant);
  }
  function play(fn) {
    cancelAnimationFrame(raf);
    const start=performance.now();
    function next(now){
      const p=fn(Math.max(0,now-start));
      if(p.bend===0&&!p.from){place(p);return;}
      paint(p);
      raf=requestAnimationFrame(next);
    }
    raf=requestAnimationFrame(next);
  }
  function demo(){
    point(-1,true);
    const to=dock('右'),p=held(to,W*.6,H/2,0,1);
    if(reduced.matches){place(to);return;}
    play(ms=>ms<260?held(to,W-7-(W*.4-7)*smooth(ms/260),H/2,0,Math.max(.0001,smooth(ms/130))):
      ms<780?{...p,pulse:.18*spring(ms-260)}:settle(p,to,ms-780));
  }
  function attach(){
    colors=samples().map(page=>page.color);
    variant=app('[data-edge-skin][aria-pressed=true]')?.dataset.edgeSkin||'classic';
    size();
  }
  function start(){
    attach();
    if(!app('#edge-toggle').checked) {
      click('edge-toggle');
      $('#message').textContent='已在样例中开启贴边浮窗';
    }
    $('#hint').textContent='滑过圆点试读，拖出边缘卷成环，松手吸附到左、上或右侧。选择皮肤可重播动效。';
    const controls=$('#actions');
    const skins=[...doc().querySelectorAll('[data-edge-skin]')];
    for(const skin of skins){
      const choice=button(skin.textContent.trim(),()=>{
        variant=skin.dataset.edgeSkin;
        skin.click();
        for(const button of controls.querySelectorAll('[data-ring]'))
          button.setAttribute('aria-pressed',String(choice===button));
        demo();
      });
      choice.dataset.ring=skin.dataset.edgeSkin;
      const active=skin.getAttribute('aria-pressed')==='true';
      if(active)variant=skin.dataset.edgeSkin;
      choice.setAttribute('aria-pressed',String(active));
      controls.append(choice);
    }
  }
  // 在画布上捕获拖动，避免条带弯曲时丢失指针。点击不等待动画。
  track.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    variant=app('[data-edge-skin][aria-pressed=true]')?.dataset.edgeSkin||'classic';
    const rect=canvas.parentElement.getBoundingClientRect();
    e.target.setPointerCapture(e.pointerId);
    gesture={x:e.clientX,y:e.clientY,rect,grip:clamp(state.side==='上'?e.clientX-rect.left-state.x:e.clientY-rect.top-state.y,-54,54)};
  });
  const layer=canvas.parentElement;
  // 和原生窗口一致，回吸途中命中当前弧线就能重新抓住，松开不拖则继续停靠。
  layer.addEventListener('pointerdown',e=>{
    if(!moving||gesture||e.button!==0)return;
    const rect=layer.getBoundingClientRect();
    let grip=0,distance=Infinity;
    for(let s=-63;s<=63;s++){
      const [x,y]=pathPoint(s,moving);
      const d=Math.hypot(e.clientX-rect.left-x,e.clientY-rect.top-y);
      if(d<distance){grip=s;distance=d;}
    }
    if(distance>12)return;
    cancelAnimationFrame(raf);
    const resumed={...moving,from:undefined,to:undefined};
    const [x,y]=pathPoint(grip,resumed);
    gesture={x:e.clientX,y:e.clientY,grip,rect,resumed:{...resumed,x,y,grip},target:moving.to||state};
    layer.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointermove',e=>{
    if(!gesture||!(e.buttons&1))return;
    const {x,y,grip,rect}=gesture;
    const travel=Math.hypot(x-e.clientX,y-e.clientY);
    if(!gesture.pose&&travel<5)return;
    layer.setPointerCapture(e.pointerId);
    clearInterval(cycle);
    point(-1,true);
    const {resumed,target}=gesture;
    const tx=e.clientX-rect.left,ty=e.clientY-rect.top;
    if(resumed){
      const progress=smooth(travel/24);
      gesture.pose=held({...resumed,angle:mix(resumed.angle,target.angle,progress)},tx,ty,grip,
        mix(resumed.bend,curvature(target,tx,ty),progress));
    }else gesture.pose=held(state,tx,ty,grip);
    paint(gesture.pose);
  });
  window.addEventListener('pointerup',()=>{
    const p=gesture?.pose,stop=gesture?.target;
    gesture=null;
    if(!p){if(stop)place(stop);return;}
    const to=nearest(p);
    if(reduced.matches)place(to);
    else play(ms=>settle(p,to,ms));
  },true);
  window.addEventListener('pointercancel',()=>{if(gesture){reset();place(state);}});
  function anchor(){
    if(bar.hidden)return;
    const {left,top}=bar.getBoundingClientRect();
    const side=state.side;
    return (rect,start)=>{
      const m=new DOMMatrix(start);
      const x=left-rect.left, y=top-rect.top;
      const tilt=Math.atan2(m.b,m.a);
      if(side==='左')return new DOMMatrix().translate(x-m.e,y+m.f).rotate(-tilt*180/Math.PI).translate(-rect.width,0).toString();
      if(side==='上')return new DOMMatrix().translate(x+m.f,y-m.e).rotate(tilt*180/Math.PI).translate(0,-rect.height).toString();
      return new DOMMatrix().translate(x,y).multiply(m).toString();
    };
  }
  return {reset,start,anchor,attach,align};
}
