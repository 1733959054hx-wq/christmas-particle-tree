import { spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { resolve } from 'node:path';
import { createGiftServer } from '../server/giftServer.mjs';
import { signGiftToken } from '../server/giftSignatures.mjs';

// Disposable keypair. Exercise the same cookie/MIME path as deployed signed gifts.
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const site = new URL('http://127.0.0.1/');
const server = createGiftServer({ site, publicKey, directory: resolve('.lab-cache/site') });
server.on('request', (req, res) =>
  res.on('finish', () => {
    if (res.statusCode >= 400) console.error(res.statusCode, req.url.split('?')[0]);
  })
);
try {
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  site.port = String(server.address().port);
  let token = 'b3B0aWNhbC10ZXN0';
  if (process.argv.includes('--film')) {
    // Exercise the real, self-contained gift payload and the local-only signer.
    const { createServer } = await import('vite');
    const vite = await createServer({
      configFile: false,
      server: { middlewareMode: true, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    });
    try {
      const { encodeGiftToken } = await vite.ssrLoadModule('/src/core/giftCodec.ts');
      token = encodeGiftToken({
        to: 'Danny',
        from: '星夜圣诞树',
        song: 'silent-night',
        msg: '愿今夜的星光，照亮你回家的那条小路。推开门时，恰好炉火正暖，热可可正甜。愿你藏在心里的每个心愿，都慢慢实现。圣诞快乐呀，愿你岁岁平安，常有欢喜。',
      });
    } finally {
      await vite.close();
    }
  }
  const url = site.href + '?g=' + token + '&sig=' + signGiftToken(site, token, privateKey);
  process.exitCode = await new Promise((ok, fail) => {
    const script = process.argv.includes('--film')
      ? process.argv.includes('--preview')
        ? 'scripts/preview-premiere.py'
        : 'scripts/check-premiere.py'
      : process.argv.includes('--preview')
        ? 'scripts/preview-portal.py'
        : 'scripts/check-portal.py';
    const child = spawn(process.env.PYTHON_BIN || 'python', ['-B', script, url, ...process.argv.slice(2)], {
      stdio: 'inherit',
      windowsHide: true,
    });
    child.once('exit', (code) => ok(code ?? 1));
    child.once('error', fail);
  });
} finally {
  server.close();
}
