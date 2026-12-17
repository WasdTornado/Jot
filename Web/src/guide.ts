import { windows } from './platform';
import type { AppSettings } from './pages';
import { showFireworks } from './guideFireworks';

export function setupGuide(save: (patch:Partial<AppSettings>)=>void, close:()=>void, addTask:(text:string)=>boolean) {
  const card = document.querySelector<HTMLElement>('#guide')!;
  const steps = [
    ['pages', '七颗圆点，七页便签', '滑过圆点试读，移开就回到原页。点击圆点留在这一页，点击页名可改名。'],
    ['float', '拖拽悬浮与极简折叠', windows ? '拖动顶部让便签自由悬浮。点图钉左侧的按钮可切换悬浮和归位。双击顶部空白处折成小条，悬停就能勾选待办。' : '往下拖动顶部，让便签悬浮。点图钉左侧的按钮可切换悬浮和吸顶。双击顶部空白处折成小条，悬停就能勾选待办。'],
    ['theme', '挑一款喜欢的主题', '点右下角的调色板，向左滑过纸样预览。点击选定，再点调色板或按 Esc 取消。'],
    ['task', '写下第一件待办', '在行首输入 [] 和空格，或点「插入待办」。只想随手记点什么，点「完成」就好。'],
  ] as const;
  type StepID = typeof steps[number][0] | 'fold';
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
  function advance(id: StepID): void {
    const target = id === 'fold' ? 'float' : id;
    if (steps[step]?.[0] === target && step + 1 < steps.length) show(step + 1);
  }
  function tryInsertExample(): boolean {
    if (steps[step]?.[0] !== 'task') return false;
    // 写入会同步收起引导。未能写入时保留最后一步，允许重试。
    if (addTask('恭喜你，你已完成全部教程，现在开始愉快使用吧！')) {
      finish();
      showFireworks(card.parentElement!);
    }
    return true;
  }
  previous.addEventListener('click', () => { if (step > 0) show(step - 1); });
  next.addEventListener('click', () => {
    if (step < 0) return;
    if (step < steps.length - 1) show(step + 1);
    else tryInsertExample();
  });
  skip.addEventListener('click', () => {
    const completed = steps[step]?.[0] === 'task';
    finish();
    if (completed) showFireworks(card.parentElement!);
  });
  document.querySelector('#guide-replay')!.addEventListener('click', () => { close(); show(0); });
  const art = document.querySelector<HTMLInputElement>('#show-art')!;
  art.addEventListener('change', () => save({ decorations: art.checked }));
  return {
    start: () => show(0), finish, advance, tryInsertExample,
    get active() { return step >= 0; },
    render(settings: AppSettings) { art.checked = settings.decorations; }
  };
}
