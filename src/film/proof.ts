import { parseAppUrlConfig } from '../types';
import {
  ensureLetterFontLoaded,
  getLetterFontOption,
  getLetterColorOption,
  isValidLetterFontId,
  isValidLetterColorId,
} from '../core/letterStyle';
import './proof.css';

// Shared typesetting for the 72-character layout proof and the animated letter.
export const copy72 =
  '愿今夜的星光，照亮你回家的那条小路。推开门时，恰好炉火正暖，热可可正甜。愿你藏在心里的每个心愿，都慢慢实现。圣诞快乐呀，愿你岁岁平安，常有欢喜。';
export async function typeProof(
  font = 'handwriting',
  color = 'gold',
  longNames = false,
  copy?: { to: string; from: string; msg: string }
) {
  const face = getLetterFontOption(isValidLetterFontId(font) ? font : 'handwriting');
  const ink = getLetterColorOption(isValidLetterColorId(color) ? color : 'gold');
  await ensureLetterFontLoaded(face.id, './');
  await Promise.all(
    face.loadFaces.map((f) =>
      document.fonts.load(f, 'Merry Christmas 致' + (copy ? copy.to + copy.msg + copy.from : copy72))
    )
  );
  const article = document.querySelector<HTMLElement>('#proof')!;
  article.style.fontFamily =
    face.id === 'luxury' ? '"Letter Serif Hui", ' + face.fontFamily : face.fontFamily;
  if (face.id === 'luxury' && (copy ? copy.to + copy.msg + copy.from : copy72).includes('回')) {
    await document.fonts.load('16px "Letter Serif Hui"', '回');
  }
  article.dataset.face = face.id;
  article.style.setProperty('--title', ink.titleHex);
  article.style.setProperty('--sign', ink.sigHex);
  article.style.setProperty('--soft', ink.glowSoft);
  article.style.color = ink.bodyHex;
  article.querySelector('h2')!.textContent =
    '致 ' + (copy?.to ?? (longNames ? '小雪夜的月亮和冬天最爱的人呀' : 'Danny'));
  article.querySelector('p')!.textContent = copy?.msg ?? copy72;
  article.querySelector('footer')!.textContent =
    '—— ' + (copy?.from ?? (longNames ? '在遥远星空下静静等你归来的人' : '星夜圣诞树'));
  article.dataset.ready = 'true';
}

export function readGift() {
  const config = parseAppUrlConfig(location.search, location.hash);
  const gift = config.gift;
  if (!gift.hasCustomParams && !new URLSearchParams(location.search).has('sig')) {
    gift.to = 'Danny';
    gift.msg = copy72;
    if (!new URLSearchParams(location.search).has('song')) gift.song = 'silent-night';
  }
  return config;
}
