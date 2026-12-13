import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: { 'import.meta.env.FILM_LAB': 'true' },
  publicDir: '../public',
  cacheDir: '../node_modules/.vite-lab',
  // The loader resolves its two Basis files relative to its own module URL.
  optimizeDeps: { exclude: ['three'] },
  server: { fs: { allow: ['.', '../src', '../node_modules', '../public'] } },
  build: { target: 'es2022', outDir: '../.lab-cache/site', emptyOutDir: true, chunkSizeWarningLimit: 1700 },
});
