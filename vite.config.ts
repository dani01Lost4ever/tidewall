import { defineConfig } from 'vite';

// Static-friendly base so the build can be served from any subpath.
export default defineConfig({
  base: './',
  server: {
    // 5180 (NOT Vite's default 5173, which the user keeps free for other work);
    // /api is proxied to the in-repo backend so the client can call same-origin
    // (no CORS) in dev. `npm run dev:all` starts both this and the API server.
    port: 5180,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:8787', changeOrigin: true },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Phaser is a large single dependency (~1.3 MB); this is expected, not a regression.
    chunkSizeWarningLimit: 1500,
  },
});
