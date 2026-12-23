import {
  generateRandomTokenHex,
  hashPassword,
} from '../../../../shared/policy-engine/crypto';
import type { SessionUser } from '../../../../shared/policy-engine/types';
import { createSessionForUser, isValidRole } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { enforceAuthRateLimit } from '../_lib/rate-limit';
import { getStore, type EdgeStore } from '../_lib/store';
import type { Env, PagesContext } from '../_lib/types';

export type OAuthProvider = 'google' | 'microsoft' | 'github';

interface OAuthBody {
  provider?: string;
  email?: string;
  name?: string;
  storeName?: string;
  role?: string;
}

const VALID_PROVIDERS = new Set<OAuthProvider>(['google', 'microsoft', 'github']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PROVIDER_LABELS: Record<OAuthProvider, string> = {
  google: 'Google',
  microsoft: 'Microsoft',
  github: 'GitHub',
};

export async function handleOAuthLogin(
  request: Request,
  store: EdgeStore,
  env?: Env
): Promise<Response> {
  const rateLimited = await enforceAuthRateLimit(request, env, 'oauth');
  if (rateLimited) return rateLimited;

  const parsed = await readJsonBody<OAuthBody>(request);
  if (!parsed.ok) return parsed.response;

  const provider = String(parsed.data.provider ?? '').trim().toLowerCase() as OAuthProvider;
  if (!VALID_PROVIDERS.has(provider)) {
    return errorResponse(
      400,
      'INVALID_OAUTH_PROVIDER',
      'Penyedia autentikasi tidak didukung. Pilih Google, Microsoft, atau GitHub.'
    );
  }

  const email = String(parsed.data.email ?? '').trim().toLowerCase();
  const name = String(parsed.data.name ?? '').trim();
  const storeName =
    String(parsed.data.storeName ?? '').trim() || 'Toko Sumber Pangan Jaya';
  const roleCandidate = parsed.data.role ?? 'Owner';

  if (!EMAIL_REGEX.test(email)) {
    return errorResponse(400, 'INVALID_EMAIL', 'Format alamat email penyedia tidak valid.');
  }
  if (name.length < 2) {
    return errorResponse(400, 'INVALID_NAME', 'Nama akun minimal 2 karakter.');
  }
  if (!isValidRole(roleCandidate)) {
    return errorResponse(400, 'INVALID_ROLE', 'Peran harus bernilai Owner atau Staf.');
  }

  let account = await store.findUserByEmail(email);
  let isNewAccount = false;

  if (!account) {
    const randomPassword = generateRandomTokenHex(24);
    const { saltHex, hashHex } = await hashPassword(randomPassword);
    account = await store.createUser({
      email,
      name,
      storeName,
      role: roleCandidate,
      passwordSalt: saltHex,
      passwordHash: hashHex,
    });
    isNewAccount = true;
  }

  const sessionUser: SessionUser = {
    id: account.id,
    email: account.email,
    name: account.name,
    role: account.role,
    storeName: account.storeName,
  };
  const { cookieHeader, expiresAtIso } = await createSessionForUser(store, sessionUser, request);

  const maskedId = account.id.toUpperCase();
  const providerLabel = PROVIDER_LABELS[provider];
  const entry = await store.appendLedger({
    attribution: account.role,
    attrCode: account.role === 'Owner' ? 'owner' : 'staff',
    eventType: 'oauth_login',
    action: `OAUTH_SIGNED_IN (${providerLabel} · ${maskedId})`,
    detailTitle: `Masuk OAuth ${providerLabel} (${account.role})`,
    verdict: isNewAccount ? 'Akun Baru Aktif' : 'Sesi Terverifikasi',
    verdictTone: 'tier1',
    diff: {
      removed: isNewAccount ? 'account_status: BELUM_TERDAFTAR' : 'session_status: BELUM_AKTIF',
      added: `account_id: ${maskedId} (provider: ${provider}, role: ${account.role}, PII termask)`,
    },
    meta: {
      provider,
      pii_masked: true,
      new_account: isNewAccount,
      assigned_role: account.role,
    },
  });

  return jsonResponse(
    {
      ok: true,
      user: sessionUser,
      isNewAccount,
      provider,
      expiresAtIso,
      runtimeMode: store.mode,
      ledgerRowNo: entry.rowNo,
      message: isNewAccount
        ? `Akun baru via ${providerLabel} dibuat sebagai ${account.role}.`
        : `Berhasil masuk via ${providerLabel} sebagai ${account.role}.`,
    },
    isNewAccount ? 201 : 200,
    { 'Set-Cookie': cookieHeader }
  );
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleOAuthLogin(context.request, getStore(context.env), context.env);
}
