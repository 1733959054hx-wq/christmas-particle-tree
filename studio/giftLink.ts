import { encodeGiftToken, type GiftPayload } from '../src/core/giftCodec';
import { GIFT_TEXT_LIMITS, sanitizeGiftText } from '../src/types';

export function createGiftLink(page: URL, payload: GiftPayload): URL {
  if (!['https:', 'http:'].includes(page.protocol) || page.username || page.password) {
    throw new Error('请输入有效的 HTTP 或 HTTPS 收礼页地址。');
  }

  const to = sanitizeGiftText(payload.to, GIFT_TEXT_LIMITS.to);
  if (!to) throw new Error('请填写收礼人姓名。');

  const url = new URL(page);
  url.search = '';
  url.hash = `g=${encodeGiftToken({
    to,
    msg: sanitizeGiftText(payload.msg, GIFT_TEXT_LIMITS.msg),
    from: sanitizeGiftText(payload.from, GIFT_TEXT_LIMITS.from),
    song: payload.song,
    forestTheme: payload.forestTheme,
    letterFont: payload.letterFont,
    letterColor: payload.letterColor,
  })}`;
  return url;
}

export async function createSignedGiftLink(page: URL, payload: GiftPayload): Promise<URL> {
  const url = createGiftLink(page, payload);
  if (url.pathname !== '/') throw new Error('请填写收礼站点的首页地址。');
  const token = new URLSearchParams(url.hash.slice(1)).get('g')!;
  url.hash = '';
  const response = await fetch('/api/sign-gift', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ site: url.href, token }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.signature !== 'string') {
    throw new Error(result?.error || '签发失败，请检查本机制礼台。');
  }
  url.searchParams.set('g', token);
  url.searchParams.set('sig', result.signature);
  return url;
}
