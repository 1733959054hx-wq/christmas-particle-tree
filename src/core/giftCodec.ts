import {
  DEFAULT_ZODIAC_ID,
  isValidZodiacId,
  type ZodiacId,
} from '../particles/zodiacData';
import { DEFAULT_FOREST_THEME, isForestTheme, type ForestTheme } from './forestTheme';
import {
  DEFAULT_LETTER_COLOR,
  DEFAULT_LETTER_FONT,
  isValidLetterColorId,
  isValidLetterFontId,
  type LetterColorId,
  type LetterFontId,
} from './letterStyle';

export type SongId = 'jingle-bells' | 'silent-night' | 'we-wish';

export const DEFAULT_SONG_ID: SongId = 'jingle-bells';

export const SONG_OPTIONS: ReadonlyArray<{ id: SongId; label: string }> = [
  { id: 'jingle-bells', label: 'Jingle Bells · 铃儿响叮当' },
  { id: 'silent-night', label: 'Silent Night · 平安夜' },
  { id: 'we-wish', label: 'We Wish You a Merry Christmas' },
];

export function isValidSongId(value: unknown): value is SongId {
  return value === 'jingle-bells' || value === 'silent-night' || value === 'we-wish';
}

export interface GiftPayload {
  to: string;
  msg: string;
  from: string;
  song?: SongId;
  zodiac?: ZodiacId;
  forestTheme?: ForestTheme;
  letterFont?: LetterFontId;
  letterColor?: LetterColorId;
}

const SALT_SECRET = 'XmasStarlight#2026!WinterVelvet';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): Uint8Array | null {
  const clean = token.trim();
  if (!clean || !/^[A-Za-z0-9_-]+$/.test(clean)) return null;
  const padLen = (4 - (clean.length % 4)) % 4;
  const b64 = clean.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);

  try {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function keystreamByte(index: number, saltA: number, saltB: number): number {
  const secretChar = SALT_SECRET.charCodeAt(index % SALT_SECRET.length);
  const mixed =
    (secretChar ^ saltA) +
    ((index * 31 + saltB) & 0xff) +
    ((saltA * 17) & 0xff);
  return mixed & 0xff;
}

/**
 * Encodes gift payload into an opaque URL-safe salted token (?g=...).
 * Standard Base64 decoding will NOT reveal readable JSON or UTF-8 text.
 */
export function encodeGiftToken(payload: GiftPayload, fixedSalt?: [number, number]): string {
  const data: Record<string, string> = {
    t: payload.to,
    m: payload.msg,
    f: payload.from,
  };
  if (payload.song && payload.song !== DEFAULT_SONG_ID) {
    data.s = payload.song;
  }
  if (payload.zodiac && payload.zodiac !== DEFAULT_ZODIAC_ID) {
    data.z = payload.zodiac;
  }
  if (isForestTheme(payload.forestTheme) && payload.forestTheme !== DEFAULT_FOREST_THEME) {
    data.l = payload.forestTheme;
  }
  if (isValidLetterFontId(payload.letterFont) && payload.letterFont !== DEFAULT_LETTER_FONT) {
    data.fn = payload.letterFont;
  }
  if (isValidLetterColorId(payload.letterColor) && payload.letterColor !== DEFAULT_LETTER_COLOR) {
    data.cl = payload.letterColor;
  }
  const compact = JSON.stringify(data);
  const utf8 = new TextEncoder().encode(compact);

  let saltA: number;
  let saltB: number;
  if (fixedSalt) {
    saltA = fixedSalt[0] & 0xff;
    saltB = fixedSalt[1] & 0xff;
  } else {
    let hash = 0x5a;
    for (let i = 0; i < utf8.length; i++) {
      hash = ((hash * 33) ^ utf8[i]) & 0xffff;
    }
    saltA = (hash & 0xff) ^ 0xa7;
    saltB = ((hash >> 8) & 0xff) ^ 0x3d;
  }

  const out = new Uint8Array(utf8.length + 2);
  out[0] = saltA;
  out[1] = saltB;
  for (let i = 0; i < utf8.length; i++) {
    out[i + 2] = utf8[i] ^ keystreamByte(i, saltA, saltB);
  }

  return toBase64Url(out);
}

/**
 * Decodes the gift text and recognized options from an opaque g token.
 */
export function decodeGiftToken(token: string | null): Partial<GiftPayload> | null {
  if (!token || token.length > 1366) return null;
  const bytes = fromBase64Url(token);
  if (!bytes || bytes.length < 4 || bytes.length > 1024) return null;

  const saltA = bytes[0];
  const saltB = bytes[1];
  const plain = new Uint8Array(bytes.length - 2);
  for (let i = 0; i < plain.length; i++) {
    plain[i] = bytes[i + 2] ^ keystreamByte(i, saltA, saltB);
  }

  try {
    const jsonStr = new TextDecoder('utf-8', { fatal: true }).decode(plain);
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      to: typeof parsed.t === 'string' ? parsed.t : undefined,
      msg: typeof parsed.m === 'string' ? parsed.m : undefined,
      from: typeof parsed.f === 'string' ? parsed.f : undefined,
      song: isValidSongId(parsed.s) ? parsed.s : undefined,
      zodiac: isValidZodiacId(parsed.z) ? parsed.z : undefined,
      forestTheme: isForestTheme(parsed.l) ? parsed.l : undefined,
      letterFont: isValidLetterFontId(parsed.fn) ? parsed.fn : undefined,
      letterColor: isValidLetterColorId(parsed.cl) ? parsed.cl : undefined,
    };
  } catch {
    return null;
  }
}
