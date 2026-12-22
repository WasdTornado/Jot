// 每个场景都在同一个编辑器中打开，保留试写、选择的纸样和页码。
const $ = s => document.querySelector(s);
const frame = $('#editor');
const app = s => frame.contentDocument.querySelector(s);
const send = (type,extra={}) => frame.contentWindow.totNotes.receive({type,...extra});
const windowsBoard=new URLSearchParams(location.search).get('platform')==='windows';
$('#platform').children[Number(windowsBoard)].setAttribute('aria-current','page');
const noteScenes = [
  ['editor','七页便签','M5 4h14v13l-4 4H5zM14 21v-5h5M9 9h6M9 12h4',
   '滑过圆点原位试读，点击切页。第五页留作空白样例。图钉左侧的按钮可拖动，点击可切换吸顶与悬浮。',
   {'圆角':'22','顶栏 / 页名行':'52 / 26','正文左右':'25 · 窄屏 21','底栏':'43'}],
  ['skins','纸张主题','M12 3a9 9 0 1 0 0 18c5 0-2-6 4-6 8 0 5-12-4-12M7 10h.1M11 7h.1M16 9h.1',
   '调色板保持原位。悬停或用方向键试色，点击或回车选定。移开还原，超宽时纵向滚轮横移。',
   {'纸样':'11 款','单格宽度':'24 – 44','纸样高度':'23','展开':'160 ms'}],
  ['format','文字格式','M4 6h16M12 6v13M9 19h6M4 6v3M20 6v3',
   '选中文字后打开格式菜单。行首输入 / 可选格式，输入 [] 和空格生成待办。',
   {'正文字号':'14','正文行高':'22.4','格式面板宽':'254','菜单图标':'16 × 16'}],
  ['search','搜索','M17 17l4 4M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
   '用「海」搜索示例。切换到「已归档」可找到「第一次出海」，点击结果打开归档预览。',
   {'范围':'全部七页 / 当前页 / 已归档','搜索框高':'32','结果上限':'100','切回':'Esc'}],
  ['settings','设置','M4 7h5m4 0h7M4 17h9m4 0h3M9 4h4v6H9zM13 14h4v6h-4z',
   '设置底部的「数据与备份」用于导出和恢复 JSON，包含七页、页名和归档。文件操作需在客户端体验。',
   {'顶栏':'52','面板标题行':'43','引导按钮高':'33','按钮圆角':'8'}],
  ['help','快捷键','M3 5h18v14H3zM7 9h.5m4 0h.5m4 0h.5M7 12h.5m4 0h.5m4 0h.5M9 15h6',
   '点击键帽录制 Mac 组合键，按 Esc 取消。',
   {'面板左右':'24','快捷键行高':'≥ 36','键帽高度':'≥ 28','返回':'Esc'}],
  ['archive','历史与归档','M3 4h18v5H3zM5 10v10h14V10m-9 3h4',
   '非空页在页名行右侧提供归档。归档后悬停提示可暂停倒计时。这里可以管理归档，也能查看本页历史。',
   {'归档名称':'≤ 80 字','撤销时间':'5,000 ms','归档按钮':'24 × 24','本页历史':'最近 10 个版本'}],
  ['guide','使用引导','M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
   '体验切页、悬浮与折叠、主题、待办四步。插入待办会追加祝贺语，完成只放烟花。',
   {'引导宽度':'≤ 304','卡片圆角':'16','三次起飞':'0 / 260 / 560 ms','总时长':'1,660 ms'}],
  ['strip','极简折叠','M3 10h18v4H3zM9 3l3 3 3-3M9 21l3-3 3 3',
   '悬停小条，点待办即可完成并回写，保留折叠状态。仅点击圆点或放大键展开。拖动后松手和点击留白保持折叠。',
   {'折叠条':'310 × 46','圆点 / 步距':'10 / 19','放大键':'24 × 24','预览等待':'180 ms'}],
];
const utilityScenes = [
  ['backup','备份与恢复','M3 4h18v5H3zM5 9v11h14V9M10 13h4',
    '在设置中导出备份后试写，再从备份恢复。未导出时使用初始样例。文件保存在本页内存，刷新即重置。',
    {'范围':'七页、页名与归档','旧备份':'保留本机归档'}],
  ['updates','应用内更新','M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    '在设置中点「检查更新」。Mac 客户端通过 Sparkle 下载和安装，安装前会先保存便签。离线画板只演示检查入口。',
    {'手动入口':'设置 / 应用菜单','自动检查':'应用菜单','安装前':'先保存'}],
];
const macScenes = [
  ['menu','菜单栏预览','M3 4h18M8 4v3M4 9h16v11H4zM8 13h8M8 16h5',
   '鼠标停在 Jot 图标上，滑过圆点或滚轮翻页，点摘要打开。',
   {'尺寸':'334 × 152','圆点 / 步距':'14 / 34','悬停等待':'240 ms','离开间隔':'160 ms'}],
  ['widget','桌面小组件','M3 4h18v16H3zM3 10h18M11 10v10',
   '中号小组件优先排未完成的待办，点选后立即更新顺序和计数。便签正文仍按原顺序排列。',
   {'提供尺寸':'小 / 中 / 大','页色点':'9','中号待办':'≤ 3 项','大号待办':'≤ 5 项'}],
];
// 两端按同一顺序列出共有场景，专属入口只由当前平台提供。
const groups = [
  ['便签界面',noteScenes],
  ['数据与更新',utilityScenes],
  windowsBoard ? ['Windows 专属',windowsScenes] : ['Mac 专属',macScenes],
];
const scenes=groups.flatMap(([,items])=>items);
const native=windowsBoard?['strip','edge','systray']:['strip','menu','widget'];
const host=windowsBoard?initWindowsBoard(scenes):null;

