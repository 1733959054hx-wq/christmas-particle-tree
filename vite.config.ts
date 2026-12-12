import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  cacheDir: 'node_modules/.vite-receiver',
  plugins: [{
    name: 'separate-local-gift-studio',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
        if (pathname === '/studio' || pathname.startsWith('/studio/')) {
          res.statusCode = 404;
          res.end();
        } else {
          next();
        }
      });
    },
  }],
  build: {
    target: ['es2021', 'safari15.4', 'chrome96'],
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  optimizeDeps: {
    entries: ['index.html', 'src/main.ts'],
    esbuildOptions: {
      target: 'esnext',
    },
  },
  server: {
    host: true,
    port: 5173,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/studio/**'] },
  },
});
