import path from 'node:path';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev & build: satu Vite server yang menjalankan UI React + Worker Hono + binding
// D1/KV lokal lewat @cloudflare/vite-plugin. Wrangler config tetap di root repo.
export default defineConfig({
  plugins: [
    react(),
    cloudflare({
      configPath: path.resolve(__dirname, '../wrangler.jsonc'),
      persistState: { path: path.resolve(__dirname, '../.wrangler/state') },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          motion: ['framer-motion', 'lenis'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
