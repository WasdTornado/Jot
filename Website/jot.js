import { phoneQuery, setupHandoff } from './handoff.js';
import { setupInstallGuides } from './install-guide.js';
import { setupPlatform } from './platform-preview.js';
const $ = selector => document.querySelector(selector);
const english = document.documentElement.lang === 'en';
const phrase = (zh, en) => english ? en : zh;
const root = document.documentElement;
const stopGuide = setupInstallGuides();
const downloadSwitch = $(".download-intro .os-switch");
let handoff;
if (downloadSwitch) {
  const placeHandoff = () => {
    if (phone.matches) {
      handoff ??= setupHandoff(downloadSwitch.parentElement);
      downloadSwitch.after(handoff);
    } else handoff?.remove();
  };
  const phone = matchMedia(phoneQuery);
  placeHandoff();
  phone.addEventListener("change", placeHandoff);
}
setupPlatform(() => {
  stopGuide();
  handoff?.dispatchEvent(new Event("reset-handoff"));
});
window.addEventListener('pagehide',stopGuide);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const isLight = () => root.dataset.theme === 'light';
function syncTheme() {
  const label = isLight() ? phrase('切换深色模式','Switch to dark mode') : phrase('切换浅色模式','Switch to light mode');
  $('#mode').title = label;
  $('#mode').setAttribute('aria-label',label);
}
$('#mode').onclick = () => {
  function change() {
    root.dataset.theme = isLight() ? 'dark' : 'light';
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
