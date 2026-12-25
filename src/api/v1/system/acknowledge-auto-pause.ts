import { requireOwner } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleAcknowledgeAutoPause(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const system = await store.getSystemState();
  const { entry } = await store.commitSystemState({
    patch: {
      autoPaused: false,
      consecutiveBlocks: 0,
    },
    ledger: {
      attribution: 'Owner',
      attrCode: 'owner',
      eventType: 'pre_action_check',
      action: 'AUTO_PAUSE_ACKNOWLEDGED',
      detailTitle: 'Pengakuan Insiden Auto-Pause',
      verdict: 'Blokir Direset (0/3)',
      verdictTone: 'tier1',
      diff: {
        removed: `consecutive_blocks: ${system.consecutiveBlocks}/${system.maxConsecutiveBlocks} (FROZEN)`,
        added: 'consecutive_blocks: 0/3 (ACKNOWLEDGED)',
      },
    },
  });

  return jsonResponse({
    ok: true,
    ledgerRowNo: entry.rowNo,
    message: 'Auto-Pause diakui oleh Owner. Penghitung blokir direset ke 0/3.',
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleAcknowledgeAutoPause(context.request, getStore(context.env));
}
