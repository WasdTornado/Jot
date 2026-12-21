// 复用设计稿的同一块画布，切换标注时保留编辑内容、场景和纸样。
(() => {
  const query = new URLSearchParams(location.search);
  const english = query.get('from') === 'en';
  const platform = query.get('platform') === 'windows' ? 'windows' : 'mac';
  const home = document.querySelector('#home');
  home.href = '../' + (english ? 'en' : 'index') + '.html?platform=' + platform;
  if (english) home.textContent = 'Back to Jot';
  const views = document.querySelectorAll('#view button');
  function changeView(design) {
    document.body.classList.toggle('experience',!design);
    views.forEach((button,index) => button.setAttribute('aria-pressed',String(index === Number(design))));
    for (const link of document.querySelectorAll('#platform a')) {
      const url = new URL(link.href);
      if (english) url.searchParams.set('from','en');
      if (design) url.searchParams.set('view','design');
      else url.searchParams.delete('view');
      link.href = url.href;
      link.title = '切换平台将重置画板样例';
    }
  }
  views.forEach((button,index) => button.onclick = () => changeView(index === 1));
  changeView(query.get('view') === 'design');

  // 窄屏使用横向场景栏，从功能入口直达时让当前项可见。
  const scenes = document.querySelector('#scenes');
  const reveal = () => {
    const active = scenes.querySelector('[aria-current]');
    if (active && scenes.scrollWidth > scenes.clientWidth) {
      scenes.scrollLeft += active.getBoundingClientRect().left - (scenes.clientWidth - active.offsetWidth) / 2;
    }
  };
  new MutationObserver(reveal).observe(scenes,{subtree:true,attributes:true,attributeFilter:['aria-current']});
  reveal();
})();
