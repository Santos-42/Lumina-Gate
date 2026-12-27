import path from 'node:path';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const CRITICAL_FONT_PREFIXES = [
  'newsreader-latin-opsz-normal',
  'ibm-plex-sans-latin-400-normal',
];

function preloadCriticalFonts(): Plugin {
  return {
    name: 'preload-critical-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const tags = [];
        for (const fileName of Object.keys(ctx.bundle)) {
          if (
            fileName.endsWith('.woff2') &&
            CRITICAL_FONT_PREFIXES.some((prefix) => fileName.includes(prefix))
          ) {
            tags.push({
              tag: 'link',
              attrs: {
                rel: 'preload',
                href: `/${fileName}`,
                as: 'font',
                type: 'font/woff2',
                crossorigin: 'anonymous',
              },
              injectTo: 'head' as const,
            });
          }
        }
        return tags;
      },
    },
  };
}

// Dev & build: satu Vite server yang menjalankan UI React + Worker Hono + binding
// D1/KV lokal lewat @cloudflare/vite-plugin. Wrangler config tetap di root repo.
export default defineConfig({
  plugins: [
    react(),
    preloadCriticalFonts(),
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
    assetsInlineLimit: 0,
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
