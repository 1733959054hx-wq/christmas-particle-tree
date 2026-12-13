import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { giftKeyDirectory, privateKeyFile, publicKeyFile } from '../server/giftSignatures.mjs';

mkdirSync(giftKeyDirectory, { recursive: true, mode: 0o700 });

let privateKey;
try {
  privateKey = createPrivateKey(readFileSync(privateKeyFile));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  if (existsSync(publicKeyFile)) throw new Error('检测到现有公钥，请先恢复与它匹配的私钥。');
  const keys = generateKeyPairSync('ed25519');
  writeFileSync(privateKeyFile, keys.privateKey.export({ type: 'pkcs8', format: 'pem' }), {
    flag: 'wx',
    mode: 0o600,
  });
  privateKey = keys.privateKey;
}
if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('需要 Ed25519 签发私钥。');

const publicPem = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' });
try {
  writeFileSync(publicKeyFile, publicPem, { flag: 'wx', mode: 0o644 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  const existing = createPublicKey(readFileSync(publicKeyFile)).export({ type: 'spki', format: 'pem' });
  if (existing !== publicPem) throw new Error('现有公钥与私钥不匹配，请检查密钥目录。');
}

console.log(`本地签发私钥已就绪。部署时只上传公钥文件 ${publicKeyFile}`);
