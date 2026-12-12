import './giftFont.css';
import { ensureLetterFontLoaded, getLetterColorOption, getLetterFontOption } from '../core/letterStyle';
import type { GiftParams } from '../types';
import { mountStarLetterInk } from './starLetterInk';

export function mountGiftGreeting(root: HTMLElement, gift: GiftParams) {
  const fontOption = getLetterFontOption(gift.letterFont);
  const colorOption = getLetterColorOption(gift.letterColor);
  void ensureLetterFontLoaded(gift.letterFont, import.meta.env.BASE_URL);

  const greeting = document.createElement('article');
  greeting.className = 'gift-letter';
  greeting.dataset.letterFont = gift.letterFont;
  greeting.dataset.letterColor = gift.letterColor;
  greeting.style.setProperty('--letter-title', colorOption.titleHex);
  greeting.style.setProperty('--letter-body', colorOption.bodyHex);
  greeting.style.setProperty('--letter-sig', colorOption.sigHex);
  greeting.style.setProperty('--letter-glow', colorOption.glow);
  greeting.style.setProperty('--letter-glow-soft', colorOption.glowSoft);
  const messageLength = Array.from(gift.msg).length;
  greeting.classList.toggle('is-long', messageLength > 48);
  greeting.setAttribute('aria-label', `给 ${gift.to} 的圣诞祝福`);
  greeting.setAttribute('aria-hidden', 'true');

  const sheet = document.createElement('div');
  sheet.className = 'gift-letter-sheet';
  greeting.append(sheet);
  root.append(greeting);

  const glyphs: HTMLElement[] = [];
  const addLine = (tag: 'h1' | 'p', text: string, className: string) => {
    const line = document.createElement(tag);
    line.className = className;
    line.setAttribute('aria-label', text);
    for (const character of Array.from(text)) {
      const ink = document.createElement('span');
      ink.className = 'ink-glyph';
      ink.textContent = character;
      ink.setAttribute('aria-hidden', 'true');
      // Keep a closing mark with its preceding glyph while each character still animates.
      const previous = line.lastElementChild;
      if (previous && /[，。、！？：；”’》）]/u.test(character)) {
        if (previous.classList.contains('ink-pair')) {
          previous.append(ink);
        } else {
          const pair = document.createElement('span');
          pair.className = 'ink-pair';
          pair.append(previous, ink);
          line.append(pair);
        }
      } else {
        line.append(ink);
      }
      glyphs.push(ink);
    }
    sheet.append(line);
  };

  addLine('p', 'Merry Christmas', 'star-wish star-wish-inline is-visible');
  addLine('h1', `致 ${gift.to}`, 'gift-letter-title');
  addLine('p', gift.msg, 'gift-letter-message');
  addLine('p', `—— ${gift.from}`, 'gift-letter-signature');

  const stars = mountStarLetterInk(sheet, glyphs, {
    loadFaces: fontOption.loadFaces,
    sparkColor: colorOption.sparkHex,
  });

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  return {
    getFirstStrokePoint: () => stars?.getFirstPoint() ?? null,
    get totalDuration(): number {
      return stars?.duration ?? 0;
    },
    update(elapsed: number) {
      const show = elapsed >= 0;
      if (visible !== show) {
        visible = show;
        greeting.classList.toggle('is-writing', show);
        greeting.setAttribute('aria-hidden', String(!show));
      }
      if (!show) {
        stars?.update(-1);
        return;
      }
      const time = reducedMotion.matches ? Infinity : elapsed;
      stars?.update(time);
    },
  };
}
