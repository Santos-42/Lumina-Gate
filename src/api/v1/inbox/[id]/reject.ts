import { maskFreeText } from '../../../../../shared/policy-engine/privacy';
import { requireAuth } from '../../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../../_lib/http';
import { getStore, type EdgeStore } from '../../_lib/store';
import type { PagesContext } from '../../_lib/types';

interface RejectBody {
  reason?: string;
}

export async function handleInboxReject(
  request: Request,
  store: EdgeStore,
  itemId: string
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<RejectBody>(request);
  if (!parsed.ok) return parsed.response;

  const [item, system] = await Promise.all([
    store.getInboxItemById(itemId),
    store.getSystemState(),
  ]);

  if (system.killSwitchActive || system.autoPaused) {
    return errorResponse(
      423,
      'SYSTEM_FROZEN',
      'Sistem sedang dibekukan. Selesaikan status pembekuan terlebih dahulu sebelum menolak draf.'
    );
  }
  if (!item || item.status !== 'pending') {
    return errorResponse(404, 'ITEM_NOT_PENDING', 'Item tidak tersedia untuk ditolak.');
  }
  if ((item.baseTier === 3 || item.effectiveTier === 3) && auth.session.user.role !== 'Owner') {
    return errorResponse(
      403,
      'FORBIDDEN_TIER3_OWNER_ONLY',
      'Akses ditolak: penolakan keputusan Tier 3 dikunci khusus untuk Owner.'
    );
  }

  const rawReason = String(parsed.data.reason ?? '').trim();
  if (!rawReason) {
    return errorResponse(400, 'MISSING_REASON', 'Alasan penolakan wajib diisi.');
  }
  if (rawReason.length > 500) {
    return errorResponse(400, 'REASON_TOO_LONG', 'Alasan penolakan maksimal 500 karakter.');
  }
  const reason = maskFreeText(rawReason).masked;

  const role = auth.session.user.role;
  const committed = await store.commitInboxResolution({
    id: itemId,
    status: 'rejected',
    rejectReason: reason,
    ledger: {
      attribution: role,
      attrCode: role === 'Owner' ? 'owner' : 'staff',
      eventType: 'blocked',
      action: `TOLAK: ${item.title}`,
      detailTitle: `Penolakan Draf: ${item.title}`,
      verdict: `Ditolak ${role}`,
      verdictTone: 'tier3',
      diff: {
        removed: `draft_status: PENDING (Tier ${item.effectiveTier})`,
        added: `status: REJECTED ("${reason}")`,
      },
    },
  });
  if (!committed) {
    return errorResponse(
      409,
      'ALREADY_PROCESSED',
      'Item ini sudah diproses oleh permintaan paralel lain.'
    );
  }
  const updated = committed.item;
  const entry = committed.entry;

  return jsonResponse({
    ok: true,
    item: updated,
    ledgerRowNo: entry.rowNo,
    message: `${item.title} ditolak. Alasan tercatat di Scope Ledger #${entry.rowNo}.`,
  });
}

export async function onRequestPost(context: PagesContext<{ id: string }>): Promise<Response> {
  const id = context.params.id ?? '';
  return handleInboxReject(context.request, getStore(context.env), id);
}
