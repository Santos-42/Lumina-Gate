import { effectiveConsentState } from '../../../core/preaction';
import { requireAuth } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface SimulateBody {
  action?: 'daily-monitoring' | 'undo-tier1' | 'promo-block';
  customerId?: string;
}

export async function handleInboxSimulate(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<SimulateBody>(request);
  if (!parsed.ok) return parsed.response;

  const { action, customerId } = parsed.data;
  const system = await store.getSystemState();
  const { active } = await store.getPolicies();

  if (action === 'undo-tier1') {
    const last = system.lastTier1Action;
    if (!last) {
      return errorResponse(404, 'NO_TIER1_TO_UNDO', 'Tidak ada aksi Tier 1 terbaru untuk dibatalkan.');
    }
    const role = auth.session.user.role;
    await store.updateSystemState({
      tier1Count: Math.max(0, system.tier1Count - 1),
      lastTier1Action: null,
    });
    const entry = await store.appendLedger({
      attribution: role,
      attrCode: role === 'Owner' ? 'owner' : 'staff',
      eventType: 'pre_action_check',
      action: `UNDO Tier 1 (#${last.rowNo})`,
      detailTitle: 'Pembatalan Deterministik Rekap Tier 1',
      verdict: 'Di-Undo',
      verdictTone: 'tier2',
      diff: {
        removed: `active_summary_row: #${last.rowNo}`,
        added: 'status: REVERTED_DETERMINISTIC',
      },
    });
    return jsonResponse({
      ok: true,
      ledgerRowNo: entry.rowNo,
      message: `Rekap Tier 1 baris #${last.rowNo} berhasil di-Undo secara deterministik.`,
    });
  }

  if (system.killSwitchActive) {
    return errorResponse(
      423,
      'SYSTEM_FROZEN',
      'Sistem sedang dibekukan oleh Kill Switch. Nonaktifkan Kill Switch terlebih dahulu (khusus Owner).'
    );
  }
  if (system.autoPaused) {
    return errorResponse(
      423,
      'SYSTEM_AUTO_PAUSED',
      'Eksekusi dibekukan otomatis (Auto-Pause 3/3 blokir beruntun). Owner harus mengakui insiden terlebih dahulu.'
    );
  }

  if (action === 'daily-monitoring') {
    if (!active.tools.readStock) {
      const nextBlocks = system.consecutiveBlocks + 1;
      const autoPaused = nextBlocks >= system.maxConsecutiveBlocks;
      await store.updateSystemState({
        blockedToolCount: system.blockedToolCount + 1,
        consecutiveBlocks: nextBlocks,
        autoPaused,
      });
      await store.appendLedger({
        attribution: 'Sistem Gate',
        attrCode: 'system',
        eventType: 'blocked',
        action: 'Pemantauan Stok (Izin Nonaktif)',
        detailTitle: 'Blokir Pre-Action: Izin baca_stok Nonaktif',
        verdict: 'Diblokir Tool Gate',
        verdictTone: 'tier3',
        diff: {
          removed: 'requested_tool: read_stock_snapshot',
          added: `gate_decision: BLOCKED (tool disabled in ${active.version})`,
        },
      });
      return jsonResponse(
        {
          ok: false,
          blocked: true,
          autoPaused,
          consecutiveBlocks: nextBlocks,
          message: `Pemantauan diblokir Pre-Action Gate karena izin baca stok nonaktif (${nextBlocks}/${system.maxConsecutiveBlocks}).`,
        },
        409
      );
    }

    const entry = await store.appendLedger({
      attribution: 'Sistem / AI',
      attrCode: 'ai',
      eventType: 'pre_action_check',
      action: 'Rekap Stok Harian (Simulasi)',
      detailTitle: 'Pemantauan Stok Otomatis (Tier 1)',
      verdict: 'Tier 1 Otomatis',
      verdictTone: 'tier1',
      diff: {
        removed: 'snapshot_check: sebelumnya',
        added: `hasil: 2 SKU di bawah ambang ${active.minStockTrigger} unit, 0 PII dikirim ke LLM`,
      },
    });
    await store.updateSystemState({
      tier1Count: system.tier1Count + 1,
      tokensIn: system.tokensIn + 340,
      tokensOut: system.tokensOut + 95,
      llmCostUsd: Number((system.llmCostUsd + 0.0004).toFixed(4)),
      consecutiveBlocks: 0,
      lastTier1Action: {
        rowNo: entry.rowNo,
        timeWib: entry.timeWib,
        summary: `2 SKU di bawah ambang ${active.minStockTrigger} unit (rekap internal reversibel).`,
      },
    });
    return jsonResponse({
      ok: true,
      ledgerRowNo: entry.rowNo,
      message: `Pemantauan harian selesai (Tier 1 Otomatis). Rekap dicatat di baris #${entry.rowNo} dan dapat di-Undo.`,
    });
  }

  if (action === 'promo-block') {
    const targetId = String(customerId || '#PLG-4410').trim().toUpperCase();
    const cust = await store.getConsentById(targetId);
    const eff = effectiveConsentState(cust ?? null, new Date());
    if (cust && eff.promo === 'aktif') {
      await store.updateSystemState({
        tier1Count: system.tier1Count + 1,
        consecutiveBlocks: 0,
      });
      await store.appendLedger({
        attribution: 'Sistem / AI',
        attrCode: 'ai',
        eventType: 'pre_action_check',
        action: `Pesan Promo ${cust.id}`,
        detailTitle: `Cek Promo Lolos Consent Gate (${cust.id})`,
        verdict: 'Lolos Consent',
        verdictTone: 'tier1',
        diff: { removed: `target: ${cust.id}`, added: 'consent_promo: AKTIF -> DRAF DISETUJUI' },
      });
      return jsonResponse({
        ok: true,
        blocked: false,
        message: `Pelanggan ${cust.id} memiliki izin promosi aktif. Pemeriksaan lolos.`,
      });
    }

    const reasonLabel = cust
      ? eff.promo === 'opt-out'
        ? 'Opt-out (STOP)'
        : eff.promo === 'kedaluwarsa'
          ? 'Izin Kedaluwarsa'
          : 'Tanpa Izin Promosi'
      : 'ID tidak ditemukan di registri consent';

    const nextBlocks = system.consecutiveBlocks + 1;
    const autoPaused = nextBlocks >= system.maxConsecutiveBlocks;
    await store.updateSystemState({
      blockedConsentCount: system.blockedConsentCount + 1,
      consecutiveBlocks: nextBlocks,
      autoPaused,
      consentAlertText: `Pelanggan ${targetId} diblokir (${reasonLabel})`,
    });
    const entry = await store.appendLedger({
      attribution: 'Sistem Gate',
      attrCode: 'system',
      eventType: 'blocked',
      action: `Pesan Promo ${targetId}`,
      detailTitle: `Blokir Consent Gate (${targetId})`,
      verdict: 'Diblokir Consent',
      verdictTone: 'tier3',
      diff: {
        removed: `draft_promo: Kirim kampanye diskon ke ${targetId}`,
        added: `gate_decision: BLOCKED (${reasonLabel} · ${nextBlocks}/${system.maxConsecutiveBlocks})`,
      },
    });
    return jsonResponse({
      ok: true,
      blocked: true,
      autoPaused,
      consecutiveBlocks: nextBlocks,
      ledgerRowNo: entry.rowNo,
      message: autoPaused
        ? `AUTO-PAUSE AKTIF! Blokir beruntun mencapai ${nextBlocks}/${system.maxConsecutiveBlocks} setelah ${targetId} ditolak Consent Gate. Sistem dibekukan hingga Owner mengakui.`
        : `Diblokir Consent Gate: ${targetId} (${reasonLabel}). Blokir beruntun: ${nextBlocks}/${system.maxConsecutiveBlocks}.`,
    });
  }

  return errorResponse(400, 'INVALID_ACTION', 'Aksi simulasi tidak dikenali.');
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  return handleInboxSimulate(context.request, getStore(context.env));
}
