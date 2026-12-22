// 本地预览的各个 HTML 可能使用独立存储。站内跳转时把外观选择带给下一页。
(() => {
 const root = document.documentElement;
 const theme = value => ['light','dark'].includes(value) ? value : null;
 const requested = theme(new URLSearchParams(location.search).get('theme'));
 let saved;
 try { saved = theme(localStorage.getItem('jot-theme')); } catch {}
 root.dataset.theme = theme(history.state?.jotTheme) || requested || saved || 'dark';

 function update() {
  const mode = root.dataset.theme;
  // 桌面场景、下载和更新记录沿用同一外观，纸张主题继续由试写区管理。
  const button = document.querySelector('#top #mode');
  if (button) {
   const en = root.lang === 'en';
   button.title = mode === 'light' ? (en ? 'Switch to dark mode' : '切换深色外观') : (en ? 'Switch to light mode' : '切换浅色外观');
   button.setAttribute('aria-label',button.title);
  }
  for (const link of document.querySelectorAll('a[href]')) {
   if (!/^(?:index|en|download(?:-en)?|changelog(?:-en)?)\.html(?:$|[?#])/.test(link.getAttribute('href'))) continue;
   const path = link.getAttribute('href').split(/[?#]/)[0];
   const url = new URL(link.href);
   url.searchParams.set('theme',mode);
   link.setAttribute('href',path+url.search+url.hash);
  }
 }
 new MutationObserver(() => {
  const mode = root.dataset.theme;
  try { localStorage.setItem('jot-theme',mode); } catch {}
  // 重新加载时以手动选择的外观为准，即使进入时的链接指定了另一种外观。
  try { history.replaceState({...history.state,jotTheme:mode},''); } catch {}
  update();
 }).observe(root,{attributes:true,attributeFilter:['data-theme']});
 document.addEventListener('DOMContentLoaded',update,{once:true});
})();
