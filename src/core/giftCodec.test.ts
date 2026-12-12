import { describe, expect, it } from 'vitest';
import { parseAppUrlConfig } from '../types';
import { decodeGiftToken, encodeGiftToken } from './giftCodec';
import { createGiftLink } from '../../studio/giftLink';

describe('giftCodec — salted opaque ?g= gift tokens', () => {
  it('round-trips Chinese recipient, message, and signature cleanly', () => {
    const token = encodeGiftToken({
      to: '妹妹',
      msg: '愿你这个冬天星河璀璨，平安顺遂！',
      from: '爱你的哥哥',
    });

    // Token must be URL-safe and must NOT contain plaintext strings
    expect(/^[A-Za-z0-9_-]+$/.test(token)).toBe(true);
    expect(token).not.toContain('妹妹');
    const padLen = (4 - (token.length % 4)) % 4;
    const rawDecoded = atob(token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen));
    expect(rawDecoded).not.toContain('妹妹');
    expect(rawDecoded).not.toContain('"t":');

    const decoded = decodeGiftToken(token);
    expect(decoded).toEqual({
      to: '妹妹',
      msg: '愿你这个冬天星河璀璨，平安顺遂！',
      from: '爱你的哥哥',
    });
  });

  it('rejects malformed or tampered tokens gracefully without throwing', () => {
    expect(decodeGiftToken('')).toBeNull();
    expect(decodeGiftToken('not valid token!!')).toBeNull();
    expect(decodeGiftToken('AAAA')).toBeNull();
  });

  it('parses ?g= with highest priority, enforces length limits, and parses ?maker flag', () => {
    const token = encodeGiftToken({
      to: '小星',
      msg: '圣诞快乐',
      from: '你的老友',
      song: 'silent-night',
      zodiac: 'leo',
    });
    const cfg = parseAppUrlConfig(`?g=${token}&to=shouldIgnore&maker`);
    expect(cfg.maker).toBe(true);
    expect(cfg.gift.to).toBe('小星');
    expect(cfg.gift.msg).toBe('圣诞快乐');
    expect(cfg.gift.from).toBe('你的老友');
    expect(cfg.gift.song).toBe('silent-night');
    expect(cfg.gift.zodiac).toBe('leo');
    expect(cfg.gift.hasCustomParams).toBe(true);
  });

  it('defaults zodiac cleanly to scorpio when omitted', () => {
    const cfg = parseAppUrlConfig('');
    expect(cfg.gift.zodiac).toBe('scorpio');
  });

  it('uses the authorized query payload when a signed link also has a legacy fragment', () => {
    const original = encodeGiftToken({ to: 'Danny', msg: '正式祝福', from: '作者' });
    const other = encodeGiftToken({ to: 'Other', msg: '另一份祝福', from: '别人' });
    const { gift } = parseAppUrlConfig(`?g=${original}&sig=signature`, `#g=${other}`);
    expect(gift).toMatchObject({ to: 'Danny', msg: '正式祝福', from: '作者' });
  });

  it('carries the cabin through a studio link and defaults unknown, public and old gifts to the clearing', () => {
    const home = new URL('https://example.test/');
    const payload = { to: 'Danny', msg: '', from: '' };
    const cabin = createGiftLink(home, { ...payload, forestTheme: 'woodland-cabin' });
    expect(parseAppUrlConfig('', cabin.hash).gift.forestTheme).toBe('woodland-cabin');
    const old = createGiftLink(home, payload);
    expect(parseAppUrlConfig('', old.hash).gift.forestTheme).toBe('moonlit-clearing');
    expect(parseAppUrlConfig('?to=Danny&forestTheme=unknown').gift.forestTheme).toBe('moonlit-clearing');
    expect(parseAppUrlConfig('?scene=2d').gift.forestTheme).toBe('woodland-cabin');
    expect(parseAppUrlConfig('?scene=3d').gift.forestTheme).toBe('moonlit-clearing');
    expect(parseAppUrlConfig('').gift.forestTheme).toBe('moonlit-clearing');
  });

  it('still silently supports legacy ?to=&msg=&from= for author debugging', () => {
    const cfg = parseAppUrlConfig('?to=%E5%A6%B9%E5%A6%B9&msg=%E5%BC%80%E5%BF%83&from=%E5%93%A5%E5%93%A5');
    expect(cfg.maker).toBe(false);
    expect(cfg.gift.to).toBe('妹妹');
    expect(cfg.gift.msg).toBe('开心');
    expect(cfg.gift.from).toBe('哥哥');
  });

  it('can send separate sealed links with English and Chinese names from the same deployed page', () => {
    const home = new URL('https://example.test/christmas/?maker&to=old#old');
    const danny = createGiftLink(home, { to: ' Danny ', msg: 'Happy Christmas!', from: ' Mia ' });
    const hefei = createGiftLink(home, { to: '何菲', msg: '圣诞快乐！', from: '' });
    expect(danny.pathname).toBe('/christmas/');
    expect(danny.search).toBe('');
    expect(danny.href).not.toContain('Danny');
    expect(hefei.hash).not.toBe(danny.hash);
    expect(parseAppUrlConfig('?to=old', danny.hash).gift).toMatchObject({ to: 'Danny', msg: 'Happy Christmas!', from: 'Mia' });
    expect(parseAppUrlConfig('', hefei.hash).gift).toMatchObject({ to: '何菲', msg: '圣诞快乐！', hasCustomParams: true });
  });

  it('keeps the public page usable for malformed fragments and refuses unsafe studio targets', () => {
    expect(parseAppUrlConfig('', '#g=not!a!token').gift.hasCustomParams).toBe(false);
    expect(() => createGiftLink(new URL('javascript:alert(1)'), { to: 'Danny', msg: '', from: '' })).toThrow();
    expect(() => createGiftLink(new URL('https://example.test/'), { to: ' ', msg: '', from: '' })).toThrow();
  });

  it('round-trips letterFont and letterColor through studio links and defaults old/unknown values cleanly', () => {
    const home = new URL('https://example.test/');
    const styled = createGiftLink(home, {
      to: 'Danny',
      msg: '冬日平安',
      from: '大',
      letterFont: 'romantic',
      letterColor: 'pink',
    });
    const parsed = parseAppUrlConfig('', styled.hash);
    expect(parsed.gift.letterFont).toBe('romantic');
    expect(parsed.gift.letterColor).toBe('pink');

    // Old links without fn/cl default to handwriting + gold
    const legacy = createGiftLink(home, { to: 'Danny', msg: '你好', from: '' });
    const legacyParsed = parseAppUrlConfig('', legacy.hash);
    expect(legacyParsed.gift.letterFont).toBe('handwriting');
    expect(legacyParsed.gift.letterColor).toBe('gold');

    // Unsigned query shortcuts work, signed links ignore query overrides
    expect(parseAppUrlConfig('?font=vintage&color=ice').gift).toMatchObject({
      letterFont: 'vintage',
      letterColor: 'ice',
    });
    expect(parseAppUrlConfig('?font=bad&color=bad').gift).toMatchObject({
      letterFont: 'handwriting',
      letterColor: 'gold',
    });
  });

  it('truncates recipient, message, and sender strictly to GIFT_TEXT_LIMITS', () => {
    const longTo = '一二三四五六七八九十甲乙丙丁戊己';
    const longMsg = '愿'.repeat(90);
    const longFrom = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳';
    const cfg = parseAppUrlConfig(
      `?to=${encodeURIComponent(longTo)}&msg=${encodeURIComponent(longMsg)}&from=${encodeURIComponent(longFrom)}`
    );
    expect(Array.from(cfg.gift.to).length).toBe(14);
    expect(Array.from(cfg.gift.msg).length).toBe(72);
    expect(Array.from(cfg.gift.from).length).toBe(14);
  });
});
