import {
  computeRenewalExpiryDate,
  formatJakartaDate,
} from '../../../../shared/policy-engine/router';
import { maskFreeText } from '../../../../shared/policy-engine/privacy';
import { requireOwner } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface RenewBody {
  customerId?: string;
  reconsentEvidence?: string;
}

export async function handleRenewConsent(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<RenewBody>(request);
  if (!parsed.ok) return parsed.response;

  const customerId = String(parsed.data.customerId ?? '').trim().toUpperCase();
  const existing = await store.getConsentById(customerId);
  if (!existing) {
    return errorResponse(404, 'CUSTOMER_NOT_FOUND', 'Profil pelanggan tidak ditemukan.');
  }

  const evidence = String(parsed.data.reconsentEvidence ?? '').trim();
  if (evidence.length > 240) {
    return errorResponse(400, 'EVIDENCE_TOO_LONG', 'Bukti re-consent maksimal 240 karakter. Simpan detail bukti di sistem terpisah.');
  }
  if (existing.promoStatus === 'opt-out' && evidence.length < 8) {
    return errorResponse(
      400,
      'RECONSENT_EVIDENCE_REQUIRED',
      'Pelanggan berstatus opt-out wajib menyertakan bukti re-consent minimal 8 karakter sebelum izin promosi dapat diaktifkan kembali.'
    );
  }

  const now = new Date();
  const expiry = computeRenewalExpiryDate(now);
  const expiryLabel = formatJakartaDate(expiry);
  const todayLabel = formatJakartaDate(now);

  const { consent: saved, entry } = await store.commitConsent({
    consent: {
      id: existing.id,
      promoStatus: 'aktif',
      transactionalStatus: existing.transactionalStatus,
      sourceAndValidity: evidence
        ? `Re-consent (${maskFreeText(evidence).masked.slice(0, 60)}) · s/d ${expiryLabel}`
        : `Konfirmasi Ulang Web · s/d ${expiryLabel}`,
      expiresAtIso: expiry.toISOString(),
      updatedAtLabel: todayLabel,
    },
    ledger: {
      attribution: auth.session.user.role,
      attrCode: auth.session.user.role === 'Owner' ? 'owner' : 'staff',
      eventType: 'consent_renewed',
      action: `CONSENT_RENEWED (${existing.id})`,
      detailTitle: `Pembaruan Izin Promosi ${existing.id}`,
      verdict: 'Izin Aktif',
      verdictTone: 'tier1',
      diff: {
        removed: `promo_consent(${existing.id}): ${existing.promoStatus}`,
        added: `promo_consent(${existing.id}): aktif (s/d ${expiryLabel})`,
      },
      meta: {
        reconsent_evidence_recorded: evidence.length >= 8,
        reconsent_evidence_pii_redacted: maskFreeText(evidence).redactedCount > 0,
      },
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
