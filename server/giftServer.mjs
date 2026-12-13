import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync } from 'node:fs';
import { realpath, stat, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { promisify } from 'node:util';

import { brotliCompress, constants } from 'node:zlib';
import { verifyGiftQuery } from './giftSignatures.mjs';

const compress = promisify(brotliCompress);
const mime = new Map([
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
  ['.woff2', 'font/woff2'],
  ['.wasm', 'application/wasm'],
  ['.task', 'application/octet-stream'],
  ['.glb', 'model/gltf-binary'],
  ['.ktx2', 'image/ktx2'],
  ['.mp3', 'audio/mpeg'],
  ['.ogg', 'audio/ogg'],
  ['.txt', 'text/plain; charset=utf-8'],
]);
const assetPathPattern = /^\/(?:assets|fonts|mediapipe|scenes)(?:\/[a-zA-Z0-9_][a-zA-Z0-9._-]*)+$/;
const cookieName = 'christmas_gift_assets';
const sessionSeconds = 8 * 60 * 60;

const currentTime = () => Math.floor(Date.now() / 1000);

export function createGiftServer({ directory, site, publicKey }) {
  if (publicKey.type !== 'public' || publicKey.asymmetricKeyType !== 'ed25519') {
    throw new Error('收礼服务器需要 Ed25519 公钥。');
  }
  const root = realpathSync(directory);
  const indexPath = realpathSync(join(root, 'index.html'));
  if (!indexPath.startsWith(root + sep)) throw new Error('收礼页面必须位于构建目录内。');
  const html = readFileSync(indexPath);
  // Cache compressed scripts, styles and WASM only inside this signed service. Authorize each request first.
  const compressed = new Map();
  function acceptsBr(req) {
    return (req.headers['accept-encoding'] || '').split(',').some((item) => {
      const [name, weight] = item.trim().split(/;\s*q=/i);
      return name === 'br' && (weight === undefined || Number(weight) > 0);
    });
  }
  const sessionKey = randomBytes(32);
  const sessionMac = (value) => createHmac('sha256', sessionKey).update(value).digest('base64url');

  const assetCookie = () => {
    const value = `${currentTime() + sessionSeconds}.${randomBytes(12).toString('base64url')}`;
    const secure = site.protocol === 'https:' ? '; Secure' : '';
    return `${cookieName}=${value}.${sessionMac(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionSeconds}${secure}`;
  };

  const canLoadAssets = (cookieHeader) => {
    const prefix = `${cookieName}=`;
    const cookie = (cookieHeader || '')
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    const match = /^(\d{1,12})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})$/.exec(
      cookie?.slice(prefix.length) ?? ''
    );
    if (!match || Number(match[1]) <= currentTime()) return false;
    return timingSafeEqual(Buffer.from(match[3]), Buffer.from(sessionMac(`${match[1]}.${match[2]}`)));
  };

  const serve = async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const reply = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const forbidden = () => reply(403, '这是一份专属圣诞祝福，请通过收到的完整链接打开。');

    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      return reply(405, '仅支持读取收礼页面。');
    }
    if (req.headers.host !== site.host || !req.url?.startsWith('/') || req.url.startsWith('//'))
      return forbidden();
    const url = new URL(req.url, site);
    if (url.origin !== site.origin) return forbidden();

    if (url.pathname === '/') {
      if (!verifyGiftQuery(site, url.searchParams, publicKey)) return forbidden();
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': html.length,
        'Set-Cookie': assetCookie(),
      });
      return res.end(req.method === 'HEAD' ? undefined : html);
    }

    if (!assetPathPattern.test(url.pathname) || !canLoadAssets(req.headers.cookie)) return forbidden();
    const type = mime.get(extname(url.pathname));
    if (!type) return reply(404, '资源不存在。');
    let file;
    let size;
    try {
      file = await realpath(join(root, url.pathname.slice(1)));
      if (!file.startsWith(root + sep)) return forbidden();
      const info = await stat(file);
      if (!info.isFile()) return reply(404, '资源不存在。');
      size = info.size;
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return reply(404, '资源不存在。');
      throw error;
    }
    if (/\.(?:js|css|wasm)$/.test(file) && size > 1024) {
      res.setHeader('Vary', 'Accept-Encoding');
      if (acceptsBr(req)) {
        if (!compressed.has(file)) {
          compressed.set(
            file,
            readFile(file)
              .then((data) =>
                compress(data, {
                  params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
                })
              )
              .catch((error) => {
                compressed.delete(file);
                throw error;
              })
          );
        }
        const body = await compressed.get(file);
        res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'br', 'Content-Length': body.length });
        return res.end(req.method === 'HEAD' ? undefined : body);
      }
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res);
  };

  return createServer((req, res) => {
    void serve(req, res).catch(() => {
      if (res.headersSent) return res.destroy();
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('收礼服务暂时无法读取页面。');
    });
  });
}
