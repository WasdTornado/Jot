// 兼容旧版官网分享过的段落链接。
const legacy = {'#questions':'faq','#features':'demo','#window-motion':'demo'};
function followLegacyLink() {
  const id = legacy[location.hash];
  if (id) document.getElementById(id)?.scrollIntoView({behavior:'instant'});
}
window.addEventListener('hashchange',followLegacyLink);
followLegacyLink();

const $ = selector => document.querySelector(selector);
const english = document.documentElement.lang === 'en';
const phrase = (zh, en) => english ? en : zh;
const root = document.documentElement;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const isLight = () => root.dataset.theme === 'light';
function syncTheme() {
  const label = isLight() ? phrase('切换深色模式','Switch to dark mode') : phrase('切换浅色模式','Switch to light mode');
  $('#mode').title = label;
  $('#mode').setAttribute('aria-label',label);
  for (const frame of document.querySelectorAll('iframe')) {
    frame.contentWindow.postMessage({type:'jot-appearance',dark:!isLight()},location.origin);
  }
}
$('#mode').onclick = () => {
  function change() {
    root.dataset.theme = isLight() ? 'dark' : 'light';
    try { localStorage.setItem('jot-theme',root.dataset.theme); } catch {}
    syncTheme();
  }
  if (document.startViewTransition && !motion.matches) document.startViewTransition(change);
  else change();
};
syncTheme();
function matchAnchor(){
  $('#language').hash = location.hash;
}
matchAnchor();
window.addEventListener('hashchange',matchAnchor);

// 只在首屏可见时绘制低速飘动的微光。系统减少动态时保持静态。
function lightField(canvas) {
  const ctx=canvas.getContext('2d');
  const dots=Array.from({length:65},(_,i)=>({x:Math.random(),y:Math.random(),r:i%11?Math.random()+.3:2.5,phase:i*5.84}));
  let next, visible=false, last=0;
  function draw(time) {
    if (time-last>40 || !last) {
      const {width:w,height:h}=canvas;
      ctx.clearRect(0,0,w,h);
      for (const dot of dots) {
        const phase=time*.0006+dot.phase;
        const x=dot.x*w+10*Math.sin(phase),y=dot.y*h+14*Math.cos(phase);
        ctx.globalAlpha=.36+.25*Math.cos(phase*2);
        ctx.fillStyle=isLight()?'#738b39':dot.r>2?'#daff72':'#fff';
        ctx.beginPath();ctx.arc(x,y,dot.r,0,Math.PI*2);ctx.fill();
        if(dot.r>2){
          ctx.fillRect(x-7,y-.5,14,1);ctx.fillRect(x-.5,y-7,1,14);
        }
      }
      last=time;
    }
    if(visible && !motion.matches)next=requestAnimationFrame(draw);
  }
  function resize(){
    cancelAnimationFrame(next);
    canvas.width=canvas.clientWidth*1.5;canvas.height=canvas.clientHeight*1.5;
    last=0;draw(performance.now());
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resize();}).observe(canvas);
  motion.addEventListener('change',resize);
}
if($('#dust'))lightField($('#dust'));
if(!motion.matches){
  const reveal=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if (!entry.isIntersecting) return;
    entry.target.animate([{opacity:.2,transform:'translateY(28px)'},{opacity:1,transform:'none'}],{duration:770,easing:'cubic-bezier(.16,1,.3,1)'});
    reveal.unobserve(entry.target);
  }));
  document.querySelectorAll('.split,.closing,.download-section').forEach(s=>reveal.observe(s));
}

const menu = $('#menu');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  $('#links').classList.toggle('open', open);
}
document.addEventListener('click', event => toggleMenu(menu.contains(event.target) && menu.getAttribute('aria-expanded') === 'false'));
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (menu.getAttribute('aria-expanded') === 'true') menu.focus();
  toggleMenu(false);
});

