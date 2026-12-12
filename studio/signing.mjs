import { createPrivateKey } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseGiftSite, privateKeyFile, signGiftToken } from '../server/giftSignatures.mjs';

export function localGiftSigning() {
  return {
    name: 'local-gift-signing',
    configureServer(server) {
      const port = server.config.server.port ?? 5175;
      const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== '/api/sign-gift') return next();
        const respond = (status, body) => {
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(body));
        };
        if (!hosts.has(req.headers.host) || req.headers.origin !== `http://${req.headers.host}`) {
          return respond(403, { error: '请从本机制作台签发链接。' });
        }
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') {
          return respond(405, { error: '签发请求格式有误。' });
        }

        let site;
        let token;
        try {
          const parts = [];
          let length = 0;
          for await (const part of req) {
            length += part.length;
            if (length > 4096) return respond(413, { error: '签发请求过长。' });
            parts.push(part);
          }
          const request = JSON.parse(Buffer.concat(parts).toString('utf8'));
          site = parseGiftSite(request.site);
          token = request.token;
        } catch {
          return respond(400, { error: '请检查收礼站点地址和祝福内容。' });
        }
        let key;
        try {
          key = createPrivateKey(await readFile(privateKeyFile));
          if (key.asymmetricKeyType !== 'ed25519') throw new Error('Invalid key type');
        } catch (error) {
          return respond(503, { error: error.code === 'ENOENT'
            ? '请先在本机运行 npm run gift:keys 初始化签发密钥。'
            : '本机签发私钥无法读取，请检查密钥文件。' });
        }
        try {
          return respond(200, { signature: signGiftToken(site, token, key) });
        } catch {
          return respond(400, { error: '祝福内容无效。' });
        }
      });
    },
  };
}
