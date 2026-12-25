import { errorResponse } from './http';
import type { Env } from './types';

const memoryBuckets = new Map<string, { count: number; expiresAt: number }>();

function pruneExpiredMemoryBuckets(nowMs: number): void {
  if (memoryBuckets.size < 256) return;
  for (const [key, entry] of memoryBuckets.entries()) {
    if (entry.expiresAt <= nowMs) {
      memoryBuckets.delete(key);
    }
  }
}

export function resetInMemoryRateLimitsForTest(): void {
  memoryBuckets.clear();
}

function resolveClientIp(request: Request, env?: Env): string {
  // Hanya percaya CF-Connecting-IP bila aplikasi memang berjalan di produksi
  // Cloudflare. Di dev lokal/direct request, header itu bisa dipalsukan untuk
  // mendapat bucket rate-limit baru; semua request non-produksi berbagi bucket
  // lokal yang stabil.
  if (env?.APP_ENV === 'production') {
    const cfIp = request.headers.get('cf-connecting-ip')?.trim();
    if (cfIp) return cfIp;
  }
  return 'local';
}

export interface RateLimitOptions {
  limit?: number;
  windowSeconds?: number;
  subjectKey?: string;
}

/**
 * Pembatasan laju berbasis Cloudflare KV dengan fallback Map in-memory saat KV belum tersedia.
 * Untuk endpoint terautentikasi, gunakan subjectKey (mis. `user:<id>`).
 */
export async function enforceRateLimit(
  request: Request,
  env: Env | undefined,
  scope: string,
  opts: RateLimitOptions = {}
): Promise<Response | null> {
  const limit = opts.limit ?? 20;
  const windowSeconds = opts.windowSeconds ?? 60;
  const subject = opts.subjectKey?.trim() || resolveClientIp(request, env);
  const nowMs = Date.now();
  const bucket = Math.floor(nowMs / (windowSeconds * 1000));
  const key = `rl:${scope}:${subject}:${bucket}`;

  const kv = env?.KV;
  if (kv) {
    const raw = await kv.get(key);
    const count = raw ? parseInt(raw, 10) || 0 : 0;
    if (count >= limit) {
      return errorResponse(
        429,
        'RATE_LIMIT_EXCEEDED',
        'Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu 1 menit sebelum mencoba lagi.',
        { 'Retry-After': String(windowSeconds) }
      );
    }
    await kv.put(key, String(count + 1), { expirationTtl: windowSeconds + 10 });
    return null;
  }

  // Fallback in-memory saat KV tidak dikonfigurasi (mis. dev lokal & Vitest)
  pruneExpiredMemoryBuckets(nowMs);
  const existing = memoryBuckets.get(key);
  const currentCount = existing && existing.expiresAt > nowMs ? existing.count : 0;
  if (currentCount >= limit) {
    return errorResponse(
      429,
      'RATE_LIMIT_EXCEEDED',
      'Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu 1 menit sebelum mencoba lagi.',
      { 'Retry-After': String(windowSeconds) }
    );
  }
  memoryBuckets.set(key, {
    count: currentCount + 1,
    expiresAt: (bucket + 1) * windowSeconds * 1000 + 10_000,
  });
  return null;
}

export async function enforceAuthRateLimit(
  request: Request,
  env: Env | undefined,
  scope: 'login' | 'register' | 'oauth',
  limit = 20,
  windowSeconds = 60
): Promise<Response | null> {
  return enforceRateLimit(request, env, scope, { limit, windowSeconds });
}
