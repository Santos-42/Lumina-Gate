import { formatJakartaDate } from '../../../../shared/policy-engine/router';
import { requireAuth } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface RevokeBody {
  customerId?: string;
  source?: string;
}

export async function handleRevokeConsent(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<RevokeBody>(request);
  if (!parsed.ok) return parsed.response;

  const normalized = String(parsed.data.customerId ?? '').trim().toUpperCase();
  if (!normalized || !/^#[A-Z0-9-]+$/.test(normalized)) {
    return errorResponse(400, 'INVALID_CUSTOMER_ID', 'Format ID harus diawali tanda # (contoh: #PLG-8842).');
  }
  const sourceLabel = String(parsed.data.source ?? 'Balasan Pesan (STOP)').trim() || 'Balasan Pesan (STOP)';
  const existing = await store.getConsentById(normalized);
  const prevStatus = existing?.promoStatus ?? 'tanpa-izin';
  const todayLabel = formatJakartaDate();

  const saved = await store.upsertConsent({
    id: normalized,
    promoStatus: 'opt-out',
    transactionalStatus: existing?.transactionalStatus ?? 'aktif',
    sourceAndValidity: `${sourceLabel} · ${todayLabel}`,
    expiresAtIso: null,
    updatedAtLabel: todayLabel,
  });

  await store.updateSystemState({
    consentAlertText: `Izin promosi ${saved.id} baru saja dicabut (${sourceLabel})`,
  });

  const role = auth.session.user.role;
  const entry = await store.appendLedger({
    attribution: role,
    attrCode: role === 'Owner' ? 'owner' : 'staff',
    eventType: 'consent_revoked',
    action: `CONSENT_REVOKED (${saved.id})`,
    detailTitle: `Pencabutan Izin Promosi ${saved.id}`,
    verdict: 'Tercabut Seketika',
    verdictTone: 'tier3',
    diff: {
      removed: `promo_consent(${saved.id}): ${prevStatus}`,
      added: `promo_consent(${saved.id}): opt-out (${sourceLabel})`,
    },
  });

  return jsonResponse({
    ok: true,
    consent: saved,
    ledgerRowNo: entry.rowNo,
    message: `Izin promosi ${saved.id} dicabut seketika dan tercatat di Ledger #${entry.rowNo} (CONSENT_REVOKED).`,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleRevokeConsent(context.request, getStore(context.env));
}
