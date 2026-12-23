import {
  computeRenewalExpiryDate,
  formatJakartaDate,
} from '../../../../shared/policy-engine/router';
import { requireAuth } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface RenewBody {
  customerId?: string;
}

export async function handleRenewConsent(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<RenewBody>(request);
  if (!parsed.ok) return parsed.response;

  const customerId = String(parsed.data.customerId ?? '').trim().toUpperCase();
  const existing = await store.getConsentById(customerId);
  if (!existing) {
    return errorResponse(404, 'CUSTOMER_NOT_FOUND', 'Profil pelanggan tidak ditemukan.');
  }

  const now = new Date();
  const expiry = computeRenewalExpiryDate(now);
  const expiryLabel = formatJakartaDate(expiry);
  const todayLabel = formatJakartaDate(now);

  const saved = await store.upsertConsent({
    id: existing.id,
    promoStatus: 'aktif',
    transactionalStatus: existing.transactionalStatus,
    sourceAndValidity: `Konfirmasi Ulang Web · s/d ${expiryLabel}`,
    expiresAtIso: expiry.toISOString(),
    updatedAtLabel: todayLabel,
  });

  const role = auth.session.user.role;
  const entry = await store.appendLedger({
    attribution: role,
    attrCode: role === 'Owner' ? 'owner' : 'staff',
    eventType: 'consent_renewed',
    action: `CONSENT_RENEWED (${saved.id})`,
    detailTitle: `Pembaruan Izin Promosi ${saved.id}`,
    verdict: 'Izin Aktif',
    verdictTone: 'tier1',
    diff: {
      removed: `promo_consent(${saved.id}): ${existing.promoStatus}`,
      added: `promo_consent(${saved.id}): aktif (s/d ${expiryLabel})`,
    },
  });

  return jsonResponse({
    ok: true,
    consent: saved,
    ledgerRowNo: entry.rowNo,
    message: `Izin promosi ${saved.id} diperbarui menjadi Aktif s/d ${expiryLabel} (Ledger #${entry.rowNo}).`,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleRenewConsent(context.request, getStore(context.env));
}