let scene, initialized=false, skins;
let edgeMode=false, floating=false;
const doc = () => frame.contentDocument;
function click(id) { app('#'+id)?.click(); }
function text(tag,value) { const node=document.createElement(tag); node.textContent=value;return node; }
function button(label,action) {
  const el=text('button',label); el.onclick=action;return el;
}
function action(label,fn) {
  const el=button(label,fn);
  $('#actions').append(el);
  return el;
}
function select(group,picked) {
  for(const el of group.children) el.setAttribute('aria-pressed',String(el===picked));
}
function currentPage() {
  return [...doc().querySelectorAll('.page-tab')].findIndex(b=>b.hasAttribute('aria-current'));
}
function switchPage(index) { send('selectPage',{index}); }
function clearPanels() {
  if (app('dialog[open]')) app('dialog[open]').close();
  for(let i=0;i<5 && app('.popover:not([hidden]),.content-pane:not([hidden]),#guide:not([hidden])');i++)
    doc().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
}
function choose(id,fromWindow=false) {
  if (!initialized) return;
  if (!fromWindow) clearPanels();
  if (id==='edge') edgeMode=true;
  else if(!fromWindow) edgeMode=false;
  scene=id;
  const i=scenes.findIndex(s=>s[0]===id);
  const shared=noteScenes.includes(scenes[i])||utilityScenes.includes(scenes[i]);
  for(const link of $('#platform').children)link.hash=shared&&id!=='editor'?id:'';
  const [,label,,hint,metrics]=scenes[i];
  for (const el of document.querySelectorAll('nav button')) {
    if (el.dataset.scene===id) el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
  }
  $('#number').textContent=String(i+1).padStart(2,'0')+' / '+scenes.length;
  $('h1').textContent=label;
  $('#hint').textContent=hint;
  $('dl').replaceChildren(...Object.entries(metrics).flatMap(([k,v])=>[text('dt',k),text('dd',v)]));
  $('#actions').replaceChildren();
  const standalone=native.includes(id);
  $('#frame').hidden=standalone;
  $('#preview').hidden=!standalone;
  $('#kind').textContent=standalone?'系统窗口示意':'客户端界面 · 1× · 逻辑像素';
  $('#message').textContent=$('#status').dataset.notice || (standalone?'逻辑像素 · 系统材质为近似效果':'试写仅在本页保留');
  for(const el of document.querySelectorAll('#width button,#rulers')) el.disabled=standalone;
  resetPreview();
  if(host?.show(id,fromWindow))return;
  if(standalone) {
    showPreview(id,fromWindow);
    action('回到便签',()=>openPage(currentPage()));
    return;
  }
  if (id==='editor') {
    action('看空白页',()=>switchPage(4));
    action('回到日常',()=>switchPage(2));
  }
  if (id==='skins'||id==='format'||id==='settings'||id==='help') click(id+'-button');
  if (id==='backup'||id==='updates') {
    click('settings-button');
    app(id==='backup'?'#backup-import':'#check-updates').scrollIntoView({block:'nearest'});
    if(id==='backup')action('预览备份',()=>click('backup-import'));
    else if(!windowsBoard)action('检查更新',()=>click('check-updates'));
  }
  if (id==='search') {
    click('search-button');
    const input=app('#search-input');
    input.value='海';input.dispatchEvent(new Event('input'));
  }
  if (id==='archive') {
    const history=()=>{clearPanels();click('history-button');};
    history();
    action('归档并换页',()=>{clearPanels();click('turn-page');}).id='archive-current';
    $('#archive-current').disabled=app('#turn-page').hidden;
    action('已归档',history);
    action('本页历史',()=>{history();app('[data-history-tab=snapshots]').click();});
  }
  if (id==='guide') {
    click('guide-replay');
    action('第一步',()=>click('guide-replay'));
    action('最后一步',()=>{
      click('guide-replay');
      const total=Number(app('#guide-progress').textContent.split('/')[1]);
      for(let n=1;n<total&&doc().body.dataset.guide!=='task';n++)click('guide-next');
    });
  }
  measureEditor();
}
function openPage(index) {
  const strip=windowsBoard&&scene==='strip'?quick.getBoundingClientRect():null;
  const fromEdge=scene==='edge'&&!reduced.matches;
  const origin=host?.anchor();
  const start=fromEdge&&shown===index?getComputedStyle(corner).transform:cornerPose(index,false);
  choose('editor',true);
  if(strip)host.transfer(strip,true);
  if(index!==currentPage()) switchPage(index);
  else send('focusEditor');
  if(fromEdge){
    // 从当前纸角的左上角连续展开，保持指针下的纸张位置。
    const panel=$('#frame'),rect=panel.getBoundingClientRect(),canvas=$('#canvas').getBoundingClientRect();
    const transform=origin?origin(rect,start):'translate('+(canvas.right-rect.left)+'px,'+(canvas.top+canvas.height/2-rect.top)+'px) '+start;
    const clipPath='inset(0 '+(rect.width-192)+'px '+(rect.height-175)+'px 0 round 16px)';
    // 移动中的相邻按钮会经过同一坐标，动画结束后再接收指针，键盘输入不受影响。
    const opening=panel.animate([{transform,clipPath},{transform:'none',clipPath:'inset(0 0 0 0 round 22px)'}],
      {duration:290,easing:'cubic-bezier(.18,.85,.22,1)'});
    panel.style.pointerEvents='none';
    if(windowsBoard)$('#rail').style.visibility='hidden';
    opening.onfinish=opening.oncancel=()=>{
      panel.style.pointerEvents='';
      if(windowsBoard&&!$('#curl').hidden)return;
      if(windowsBoard)$('#rail').style.visibility='';
    };
  }
}
for(const [title,items] of groups) {
  const group=text('div',title);
  group.className='label';
  $('#scenes').append(group);
  for(const [id,label,path] of items){
    const el=button(label,()=>choose(id)); el.dataset.scene=id;
    el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>');
    $('#scenes').append(el);
  }
}
function width(el) {
  $('#frame').style.translate='';
  $('#canvas').style.setProperty('--width',el.textContent+'px');
  $('#measure span').textContent=el.textContent;
  select($('#width'),el);
  if(initialized){host?.align();measureEditor();}
}
for(const el of $('#width').children) el.onclick=()=>width(el);
if(innerWidth<600) width($('#width button'));
$('#rulers').onclick=()=>{
  $('#measure').hidden=!$('#measure').hidden;
  $('#rulers').setAttribute('aria-pressed',String(!$('#measure').hidden));
};
$('#reset').onclick=()=>location.reload();
for(const el of $('#theme').children) el.onclick=()=>{
  app('button[data-theme='+el.dataset.value+']').click();
  if(scene==='menu'||scene==='widget'||scene==='strip') refreshPreview();
};
function measureEditor(){
  if(scene!=='editor'&&scene!=='format')return;
  const fields=document.querySelectorAll('dl dd');
  const style=node=>frame.contentWindow.getComputedStyle(node);
  if(scene==='editor'){
    fields[2].textContent=parseFloat(style(app('.editor-shell')).paddingLeft);
    return;
  }
  const body=style(app('.tiptap p')||app('.tiptap'));
  fields[0].textContent=parseFloat(body.fontSize);
  fields[1].textContent=parseFloat(body.lineHeight).toFixed(1);
}
// 将纸色的 color-mix 表达式换算成开发者可直接取用的 sRGB 色值。
const colorSample=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
function hex(value) {
  colorSample.fillStyle=value;
  colorSample.fillRect(0,0,1,1);
  const rgb=colorSample.getImageData(0,0,1,1).data.slice(0,3);
  return '#'+Array.from(rgb,v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
}
function sync() {
  const body=doc().body;
  const dark=body.classList.contains('dark');
  const skin=body.dataset.skin;
  const style=frame.contentWindow.getComputedStyle(body);
  const keys=[['纸面','--paper'],['正文','--text'],['页色','--page-color'],['强调','--accent']];
  $('#tokens ul').replaceChildren(...keys.map(([label,key])=>{
    const value=style.getPropertyValue(key).trim();
    const line=text('li',label), dot=document.createElement('i');
    dot.style.background=value;line.prepend(dot);line.append(text('code',hex(value)));return line;
  }));
  $('#frame').style.setProperty('--paper',style.getPropertyValue('--paper'));
  $('#preview').classList.toggle('dark',dark);
  $('#preview').style.setProperty('--art',body.classList.contains('without-decorations')?'none':style.getPropertyValue('--art')||'none');
  $('#theme button[data-value=light]').disabled=skin==='moon';
  $('#skin').textContent=skins.find(s=>s.id===skin)?.name;
  select($('#theme'),$('#theme button[data-value='+(dark?'dark':'light')+']'));
  select($('#chips'),$('#chips button[data-skin='+skin+']'));
  measureEditor();
}
// 跨 iframe 拖动使用屏幕坐标，避免窗口位置变化时反复叠加位移。
function bindWindowDrag(toolbar) {
  const panel=$('#frame');
  let gesture,moved=false;
  const blank=e=>!e.target.closest('button,.toolbar-leading,.toolbar-actions,nav,input');
  if(!windowsBoard) toolbar.ondblclick=e=>{if(blank(e)&&!moved)click('collapse-note');};
  toolbar.onpointerdown=e=>{
    moved=false;
    if(e.button!==0||(!blank(e)&&!e.target.closest('#window-mode')))return;
    const rect=panel.getBoundingClientRect(),bounds=$('#canvas').getBoundingClientRect();
    gesture={x:e.screenX,y:e.screenY,left:rect.left-bounds.left,top:rect.top-bounds.top,
      maxX:bounds.width-rect.width,maxY:bounds.height-rect.height,id:e.pointerId};
    (e.target.closest('button')||toolbar).setPointerCapture(e.pointerId);
  };
  toolbar.onpointermove=e=>{
    if(!gesture||e.pointerId!==gesture.id)return;
    const {x,y,left,top,maxX,maxY}=gesture;
    const dx=e.screenX-x,dy=e.screenY-y;
    if(!moved&&Math.hypot(dx,dy)<4)return;
    moved=true;
    const limit=(v,max)=>Math.min(max-36,Math.max(36,v))-max/2;
    panel.style.translate=limit(left+dx,maxX)+'px '+limit(top+dy,maxY)+'px';
  };
  toolbar.onlostpointercapture=()=>{
    if(gesture&&moved){
      floating=true;
      send('windowMode',{floating,moved:true});
      $('#message').textContent='自由移动 · 点击四向箭头归位';
    }
    gesture=null;
  };
  toolbar.addEventListener('click',e=>{if(moved&&e.detail&&e.target.closest('#window-mode'))e.stopPropagation();},true);
  new ResizeObserver(()=>{
    if(!windowsBoard||!floating)panel.style.translate='';
    host?.align();
  }).observe($('#canvas'));
}
function init(data) {
  initialized=true;skins=data.skins;
  if(host) $('header span').textContent=app('.update-row span').textContent;
  for(const {id,name} of skins){
    const el=button('',()=>{
      if (native.includes(scene)) choose('editor');
      app('[data-preview-skin='+id+']').click();
    });
    el.dataset.skin=id;el.setAttribute('aria-label',name);
    el.style.setProperty('--swatch',frame.contentWindow.getComputedStyle(app('.swatch-'+id)).background);
    el.onpointerenter=()=>$('#skin').textContent=name;
    el.onpointerleave=sync;
    $('#chips').append(el);
  }
  new MutationObserver(sync).observe(doc().body,{attributes:true,attributeFilter:['data-skin','class','style']});
  new MutationObserver(()=>{
    const entry=$('#archive-current');
    if(entry)entry.disabled=app('#turn-page').hidden;
  }).observe(app('#turn-page'),{attributes:true,attributeFilter:['hidden']});
  bindWindowDrag(app('#window-drag-region'));
  initPreview(data.pages);
  sync();
  openLinkedScene();
}
function openLinkedScene(){
  const requested=location.hash.slice(1);
  choose(scenes.some(s=>s[0]===requested)?requested:'editor');
}
window.addEventListener('hashchange',openLinkedScene);
window.addEventListener('message',event=>{
  if (event.source!==frame.contentWindow || !event.data) return;
  const {type}=event.data;
  if(type==='ready'&&!initialized) init(event.data);
  if(type==='refresh'&&(scene==='widget'||scene==='strip')) refreshPreview();
  if(type==='exported') $('#message').textContent='已在内存保存七页、页名和归档 · 可从备份恢复';
  if(type==='updates'){
    // Mac 由 Sparkle 接管系统窗口，离线画板只标示入口。
    if(host)host.update();
    else $('#message').textContent='离线演示 · 在 Mac 客户端中会打开 Sparkle 更新窗口';
  }
  if(type==='hide') choose(!windowsBoard?'menu':edgeMode&&app('#edge-toggle').checked?'edge':'systray',true);
  if(type==='strip'){
    const original=$('#frame').getBoundingClientRect();
    choose('strip',true);
    host?.transfer(original,false);
  }
  if(type==='float') {
    floating=!floating;
    if(!floating){$('#frame').style.translate='';host?.align();}
    send('windowMode',{floating});
    $('#message').textContent=floating?'自由移动 · 点击四向箭头归位':windowsBoard?'已归位':'跟随菜单栏';
  }
  if(type==='native') $('#message').textContent='系统操作请在客户端中体验';
});

// 原生窗口在画板中取同一套样例正文，更新待办时仍交给真实的编辑会话。
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const quick=$('#quick'),excerpt=$('#excerpt'),edge=$('#edge'),corner=$('#corner');
const tray=$('#tray'),widget=$('#widget');
const samples=()=>frame.contentWindow.samplePages();
let index=2,over,away,drag,dragged,slider,cycle;
function resetPreview(){
  clearTimeout(over); clearTimeout(away);clearInterval(cycle);clearTimeout(slider);
  quick.hidden=tray.hidden=widget.hidden=$('#rail').hidden=true;
  quick.style.transform='';quick.classList.remove('above');drag=null;dragged=false;
  point(-1,true);
}
let lastTask=-Infinity;
function refreshPreview() {
  const page=samples()[index];
  const {tasks,lines}=page;
  const toggle=task=>{
    if(scene==='strip'){
      if(performance.now()-lastTask<250)return;
      lastTask=performance.now();
    }
    send('widgetToggle',{pageID:page.id,revision:page.revision,index:task.index});
  };
  const pending=tasks.filter(item=>!item.done);
  const remaining=page.remaining+' 项待办';
  const title=lines[0]||(tasks.length?'待办清单':'空白便签');
  const meta=document.createElement('div');
  meta.append(text('span',page.name),text('span',remaining));
  if(scene==='widget'){
    widget.style.setProperty('--dot',page.color);
    widget.replaceChildren(meta,text('b',title));
    if(!tasks.length) widget.append(text('span',lines[1]||''));
    page.widgetTasks.forEach(task=>{
      const el=button((task.done?'☑  ':'☐  ')+task.text,()=>toggle(task));
      el.setAttribute('role','checkbox');el.setAttribute('aria-checked',String(task.done));widget.append(el);
    });
    return;
  }
  select($('#dots'),$('#dots').children[index]);
  $('.quickbar strong').textContent=page.name;
  $('.quickbar small').textContent=remaining;
  excerpt.replaceChildren();
  if(scene==='menu'){
    meta.firstChild.textContent='0'+(index+1)+'　'+page.name;
    excerpt.append(meta);
  }
  excerpt.append(text('b',title));
  for(const task of pending.slice(0,scene==='menu'?1:3)){
    if(scene==='menu')excerpt.append(text('span','○　'+task.text));
    else {
      const el=button(task.text,()=>toggle(task));
      el.setAttribute('aria-label','标记完成：'+task.text);
      excerpt.append(el);
    }
  }
  if(!pending.length)excerpt.append(text('span',lines[1]||(tasks.length?'待办已全部完成':scene==='menu'?'点击开始书写':'')));
}
function showPreview(id,fromWindow) {
  index=Math.max(0,currentPage());
  samples().forEach((page,i)=>{
    for(const group of [$('#dots'),edge])group.children[i].setAttribute('aria-label',page.name);
  });
  if(id==='edge'){
    $('#rail').hidden=false;
    action('演示下滑',()=>{
      clearInterval(cycle);let i=0;
      point(i);
      cycle=setInterval(()=>{if(++i===7){clearInterval(cycle);point(-1);}else point(i);},365);
    });
    return;
  }
  if(id==='widget'){
    widget.hidden=false;
    action('切换便签',()=>{ index=(index+1)%7;refreshPreview(); });
  } else {
    const strip=id==='strip';
    tray.hidden=strip;
    quick.classList.toggle('strip',strip);
    quick.hidden=!strip&&fromWindow;excerpt.hidden=strip;
    excerpt.tabIndex=strip?-1:0;
    if(strip)excerpt.removeAttribute('role');else excerpt.setAttribute('role','button');
    if(!quick.hidden)send('quickPanel',{mode:id});
  }
  refreshPreview();
}
function enter(e){
  clearTimeout(away); clearTimeout(over);
  if(!e.buttons) over=setTimeout(()=>{
    if(scene==='menu'&&quick.hidden){
      index=Math.max(0,currentPage());refreshPreview();
      quick.hidden=false;send('quickPanel',{mode:'menu'});
    }
    if(scene==='strip'&&!drag)excerpt.hidden=false;
  },scene==='menu'?240:180);
}
function leave(){
  clearTimeout(over);clearTimeout(away);
  away=setTimeout(()=>{if(scene==='strip')excerpt.hidden=true;else if(scene==='menu')quick.hidden=true;},160);
}
for(const el of [quick,tray]){el.onpointerenter=enter;el.onpointerleave=leave;}
tray.onclick=()=>openPage(index);
$('#expand').onclick=()=>openPage(index);
excerpt.onclick=()=>{if(scene==='menu')openPage(index);};
excerpt.onkeydown=e=>{if(['Enter',' '].includes(e.key)&&scene==='menu'){e.preventDefault();openPage(index);}};
let lastWheel=-Infinity;
quick.onwheel=e=>{
  if(!e.deltaY||e.ctrlKey||drag)return;
  e.preventDefault();
  if(e.timeStamp-lastWheel<180)return;
  lastWheel=e.timeStamp;
  index=(index+Math.sign(e.deltaY)+7)%7;refreshPreview();
};
function stripTarget(e){
  const button=e.target.closest('button');
  if(!button)return null;
  const r=button.getBoundingClientRect();
  if(button.id==='expand')return button;
  return Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<=8?button:null;
}
let pressed;
quick.onpointerdown=e=>{
  dragged=false;
  if(scene==='strip'&&e.button===0&&e.target.closest('.quickbar')){
    clearTimeout(over);
    pressed=stripTarget(e);
    const rect=quick.getBoundingClientRect();
    drag={x:e.clientX,y:e.clientY,rect,id:e.pointerId};
    e.target.closest('button,.quickbar').setPointerCapture(e.pointerId);
  }
};
quick.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!dragged&&Math.hypot(dx,dy)<4)return;
  dragged=true;quick.classList.add('dragging');excerpt.hidden=true;
  const bounds=$('#canvas').getBoundingClientRect();
  const left=Math.max(0,Math.min(bounds.width-310,drag.rect.left-bounds.left+dx));
  const top=Math.max(0,Math.min(bounds.height-46,drag.rect.top-bounds.top+dy));
  quick.style.transform='translate('+(left-(bounds.width-310)/2)+'px,'+(top-bounds.height/2+82)+'px)';
  quick.classList.toggle('above',top+181>bounds.height);
};
quick.onlostpointercapture=()=>{drag=null;quick.classList.remove('dragging');};
quick.addEventListener('click',e=>{
  if(scene==='strip'&&e.detail&&!excerpt.contains(e.target)&&(dragged||!pressed||pressed!==stripTarget(e)))e.stopPropagation();
},true);

