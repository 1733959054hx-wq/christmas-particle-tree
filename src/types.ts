import { DEFAULT_SONG_ID, decodeGiftToken, isValidSongId, type SongId } from './core/giftCodec';
import { DEFAULT_WORLD, isWorld, type World } from './core/world';
import {
  DEFAULT_LETTER_COLOR,
  DEFAULT_LETTER_FONT,
  isValidLetterColorId,
  isValidLetterFontId,
  type LetterColorId,
  type LetterFontId,
} from './core/letterStyle';

export type { LetterColorId, LetterFontId, SongId };

export type CameraStatus = 'idle' | 'loading' | 'active' | 'denied' | 'missing-model' | 'unavailable';

export interface Point3D {
  x: number;
  y: number;
  z?: number;
}

export interface GiftParams {
  to: string;
  msg: string;
  from: string;
  song: SongId;
  world: World;
  letterFont: LetterFontId;
  letterColor: LetterColorId;
  hasCustomParams: boolean;
}

export interface AppUrlConfig {
  forceWebGL: boolean;
  gift: GiftParams;
}

export const DEFAULT_GIFT_TO = '亲爱的你';
export const DEFAULT_GIFT_MSG = '愿漫天星光与温暖旋律，照亮你这个冬天的每一个心愿。圣诞快乐，岁岁常安。';
export const DEFAULT_GIFT_FROM = '星夜圣诞树';

export const GIFT_TEXT_LIMITS = { to: 14, msg: 72, from: 14 } as const;

export function sanitizeGiftText(value: string | null | undefined, maxLength: number): string {
  if (!value) return '';
  const cleaned = value.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return '';
  return Array.from(cleaned).slice(0, maxLength).join('');
}

export function parseAppUrlConfig(search: string, hash = ''): AppUrlConfig {
  const query = new URLSearchParams(search);
  const signed = query.has('sig');
  const params = signed ? new URLSearchParams() : query;
  // Signed links authorize the query payload. Only legacy links may read a gift from the fragment.
  const sealedToken = signed ? null : new URLSearchParams(hash.replace(/^#/, '')).get('g');
  const decodedToken = decodeGiftToken(sealedToken) ?? decodeGiftToken(query.get('g'));

  const rawTo = sanitizeGiftText(decodedToken?.to ?? params.get('to'), GIFT_TEXT_LIMITS.to);
  const rawMsg = sanitizeGiftText(decodedToken?.msg ?? params.get('msg'), GIFT_TEXT_LIMITS.msg);
  const rawFrom = sanitizeGiftText(decodedToken?.from ?? params.get('from'), GIFT_TEXT_LIMITS.from);
  const rawSongParam = decodedToken?.song ?? params.get('song');
  const song: SongId = isValidSongId(rawSongParam) ? rawSongParam : DEFAULT_SONG_ID;
  const choice = params.get('world');
  const world =
    decodedToken?.world ??
    (isWorld(choice) ? choice : params.get('scene') === '2d' ? 'hearth' : DEFAULT_WORLD);
  const rawFontParam = params.get('font')?.trim().toLowerCase();
  const rawColorParam = params.get('color')?.trim().toLowerCase();
  const letterFont: LetterFontId =
    decodedToken?.letterFont ?? (isValidLetterFontId(rawFontParam) ? rawFontParam : DEFAULT_LETTER_FONT);
  const letterColor: LetterColorId =
    decodedToken?.letterColor ?? (isValidLetterColorId(rawColorParam) ? rawColorParam : DEFAULT_LETTER_COLOR);

  return {
    forceWebGL: params.has('webgl') && params.get('webgl') !== '0' && params.get('webgl') !== 'false',
    gift: {
      to: rawTo || DEFAULT_GIFT_TO,
      msg: rawMsg || DEFAULT_GIFT_MSG,
      from: rawFrom || DEFAULT_GIFT_FROM,
      song,
      world,
      letterFont,
      letterColor,
      hasCustomParams: Boolean(rawTo || rawMsg || rawFrom),
    },
  };
}
