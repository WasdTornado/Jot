// 网页只接收本次试写的摘要。点击圆点选页时再通知原编辑器，预览不改变选中页。
const en = document.documentElement.lang === 'en';
const label = (zh, english) => en ? english : zh;
const count = page => en ? page.remaining + ' left' : page.remaining + ' 项待办';
const heading = page => page.lines[0] || (page.tasks.length ? label('待办清单','To-do list') : label('空白便签','Empty page'));

function appearance(element, state) {
  element.dataset.mode = state.skin === 'moon' ? 'dark' : state.theme;
  const artwork = state.decorations && ['moon','ink','citrus','sea','sakura','manuscript'].includes(state.skin);
  element.style.setProperty('--art', artwork ? 'url("demo/assets/skins/' + state.skin + '.webp")' : 'none');
}

// 保留按钮节点，悬停换页或更新待办时不会丢失焦点。
function dots(group, pages, selected, pick, preview) {
  pages.forEach((page, index) => {
    let dot = group.children[index];
    if (!dot) {
      dot = document.createElement('button');
      dot.style.setProperty('--dot',page.color);
      dot.onclick = () => pick(index);
      if (preview) dot.onpointerenter = event => {
        if (!event.buttons && event.pointerType !== 'touch') preview(index);
      };
      group.append(dot);
    }
    dot.setAttribute('aria-label',page.name);
    dot.setAttribute('aria-pressed',String(selected === index));
  });
}

export function setupWidget(open, toggle, prefix='') {
  const card = document.querySelector('#'+prefix+'widget-note');
  const body = document.querySelector('#'+prefix+'widget-body');
  const group = document.querySelector('#'+prefix+'widget-pages');
  let selected = 2;
  let state;
  const pick = index => { selected = index; render(state); };
  card.querySelector('#'+prefix+'widget-open').onclick = () => open(selected);
  function render(next) {
    state = next;
    if (prefix) selected = Math.max(0,state.pages.findIndex(page => page.id === state.pageID));
    const page = state.pages[selected];
    dots(group,state.pages,selected,pick);
    appearance(card,state);
    card.style.setProperty('--dot',page.color);
    card.querySelector('strong').textContent = page.name;
    card.querySelector('.quick-meta span').textContent = count(page);
    card.querySelector('b').textContent = heading(page);
    const focused = body.contains(document.activeElement) ? document.activeElement.dataset.task : null;
    body.replaceChildren();
    if (!page.tasks.length) body.textContent = page.lines.slice(1).join('\n');
    for (const task of page.widgetTasks) {
      const button = document.createElement('button');
      button.dataset.task = task.index;
      button.setAttribute('role','checkbox');
      button.setAttribute('aria-checked', String(task.done));
      button.textContent = task.text;
      button.onclick = () => toggle({pageID:page.id,revision:page.revision,index:task.index});
      body.append(button);
      if (button.dataset.task === focused) button.focus({preventScroll:true});
    }
  }
  return render;
}

