import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  cacheDir: 'node_modules/.vite-receiver',
  plugins: [
    {
      name: 'separate-local-gift-studio',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
          if (/^\/(?:studio|lab|scripts|server|api|\.lab-cache|\.screenshots)(?:\/|$)/.test(pathname)) {
            res.statusCode = 404;
            res.end();
          } else {
            next();
          }
        });
      },
    },
  ],
  build: {
    target: ['es2022', 'safari16', 'chrome110'],
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/build/')) return 'three';
        },
      },
    },
    chunkSizeWarningLimit: 1100,
  },
  optimizeDeps: {
    entries: ['index.html'],
    exclude: ['three'],
    esbuildOptions: {
      target: 'esnext',
    },
  },
  server: {
    host: '127.0.0.1',
    strictPort: true,
    port: 5173,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/studio/**'] },
  },
});
