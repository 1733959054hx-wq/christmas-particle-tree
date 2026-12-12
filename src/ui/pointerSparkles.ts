interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hueGold: number;
}

export interface PointerSparklesSystem {
  burst: (x: number, y: number, count?: number) => void;
  trail: (x: number, y: number) => void;
  update: (dt: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const MAX_SPARKS = 140;
const SPRITE_SIZE = 64;

/** Pre-renders one stardust sprite so the per-frame draw is a plain drawImage call. */
function createSparkSprite(inner: string, mid: string, outer: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const g = sprite.getContext('2d');
  if (g) {
    const c = SPRITE_SIZE / 2;
    const grad = g.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.45, mid);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  }
  return sprite;
}

/**
 * Lightweight 2D pointer stardust ripple overlay (works identically on Desktop, iOS Safari & Android Chrome).
 * Emits delicate champagne-gold fairy dust bursts on taps & gentle trails when swiping/dragging.
 */
export function createPointerSparkles(root: HTMLElement): PointerSparklesSystem {
  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '12';
  root.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const goldSprite = createSparkSprite(
    'rgba(255, 244, 206, 0.95)',
    'rgba(244, 200, 112, 0.55)',
    'rgba(244, 200, 112, 0)',
  );
  const pinkSprite = createSparkSprite(
    'rgba(255, 240, 245, 0.9)',
    'rgba(255, 178, 198, 0.45)',
    'rgba(255, 178, 198, 0)',
  );
  // Fixed ring buffer: spawning reuses the oldest slot, so there is never an array shift or splice.
  const pool: SparkParticle[] = Array.from({ length: MAX_SPARKS }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0,
    size: 0,
    hueGold: 0,
  }));
  let cursor = 0;
  let needsClear = false;
  let width = window.innerWidth || 1280;
  let height = window.innerHeight || 720;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastTrailMs = 0;

  const resize = (nextW: number, nextH: number): void => {
    width = Math.max(1, nextW);
    height = Math.max(1, nextH);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    needsClear = false;
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };
  resize(width, height);

  const spawn = (x: number, y: number, speedMin: number, speedMax: number, sizeScale = 1): void => {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX_SPARKS;
    const angle = Math.random() * Math.PI * 2;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = 0.42 + Math.random() * 0.42;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 18;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.size = (1.5 + Math.random() * 2.4) * sizeScale;
    p.hueGold = Math.random();
  };

  const burst = (x: number, y: number, count = 16): void => {
    for (let i = 0; i < count; i++) {
      spawn(x, y, 28, 108, 1.15);
    }
  };

  const trail = (x: number, y: number): void => {
    const now = performance.now();
    if (now - lastTrailMs < 28) return;
    lastTrailMs = now;
    spawn(x, y, 10, 42, 0.85);
    spawn(x, y, 8, 32, 0.72);
  };

  const update = (dt: number): void => {
    if (!ctx) return;

    let alive = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (pool[i].life > 0) alive++;
    }
    if (alive === 0) {
      if (needsClear) {
        ctx.clearRect(0, 0, width, height);
        needsClear = false;
      }
      return;
    }

    const safeDt = Math.max(0.001, Math.min(dt, 0.05));
    ctx.clearRect(0, 0, width, height);
    needsClear = true;
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = pool[i];
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) continue;

      p.vx *= 0.94;
      p.vy = p.vy * 0.94 + 28 * safeDt; // soft floating gravity
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;

      const alpha = Math.pow(p.life / p.maxLife, 1.4);
      const r = p.size * (0.45 + alpha * 0.65);
      const diameter = r * 4.8;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        p.hueGold > 0.35 ? goldSprite : pinkSprite,
        p.x - diameter * 0.5,
        p.y - diameter * 0.5,
        diameter,
        diameter,
      );
    }
    ctx.globalAlpha = 1;
  };

  const dispose = (): void => {
    for (const p of pool) p.life = 0;
    canvas.remove();
  };

  return {
    burst,
    trail,
    update,
    resize,
    dispose,
  };
}
