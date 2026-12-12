import './style.css';
import { FOREST_STILLS } from './core/forestStills';
import { FOREST_THEMES } from './core/forestTheme';
import { ensureLetterFontLoaded } from './core/letterStyle';
import { parseAppUrlConfig } from './types';
import { mountGiftGreeting } from './ui/giftGreeting';

const app = document.getElementById('app');
const canvasHost = document.getElementById('canvas-host');
const fallback = document.getElementById('scene-fallback');
const rotatePrompt = document.getElementById('landscape-prompt');

if (app && canvasHost && fallback) {
  const config = parseAppUrlConfig(window.location.search, window.location.hash);
  // A new sealed gift in the same tab is a different scene, even when only the fragment changes.
  window.addEventListener('hashchange', ({ oldURL, newURL }) => {
    const nextUrl = new URL(newURL);
    if (nextUrl.searchParams.has('sig')) return;
    const previous = new URLSearchParams(new URL(oldURL).hash.slice(1)).get('g');
    const next = new URLSearchParams(nextUrl.hash.slice(1)).get('g');
    if (previous !== next) window.location.reload();
  });

  // Only preload the chosen blessing font on gift links so the default page stays fast.
  if (config.gift.hasCustomParams && config.gift.letterFont === 'handwriting') {
    const preload = document.createElement('link');
    preload.rel = 'preload';
    preload.as = 'font';
    preload.type = 'font/woff2';
    preload.crossOrigin = 'anonymous';
    preload.href = `${import.meta.env.BASE_URL}fonts/snow-letter-kai-common.woff2`;
    document.head.appendChild(preload);
  }
  void ensureLetterFontLoaded(config.gift.letterFont, import.meta.env.BASE_URL);

  const greeting = config.gift.hasCustomParams ? mountGiftGreeting(app, config.gift) : null;
  const portrait = window.matchMedia('(orientation: portrait)');
  const coarsePointer = window.matchMedia('(any-pointer: coarse)');
  const narrowViewport = window.matchMedia('(max-width: 700px)');
  const rotatePreview = rotatePrompt?.querySelector<HTMLImageElement>('.landscape-preview');
  const continuePortrait = rotatePrompt?.querySelector<HTMLButtonElement>('.landscape-continue');
  let started = false;
  let preferPortrait = false;
  if (greeting) app.classList.add('has-gift-letter');

  const showFallback = (error: unknown): void => {
    console.warn('[app] Showing the light scene:', error);
    const still = fallback.querySelector<HTMLImageElement>('.forest-still');
    if (still) still.src = FOREST_STILLS[config.gift.forestTheme];
    const theme = FOREST_THEMES.find((item) => item.id === config.gift.forestTheme);
    if (theme) fallback.setAttribute('aria-label', `雪夜圣诞树 · ${theme.label}`);
    app.classList.add('render-fallback');
    canvasHost.hidden = true;
    fallback.hidden = false;
    greeting?.update(Infinity);
  };

  const startWhenReady = (): void => {
    const touchViewport = coarsePointer.matches || (navigator.maxTouchPoints > 0 && narrowViewport.matches);
    const needsLandscape = portrait.matches && touchViewport && !preferPortrait;
    app.classList.toggle('needs-landscape', needsLandscape);
    app.classList.add('orientation-ready');
    if (needsLandscape && rotatePreview && !rotatePreview.hasAttribute('src')) {
      rotatePreview.src = FOREST_STILLS[config.gift.forestTheme];
    }
    if (started || needsLandscape) return;
    started = true;
    void import('./main')
      .then(({ bootstrap }) =>
        bootstrap(
          config,
          showFallback,
          (elapsed) => greeting?.update(elapsed),
          () => greeting?.totalDuration ?? 0,
          () => greeting?.getFirstStrokePoint() ?? null
        )
      )
      .catch(showFallback);
  };

  if (continuePortrait && !greeting) {
    continuePortrait.hidden = false;
    continuePortrait.addEventListener('click', () => {
      preferPortrait = true;
      startWhenReady();
    });
  }
  for (const query of [portrait, coarsePointer, narrowViewport]) {
    query.addEventListener('change', startWhenReady);
  }
  startWhenReady();
}
