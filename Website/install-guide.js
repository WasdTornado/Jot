// 每个画面有独立的编号。整段播放、单步演示和手动定位共用一个计时器。
export function setupInstallGuides() {
  let timer, active;
  function stop() {
    clearTimeout(timer);
    active?.setAttribute('aria-pressed','false');
    active = null;
  }
  for (const guide of document.querySelectorAll('.install-guide')) {
    const play = guide.querySelector('.guide-play');
    const steps = [...guide.querySelectorAll('.guide-steps button')];
    const frames = steps.map(button => document.getElementById(button.getAttribute('aria-controls')));
    const paths = frames.map(frame => {
      const points = frame.querySelectorAll('.settings-path button');
      const highlights = frame.querySelectorAll('.settings-focus');
      function highlight(index) {
        frame.dataset.point = String(index+1);
        points.forEach((point,i) => {
          point.setAttribute('aria-pressed',String(i === index));
          highlights[i].hidden = i !== index;
        });
      }
      points.forEach((point,index) => {
        point.onclick = () => { stop(); highlight(index); };
      });
      return {highlight, count:points.length};
    });
    function show(index) {
      if (index === steps.length) { stop(); return; }
      steps.forEach((button,i) => {
        button.setAttribute('aria-pressed',String(i === index));
        frames[i].hidden = i !== index;
      });
      const {highlight,count} = paths[index];
      if (count) {
        // 单独查看时停在最后一处。减少动态效果时由用户选择下一处。
        function explain(i) {
          highlight(i);
          if (i + 1 < count) timer = setTimeout(() => explain(i+1),3000);
          else if (active) timer = setTimeout(() => show(index+1),4000);
        }
        if (!active && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) highlight(0);
        else explain(0);
      } else if (active) {
        timer = setTimeout(() => show(index+1),4500);
      }
      // 重选当前步骤时也能从头观看动画。
      for (const animation of frames[index].getAnimations?.({subtree:true}) || []) animation.currentTime = 0;
    }
    steps.forEach((button,index) => {
      button.onclick = () => { stop(); show(index); };
      if (button.parentElement.id && location.hash === '#'+button.parentElement.id) show(index);
    });
    play.hidden = false;
    play.onclick = () => {
      if (active) { stop(); return; }
      stop();
      active = play;
      play.setAttribute('aria-pressed','true');
      show(0);
    };
  }
  return stop;
}