if ($('#live-demo')) {
const live = $('#live-demo'), theme = $('#theme-demo'), panel = $('#panel');
const desk = $('.desktop'), tray = $('#tray'), play = $('#play'), caption = $('#caption');
const send = (frame, type, extra = {}) => frame.contentWindow.postMessage({type, ...extra}, location.origin);
let x = 0, y = 0, drag, timer;
function move(left, top) {
  const bound = Math.max(0, (desk.clientWidth - panel.offsetWidth) / 2 - 5);
  x = Math.max(-bound, Math.min(left, bound));
  y = Math.max(0, Math.min(top, desk.clientHeight - panel.offsetHeight - panel.offsetTop - 10));
  panel.style.transform = `translate(${x}px,${y}px)`;
  const floating = x !== 0 || y !== 0;
  if (panel.classList.contains('floating') !== floating) {
    panel.classList.toggle('floating', floating);
    send(live, 'jot-mode', {floating});
  }
}
function detach() { move(-desk.clientWidth * .22, 74); }
function show(open, focus = false) {
  tray.setAttribute('aria-expanded', String(open));
  panel.classList.toggle('closed', !open);
  panel.inert = !open;
  $('[data-reopen="live-demo"]').hidden = open || !!timer;
  if (open && focus) send(live, 'jot-demo-open');
}
tray.onclick = () => {
  const open = panel.inert;
  stopDemo();
  move(0, 0);
  show(open, open);
};
$('#reset').onclick = () => {
  stopDemo();
  move(0, 0);
  show(true);
  send(live,'jot-demo-reset');
};
window.addEventListener('resize', () => move(x,y));

// 播放只改变窗口的位置和可见性，保留试写的页码、光标和内容。
function stopDemo() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  caption.hidden = true;
  play.classList.remove('playing');
  $('#play span').textContent = phrase('观看演示','Watch demo');
  show(true);
  move(0, 0);
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') stopDemo();
});
function startDemo(automatic) {
  if (!automatic && innerWidth <= 930) desk.scrollIntoView({block:'center'});
  play.classList.add('playing');
  $('#play span').textContent = phrase('停止演示','Stop demo');
  send(live,'jot-reveal');
  const scenes = [
    [phrase('点菜单栏图标，唤出 Jot','Click Jot in the menu bar'), () => {move(0,0); show(false);}],
    [phrase('随时打开，记下一笔','Open a note and start typing'), () => show(true)],
    [phrase('拖动顶部，让小窗停在手边','Drag the top to float the note'), detach],
    [phrase('点击左上角的模式按钮，回到菜单栏','Click the mode icon to dock it'), () => move(0,0)],
    [phrase('写完收起，回到刚才的工作','Hide Jot when you’re done'), () => show(false)],
  ];
  function advance(index) {
    if (!scenes[index]) return stopDemo();
    timer = setTimeout(() => advance(index+1), index ? 1900 : 1300);
    caption.hidden = false;
    caption.textContent = scenes[index][0];
    scenes[index][1]();
  }
  // 入场动效已经从菜单栏展开小窗，自动播放直接衔接展开后的场景。
  advance(automatic ? 1 : 0);
}
play.onclick = () => timer ? stopDemo() : startDemo(false);
motion.addEventListener('change', () => { if (motion.matches) stopDemo(); });
if (!motion.matches && (!location.hash || location.hash === '#demo')) startDemo(true);

// 主题名称和选中态由应用提供，网页只负责排列色样。
const colors = {default:'#fff',grid:'#eadfcb',cream:'#ffe69e',marker:'#ceeb91',mint:'#9bd8be',sakura:'#ffc9db',manuscript:'#d4ae8a',sea:'#95caff'};
function selectTheme(id) {
  for (const button of $('#swatches').children) {
    button.setAttribute('aria-pressed', String(button.dataset.id === id));
    if (button.dataset.id === id) $('#skin-name').textContent = button.title;
  }
}
function renderThemes(skins, selected) {
  $('#swatches').replaceChildren(...skins.map(({id,name}) => {
    const button = document.createElement('button');
    const names={default:'Classic',grid:'Graph Paper',cream:'Buttercream',marker:'Highlighter',mint:'Mint Garden',sakura:'Cherry Blossom',manuscript:'Manuscript',sea:'Sea Salt'};
    button.title = phrase(name,names[id]);
    button.setAttribute('aria-label',button.title);
    button.dataset.id = id;
    button.style.setProperty('--color',colors[id]);
    button.onclick = () => {
      revealTheme();
      send(theme, 'jot-select-skin', {skin:id});
    };
    return button;
  }));
  selectTheme(selected);
}
function revealTheme() {
  $('[data-reopen="theme-demo"]').hidden = true;
  theme.hidden = false;
  send(theme,'jot-reveal');
}
$('[data-reopen="live-demo"]').onclick = () => show(true,true);
$('[data-reopen="theme-demo"]').onclick = revealTheme;
window.addEventListener('message', event => {
  if (event.origin !== location.origin || !event.data) return;
  const {type, skin, skins, left, top} = event.data;
  if(type === 'jot-demo-ready') syncTheme();
  if (event.source === theme.contentWindow) {
    if (type === 'jot-demo-ready') renderThemes(skins, skin);
    if (type === 'jot-skin') selectTheme(skin);
    if (type === 'jot-demo-hidden') {
      theme.hidden = true;
      $('[data-reopen="theme-demo"]').hidden = false;
    }
    return;
  }
  if (event.source !== live.contentWindow) return;
  switch(type) {
    case 'jot-interact': stopDemo(); break;
    case 'jot-demo-hidden': stopDemo(); show(false); tray.focus({preventScroll:true}); break;
    case 'jot-toggle': stopDemo(); if (x || y) move(0,0); else detach(); break;
    case 'jot-start':
      stopDemo();
      drag = {left:left-x, top:top-y};
      panel.classList.add('dragging');
      break;
    case 'jot-move': if (drag) move(left-drag.left,top-drag.top); break;
    case 'jot-end':
      panel.classList.remove('dragging');
      drag = null;
      if (Math.abs(x)<24 && y<14) move(0,0);
      break;
  }
});

// 缓存命中时子页可能先发出就绪通知，主动索取一次当前状态。
for (const frame of [live,theme]) send(frame,'jot-request-state');
}
