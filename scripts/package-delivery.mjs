// Receiver only, including the public key and the Node built-in HTTP server.
import { createHash, createPublicKey } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { publicKeyFile } from '../server/giftSignatures.mjs';

const key = createPublicKey(readFileSync(process.env.GIFT_PUBLIC_KEY_FILE || publicKeyFile));
if (key.asymmetricKeyType !== 'ed25519') throw new Error('需要 Ed25519 公钥');
const files = readdirSync('dist', { recursive: true, withFileTypes: true });
for (const entry of files) {
  if (
    entry.isSymbolicLink() ||
    (entry.isFile() &&
      !/^(index\.html|_headers|[a-zA-Z0-9_.-]+\.(js|wasm|css|glb|ktx2|png|woff2|task|txt|md))$/i.test(
        entry.name
      ))
  )
    throw new Error('构建目录出现未确认文件 ' + entry.name);
}
mkdirSync('.lab-cache', { recursive: true });
const stage = mkdtempSync('.lab-cache/package-');
cpSync('dist', join(stage, 'dist'), { recursive: true });
for (const file of [
  'server/giftServer.mjs',
  'server/giftSignatures.mjs',
  'scripts/serve-gifts.mjs',
  'DEPLOY.md',
]) {
  mkdirSync(dirname(join(stage, file)), { recursive: true });
  copyFileSync(file, join(stage, file));
}
writeFileSync(join(stage, 'gift-public.pem'), key.export({ type: 'spki', format: 'pem' }));
writeFileSync(
  join(stage, 'serve.mjs'),
  "process.env.GIFT_PUBLIC_KEY_FILE ||= 'gift-public.pem';\nawait import('./scripts/serve-gifts.mjs');\n"
);
const windows = process.platform === 'win32';
const output = resolve('.lab-cache', windows ? 'Christmas-receiver.zip' : 'Christmas-receiver.tar.gz');
execFileSync(
  windows ? 'tar.exe' : 'tar',
  [
    windows ? '-acf' : '-czf',
    output,
    'dist',
    'server',
    'scripts',
    'serve.mjs',
    'gift-public.pem',
    'DEPLOY.md',
  ],
  { cwd: stage, windowsHide: true }
);
const archive = readFileSync(output);
console.log(output, archive.length, 'bytes', createHash('sha256').update(archive).digest('hex'));
