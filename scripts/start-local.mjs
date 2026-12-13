// One process owns both loopback listeners. Only the built receiver is served at 5173.
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createPublicKey } from 'node:crypto';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { publicKeyFile } from '../server/giftSignatures.mjs';
import { createGiftServer } from '../server/giftServer.mjs';
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit', windowsHide: true });
if (!existsSync('node_modules/vite/bin/vite.js') || !existsSync('node_modules/@mediapipe/tasks-vision')) {
  run(process.env.npm_execpath, 'ci', '--no-audit', '--no-fund');
}
run('scripts/create-gift-keys.mjs');
run(process.env.npm_execpath, 'run', 'build');
const { createServer } = await import('vite');
const site = new URL('http://127.0.0.1:5173/');
const receiver = createGiftServer({
  directory: resolve('dist'),
  site,
  publicKey: createPublicKey(readFileSync(publicKeyFile)),
});
const maker = await createServer({
  root: resolve('studio'),
  server: { host: '127.0.0.1', port: 5175, strictPort: true },
});
try {
  receiver.listen(5173, '127.0.0.1');
  await once(receiver, 'listening');
  await maker.listen();
  console.log('制礼台已就绪  http://127.0.0.1:5175/  ·  选择本机预览即可签发并打开这份礼物。');
} catch (error) {
  receiver.close();
  await maker.close();
  if (error.code === 'EADDRINUSE') console.error('5173 已被占用。请先关闭旧的开发服务器。');
  throw error;
}
async function shutdown() {
  receiver.close();
  await maker.close();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
