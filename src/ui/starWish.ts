import { mountStarLetterInk } from './starLetterInk';

const WISH = 'Merry Christmas';

/**
 * Standalone "Merry Christmas" heading for the public default page (without custom gift params),
 * revealed character-by-character with the same starlight sparkles as the blessing letter.
 */
export function createStarWish(root: HTMLElement, inline = false) {
  const container = document.createElement('div');
  container.className = inline ? 'star-wish star-wish-inline' : 'star-wish';
  container.setAttribute('aria-hidden', 'true');

  const line = document.createElement('p');
  line.className = 'star-wish-text';
  line.setAttribute('aria-label', WISH);
  const glyphs: HTMLElement[] = [];
  for (const ch of Array.from(WISH)) {
    const span = document.createElement('span');
    span.className = 'ink-glyph';
    span.textContent = ch;
    span.setAttribute('aria-hidden', 'true');
    line.append(span);
    glyphs.push(span);
  }
  container.append(line);
  root.append(container);

  const stars = mountStarLetterInk(container, glyphs, {
    loadFaces: ['16px "Sacramento"'],
    sparkColor: '#ffe9b2',
  });
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;

  return {
    get duration(): number {
      return stars?.duration ?? 0;
    },
    resize(): void {
      // Handled automatically by ResizeObserver inside mountStarLetterInk.
    },
    getFirstStrokePoint(): { x: number; y: number } | null {
      return stars?.getFirstPoint() ?? null;
    },
    update(secondsSinceOpening: number): void {
      const show = secondsSinceOpening >= 0;
      if (visible !== show) {
        visible = show;
        container.classList.toggle('is-visible', show);
        container.setAttribute('aria-hidden', String(!show));
      }
      if (!show) {
        stars?.update(-1);
        return;
      }
      const time = reducedMotion.matches || !Number.isFinite(secondsSinceOpening) ? Infinity : secondsSinceOpening;
      stars?.update(time);
    },
    dispose(): void {
      container.remove();
    },
  };
}
