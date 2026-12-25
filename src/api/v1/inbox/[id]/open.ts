import { requireAuth } from '../../_lib/auth';
import { jsonResponse } from '../../_lib/http';
import { getStore } from '../../_lib/store';
import type { PagesContext } from '../../_lib/types';

// G-11: mencatat bahwa Owner telah membuka kartu alasan Tier 3.
// Dipanggil UI sebelum tombol Setujui Tier 3 diaktifkan.
export async function handleOpenInboxItem(
  request: Request,
  store: ReturnType<typeof getStore>,
  itemId: string
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const item = await store.getInboxItemById(itemId);
  if (!item) {
    return jsonResponse({ ok: false, error: { code: 'ITEM_NOT_FOUND', message: 'Item tidak ditemukan.' } }, 404);
  }

  if ((item.baseTier === 3 || item.effectiveTier === 3) && auth.session.user.role !== 'Owner') {
    return jsonResponse(
      {
        ok: false,
        error: {
          code: 'OWNER_ONLY',
          message: 'Akses ditolak: hanya Owner yang dapat menandai kartu alasan Tier 3 sebagai telah dibuka.',
        },
      },
      403
    );
  }

  if (auth.session.user.role !== 'Owner') {
    // Sprint 3: Staf pada item non-Tier 3 tidak menandai review; kembalikan
    // state aktual agar UI tidak menganggap kartu Tier 3 telah dibuka.
    return jsonResponse({
      ok: true,
      id: itemId,
      reviewOpenedAtIso: item.reviewOpenedAtIso ?? null,
      reviewRecorded: false,
    });
  }

  const nowIso = new Date().toISOString();
  const committed = await store.commitReviewOpened({
    id: itemId,
    atIso: nowIso,
    ledger: {
      attribution: 'Owner',
      attrCode: 'owner',
      eventType: 'pre_action_check',
      action: `REVIEW_CARD_OPENED (${itemId})`,
      detailTitle: 'Kartu Alasan Dibuka Owner',
      verdict: 'Dibuka',
      verdictTone: 'primary',
      diff: { removed: 'review_opened_at: null', added: `review_opened_at: ${nowIso}` },
      actionId: itemId,
      decision: 'REVIEW_OPENED',
    },
  });
  if (!committed) {
    return jsonResponse(
      { ok: false, error: { code: 'ITEM_NOT_FOUND', message: 'Item tidak ditemukan.' } },
      404
    );
  }

  return jsonResponse({ ok: true, id: itemId, reviewOpenedAtIso: nowIso, reviewRecorded: true });
}

export async function onRequestPost(context: PagesContext<{ id: string }>): Promise<Response> {
  return handleOpenInboxItem(context.request, getStore(context.env), context.params.id ?? '');
}
