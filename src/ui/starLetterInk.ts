interface SparkDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

interface SequentialGlyph {
  glyph: HTMLElement;
  begins: number;
  duration: number;
  cx: number;
  cy: number;
  revealed: number;
  emittedSpark: boolean;
}

const SHORT_PAUSE_CHARS = new Set(['，', '、', '；', '：', ',', ';', ':']);
const LONG_PAUSE_CHARS = new Set(['。', '！', '？', '…', '.', '!', '?']);

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Strictly sequential character-by-character starlight calligraphy:
 * - Zero overlapping vertical clip-path half-cuts!
 * - Each character blooms whole with a gentle golden rise & starlight glow as the
 *   luminous pen glides cleanly from one character to the next, with natural reading
 *   breaths at punctuation and line breaks.
 */
export interface StarLetterInkOptions {
  loadFaces?: readonly string[];
  sparkColor?: string;
}

export function mountStarLetterInk(
  sheet: HTMLElement,
  glyphs: readonly HTMLElement[],
  options: StarLetterInkOptions = {}
) {
  const sparkColor = options.sparkColor ?? '#ffe9b2';
  const loadFaces = options.loadFaces ?? ['16px "Snow Letter Kai"'];
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  canvas.className = 'gift-ink-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  sheet.append(canvas);
  sheet.classList.add('has-point-ink');

  let writes: SequentialGlyph[] = [];
  let totalDuration = 0;
  let width = 0;
  let height = 0;
  let dirty = true;
  let lastTime = -1;
  let settled = false;
  let sparks: SparkDot[] = [];
  let randSeed = 20261206;

  const nextRand = (): number => {
    randSeed = (randSeed * 1664525 + 1013904223) >>> 0;
    return randSeed / 0x100000000;
  };

  const resetGlyphStyles = (): void => {
    for (const glyph of glyphs) {
      glyph.classList.remove('is-inking', 'is-written');
      glyph.style.opacity = '';
      glyph.style.transform = '';
      glyph.style.clipPath = '';
    }
  };

  const layout = (): void => {
    const bounds = sheet.getBoundingClientRect();
    width = sheet.clientWidth;
    height = sheet.clientHeight;
    dirty = false;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!width || !height) return;

    const nonSpaceCount = glyphs.reduce((acc, g) => acc + ((g.textContent ?? '').trim() ? 1 : 0), 0);
    const bodyStep = nonSpaceCount > 85 ? 0.056 : nonSpaceCount > 45 ? 0.072 : 0.092;

    writes = [];
    let cursor = 0;
    let previousLine: HTMLElement | null = null;

    for (const glyph of glyphs) {
      const ch = glyph.textContent ?? '';
      // A no-break punctuation pair belongs to its enclosing line, with no extra pause.
      const parent = glyph.parentElement;
      const line = parent?.classList.contains('ink-pair') ? parent.parentElement : parent;
      const rect = glyph.getBoundingClientRect();

      if (line !== previousLine && previousLine) {
        cursor += line?.classList.contains('gift-letter-signature') ? 0.34 : 0.28;
      }
      previousLine = line;

      const isWish =
        (line?.classList.contains('star-wish-inline') || line?.classList.contains('star-wish-text')) ?? false;
      if (!ch.trim() || !rect.width || !rect.height) {
        // Spaces appear immediately in rhythm without blocking
        glyph.classList.add('is-inking', 'is-written');
        if (isWish && ch === ' ') cursor += 0.05;
        continue;
      }

      const isTitle = line?.classList.contains('gift-letter-title') ?? false;
      const isSignature = line?.classList.contains('gift-letter-signature') ?? false;
      const charDuration = isWish ? 0.075 : isTitle ? 0.125 : isSignature ? 0.105 : bodyStep;

      writes.push({
        glyph,
        begins: cursor,
        duration: charDuration,
        cx: rect.left - bounds.left + rect.width * 0.5,
        cy: rect.top - bounds.top + rect.height * 0.52,
        revealed: -1,
        emittedSpark: false,
      });

      // Strictly sequential: next character starts right as the current one completes!
      let pause = 0;
      if (LONG_PAUSE_CHARS.has(ch)) pause = 0.22;
      else if (SHORT_PAUSE_CHARS.has(ch)) pause = 0.12;
      cursor += charDuration + pause;
    }

    totalDuration = cursor;
  };

  const observer = new ResizeObserver(() => {
    dirty = true;
  });
  observer.observe(sheet);

  const text = glyphs.map((glyph) => glyph.textContent ?? '').join('');
  if (document.fonts) {
    void Promise.allSettled(loadFaces.map((face) => document.fonts.load(face, text))).then(() => {
      dirty = true;
    });
    void document.fonts.ready.then(() => {
      dirty = true;
    });
  }

  return {
    get duration(): number {
      if (dirty) layout();
      return totalDuration;
    },
    getFirstPoint(): { x: number; y: number } | null {
      const first = glyphs.find((g) => (g.textContent ?? '').trim().length > 0);
      if (!first) return null;
      const rect = first.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return null;
      return { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
    },
    update(time: number) {
      if (dirty) {
        layout();
        lastTime = -1;
        settled = false;
      }

      if (time < 0) {
        if (lastTime >= 0) {
          resetGlyphStyles();
          sparks = [];
          settled = false;
          ctx.clearRect(0, 0, width, height);
          for (const w of writes) {
            w.revealed = -1;
            w.emittedSpark = false;
          }
          lastTime = -1;
        }
        return;
      }

      const dt = lastTime < 0 ? 0.016 : Math.min(0.05, Math.max(0.001, time - lastTime));
      lastTime = time;

      const isInstant = !Number.isFinite(time);
      let activePenX = 0;
      let activePenY = 0;
      let glowX = 0;
      let glowY = 0;
      let glowStrength = 0;
      let hasPen = false;

      for (let i = 0; i < writes.length; i++) {
        const stroke = writes[i];
        const rawP = isInstant ? 1 : Math.max(0, Math.min(1, (time - stroke.begins) / stroke.duration));

        if (rawP !== stroke.revealed) {
          stroke.revealed = rawP;
          const { glyph } = stroke;
          if (rawP <= 0) {
            glyph.classList.remove('is-inking', 'is-written');
            glyph.style.opacity = '0';
            glyph.style.transform = 'translateY(4px)';
          } else if (rawP >= 1) {
            glyph.classList.add('is-inking', 'is-written');
            glyph.style.opacity = '1';
            glyph.style.transform = '';
          } else {
            const eased = easeOutCubic(rawP);
            glyph.classList.add('is-inking');
            glyph.classList.remove('is-written');
            glyph.style.opacity = eased.toFixed(3);
            glyph.style.transform = `translateY(${((1 - eased) * 4.5).toFixed(2)}px)`;
          }
        }

        if (!isInstant && rawP > 0 && !stroke.emittedSpark) {
          stroke.emittedSpark = true;
          // Delicate puff of 4 golden stardust motes floating up as each character blooms!
          for (let k = 0; k < 4; k++) {
            sparks.push({
              x: stroke.cx + (nextRand() - 0.5) * 14,
              y: stroke.cy + (nextRand() - 0.5) * 14,
              vx: (nextRand() - 0.5) * 18,
              vy: -10 - nextRand() * 20,
              age: 0,
              life: 0.42 + nextRand() * 0.34,
              size: 1.0 + nextRand() * 1.4,
            });
          }
        }

        if (!isInstant && rawP > 0 && rawP < 1) {
          // Smoothly glide pen across the active character
          const prev = i > 0 ? writes[i - 1] : null;
          const sameRow = prev && Math.abs(prev.cy - stroke.cy) < 18;
          const startX = sameRow ? (prev.cx + stroke.cx) * 0.5 : stroke.cx - 8;
          activePenX = startX + (stroke.cx + 6 - startX) * rawP;
          activePenY = stroke.cy - Math.sin(rawP * Math.PI) * 3;
          glowX = stroke.cx;
          glowY = stroke.cy;
          glowStrength = Math.sin(rawP * Math.PI);
          hasPen = true;
        }
      }

      // Nothing left to paint: keep the canvas untouched instead of clearing it every frame.
      if (!hasPen && sparks.length === 0) {
        if (!settled) {
          ctx.clearRect(0, 0, width, height);
          settled = true;
        }
        return;
      }
      settled = false;

      ctx.clearRect(0, 0, width, height);

      // Update & draw gentle floating stardust motes
      if (sparks.length > 0) {
        const nextSparks: SparkDot[] = [];
        for (const s of sparks) {
          s.age += dt;
          if (s.age >= s.life) continue;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vy *= 0.96;
          const alpha = Math.pow(1 - s.age / s.life, 1.4) * 0.85;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = sparkColor;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
          nextSparks.push(s);
        }
        sparks = nextSparks;
      }

      // Draw crisp warm-gold starlight pen glint on the single currently writing character
      if (hasPen) {
        // Soft golden bloom around the character being written, painted once on the canvas
        // instead of one CSS drop-shadow filter per glyph.
        const bloom = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, 18);
        bloom.addColorStop(0, `rgba(255, 224, 148, ${(glowStrength * 0.5).toFixed(3)})`);
        bloom.addColorStop(1, 'rgba(255, 224, 148, 0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(glowX, glowY, 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#fff5d6';
        ctx.fillRect(activePenX - 5.2, activePenY - 0.5, 10.4, 1.0);
        ctx.fillRect(activePenX - 0.5, activePenY - 5.6, 1.0, 11.2);
        ctx.globalAlpha = 0.48;
        ctx.beginPath();
        ctx.arc(activePenX, activePenY, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}
