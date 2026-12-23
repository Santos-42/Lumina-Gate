import { effectiveConsentState } from '../../../core/preaction';
import { requireAuth } from '../_lib/auth';
import { jsonResponse } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

export async function handleListInbox(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const [items, { active }, system, consentData] = await Promise.all([
    store.getInboxItems(),
    store.getPolicies(),
    store.getSystemState(),
    store.getConsents(),
  ]);
  const now = new Date();
  const consents = consentData.items.map((c) => {
    const eff = effectiveConsentState(c, now);
    return { ...c, promoStatus: eff.promo, transactionalStatus: eff.transactional };
  });

  const pending = items.filter((i) => i.status === 'pending');
  return jsonResponse({
    ok: true,
    items,
    consents,
    counts: {
      pendingTotal: pending.length,
      pendingTier3: pending.filter((i) => i.effectiveTier === 3).length,
      pendingTier2: pending.filter((i) => i.effectiveTier === 2).length,
    },
    policy: {
      activeVersion: active.version,
      maxPoTier2Idr: active.maxPoTier2Idr,
      minStockTrigger: active.minStockTrigger,
      tools: active.tools,
    },
    system: {
      killSwitchActive: system.killSwitchActive,
      killSwitchReason: system.killSwitchReason,
      autoPaused: system.autoPaused,
      consecutiveBlocks: system.consecutiveBlocks,
      maxConsecutiveBlocks: system.maxConsecutiveBlocks,
      consentAlertText: system.consentAlertText,
      lastTier1Action: system.lastTier1Action,
    },
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListInbox(context.request, getStore(context.env));
}
