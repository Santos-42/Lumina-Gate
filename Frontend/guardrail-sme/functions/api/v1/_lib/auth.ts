import type { SessionUser, UserRole } from '../../../../shared/policy-engine/types';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  errorResponse,
  parseCookies,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from './http';
import { generateRandomTokenHex, sha256Hex } from '../../../../shared/policy-engine/crypto';
import type { EdgeStore } from './store';
import type { Env } from './types';

export interface ActiveSession {
  tokenHash: string;
  user: SessionUser;
  expiresAtIso: string;
}

export async function createSessionForUser(
  store: EdgeStore,
  user: SessionUser,
  request: Request
): Promise<{ cookieHeader: string; expiresAtIso: string }> {
  const rawToken = generateRandomTokenHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAtIso = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
  await store.saveSession(tokenHash, user, expiresAtIso);
  return {
    cookieHeader: buildSessionCookie(rawToken, request),
    expiresAtIso,
  };
}

export async function getActiveSession(
  request: Request,
  store: EdgeStore
): Promise<ActiveSession | null> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const found = await store.getSession(tokenHash);
  if (!found) return null;
  if (new Date(found.expiresAtIso).getTime() <= Date.now()) {
    await store.deleteSession(tokenHash);
    return null;
  }
  return found;
}

export async function clearSession(
  request: Request,
  store: EdgeStore
): Promise<string> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await store.deleteSession(tokenHash);
  }
  return buildClearSessionCookie(request);
}

export async function requireAuth(
  request: Request,
  store: EdgeStore
): Promise<{ ok: true; session: ActiveSession } | { ok: false; response: Response }> {
  const session = await getActiveSession(request, store);
  if (!session) {
    return {
      ok: false,
      response: errorResponse(
        401,
        'UNAUTHENTICATED',
        'Sesi tidak ditemukan atau sudah kedaluwarsa. Silakan masuk terlebih dahulu.'
      ),
    };
  }
  return { ok: true, session };
}

export async function requireOwner(
  request: Request,
  store: EdgeStore
): Promise<{ ok: true; session: ActiveSession } | { ok: false; response: Response }> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth;
  if (auth.session.user.role !== 'Owner') {
    return {
      ok: false,
      response: errorResponse(
        403,
        'FORBIDDEN_OWNER_ONLY',
        'Akses ditolak: tindakan ini dikunci khusus untuk peran Owner.'
      ),
    };
  }
  return auth;
}

export function isValidRole(value: unknown): value is UserRole {
  return value === 'Owner' || value === 'Staf';
}

export type AuthEnv = Env;
