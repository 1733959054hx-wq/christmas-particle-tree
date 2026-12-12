import { DEFAULT_SONG_ID, decodeGiftToken, isValidSongId, type SongId } from './core/giftCodec';
import { DEFAULT_ZODIAC_ID, isValidZodiacId, type ZodiacId } from './particles/zodiacData';
import { DEFAULT_FOREST_THEME, type ForestTheme } from './core/forestTheme';
import {
  DEFAULT_LETTER_COLOR,
  DEFAULT_LETTER_FONT,
  isValidLetterColorId,
  isValidLetterFontId,
  type LetterColorId,
  type LetterFontId,
} from './core/letterStyle';

export type { LetterColorId, LetterFontId, SongId, ZodiacId };

export type TreeMode = 'FORMED' | 'SCATTER' | 'HEART';

export type BackendKind = 'WebGPU' | 'WebGL 2';

export type CameraStatus =
  | 'idle'
  | 'loading'
  | 'active'
  | 'denied'
  | 'missing-model'
  | 'unavailable';

export type AudioSourceKind = 'mp3' | 'synth' | 'custom';

export interface AudioMetrics {
  bass: number;
  mid: number;
  high: number;
  rawBass: number;
  beat: number;
  beatTriggered: boolean;
}

export interface Point3D {
  x: number;
  y: number;
  z?: number;
}

export interface GestureSnapshot {
  rawGesture: TreeMode | null;
  confirmedGesture: TreeMode | null;
  activeMode: TreeMode;
  modeChanged: boolean;
  handsDetected: number;
  palmOffsetX: number;
  palmOffsetY: number;
}

export interface GiftParams {
  to: string;
  msg: string;
  from: string;
  song: SongId;
  zodiac: ZodiacId;
  forestTheme: ForestTheme;
  letterFont: LetterFontId;
  letterColor: LetterColorId;
  hasCustomParams: boolean;
}

export interface AppUrlConfig {
  forceWebGL: boolean;
  debug: boolean;
  maker: boolean;
  gift: GiftParams;
}

export interface DebugStats {
  backend: BackendKind;
  bloomEnabled: boolean;
  fps: number;
  particleCount: number;
  snowCount: number;
  activeMode: TreeMode;
  rawGesture: TreeMode | null;
  handsDetected: number;
  audio: AudioMetrics;
  audioSource: AudioSourceKind;
  delegate: 'GPU' | 'CPU' | 'OFF';
}

export const DEFAULT_GIFT_TO = '亲爱的你';
export const DEFAULT_GIFT_MSG =
  '愿漫天星光与温暖旋律，照亮你这个冬天的每一个心愿。圣诞快乐，岁岁常安。';
export const DEFAULT_GIFT_FROM = '星夜圣诞树';

export const GIFT_TEXT_LIMITS = { to: 14, msg: 72, from: 14 } as const;

export function sanitizeGiftText(value: string | null | undefined, maxLength: number): string {
  if (!value) return '';
  const cleaned = value.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return '';
  return Array.from(cleaned).slice(0, maxLength).join('');
}

export function parseAppUrlConfig(search: string, hash = ''): AppUrlConfig {
  const params = new URLSearchParams(search);
  // Signed links authorize the query payload. Only legacy links may read a gift from the fragment.
  const sealedToken = params.has('sig') ? null : new URLSearchParams(hash.replace(/^#/, '')).get('g');
  const decodedToken = decodeGiftToken(sealedToken) ?? decodeGiftToken(params.get('g'));

  const rawTo = sanitizeGiftText(decodedToken?.to ?? params.get('to'), GIFT_TEXT_LIMITS.to);
  const rawMsg = sanitizeGiftText(decodedToken?.msg ?? params.get('msg'), GIFT_TEXT_LIMITS.msg);
  const rawFrom = sanitizeGiftText(decodedToken?.from ?? params.get('from'), GIFT_TEXT_LIMITS.from);
  const rawSongParam = decodedToken?.song ?? params.get('song');
  const song: SongId = isValidSongId(rawSongParam) ? rawSongParam : DEFAULT_SONG_ID;
  const rawZodiacParam = decodedToken?.zodiac ?? params.get('zodiac');
  const zodiac: ZodiacId = isValidZodiacId(rawZodiacParam) ? rawZodiacParam : DEFAULT_ZODIAC_ID;

  const rawSceneParam = !params.has('sig') ? params.get('scene')?.trim().toLowerCase() : null;
  const sceneShortcut: ForestTheme | undefined =
    rawSceneParam === '2d'
      ? 'woodland-cabin'
      : rawSceneParam === '3d'
        ? 'moonlit-clearing'
        : undefined;

  const rawFontParam = !params.has('sig') ? params.get('font')?.trim().toLowerCase() : null;
  const rawColorParam = !params.has('sig') ? params.get('color')?.trim().toLowerCase() : null;
  const letterFont: LetterFontId =
    decodedToken?.letterFont ??
    (isValidLetterFontId(rawFontParam) ? rawFontParam : DEFAULT_LETTER_FONT);
  const letterColor: LetterColorId =
    decodedToken?.letterColor ??
    (isValidLetterColorId(rawColorParam) ? rawColorParam : DEFAULT_LETTER_COLOR);

  return {
    forceWebGL: params.has('webgl') && params.get('webgl') !== '0' && params.get('webgl') !== 'false',
    debug: params.has('debug') && params.get('debug') !== '0' && params.get('debug') !== 'false',
    maker: params.has('maker') && params.get('maker') !== '0' && params.get('maker') !== 'false',
    gift: {
      to: rawTo || DEFAULT_GIFT_TO,
      msg: rawMsg || DEFAULT_GIFT_MSG,
      from: rawFrom || DEFAULT_GIFT_FROM,
      song,
      zodiac,
      forestTheme: decodedToken?.forestTheme ?? sceneShortcut ?? DEFAULT_FOREST_THEME,
      letterFont,
      letterColor,
      hasCustomParams: Boolean(rawTo || rawMsg || rawFrom),
    },
  };
}
