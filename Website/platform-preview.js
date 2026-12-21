// 官网各区和跨页入口共用同一平台选择。试写时始终复用原来的编辑器。
export function setupPlatform(onChange) {
  const query = new URLSearchParams(location.search).get('platform');
  const detected = /^win/i.test(navigator.userAgentData?.platform || navigator.platform || '') ? 'windows' : 'mac';
  const buttons = document.querySelectorAll('[data-platform]');
  const guide = {mac:'#installation',windows:'#windows-installation'};
  const linked = location.hash === guide.windows ? 'windows'
    : [guide.mac,'#first-open','#install-permission'].includes(location.hash) ? 'mac' : null;
  function select(platform) {
    document.documentElement.dataset.platform = platform;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.platform === platform));
    for (const link of document.querySelectorAll('a[href]')) {
      const href = link.getAttribute('href');
      if (!/^(?:design\/index|index|en|download(?:-en)?|changelog(?:-en)?)\.html(?:$|[?#])/.test(href)) continue;
      const url = new URL(link.href);
      url.searchParams.set('platform',platform);
      if (href.startsWith('design/') && document.documentElement.lang === 'en') url.searchParams.set('from','en');
      if (Object.values(guide).includes(url.hash)) {
        url.hash = guide[platform];
      }
      link.setAttribute('href',href.split(/[?#]/)[0]+url.search+url.hash);
    }
  }
  select(linked || (query === 'windows' || query === 'mac' ? query : detected));
  for (const button of buttons) button.onclick = () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    select(button.dataset.platform);
    // 本地文件不支持改写查询参数，线上页面可直接复制当前平台的链接。
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.set('platform',button.dataset.platform);
      if ([...Object.values(guide),'#install-permission','#first-open'].includes(url.hash)) {
        url.hash = guide[button.dataset.platform];
        const language = document.getElementById('language');
        if (language) language.setAttribute('href', language.getAttribute('href').split('#')[0]+url.hash);
      }
      history.replaceState(history.state,'',url);
    }
    onChange();
  };
}

export function setupEdge(group, open) {
  return ({pages,pageID}) => {
    pages.forEach((page,index) => {
      let button = group.children[index];
      if (!button) {
        button = document.createElement('button');
        const corner = document.createElement('span');
        corner.setAttribute('aria-hidden','true');
        corner.append(document.createElement('b'),document.createElement('small'));
        button.append(corner);
        button.onclick = () => open(index);
        group.append(button);
      }
      button.style.setProperty('--dot',page.color);
      button.setAttribute('aria-pressed',String(page.id === pageID));
      button.setAttribute('aria-label',page.name);
      button.querySelector('b').textContent = page.name;
      button.querySelector('small').textContent = page.lines[0] || page.tasks[0]?.text || '';
    });
  };
}
