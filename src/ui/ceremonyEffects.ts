interface ScreenPoint {
  x: number;
  y: number;
}

export function createCeremonyEffects(root: HTMLElement) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  canvas.className = 'ceremony-effects';
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);
  let width = 0;
  let height = 0;
  let painted = false;

  const resize = (nextWidth: number, nextHeight: number): void => {
    width = nextWidth;
    height = nextHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    painted = false;
  };

  const clear = (): void => {
    if (painted) ctx.clearRect(0, 0, width, height);
    painted = false;
  };

  const glint = (x: number, y: number, radius: number, alpha: number): void => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fff1cc';
    ctx.shadowColor = '#ffc56b';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.quadraticCurveTo(x + 0.9, y - 0.9, x + radius * 0.72, y);
    ctx.quadraticCurveTo(x + 0.9, y + 0.9, x, y + radius);
    ctx.quadraticCurveTo(x - 0.9, y + 0.9, x - radius * 0.72, y);
    ctx.quadraticCurveTo(x - 0.9, y - 0.9, x, y - radius);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    painted = true;
  };

  return {
    resize,
    clear,
    ring(center: ScreenPoint, progress: number, flash: number) {
      const size = Math.min(40, Math.max(22, height * 0.048));
      const radius = size * (1 - 0.69 * progress);
      const start = -Math.PI / 2 + progress * Math.PI * 1.2;
      const end = start + Math.PI * (0.24 + 1.76 * progress);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffd18b';
      ctx.shadowColor = '#ffb84e';
      ctx.shadowBlur = 8;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.64 + progress * 0.26;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, radius, radius * 0.88, 0, start, end);
      ctx.stroke();
      ctx.shadowBlur = 0;
      glint(center.x + radius * Math.cos(end), center.y + radius * 0.88 * Math.sin(end), 4, 0.94);
      if (flash > 0) glint(center.x, center.y, size * 0.43, flash);
    },
    confirm(center: ScreenPoint, strength: number) {
      glint(center.x, center.y, 7 + 10 * strength, strength);
    },
    carryInk(from: ScreenPoint, to: ScreenPoint, progress: number) {
      const lift = Math.min(32, height * 0.09) * Math.min(1, Math.hypot(to.x - from.x, to.y - from.y) / 55);
      const pointAt = (t: number): ScreenPoint => ({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t - 4 * t * (1 - t) * lift,
      });
      for (let i = 12; i > 0; i--) {
        const trailProgress = progress - i * 0.021;
        if (trailProgress < 0) continue;
        const point = pointAt(trailProgress);
        glint(point.x, point.y + Math.sin(i * 2.4) * i * 0.32, 2.6 - i * 0.15, 0.66 - i * 0.043);
      }
      const tip = pointAt(progress);
      glint(tip.x, tip.y, 7 - 2 * progress, 1);
    },
    dispose() {
      canvas.remove();
    },
  };
}
