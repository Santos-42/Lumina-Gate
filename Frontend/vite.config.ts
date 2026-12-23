import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function createMockEdgeMiddlewarePlugin(): Plugin {
  return {
    name: 'lumina-gate-mock-edge-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/v1/')) {
          next();
          return;
        }
        try {
          const mod = await server.ssrLoadModule('/functions/api/v1/_router.ts');
          const storeMod = await server.ssrLoadModule('/functions/api/v1/_lib/store.ts');
          const env = { APP_ENV: 'development', ALLOW_DEMO_LOGIN: 'true' };
          const store = storeMod.getStore(env);
          await pipeNodeRequestToWeb(req, res, (webReq) =>
            mod.dispatchApiRequest(webReq, store, env)
          );
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              error: {
                code: 'MOCK_EDGE_ERROR',
                message: err instanceof Error ? err.message : 'Gagal menjalankan mock-edge API.',
              },
            })
          );
        }
      });
    },
    async configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/v1/')) {
          next();
          return;
        }
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: false,
            error: {
              code: 'PREVIEW_NO_FUNCTIONS',
              message: 'Gunakan `npm run cf:dev` untuk preview lengkap dengan Cloudflare Pages Functions.',
            },
          })
        );
      });
    },
  };
}

async function pipeNodeRequestToWeb(
  req: IncomingMessage,
  res: ServerResponse,
  handler: (webReq: Request) => Promise<Response>
): Promise<void> {
  const host = req.headers.host || 'localhost:5173';
  const url = `http://${host}${req.url || '/'}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else if (value !== undefined) {
      headers.set(key, value);
    }
  }

  const method = req.method || 'GET';
  const hasBody = method !== 'GET' && method !== 'HEAD';
  let body: Buffer | undefined;
  if (hasBody) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    body = Buffer.concat(chunks);
  }

  const webReq = new Request(url, {
    method,
    headers,
    body: hasBody && body ? new Uint8Array(body) : undefined,
  });
  const webRes = await handler(webReq);

  res.statusCode = webRes.status;
  const setCookies =
    typeof webRes.headers.getSetCookie === 'function' ? webRes.headers.getSetCookie() : [];
  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });
  if (setCookies.length > 0) {
    res.setHeader('Set-Cookie', setCookies);
  }

  const buffer = Buffer.from(await webRes.arrayBuffer());
  res.end(buffer);
}

export default defineConfig({
  plugins: [react(), createMockEdgeMiddlewarePlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'shared'),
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
