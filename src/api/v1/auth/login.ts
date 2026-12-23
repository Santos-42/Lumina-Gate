import { verifyPassword } from '../../../../shared/policy-engine/crypto';
import type { SessionUser } from '../../../../shared/policy-engine/types';
import { createSessionForUser, isValidRole } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { enforceAuthRateLimit } from '../_lib/rate-limit';
import { getStore, type EdgeStore } from '../_lib/store';
import type { Env, PagesContext } from '../_lib/types';

interface LoginBody {
  email?: string;
  password?: string;
  demoRole?: string;
}

export async function handleLogin(
  request: Request,
  store: EdgeStore,
  env?: Env
): Promise<Response> {
  // NEW-04: batasi laju login via KV bila tersedia
  const rateLimited = await enforceAuthRateLimit(request, env, 'login');
  if (rateLimited) return rateLimited;

  const parsed = await readJsonBody<LoginBody>(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  let matchedUser = null;

  if (body.demoRole !== undefined) {
    // NEW-02: tolak demo login jika ALLOW_DEMO_LOGIN disetel ke "false"
    if (env?.ALLOW_DEMO_LOGIN === 'false') {
      return errorResponse(
        403,
        'DEMO_LOGIN_DISABLED',
        'Masuk cepat mode demo dinonaktifkan pada lingkungan ini. Gunakan email dan kata sandi terdaftar.'
      );
    }
    if (!isValidRole(body.demoRole)) {
      return errorResponse(400, 'INVALID_ROLE', 'Peran demo tidak valid.');
    }
    matchedUser = await store.findDemoUserByRole(body.demoRole);
  } else {
    const email = String(body.email ?? '').trim();
    const password = String(body.password ?? '');
    if (!email || !email.includes('@')) {
      return errorResponse(400, 'INVALID_EMAIL', 'Masukkan alamat email pengelola yang valid.');
    }
    if (!password) {
      return errorResponse(400, 'MISSING_PASSWORD', 'Kata sandi wajib diisi.');
    }
    const candidate = await store.findUserByEmail(email);
    if (!candidate) {
      return errorResponse(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi tidak cocok.');
    }
    const ok = await verifyPassword(password, candidate.passwordSalt, candidate.passwordHash);
    if (!ok) {
      return errorResponse(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi tidak cocok.');
    }
    matchedUser = candidate;
  }

  if (!matchedUser) {
    return errorResponse(404, 'USER_NOT_FOUND', 'Akun pengguna tidak ditemukan.');
  }

  const sessionUser: SessionUser = {
    id: matchedUser.id,
    email: matchedUser.email,
    name: matchedUser.name,
    role: matchedUser.role,
    storeName: matchedUser.storeName,
  };
  const { cookieHeader, expiresAtIso } = await createSessionForUser(store, sessionUser, request);

  return jsonResponse(
    {
      ok: true,
      user: sessionUser,
      expiresAtIso,
      runtimeMode: store.mode,
      message: `Berhasil masuk sebagai ${sessionUser.role}.`,
    },
    200,
    { 'Set-Cookie': cookieHeader }
  );
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const store = getStore(context.env);
  return handleLogin(context.request, store, context.env);
}
