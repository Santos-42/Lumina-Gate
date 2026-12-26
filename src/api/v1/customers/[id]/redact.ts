import { requireOwner } from '../../_lib/auth';
import { errorResponse, jsonResponse } from '../../_lib/http';
import { getStore } from '../../_lib/store';
import type { PagesContext } from '../../_lib/types';

// G-04 / UU PDP: redaksi-poros - PII internal diganti token mati tanpa
// merusak rantai audit. Hanya Owner. Ledger tetap append-only.
export async function handleRedactCustomer(
  request: Request,
  store: ReturnType<typeof getStore>,
  customerId: string
): Promise<Response> {
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const id = String(customerId ?? '').trim().toUpperCase();
  if (!id) {
    return errorResponse(400, 'INVALID_CUSTOMER_ID', 'ID pelanggan wajib diisi.');
  }

  const existing = await store.getConsentById(id);
  if (!existing) {
    return errorResponse(404, 'CUSTOMER_NOT_FOUND', 'Profil pelanggan tidak ditemukan.');
  }

  const redactedAtIso = new Date().toISOString();
  const token = `[REDACTED-${id}]`;
  const { entry } = await store.commitConsent({
    consent: {
      ...existing,
      promoStatus: 'opt-out',
      transactionalStatus: 'nonaktif',
      sourceAndValidity: token,
      expiresAtIso: null,
      updatedAtLabel: token,
      redactedAt: redactedAtIso,
    },
    ledger: {
      attribution: 'Owner',
      attrCode: 'owner',
      eventType: 'consent_revoked',
      action: `CUSTOMER_REDACTED (${id})`,
      detailTitle: 'Redaksi-poros UU PDP',
      verdict: 'PII Direduksi',
      verdictTone: 'primary',
      diff: {
        removed: `pii(${id}): teridentifikasi`,
        added: `pii(${id}): ${token} (rantai audit utuh)`,
      },
      meta: { redacted: true, customer_ref: id },
    },
  });

  return jsonResponse({ ok: true, customerId: id, redactedAtIso, ledgerRowNo: entry.rowNo });
}

export async function onRequestPost(context: PagesContext<{ id: string }>): Promise<Response> {
  return handleRedactCustomer(context.request, getStore(context.env), context.params.id ?? '');
}
