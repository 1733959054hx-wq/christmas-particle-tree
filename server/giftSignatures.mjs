import { sign, verify } from 'node:crypto';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const giftKeyDirectory = resolve(process.env.GIFT_KEY_DIR || join(homedir(), '.christmas-gift'));
export const privateKeyFile = join(giftKeyDirectory, 'gift-private.pem');
export const publicKeyFile = join(giftKeyDirectory, 'gift-public.pem');

const giftTokenPattern = /^[A-Za-z0-9_-]{6,1366}$/;
const signaturePattern = /^[A-Za-z0-9_-]{86}$/;

export function parseGiftSite(value) {
  if (typeof value !== 'string') throw new Error('请填写收礼页的站点地址。');
  const site = new URL(value);
  if (!['http:', 'https:'].includes(site.protocol) || site.username || site.password ||
      site.pathname !== '/' || site.search || site.hash) {
    throw new Error('请输入收礼站点的首页地址。');
  }
  return site;
}

function signedMessage(site, token) {
  return Buffer.from(`christmas-gift:v1\n${site.origin}\n${token}`, 'utf8');
}

export function signGiftToken(site, token, privateKey) {
  if (typeof token !== 'string' || !giftTokenPattern.test(token)) throw new Error('祝福内容无效。');
  return sign(null, signedMessage(site, token), privateKey).toString('base64url');
}

export function verifyGiftQuery(site, params, publicKey) {
  if (Array.from(params).length !== 2) return false;
  const token = params.get('g');
  const encoded = params.get('sig');
  if (!token || !encoded || !giftTokenPattern.test(token) || !signaturePattern.test(encoded)) return false;
  const signature = Buffer.from(encoded, 'base64url');
  return signature.toString('base64url') === encoded &&
    verify(null, signedMessage(site, token), publicKey, signature);
}
