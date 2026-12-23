import { shortHash } from '../../../../shared/policy-engine/router';
import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleVerifyLedger(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const verification = await store.verifyLedger();
  const message = verification.valid
    ? `Rantai SHA-256 + HMAC UTUH: seluruh ${verification.count} entri terverifikasi hingga head ${shortHash(verification.chainHead)}.`
    : `PERINGATAN INTEGRITAS: ${verification.reason ?? 'Ketidakcocokan hash terdeteksi.'}`;

  return jsonResponse(
    { ok: verification.valid, verification, message },
    verification.valid ? 200 : 409
  );
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleVerifyLedger(context.request, getStore(context.env));
}
