import { requireOwner } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface KillSwitchBody {
  activate?: boolean;
  reason?: string;
}

export async function handleKillSwitch(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  // SEC-01: Kill Switch dikunci khusus untuk Owner di server
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<KillSwitchBody>(request);
  if (!parsed.ok) return parsed.response;

  const activate = Boolean(parsed.data.activate);
  const reason = String(parsed.data.reason ?? '').trim();
  if (activate && !reason) {
    return errorResponse(400, 'MISSING_REASON', 'Alasan penghentian darurat wajib diisi.');
  }

  const nextReason = activate ? reason : '';
  const system = await store.updateSystemState({
    killSwitchActive: activate,
    killSwitchReason: nextReason,
    ...(activate ? {} : { autoPaused: false, consecutiveBlocks: 0 }),
  });

  const entry = await store.appendLedger({
    attribution: 'Owner',
    attrCode: 'owner',
    eventType: 'kill_switch',
    action: activate ? 'KILL_SWITCH_ACTIVATED' : 'KILL_SWITCH_DEACTIVATED',
    detailTitle: activate ? 'Aktivasi Kill Switch Darurat' : 'Pemulihan Kill Switch',
    verdict: activate ? 'Sistem Dibekukan' : 'Sistem Aktif',
    verdictTone: activate ? 'tier3' : 'tier1',
    diff: {
      removed: activate ? 'system_state: ACTIVE' : 'system_state: FROZEN',
      added: activate
        ? `system_state: FROZEN (${nextReason})`
        : 'system_state: ACTIVE',
    },
  });

  return jsonResponse({
    ok: true,
    system: {
      killSwitchActive: system.killSwitchActive,
      killSwitchReason: system.killSwitchReason,
      autoPaused: system.autoPaused,
      consecutiveBlocks: system.consecutiveBlocks,
    },
    ledgerRowNo: entry.rowNo,
    message: activate
      ? 'Kill Switch diaktifkan. Seluruh eksekusi agen dibekukan dan dicatat ke Scope Ledger.'
      : 'Kill Switch dinonaktifkan. Sistem kembali beroperasi normal.',
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleKillSwitch(context.request, getStore(context.env));
}
