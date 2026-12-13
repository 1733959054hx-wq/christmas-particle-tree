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

  it('parses a custom gift with highest priority', () => {
    const token = encodeGiftToken({
      to: '小星',
      msg: '圣诞快乐',
      from: '你的老友',
      song: 'silent-night',
      world: 'lake',
    });
    const cfg = parseAppUrlConfig(`?g=${token}&to=shouldIgnore&maker`);

    expect(cfg.gift.to).toBe('小星');
    expect(cfg.gift.msg).toBe('圣诞快乐');
    expect(cfg.gift.from).toBe('你的老友');
    expect(cfg.gift.song).toBe('silent-night');
    expect(cfg.gift.world).toBe('lake');
    expect(cfg.gift.hasCustomParams).toBe(true);
  });

  it('defaults to the full film without any world field', () => {
    expect(parseAppUrlConfig('').gift.world).toBe('duet');
  });

  it('uses the authorized query payload when a signed link also has a legacy fragment', () => {
    const original = encodeGiftToken({ to: 'Danny', msg: '正式祝福', from: '作者' });
    const other = encodeGiftToken({ to: 'Other', msg: '另一份祝福', from: '别人' });
    const { gift } = parseAppUrlConfig(`?g=${original}&sig=signature`, `#g=${other}`);
    expect(gift).toMatchObject({ to: 'Danny', msg: '正式祝福', from: '作者' });
  });

  it.each(['duet', 'lake', 'hearth'] as const)('seals %s without unsigned overrides', (world) => {
    const link = createGiftLink(new URL('https://example.test/'), {
      to: 'Danny',
      from: 'Mia',
      msg: '平安',
      world,
    });
    const token = new URLSearchParams(link.hash.slice(1)).get('g')!;
    const { gift } = parseAppUrlConfig(
      '?g=' + token + '&sig=test&world=lake&song=silent-night&color=ice',
      '#g=bad'
    );
    expect(gift).toMatchObject({ world, song: 'jingle-bells', letterColor: 'gold' });
  });
  it('rejects invalid modes and keeps legacy preview shortcuts', () => {
    expect(parseAppUrlConfig('?world=bad').gift.world).toBe('duet');
    expect(parseAppUrlConfig('?scene=2d').gift.world).toBe('hearth');
  });

  it('still silently supports legacy ?to=&msg=&from= for author debugging', () => {
    const cfg = parseAppUrlConfig('?to=%E5%A6%B9%E5%A6%B9&msg=%E5%BC%80%E5%BF%83&from=%E5%93%A5%E5%93%A5');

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
    expect(parseAppUrlConfig('?to=old', danny.hash).gift).toMatchObject({
      to: 'Danny',
      msg: 'Happy Christmas!',
      from: 'Mia',
    });
    expect(parseAppUrlConfig('', hefei.hash).gift).toMatchObject({
      to: '何菲',
      msg: '圣诞快乐！',
      hasCustomParams: true,
    });
  });

  it('keeps the public page usable for malformed fragments and refuses unsafe studio targets', () => {
    expect(parseAppUrlConfig('', '#g=not!a!token').gift.hasCustomParams).toBe(false);
    expect(() =>
      createGiftLink(new URL('javascript:alert(1)'), { to: 'Danny', msg: '', from: '' })
    ).toThrow();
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

// Captured from the pre-P6 encoder, including the retired zodiac field.
describe('issued snow-village gifts', () => {
  it.each([
    [
      'duet',
      'zRM-Te7p8CZSKScF6YjxEwxcpZgvEWw4hISy681zYVIpKhI9rrHnmmBrDn1J7dAYHRcepi_o7LzANDFFdaq-oKKePmFu4Pbo8c9gQzLSjXRIX241YAP5geP2aXs0f_A',
    ],
    [
      'hearth',
      'yYUUg7DXzhQEExX7u_YjeeaK884RT0b20vZkPQMtr4QfHEDjlI_VTFpddK-3oz52S_3ImP3Com42bmcLq_jskpRMZFtU1ODO32ArOfWxbEQvQxUqDvup9y8kVCShtZ3Ai2pZWQ3q1pz0J3Q-vPTJZUxSLlA',
    ],
  ])('maps to %s without changing the letter or music', (world, token) => {
    expect(parseAppUrlConfig('?g=' + token + '&sig=existing').gift).toMatchObject({
      world,
      to: 'Danny',
      msg: '冬日平安',
      from: 'Mia',
      song: 'we-wish',
      letterColor: 'ice',
      letterFont: 'romantic',
    });
  });
});
