import { formatJakartaDate } from '../../../../shared/policy-engine/router';
import { maskFreeText } from '../../../../shared/policy-engine/privacy';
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
  const sourceLabel = maskFreeText(String(parsed.data.source ?? 'Balasan Pesan (STOP)').trim()).masked.slice(0, 80) || 'Balasan Pesan (STOP)';
  const existing = await store.getConsentById(normalized);
  if (!existing) {
    return errorResponse(
      404,
      'CUSTOMER_NOT_FOUND',
      'Profil pelanggan tidak ditemukan. Pencabutan izin hanya untuk pelanggan yang sudah tercatat; pembuatan profil opt-out awal dilakukan lewat kanal pendaftaran consent.'
    );
  }
  const prevStatus = existing.promoStatus;
  const todayLabel = formatJakartaDate();
  const role = auth.session.user.role;
  const { consent: saved, entry } = await store.commitConsent({
    consent: {
      id: normalized,
      promoStatus: 'opt-out',
      transactionalStatus: existing.transactionalStatus,
      sourceAndValidity: `${sourceLabel} · ${todayLabel}`,
      expiresAtIso: null,
      updatedAtLabel: todayLabel,
    },
    systemPatch: {
      consentAlertText: `Izin promosi ${normalized} baru saja dicabut (${sourceLabel})`,
    },
    ledger: {
      attribution: role,
      attrCode: role === 'Owner' ? 'owner' : 'staff',
      eventType: 'consent_revoked',
      action: `CONSENT_REVOKED (${normalized})`,
      detailTitle: `Pencabutan Izin Promosi ${normalized}`,
      verdict: 'Tercabut Seketika',
      verdictTone: 'tier3',
      diff: {
        removed: `promo_consent(${normalized}): ${prevStatus}`,
        added: `promo_consent(${normalized}): opt-out (${sourceLabel})`,
      },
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
