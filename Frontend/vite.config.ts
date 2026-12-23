import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev: /api/v1 diproxy ke Worker Hono lokal (`wrangler dev` di root, port 8787).
// Jalankan: npm run dev (root) untuk API + `npm run dev` di Frontend untuk UI,
// atau `npm run dev:full` di root.
const API_TARGET = process.env.VITE_API_TARGET || 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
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
