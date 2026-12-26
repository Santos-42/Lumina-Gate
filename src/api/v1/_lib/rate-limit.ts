import { errorResponse } from './http';
import type { Env } from './types';

const memoryBuckets = new Map<string, { count: number; expiresAt: number }>();
const loginFailureBuckets = new Map<string, { count: number; expiresAt: number }>();

const LOGIN_LOCKOUT_MAX_FAILURES = 5;
const LOGIN_LOCKOUT_WINDOW_SECONDS = 15 * 60;

function pruneExpiredMemoryBuckets(nowMs: number): void {
  if (memoryBuckets.size >= 256) {
    for (const [key, entry] of memoryBuckets.entries()) {
      if (entry.expiresAt <= nowMs) {
        memoryBuckets.delete(key);
      }
    }
  }
  if (loginFailureBuckets.size >= 256) {
    for (const [key, entry] of loginFailureBuckets.entries()) {
      if (entry.expiresAt <= nowMs) {
        loginFailureBuckets.delete(key);
      }
    }
  }
}

export function resetLoginLockoutsForTest(): void {
  loginFailureBuckets.clear();
}

export function resetInMemoryRateLimitsForTest(): void {
  memoryBuckets.clear();
  loginFailureBuckets.clear();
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

function lockoutKey(email: string): string {
  return `lockout:login:${email.trim().toLowerCase()}`;
}

export async function checkLoginLockout(
  email: string,
  env: Env | undefined
): Promise<Response | null> {
  const key = lockoutKey(email);
  const kv = env?.KV;
  let count = 0;
  if (kv) {
    const raw = await kv.get(key);
    count = raw ? parseInt(raw, 10) || 0 : 0;
  } else {
    const nowMs = Date.now();
    pruneExpiredMemoryBuckets(nowMs);
    const existing = loginFailureBuckets.get(key);
    count = existing && existing.expiresAt > nowMs ? existing.count : 0;
  }
  if (count >= LOGIN_LOCKOUT_MAX_FAILURES) {
    return errorResponse(
      429,
      'ACCOUNT_LOCKED',
      'Akun terkunci sementara karena terlalu banyak percobaan sandi gagal. Coba lagi dalam 15 menit.',
      { 'Retry-After': String(LOGIN_LOCKOUT_WINDOW_SECONDS) }
    );
  }
  return null;
}

export async function recordFailedLogin(
  email: string,
  env: Env | undefined
): Promise<number> {
  const key = lockoutKey(email);
  const kv = env?.KV;
  if (kv) {
    const raw = await kv.get(key);
    const next = (raw ? parseInt(raw, 10) || 0 : 0) + 1;
    await kv.put(key, String(next), { expirationTtl: LOGIN_LOCKOUT_WINDOW_SECONDS });
    return next;
  }
  const nowMs = Date.now();
  pruneExpiredMemoryBuckets(nowMs);
  const existing = loginFailureBuckets.get(key);
  const current = existing && existing.expiresAt > nowMs ? existing.count : 0;
  const next = current + 1;
  loginFailureBuckets.set(key, {
    count: next,
    expiresAt: nowMs + LOGIN_LOCKOUT_WINDOW_SECONDS * 1000,
  });
  return next;
}

export async function clearLoginLockout(
  email: string,
  env: Env | undefined
): Promise<void> {
  const key = lockoutKey(email);
  const kv = env?.KV;
  if (kv) {
    if (typeof kv.delete === 'function') {
      await kv.delete(key);
    } else {
      await kv.put(key, '0', { expirationTtl: 60 });
    }
    return;
  }
  loginFailureBuckets.delete(key);
}
