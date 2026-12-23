import { hashPassword } from '../../../../shared/policy-engine/crypto';
import type { SessionUser } from '../../../../shared/policy-engine/types';
import { createSessionForUser, isValidRole } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { enforceAuthRateLimit } from '../_lib/rate-limit';
import { getStore, type EdgeStore } from '../_lib/store';
import type { Env, PagesContext } from '../_lib/types';

interface RegisterBody {
  name?: string;
  storeName?: string;
  email?: string;
  role?: string;
  password?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function handleRegister(
  request: Request,
  store: EdgeStore,
  env?: Env
): Promise<Response> {
  // NEW-04: batasi laju registrasi via KV bila tersedia
  const rateLimited = await enforceAuthRateLimit(request, env, 'register');
  if (rateLimited) return rateLimited;

  const parsed = await readJsonBody<RegisterBody>(request);
  if (!parsed.ok) return parsed.response;

  const name = String(parsed.data.name ?? '').trim();
  const storeName = String(parsed.data.storeName ?? '').trim();
  const email = String(parsed.data.email ?? '').trim().toLowerCase();
  const role = parsed.data.role ?? 'Owner';
  const password = String(parsed.data.password ?? '');

  if (name.length < 2) {
    return errorResponse(400, 'INVALID_NAME', 'Nama lengkap pengelola minimal 2 karakter.');
  }
  if (storeName.length < 2) {
    return errorResponse(400, 'INVALID_STORE_NAME', 'Nama usaha atau toko UMKM minimal 2 karakter.');
  }
  if (!EMAIL_REGEX.test(email)) {
    return errorResponse(400, 'INVALID_EMAIL', 'Format alamat email tidak valid.');
  }
  if (!isValidRole(role)) {
    return errorResponse(400, 'INVALID_ROLE', 'Peran awal harus bernilai Owner atau Staf.');
  }
  if (password.length < 8) {
    return errorResponse(400, 'WEAK_PASSWORD', 'Kata sandi wajib minimal 8 karakter.');
  }

  const existing = await store.findUserByEmail(email);
  if (existing) {
    return errorResponse(
      409,
      'EMAIL_ALREADY_EXISTS',
      'Alamat email ini sudah terdaftar. Silakan masuk atau gunakan email lain.'
    );
  }

  const { saltHex, hashHex } = await hashPassword(password);
  let createdUser;
  try {
    createdUser = await store.createUser({
      email,
      name,
      storeName,
      role,
      passwordSalt: saltHex,
      passwordHash: hashHex,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_ALREADY_EXISTS') {
      return errorResponse(
        409,
        'EMAIL_ALREADY_EXISTS',
        'Alamat email ini sudah terdaftar. Silakan masuk atau gunakan email lain.'
      );
    }
    throw err;
  }

  const sessionUser: SessionUser = {
    id: createdUser.id,
    email: createdUser.email,
    name: createdUser.name,
    role: createdUser.role,
    storeName: createdUser.storeName,
  };
  const { cookieHeader, expiresAtIso } = await createSessionForUser(store, sessionUser, request);

  // Catat peristiwa registrasi ke Scope Ledger tanpa PII mentah
  const maskedAccountId = createdUser.id.toUpperCase();
  const entry = await store.appendLedger({
    attribution: createdUser.role,
    attrCode: createdUser.role === 'Owner' ? 'owner' : 'staff',
    eventType: 'user_registered',
    action: `USER_REGISTERED (${maskedAccountId})`,
    detailTitle: `Pendaftaran Akun Baru (${createdUser.role})`,
    verdict: 'Akun Aktif',
    verdictTone: 'tier1',
    diff: {
      removed: 'account_status: BELUM_TERDAFTAR',
      added: `account_id: ${maskedAccountId} (role: ${createdUser.role}, PII termask)`,
    },
    meta: {
      pii_masked: true,
      assigned_role: createdUser.role,
    },
  });

  return jsonResponse(
    {
      ok: true,
      user: sessionUser,
      expiresAtIso,
      runtimeMode: store.mode,
      ledgerRowNo: entry.rowNo,
      message: `Akun ${createdUser.role} berhasil dibuat dan sesi aktif.`,
    },
    201,
    { 'Set-Cookie': cookieHeader }
  );
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleRegister(context.request, getStore(context.env), context.env);
}
