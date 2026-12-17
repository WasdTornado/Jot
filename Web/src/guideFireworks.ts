// 独立的短时画布，不进入编辑器、历史记录或便签预览。
export function showFireworks(container: HTMLElement): void {
  const width = container.clientWidth, height = container.clientHeight;
  if (!width || !height || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = window.devicePixelRatio;
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.className = 'guide-fireworks';
  canvas.setAttribute('aria-hidden', 'true');
  container.querySelector('.guide-fireworks')?.remove();
  container.append(canvas);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';

  // 给前两行正文和底栏留出空间，短窗口内等比收小烟花。
  const top = 154, room = height - top - 44;
  const radius = Math.min(width * .215, room * .35, 130);
  const colors = ['#ff6588', '#ff9444', '#ffca28', '#2ddbb2', '#3bbaff', '#ae85ff', '#ff73cb'];
  const bursts = [
    { x: .22, y: .35, size: .84, delay: 0,   rays: 32, hues: [0, 2, 6, 1, 5] },
    { x: .78, y: .30, size: .77, delay: 260, rays: 32, hues: [4, 3, 5, 2, 6] },
    { x: .50, y: .54, size: 1,   delay: 560, rays: 44, hues: [2, 0, 5, 4, 6, 3, 1] },
  ];
  const star = new Path2D('M0 -1 Q.1 -.1 .82 0 Q.1 .1 0 1 Q-.1 .1 -.82 0 Q-.1 -.1 0 -1');
  const twinkle = (x: number, y: number, r: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r);
    ctx.fillStyle = ctx.shadowColor = color;
    ctx.shadowBlur = 5 * scale;
    ctx.fill(star);
    ctx.scale(.44, .44);
    ctx.fillStyle = '#fffbd5';
    ctx.fill(star);
    ctx.restore();
  };
  const liftTime = 180, burstTime = liftTime + 920;
  const duration = bursts[bursts.length - 1].delay + burstTime;
  const start = performance.now();
  // 隐藏窗口时 WebKit 会暂停绘制，仍需及时清除最后一帧。
  const cleanup = setTimeout(() => canvas.remove(), duration);
  const frame = (now: number) => {
    const elapsed = now - start;
    if (!canvas.isConnected || elapsed >= duration) {
      clearTimeout(cleanup);
      canvas.remove();
      return;
    }
    ctx.clearRect(0, 0, width, height);
    for (const { x, y, size, delay, rays, hues } of bursts) {
      const age = elapsed - delay;
      if (age < 0 || age >= burstTime) continue;
      const spread = radius * size;
      ctx.save();
      ctx.translate(width * x, top + room * y);
      // 星火短暂升起，爆开后受阻力减速，尾迹随重力弯落。
      const lift = Math.max(0, 1 - age / liftTime);
      const flash = Math.max(0, 1 - Math.abs(age - liftTime) / 220);
      if (flash > 0) {
        ctx.globalAlpha = Math.min(1, flash * 2.5);
        twinkle(0, spread * 1.18 * lift * lift, 4 + 14 * flash, colors[hues[0]]);
      }
      for (let i = 0; i < rays && age > liftTime; i++) {
        const t = (age - liftTime) / (770 + (i % 6) * 30);
        if (t >= 1) continue;
        const angle = i * 2 * Math.PI / rays + delay * .002;
        const distance = spread * (.61 + (i * 7 % 13) / 30);
        const dx = Math.cos(angle) * distance, dy = Math.sin(angle) * distance;
        const travel = 1 - Math.exp(-4.6 * t);
        const tail = Math.max(0, t - .16);
        const from = 1 - Math.exp(-4.6 * tail);
        const px = dx * travel, py = dy * travel + spread * .48 * t * t;
        const tx = dx * from, ty = dy * from + spread * .48 * tail * tail;
        const color = colors[hues[i % hues.length]];
        const trail = ctx.createLinearGradient(tx, ty, px, py);
        trail.addColorStop(0, color + '00');
        trail.addColorStop(1, color);
        ctx.globalAlpha = Math.min(1, (1 - t) * 1.9);
        ctx.strokeStyle = trail;
        ctx.lineWidth = i % 2 ? 1.7 : 2.6;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();
        if (i % 4 === 0) {
          twinkle(px, py, 8 * Math.sin(Math.PI * t), color);
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(px, py, i % 2 ? 1.8 : 2.6, 0, Math.PI * 2);
          ctx.fill();
          // 内圈金色余烬错开闪烁。
          ctx.globalAlpha *= .55 + .45 * Math.sin(i + 22 * t);
          ctx.fillStyle = '#ffbf36';
          ctx.beginPath();
          ctx.arc(px * .55, py * .55 + spread * .16 * t * t, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
