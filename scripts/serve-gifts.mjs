import { createPublicKey } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createGiftServer } from '../server/giftServer.mjs';
import { parseGiftSite, publicKeyFile } from '../server/giftSignatures.mjs';

const site = parseGiftSite(process.env.GIFT_PUBLIC_URL);
const publicPem = readFileSync(process.env.GIFT_PUBLIC_KEY_FILE || publicKeyFile, 'utf8');
if (!publicPem.trimStart().startsWith('-----BEGIN PUBLIC KEY-----')) {
  throw new Error('GIFT_PUBLIC_KEY_FILE 必须指向公开的验签公钥。');
}
const publicKey = createPublicKey(publicPem);
const port = Number(process.env.GIFT_PORT || 8083);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('GIFT_PORT 无效。');
const bind = process.env.GIFT_BIND || '127.0.0.1';
const server = createGiftServer({ directory: process.env.GIFT_DIST_DIR || 'dist', site, publicKey });
server.listen(port, bind, () => {
  console.log(`签名收礼服务已启动 ${bind}:${port}，对外地址 ${site.origin}`);
});
