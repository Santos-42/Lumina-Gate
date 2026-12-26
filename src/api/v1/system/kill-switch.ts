import { maskFreeText } from '../../../../shared/policy-engine/privacy';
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
  const rawReason = String(parsed.data.reason ?? '').trim();
  if (activate && !rawReason) {
    return errorResponse(400, 'MISSING_REASON', 'Alasan penghentian darurat wajib diisi.');
  }
  if (rawReason.length > 500) {
    return errorResponse(400, 'REASON_TOO_LONG', 'Alasan penghentian darurat maksimal 500 karakter.');
  }

  const nextReason = activate ? maskFreeText(rawReason).masked : '';
  // Sprint 3: deaktivasi Kill Switch tidak lagi mereset auto-pause secara diam-diam.
  // Owner harus mengakui insiden secara eksplisit via acknowledge-auto-pause.
  const { system, entry } = await store.commitSystemState({
    patch: {
      killSwitchActive: activate,
      killSwitchReason: nextReason,
    },
    ledger: {
      attribution: 'Owner',
      attrCode: 'owner',
      eventType: 'kill_switch',
      action: activate ? 'KILL_SWITCH_ACTIVATED' : 'KILL_SWITCH_DEACTIVATED',
      detailTitle: activate ? 'Aktivasi Kill Switch Darurat' : 'Pemulihan Kill Switch',
      verdict: activate ? 'Sistem Dibekukan' : 'Sistem Aktif',
      verdictTone: activate ? 'tier3' : 'tier1',
      diff: {
        removed: activate ? 'system_state: ACTIVE' : 'system_state: FROZEN',
        added: activate ? `system_state: FROZEN (${nextReason})` : 'system_state: ACTIVE',
      },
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
      : system.autoPaused
        ? 'Kill Switch dinonaktifkan, tetapi Auto-Pause masih aktif. Owner wajib mengakui insiden (acknowledge-auto-pause) sebelum sistem normal kembali.'
        : 'Kill Switch dinonaktifkan. Sistem kembali beroperasi normal.',
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleKillSwitch(context.request, getStore(context.env));
}
