import type { AppSettings } from './pages';

const toggles = {
  'show-art':'decorations', 'hover-preview':'hoverPreview', 'preview-private':'hidePreviewText',
  'fold-preview':'foldPreview', 'widget-enabled':'widgetEnabled', 'widget-private':'widgetPrivate',
} as const;

export function setupGuide(save: (patch:Partial<AppSettings>)=>void, close:()=>void) {
  const card = document.querySelector<HTMLElement>('#guide')!;
  const steps = [
    ['preview', '菜单栏悬停预览', '点左上角 × 收起便签，鼠标停在菜单栏的 J 上。滑过圆点或滚动翻页，点一下就能打开。'],
    ['pages', '七颗圆点，七页便签', '滑过圆点试读，移开就回到原页。点击圆点留在这一页，点击页名可改名。'],
    ['theme', '挑一款喜欢的主题', '点右下角的调色板，滑过底栏纸样，看整页效果。点一下选定，按 Esc 取消。'],
    ['float', '拖拽悬浮', '按住右上角的小手或顶部空白处往下拖，让便签悬浮在桌面。单击小手可切换悬浮或回到菜单栏。'],
    ['fold', '极简折叠', '点左上角第二个图标，或双击顶部空白处。拖动小条换位置，悬停预览。点圆点或右侧放大按钮展开。'],
    ['archive', '归档并换页', '一页写满了？在右下角「···」选「归档并换页」，保留旧内容，空出这一页。随时可从「查看归档」找回。'],
    ['widget', '把便签放到桌面', '在「···」的设置里允许小组件读取摘要。右键桌面，选「编辑小组件」，搜索 Jot 并拖到桌面。'],
    ['task', '写下第一件待办', '在行首输入 [] 和空格，或点「插入待办」。只想随手记点什么，点「完成」就好。'],
  ] as const;
  const previous = card.querySelector<HTMLButtonElement>('#guide-prev')!;
  const next = card.querySelector<HTMLButtonElement>('#guide-next')!;
  const skip = card.querySelector<HTMLButtonElement>('#guide-skip')!;
  let step = -1;

  function finish(): void {
    if (step < 0) return;
    step = -1; card.hidden = true; delete document.body.dataset.guide;
    save({ guideSeen: true });
  }
  function show(index: number): void {
    const [id, title, description] = steps[index];
    step = index;
    document.body.dataset.guide = id;
    card.querySelector('#guide-progress')!.textContent = `${index + 1} / ${steps.length}`;
    card.querySelector('strong')!.textContent = title;
    card.querySelector('p')!.textContent = description;
    previous.hidden = index === 0;
    next.textContent = id === 'task' ? '插入待办' : '下一步';
    skip.textContent = id === 'task' ? '完成' : '跳过';
    card.hidden = false;
  }
  function advance(id: typeof steps[number][0]): void {
    if (steps[step]?.[0] === id && step + 1 < steps.length) show(step + 1);
  }
  previous.addEventListener('click', () => { if (step > 0) show(step - 1); });
  next.addEventListener('click', () => {
    if (step < 0) return;
    if (step < steps.length - 1) show(step + 1);
    else { finish(); document.querySelector<HTMLButtonElement>('#insert-task')!.click(); }
  });
  skip.addEventListener('click', finish);
  document.querySelector('#guide-replay')!.addEventListener('click', () => { close(); show(0); });
  // 允许边看边操作，真正进入书写时才收起提示。
  document.querySelector('#editor')!.addEventListener('pointerdown', finish);
  for (const [id, key] of Object.entries(toggles)) {
    const input = document.getElementById(id) as HTMLInputElement;
    input.addEventListener('change', () => save({ [key]: input.checked }));
  }
  const delay = document.querySelector<HTMLSelectElement>('#hover-delay')!;
  delay.addEventListener('change', () => save({ hoverDelay: delay.value === '500' ? 500 : 240 }));
  return {
    start: () => show(0), finish, advance,
    get active() { return step >= 0; },
    render(settings: AppSettings) {
      for (const [id, key] of Object.entries(toggles)) (document.getElementById(id) as HTMLInputElement).checked = settings[key];
      delay.value = String(settings.hoverDelay);
    }
  };
}