export function setupQuickPanels(container, {open, present, dismiss, interact, reposition, toggle}) {
  const box = document.createElement('div');
  box.hidden = true;
  box.className = 'quick-panel';
  box.innerHTML = '<div class="quick-card quick-head"><div class="quick-dots"></div>' +
    '<strong></strong><small></small><button class="expand"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12V5h7M5 5l14 14m-7 0h7v-7"/></svg></button></div>' +
    '<div class="quick-card quick-summary"><span class="quick-meta"><span></span><span></span></span><b></b><span class="lines"></span></div>';
  container.append(box);
  const head = box.querySelector('.quick-head'), group = box.querySelector('.quick-dots');
  const summary = box.querySelector('.quick-summary'), expand = box.querySelector('.expand');
  expand.setAttribute('aria-label', label('展开便签','Expand note'));
  let state, index, mode, delay, leave, drag, moved, lastWheel = 0;
  let x = 0, y = 0;
  const folded = () => mode === 'strip';
  const pick = i => { if (mode && !drag) { index = i; render(); } };
  function render() {
    const page = state.pages[index];
    dots(group,state.pages,index,open,pick);
    head.querySelector('strong').textContent = page.name;
    head.querySelector('small').textContent = count(page);
    expand.onclick = () => open(index);
    summary.querySelector('.quick-meta span').textContent = String(index+1).padStart(2,'0') + '   ' + page.name;
    summary.querySelector('.quick-meta span:last-child').textContent = count(page) + '  ›';
    summary.querySelector('b').textContent = heading(page);
    const tasks = page.tasks.filter(task => !task.done).slice(0,folded() ? 3 : 1);
    const text = page.lines[1] || (page.tasks.length ? label('待办已全部完成','All done') : label('点击开始书写','Click to write'));
    const lines = summary.querySelector('.lines');
    lines.replaceChildren();
    if (folded() && tasks.length) {
      for (const task of tasks) {
        const button = document.createElement('button');
        button.textContent = task.text;
        button.setAttribute('aria-label',label('标记完成：','Mark complete: ') + task.text);
        button.onclick = () => toggle({pageID:page.id,revision:page.revision,index:task.index});
        lines.append(button);
      }
    } else if (tasks.length) lines.textContent = '○  ' + tasks[0].text;
    else if (!folded() || page.lines[1] || page.tasks.length) lines.textContent = text;
    for (const card of [head,summary]) appearance(card,state);
  }
  function place(left, top) {
    const limit = Math.max(0,(container.clientWidth - box.offsetWidth)/2);
    x = Math.max(-limit,Math.min(limit,left));
    y = Math.min(Math.max(0,top),container.clientHeight - box.offsetTop - head.offsetHeight - 12);
    box.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    box.classList.toggle('above', y + box.offsetTop + 190 > container.clientHeight);
  }
  function hide() {
    clearTimeout(delay); clearTimeout(leave);
    head.classList.remove('dragging');
    mode = drag = null;
    box.hidden = true;
  }
  function show(next, left = 0, top = 0) {
    if (!state) return;
    hide();
    mode = next;
    index = state.pages.findIndex(page => page.id === state.pageID);
    if (index === -1) index = 2;
    box.classList.toggle('strip',folded());
    box.hidden = false;
    summary.hidden = folded();
    summary.tabIndex = folded() ? -1 : 0;
    if (folded()) summary.removeAttribute('role');
    else summary.setAttribute('role','button');
    moved = false;
    if(next==='menu'&&container.closest('.on-board')&&innerWidth>780){
      const icon=container.querySelector('#tray').getBoundingClientRect();
      left=icon.left+icon.width/2-container.getBoundingClientRect().left-container.clientWidth/2;
    }
    place(left,top);
    render();
    present(mode);
  }
  function enter(event) {
    clearTimeout(leave);
    if (!folded() || event.pointerType === 'touch' || event.buttons) return;
    delay = setTimeout(() => { if (!drag) summary.hidden = false; },180);
  }
  function away() {
    clearTimeout(delay);
    leave = setTimeout(() => {
      if (folded()) summary.hidden = true;
      else if (mode === 'menu' && !box.contains(document.activeElement)) { hide(); dismiss(); }
    },160);
  }
  box.onpointerenter = enter;
  box.onpointerleave = away;
  box.onfocusout = () => { if (!box.matches(':hover')) away(); };
  box.onkeydown = event => {
    if (event.key === 'Escape' && mode === 'menu') { hide(); dismiss(); }
    if (event.target === summary && !folded() && ['Enter',' '].includes(event.key)) {
      event.preventDefault(); open(index);
    }
  };
  summary.onclick = () => { if (!folded()) open(index); };
  box.addEventListener('wheel',event => {
    // 只在菜单栏预览的圆点上接管滚轮，滑到首尾就交还给网页。
    if (event.ctrlKey || !event.deltaY || drag || folded() || !group.contains(event.target)) return;
    if (index + Math.sign(event.deltaY) < 0 || index + Math.sign(event.deltaY) >= state.pages.length) return;
    event.preventDefault();
    interact();
    if (event.timeStamp - lastWheel < 180) return;
    lastWheel = event.timeStamp;
    pick((index + Math.sign(event.deltaY) + state.pages.length) % state.pages.length);
  },{passive:false});

  // 按下时保留原点击目标，移动超过阈值再捕获指针，拖拽结束不能触发展开。
  box.onpointerdown = event => {
    interact();
    moved = false;
    if (folded() && head.contains(event.target) && event.button === 0 && event.isPrimary) {
      drag = {left:event.clientX-x,top:event.clientY-y,id:event.pointerId};
    }
  };
  function move(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const left = event.clientX-drag.left, top = event.clientY-drag.top;
    if (!moved && Math.hypot(left-x,top-y) < 4) return;
    if (!moved) {
      moved = true;
      clearTimeout(delay);
      head.classList.add('dragging');
      head.setPointerCapture(event.pointerId);
      summary.hidden = true;
    }
    place(left,top);
  }
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    head.classList.remove('dragging');
    if (moved) reposition?.(x,y);
    drag = null;
  }
  // 在指针刚移出小条时仍然可以开始拖动。
  window.addEventListener('pointermove',move);
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  window.addEventListener('resize',() => { if (mode) place(x,y); });
  box.addEventListener('click',event => { if (moved && event.detail) event.stopPropagation(); },true);
  return {
    update(next) { state = next; if (mode) render(); },
    show, hide, away,
    hover() {
      clearTimeout(leave);
      if (!mode && state) delay = setTimeout(() => show('menu',-102),state.hoverDelay);
    },
  };
}
