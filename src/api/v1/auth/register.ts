import { hashPassword } from '../../../../shared/policy-engine/crypto';
import type { SessionUser, UserRole } from '../../../../shared/policy-engine/types';
import { createSessionForUser } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { enforceAuthRateLimit } from '../_lib/rate-limit';
import { getStore, type EdgeStore } from '../_lib/store';
import { isProductionEnv, type Env, type PagesContext } from '../_lib/types';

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
  if (isProductionEnv(env)) {
    return errorResponse(
      403,
      'PUBLIC_REGISTRATION_DISABLED',
      'Registrasi publik dinonaktifkan pada lingkungan produksi. Akun Staf dibuat melalui undangan Owner.'
    );
  }

  // NEW-04: batasi laju registrasi via KV bila tersedia
  const rateLimited = await enforceAuthRateLimit(request, env, 'register');
  if (rateLimited) return rateLimited;

  const parsed = await readJsonBody<RegisterBody>(request);
  if (!parsed.ok) return parsed.response;

  const name = String(parsed.data.name ?? '').trim();
  const storeName = String(parsed.data.storeName ?? '').trim();
  const email = String(parsed.data.email ?? '').trim().toLowerCase();
  // P0 Hardening: abaikan role dari body; registrasi publik selalu menghasilkan peran Staf.
  const role: UserRole = 'Staf';
  const password = String(parsed.data.password ?? '');

  if (name.length < 2 || name.length > 120) {
    return errorResponse(400, 'INVALID_NAME', 'Nama lengkap pengelola minimal 2 dan maksimal 120 karakter.');
  }
  if (storeName.length < 2 || storeName.length > 160) {
    return errorResponse(400, 'INVALID_STORE_NAME', 'Nama usaha atau toko UMKM minimal 2 dan maksimal 160 karakter.');
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return errorResponse(400, 'INVALID_EMAIL', 'Format alamat email tidak valid atau terlalu panjang.');
  }
  if (password.length < 8 || password.length > 128) {
    return errorResponse(400, 'WEAK_PASSWORD', 'Kata sandi wajib minimal 8 dan maksimal 128 karakter.');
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
  let committed;
  try {
    committed = await store.createUserWithLedger({
      user: {
        email,
        name,
        storeName,
        role,
        passwordSalt: saltHex,
        passwordHash: hashHex,
      },
      ledger: {
        attribution: 'Staf',
        attrCode: 'staff',
        eventType: 'user_registered',
        action: 'USER_REGISTERED',
        detailTitle: `Pendaftaran Akun Baru (${role})`,
        verdict: 'Akun Aktif',
        verdictTone: 'tier1',
        diff: {
          removed: 'account_status: BELUM_TERDAFTAR',
          added: `account_status: ACTIVE (role: ${role}, PII termask)`,
        },
        meta: {
          pii_masked: true,
          assigned_role: role,
        },
      },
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

  const createdUser = committed.user;
  const entry = committed.entry;

  const sessionUser: SessionUser = {
    id: createdUser.id,
    email: createdUser.email,
    name: createdUser.name,
    role: createdUser.role,
    storeName: createdUser.storeName,
  };
  const { cookieHeader, expiresAtIso } = await createSessionForUser(store, sessionUser, request);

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
