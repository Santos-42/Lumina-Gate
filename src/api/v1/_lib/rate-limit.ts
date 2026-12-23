import { errorResponse } from './http';
import type { Env } from './types';

function resolveClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp?.trim()) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'local';
}

/**
 * NEW-04: Pembatasan laju autentikasi berbasis Cloudflare KV
 * (maks 20 permintaan per IP per menit bila binding KV tersedia).
 */
export async function enforceAuthRateLimit(
  request: Request,
  env: Env | undefined,
  scope: 'login' | 'register' | 'oauth',
  limit = 20,
  windowSeconds = 60
): Promise<Response | null> {
  const kv = env?.KV;
  if (!kv) return null;

  const ip = resolveClientIp(request);
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `rl:${scope}:${ip}:${bucket}`;

  const raw = await kv.get(key);
  const count = raw ? parseInt(raw, 10) || 0 : 0;
  if (count >= limit) {
    return errorResponse(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Terlalu banyak percobaan autentikasi. Silakan tunggu 1 menit sebelum mencoba lagi.',
      { 'Retry-After': String(windowSeconds) }
    );
  }

  await kv.put(key, String(count + 1), { expirationTtl: windowSeconds + 10 });
  return null;
}
