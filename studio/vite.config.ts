import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { localGiftSigning } from './signing.mjs';

export default defineConfig({
  publicDir: fileURLToPath(new URL('../public', import.meta.url)),
  plugins: [localGiftSigning()],
  cacheDir: fileURLToPath(new URL('../node_modules/.vite-studio', import.meta.url)),
  server: {
    host: '127.0.0.1',
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
  },
});