// 固定七个命中区，只有一张纸角。收回期间反复经过其它圆点时只保留最后目标。
let aimed=-1,shown=-1,motion;
function cornerPose(k,open) {
  return 'translate('+(open?-69:12)+'px,'+((k-3)*18-(open?70:53))+'px) rotate('+(open?-18:-25)+'deg)';
}
function point(i,immediate=false){
  if(i===aimed&&!immediate)return;
  aimed=i;
  corner.style.pointerEvents='none';
  edge.classList.toggle('active',i!==-1);
  [...edge.children].forEach((b,k)=>b.classList.toggle('on',k===i));
  const instant=immediate||reduced.matches;
  function install(){
    shown=aimed;motion=null;
    corner.hidden=shown===-1;
    if(corner.hidden)return;
    corner.style.pointerEvents='auto';
    const page=samples()[shown];
    corner.querySelector('span').textContent='0'+(shown+1);
    corner.querySelector('b').textContent=page.name;
    corner.style.setProperty('--dot',page.color);
    corner.style.transform=cornerPose(shown,true);
    if(!instant)motion=corner.animate([{transform:cornerPose(shown,false)},{transform:cornerPose(shown,true)}],{duration:165,easing:'cubic-bezier(.16,1,.3,1)'});
  }
  if(instant||shown===-1){motion?.cancel();install();return;}
  if(motion?.id==='leaving')return;
  const start=getComputedStyle(corner).transform;
  motion?.cancel();
  motion=corner.animate([{transform:start},{transform:cornerPose(shown,false)}],{duration:78,easing:'ease-in',fill:'forwards'});
  motion.id='leaving';
  const leaving=motion;
  leaving.onfinish=()=>{if(motion===leaving){leaving.cancel();install();}};
}
corner.onclick=()=>{if(shown>=0)openPage(shown);};
for(const element of [edge,corner]){
  element.onpointerenter=()=>{clearTimeout(slider);clearInterval(cycle);};
  element.onpointerleave=()=>{slider=setTimeout(()=>point(-1),55);};
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){clearInterval(cycle);point(-1);}});
function initPreview(pages){
  pages.forEach(({color,name},i)=>{
    for(const group of [$('#dots'),edge]){
      const dot=button('',()=>openPage(i));
      dot.setAttribute('aria-label',name);
      if(group===edge)dot.onfocus=()=>{if(dot.matches(':focus-visible'))point(i);};
      dot.style.setProperty('--dot',color);
      dot.onpointerenter=e=>{
        if(e.buttons||drag)return;
        if(group===edge)point(i);
        else {index=i;refreshPreview();}
      };
      group.append(dot);
    }
  });
}
// 离线稿和官网共用入口，只取当前平台的内存编辑器。
const bundle=document.createElement('script');
bundle.src=document.currentScript.dataset[windowsBoard?'windows':'mac'];
bundle.onload=()=>{frame.srcdoc=windowsBoard?window.windowsEditorHTML:window.editorHTML;};
bundle.onerror=()=>{$('#message').textContent='画板加载失败，请刷新重试';};
document.head.append(bundle);
