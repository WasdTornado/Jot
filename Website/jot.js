import { setupInstallGuides } from './install-guide.js';
import { setupPlatform, setupEdge } from './platform-preview.js';
import { setupQuickPanels, setupWidget } from './quick-panels.js';
// 兼容旧版官网分享过的段落链接。
const legacy = {'#questions':'faq','#window-motion':'demo'};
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
const windows = () => root.dataset.platform === 'windows';
const localFile = location.protocol === 'file:';
const targetOrigin = localFile ? '*' : location.origin;
let changeDesktop;
const stopGuide = setupInstallGuides();
setupPlatform(() => { stopGuide(); changeDesktop?.(); });
window.addEventListener('pagehide',stopGuide);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const isLight = () => root.dataset.theme === 'light';
function syncTheme() {
  const label = isLight() ? phrase('切换深色模式','Switch to dark mode') : phrase('切换浅色模式','Switch to light mode');
  $('#mode').title = label;
  $('#mode').setAttribute('aria-label',label);
  for (const frame of document.querySelectorAll('iframe')) {
    frame.contentWindow.postMessage({type:'jot-appearance',dark:!isLight()},targetOrigin);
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
  // 保留站内相对路径，让后续切换平台仍能更新语言入口。
  const language = $('#language');
  language.setAttribute('href',language.getAttribute('href').split('#')[0]+location.hash);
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
const send = (frame, type, extra = {}) => frame.contentWindow.postMessage({type, ...extra}, targetOrigin);
let x = 0, y = 0, drag, timer;
const edge = $('.desktop .edge');
const updateEdge = setupEdge(edge, index => tryDemo(null,index));
const updateEdgeDemo = setupEdge($('#edge-demo .edge'), index => tryDemo(null,index));
const syncPlatform = () => {
  for (const frame of [live,theme]) send(frame,'jot-platform',{windows:windows()});
};
changeDesktop = () => {
  stopDemo();
  show(true);
  move(0,0);
  syncPlatform();
};
edge.addEventListener('pointerdown', () => stopDemo());
edge.addEventListener('focusin', () => stopDemo());

const quick = setupQuickPanels(desk,{
  toggle(data) { send(live,'jot-widget-toggle',data); },
  open(index) { stopDemo(); show(true); send(live,'jot-demo-open',{index}); },
  present(mode) {
    $('[data-reopen="live-demo"]').hidden = true;
    send(live,'jot-quick-panel',{mode});
  },
  dismiss() { show(false); },
  interact() { stopDemo(false); },
  reposition:move,
});
const paper = $('.paper');
const mini = setupQuickPanels(paper,{
  toggle(data) { send(theme,'jot-widget-toggle',data); },
  open(index) { revealTheme(); send(theme,'jot-demo-open',{index}); },
  present(mode) { send(theme,'jot-quick-panel',{mode}); },
  interact() {},
});
function tryDemo(panel, index) {
  stopDemo();
  (innerWidth > 930 ? $('.stage') : desk).scrollIntoView({block:innerWidth > 930 ? 'start' : 'center'});
  move(0,0);
  show(panel !== 'menu');
  if (panel === 'menu') quick.show('menu',-102);
  else send(live,'jot-demo-open',{panel,index});
}
const widget = setupWidget(index => tryDemo(null,index), data => send(live,'jot-widget-toggle',data));
for (const button of document.querySelectorAll('[data-try]')) button.onclick = () => tryDemo(button.dataset.try);
function move(left, top) {
  const origin = panel.offsetLeft - panel.offsetWidth / 2;
  const right = windows() ? edge.offsetLeft - 5 : desk.clientWidth;
  const bottom = windows() ? tray.parentElement.offsetTop : desk.clientHeight;
  x = Math.max(-origin, Math.min(left, Math.max(0,right-origin-panel.offsetWidth)));
  y = Math.max(0, Math.min(top, bottom-panel.offsetHeight-panel.offsetTop-5));
  panel.style.transform = `translate(${x}px,${y}px)`;
  const floating = x !== 0 || y !== 0;
  if (panel.classList.contains('floating') !== floating) {
    panel.classList.toggle('floating', floating);
    send(live, 'jot-mode', {floating});
  }
}
function detach() { move(-desk.clientWidth * .22, windows() ? 32 : 74); }
function show(open, focus = false) {
  quick.hide();
  tray.setAttribute('aria-expanded', String(open));
  panel.classList.toggle('closed', !open);
  panel.inert = !open;
  $('[data-reopen="live-demo"]').hidden = open || !!timer;
  if (open && focus) send(live, 'jot-demo-open');
}
tray.onpointerenter = event => {
  if (!windows() && panel.inert && !timer && event.pointerType !== 'touch') quick.hover();
};
tray.onpointerleave = quick.away;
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
function stopDemo(restore = true) {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  edge.classList.remove('tour');
  caption.hidden = true;
  play.classList.remove('playing');
  $('#play span').textContent = phrase('观看演示','Watch demo');
  if (restore) { show(true); move(0, 0); }
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') stopDemo();
});
function startDemo(automatic) {
  if (!automatic && innerWidth <= 930) desk.scrollIntoView({block:'center'});
  play.classList.add('playing');
  $('#play span').textContent = phrase('停止演示','Stop demo');
  const scenes = [
    windows()
      ? [phrase('滑过贴边圆点，露出便签一角','Glide over the dots to peek at a page'), () => {
        move(0,0);
        show(false);
        edge.classList.add('tour');
      }]
      : [phrase('停在菜单栏图标上，预览便签','Hover over Jot to preview a page'), () => {move(0,0); show(false); quick.show('menu',-102);}],
    [phrase('随时打开，记下一笔','Open a note and start typing'), () => { edge.classList.remove('tour'); show(true); }],
    [phrase('拖动顶部，让小窗停在手边','Drag the top to float the note'), detach],
    [windows() ? phrase('点四向箭头，让便签回到托盘上方','Click the arrows to return to the tray') : phrase('点图钉左侧的四向箭头，回到菜单栏','Click the arrows next to the pin to dock the note'), () => move(0,0)],
    [phrase('悬停小条，直接勾选待办','Hover over the strip to check off tasks'), () => {show(false); quick.show('strip');}],
    [phrase('滑过圆点预览，点击留在这一页','Hover to preview. Click to stay.'), () => show(true)],
  ];
  function advance(index) {
    if (!scenes[index]) return stopDemo();
    timer = setTimeout(() => advance(index+1), index ? 1900 : 1300);
    caption.hidden = false;
    caption.textContent = scenes[index][0];
    scenes[index][1]();
  }
  // Mac 从菜单栏展开。Windows 先扫过贴边圆点，再打开原来选中的便签。
  advance(automatic && !windows() ? 1 : 0);
}
play.onclick = () => timer ? stopDemo() : startDemo(false);
motion.addEventListener('change', () => { if (motion.matches) stopDemo(); });
// 等编辑器就绪才播放，避免首屏加载慢时只看到空壳。任何主动操作都取消这次自动播放。
let autoPlay = !motion.matches && (!location.hash || location.hash === '#demo');
const cancelAutoPlay = () => { autoPlay = false; };
document.addEventListener('pointerdown',cancelAutoPlay,{once:true,capture:true});
document.addEventListener('keydown',cancelAutoPlay,{once:true,capture:true});


// 主题名称和选中态由应用提供，网页只负责排列色样。
function selectTheme(id) {
  for (const button of $('#swatches').children) {
    button.setAttribute('aria-pressed', String(button.dataset.id === id));
    if (button.dataset.id === id) $('#skin-name').textContent = button.getAttribute('aria-label');
  }
}
function renderThemes(skins, selected) {
  $('#swatches').replaceChildren(...skins.map(({id,name,background}) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', name);
    button.dataset.id = id;
    button.style.setProperty('--color',background || 'var(--sheet)');
    button.onpointerenter = event => {
      if (theme.hidden || event.pointerType === 'touch') return;
      $('#skin-name').textContent = name;
      send(theme,'jot-preview-skin',{skin:id});
    };
    button.onclick = () => {
      revealTheme();
      send(theme, 'jot-select-skin', {skin:id});
    };
    return button;
  }));
  selectTheme(selected);
}
$('#swatches').onpointerleave = () => {
  send(theme,'jot-preview-skin');
  $('#skin-name').textContent = $('#swatches [aria-pressed=true]')?.getAttribute('aria-label') ?? '';
};
function revealTheme() {
  mini.hide();
  paper.classList.remove('folded');
  $('[data-reopen="theme-demo"]').hidden = true;
  theme.hidden = false;
}
$('[data-reopen="live-demo"]').onclick = () => show(true,true);
$('[data-reopen="theme-demo"]').onclick = revealTheme;
window.addEventListener('message', event => {
  if ((!localFile && event.origin !== location.origin) || !event.data) return;
  if (event.source !== theme.contentWindow && event.source !== live.contentWindow) return;
  const {type, skin, skins, left, top} = event.data;
  if(type === 'jot-demo-ready') { syncTheme(); syncPlatform(); }
  if (event.source === theme.contentWindow) {
    if (type === 'jot-preview') mini.update(event.data);
    if (type === 'jot-fold') {
      theme.hidden = true;
      paper.classList.add('folded');
      mini.show('strip',0,68);
    }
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
    case 'jot-preview':
      quick.update(event.data);
      widget(event.data);
      updateEdge(event.data);
      updateEdgeDemo(event.data);
      if (autoPlay && !motion.matches) {
        autoPlay = false;
        startDemo(true);
      }
      break;
    case 'jot-fold': stopDemo(); show(false); quick.show('strip',x,y); break;
    case 'jot-interact': cancelAutoPlay(); stopDemo(); break;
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
