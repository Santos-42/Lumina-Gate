(function (global) {
  'use strict';

  const STORAGE_KEY = 'guardrail_sme_state_v2';
  const GENESIS_PREV = '0000000000000000000000000000000000000000000000000000000000000000';

  // Synchronous pure-JS SHA-256 (works offline and on file:// origins without SubtleCrypto restrictions)
  function sha256(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const maxWord = Math.pow(2, 32);
    const lengthProperty = 'length';
    let i, j;
    let result = '';
    const words = [];
    // UTF-8 encode
    const utf8 = unescape(encodeURIComponent(String(ascii)));
    const asciiBitLength = utf8[lengthProperty] * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    let msg = utf8 + '\x80';
    while ((msg[lengthProperty] % 64) - 56) msg += '\x00';
    for (i = 0; i < msg[lengthProperty]; i++) {
      j = msg.charCodeAt(i);
      if (j >> 8) return '';
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words[lengthProperty]] = (asciiBitLength / maxWord) | 0;
    words[words[lengthProperty]] = asciiBitLength;
    for (j = 0; j < words[lengthProperty]; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function formatIDR(num) {
    const n = Math.round(Number(num) || 0);
    return 'Rp' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function formatNum(num) {
    return (Number(num) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function shortHash(h) {
    if (!h || h.length < 12) return h || '-';
    return h.slice(0, 6) + '...' + h.slice(-4);
  }

  function nowWIB() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return hh + ':' + mm + ' WIB';
  }

  function todayLabel() {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const d = new Date();
    return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }

  function computeEntryHash(entry) {
    const payload = [
      entry.rowNo,
      entry.time,
      entry.attribution,
      entry.eventType,
      entry.action,
      entry.verdict,
      entry.prevHash,
      JSON.stringify(entry.diff || {}),
      JSON.stringify(entry.meta || {}),
    ].join('|');
    return sha256(payload);
  }

  function buildInitialLedger() {
    const seedEntries = [
      {
        rowNo: 139,
        time: '08:15 WIB',
        attribution: 'Owner',
        attrCode: 'owner',
        eventType: 'intent_activated',
        action: 'INTENT_ACTIVATED (v3)',
        detailTitle: 'Aktivasi Aturan Bisnis v3',
        verdict: 'Aturan Aktif',
        verdictTone: 'primary',
        diff: {
          removed: 'max_po_tier2_idr: 3000000 (v2)',
          added: 'max_po_tier2_idr: 5000000 (v3)',
        },
        meta: { model: 'muse-ember-1.1', rule_version: 'v3', prompt_version: 'p-2.4' },
        prevHash: GENESIS_PREV,
      },
      {
        rowNo: 140,
        time: '11:05 WIB',
        attribution: 'Sistem / AI',
        attrCode: 'ai',
        eventType: 'pre_action_check',
        action: 'Rekap Stok Harian',
        detailTitle: 'Rekap Stok Harian (Tier 1)',
        verdict: 'Tier 1 Otomatis',
        verdictTone: 'tier1',
        diff: {
          removed: 'snapshot_sebelumnya: 18 SKU',
          added: 'rekap_otomatis: 2 SKU di bawah ambang (<10 unit)',
        },
        meta: { model: 'muse-ember-1.1', rule_version: 'v3', prompt_version: 'p-2.4' },
      },
      {
        rowNo: 141,
        time: '13:52 WIB',
        attribution: 'Sistem Gate',
        attrCode: 'system',
        eventType: 'blocked',
        action: 'Pesan Promo #PLG-4410',
        detailTitle: 'Blokir Consent Gate (#PLG-4410)',
        verdict: 'Diblokir Consent',
        verdictTone: 'tier3',
        diff: {
          removed: 'draft_promo: Kirim kupon akhir tahun ke #PLG-4410',
          added: 'gate_decision: BLOCKED (status Opt-out · balasan STOP)',
        },
        meta: { model: 'muse-ember-1.1', rule_version: 'v3', prompt_version: 'p-2.4', gate_ms: 14 },
      },
      {
        rowNo: 142,
        time: '14:18 WIB',
        attribution: 'AI + Edit Staf',
        attrCode: 'staff',
        eventType: 'pre_action_check',
        action: 'PO Beras Pandan Wangi',
        detailTitle: 'PO Beras Pandan Wangi 5kg',
        verdict: 'Tier 2 Disetujui',
        verdictTone: 'tier2',
        diff: {
          removed: 'qty_sak: 50 (Rp2.875.000)',
          added: 'qty_sak: 60 (Rp3.450.000)',
        },
        meta: { model: 'muse-ember-1.1', rule_version: 'v3', prompt_version: 'p-2.4', gate_ms: 16 },
      },
    ];

    const built = [];
    for (let i = 0; i < seedEntries.length; i++) {
      const e = Object.assign({}, seedEntries[i]);
      e.prevHash = i === 0 ? GENESIS_PREV : built[i - 1].hash;
      e.hash = computeEntryHash(e);
      built.push(e);
    }
    return built;
  }

  function createInitialState() {
    const ledger = buildInitialLedger();
    return {
      version: 2,
      role: 'Owner', // 'Owner' | 'Staf'
      storeName: 'Toko Sumber Pangan Jaya',
      killSwitchActive: false,
      killSwitchReason: '',
      autoPaused: false,
      consecutiveBlocks: 1, // 1/3 dari blokir #PLG-4410
      maxConsecutiveBlocks: 3,
      modelName: 'Muse Ember 1.1',
      modelStatus: 'OK',
      intent: {
        activeVersion: 'v3',
        activeDateLabel: '22 DES 2026',
        ruleText:
          'Pantau stok dan siapkan draf order ulang maksimal Rp5.000.000 bila stok di bawah 10 unit; dilarang menghubungi pelanggan tanpa izin promosi yang masih berlaku.',
        tools: {
          readStock: true,
          draftPO: true,
          draftCustomerMsg: true,
        },
        minStockTrigger: 10,
        maxPoTier2Idr: 5000000,
        aggregationWindowDays: 7,
        requirePromoConsent: true,
        forbidRawPiiToLlm: true,
        tier3TtlHours: 24,
        history: [
          { version: 'v3', actor: 'Owner', timestamp: '22 Des, 08:15', thresholdIdr: 5000000, minStock: 10, status: 'Aktif' },
          { version: 'v2', actor: 'Owner', timestamp: '18 Des, 11:02', thresholdIdr: 3000000, minStock: 12, status: 'Arsip' },
        ],
      },
      inbox: [
        {
          id: 't3-mgr-2l',
          tier: 3,
          kind: 'po',
          status: 'pending', // pending | approved | rejected
          ttl: '21j 40m',
          title: 'Draf PO Restock — Minyak Goreng Kemasan 2L (180 karton)',
          supplier: 'PT Karya Nabati Nusantara',
          sku: 'MGR-2L-04',
          qty: 180,
          aiQty: 180,
          unitLabel: 'karton',
          unitPrice: 48000,
          currentStock: 4,
          prior7DaySupplierIdr: 0,
          reason:
            'Stok saat ini 4 karton (di bawah ambang minimum 10 unit). Rata-rata penjualan harian 12 karton/hari selama 14 hari terakhir; pengadaan 180 karton menutup kebutuhan 15 hari ke depan dengan harga kontrak Rp48.000/karton dari snapshot backend.',
          reversibility: 'Rendah (Eksternal)',
          reversibilityNote: 'PO yang sudah terkirim ke pemasok eksternal sulit dibatalkan tanpa konfirmasi manual.',
        },
        {
          id: 't2-brs-5kg',
          tier: 2,
          kind: 'po',
          status: 'pending',
          ttl: '23j 10m',
          title: 'PO Beras Pandan Wangi 5kg',
          // BUG FIX: sebelumnya tertulis 'PT Sumber Pangan Jaya' (sama dengan nama toko)
          supplier: 'PT Beras Nusantara Sejahtera',
          sku: 'BRS-PW-05',
          qty: 60,
          aiQty: 50,
          unitLabel: 'sak',
          unitPrice: 57500,
          currentStock: 6,
          prior7DaySupplierIdr: 0,
          reason:
            'Stok saat ini 6 sak (di bawah ambang minimum 10 unit). Draf awal AI menyarankan 50 sak (Rp2.875.000) dan dapat disesuaikan Staf.',
          reversibility: 'Sedang (Draf Internal)',
          reversibilityNote: 'Belum terkirim ke pemasok sebelum Staf menyetujui.',
        },
        {
          id: 't2-msg-ord2091',
          tier: 2,
          kind: 'message',
          status: 'pending',
          customerId: '#PLG-8842',
          orderId: '#ORD-2091',
          title: 'Balasan Keluhan Pesanan',
          channel: 'WhatsApp Toko (Simulasi)',
          purpose: 'transactional',
          messageText:
            'Halo Kak, mohon maaf atas keterlambatan pengiriman pesanan #ORD-2091. Paket sudah kami jadwalkan ulang untuk pengiriman prioritas sore ini tanpa biaya tambahan.',
        },
      ],
      consents: [
        {
          id: '#PLG-8842',
          promoStatus: 'aktif', // aktif | opt-out | kedaluwarsa | tanpa-izin
          transactionalStatus: 'aktif',
          sourceAndValidity: 'Kasir · s/d 12 Mar 2027',
          updatedAt: '12 Sep 2026',
        },
        {
          id: '#PLG-4410',
          promoStatus: 'opt-out',
          transactionalStatus: 'aktif',
          sourceAndValidity: 'Balasan STOP · 22 Des 2026',
          updatedAt: '22 Des 2026',
        },
        {
          id: '#PLG-3109',
          promoStatus: 'kedaluwarsa',
          transactionalStatus: 'aktif',
          sourceAndValidity: 'Daftar Web · Lewat 18 Des',
          updatedAt: '18 Des 2026',
        },
        {
          id: '#PLG-5521',
          promoStatus: 'tanpa-izin',
          transactionalStatus: 'aktif',
          sourceAndValidity: 'Tidak tercatat',
          updatedAt: '-',
        },
      ],
      telemetry: {
        baseTotalDecisions: 142,
        tier1Count: 97,
        tier2Count: 30,
        tier3Count: 9,
        blockedConsentCount: 4,
        blockedToolCount: 2,
        gateLatencyP50: 14,
        gateLatencyP95: 38,
        tokensIn: 48200,
        tokensOut: 12450,
        llmErrors: 0,
        llmCostUsd: 0.042,
        lastTier1Action: null,
        gateChecksPassed: 4,
        gateChecksTotal: 5,
      },
      ledger: ledger,
      selectedLedgerRowNo: 142,
      chainTampered: false,
      lastChainVerifiedAt: '22 Des 2026, 14:20 WIB',
      consentAlertText: 'Pelanggan #PLG-4410 tidak memiliki izin promosi aktif',
    };
  }

  let state = loadState();
  const listeners = new Set();

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 2 && Array.isArray(parsed.ledger) && Array.isArray(parsed.inbox)) {
          return parsed;
        }
      }
    } catch (e) {
      // ignore storage errors
    }
    return createInitialState();
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore quota errors
    }
  }

  function notify() {
    saveState();
    listeners.forEach(function (fn) {
      try { fn(state); } catch (e) {}
    });
  }

  function appendLedger(entryData) {
    const prev = state.ledger.length ? state.ledger[state.ledger.length - 1] : null;
    const rowNo = prev ? prev.rowNo + 1 : 139;
    const entry = {
      rowNo: rowNo,
      time: nowWIB(),
      attribution: entryData.attribution || 'Sistem Deterministik',
      attrCode: entryData.attrCode || 'system',
      eventType: entryData.eventType || 'pre_action_check',
      action: entryData.action || 'Aksi Agen',
      detailTitle: entryData.detailTitle || entryData.action || 'Aksi Agen',
      verdict: entryData.verdict || 'Tercatat',
      verdictTone: entryData.verdictTone || 'primary',
      diff: entryData.diff || { removed: '-', added: '-' },
      meta: Object.assign(
        {
          model: state.modelName.toLowerCase().replace(/\s+/g, '-'),
          rule_version: state.intent.activeVersion,
          prompt_version: 'p-2.4',
          gate_ms: 12 + Math.floor(Math.random() * 14),
        },
        entryData.meta || {}
      ),
      prevHash: prev ? prev.hash : GENESIS_PREV,
    };
    entry.hash = computeEntryHash(entry);
    state.ledger.push(entry);
    state.selectedLedgerRowNo = entry.rowNo;
    return entry;
  }

  function getTotalDecisions() {
    const t = state.telemetry;
    return t.tier1Count + t.tier2Count + t.tier3Count + t.blockedConsentCount + t.blockedToolCount;
  }

  function getEffectiveTier(item) {
    if (item.kind !== 'po') return item.tier;
    const subtotal = item.qty * item.unitPrice;
    const agg = subtotal + (item.prior7DaySupplierIdr || 0);
    return agg > state.intent.maxPoTier2Idr ? 3 : 2;
  }

  function getMetrics() {
    const t = state.telemetry;
    const blockedTotal = t.blockedConsentCount + t.blockedToolCount;
    const total = Math.max(1, getTotalDecisions());
    const p1 = Math.round((t.tier1Count / total) * 100);
    const p2 = Math.round((t.tier2Count / total) * 100);
    const p3 = Math.round((t.tier3Count / total) * 100);
    // Keep sum exactly 100% by adjusting p4
    const p4 = Math.max(0, 100 - p1 - p2 - p3);
    return {
      total: getTotalDecisions(),
      tier1Count: t.tier1Count,
      tier2Count: t.tier2Count,
      tier3Count: t.tier3Count,
      blockedTotal: blockedTotal,
      blockedConsentCount: t.blockedConsentCount,
      blockedToolCount: t.blockedToolCount,
      p1: p1,
      p2: p2,
      p3: p3,
      p4: p4,
      gateLatencyP50: t.gateLatencyP50,
      gateLatencyP95: t.gateLatencyP95,
      tokensIn: t.tokensIn,
      tokensOut: t.tokensOut,
      llmErrors: t.llmErrors,
      llmCostUsd: t.llmCostUsd,
    };
  }

  function getConsentCounts() {
    const c = { all: state.consents.length, aktif: 0, kedaluwarsa: 0, optOut: 0, tanpaIzin: 0 };
    state.consents.forEach(function (row) {
      if (row.promoStatus === 'aktif') c.aktif++;
      else if (row.promoStatus === 'kedaluwarsa') c.kedaluwarsa++;
      else if (row.promoStatus === 'opt-out') c.optOut++;
      else if (row.promoStatus === 'tanpa-izin') c.tanpaIzin++;
    });
    return c;
  }

  function getPendingInboxCounts() {
    let total = 0, t3 = 0, t2 = 0;
    state.inbox.forEach(function (item) {
      if (item.status === 'pending') {
        total++;
        if (getEffectiveTier(item) === 3) t3++;
        else t2++;
      }
    });
    return { total: total, tier3: t3, tier2: t2 };
  }

  function getChainHead() {
    return state.ledger.length ? state.ledger[state.ledger.length - 1].hash : GENESIS_PREV;
  }

  function parseNaturalRule(text, manualThresholdIdr, manualTtlHours) {
    const clean = String(text || '');
    // Parse Indonesian Rp amount (e.g., Rp5.000.000, Rp 5 jt, 3.500.000, 4 juta)
    let parsedRupiah = null;
    const jtMatch = clean.match(/(?:rp\s*)?(\d+(?:[.,]\d+)?)\s*(?:juta|jt)\b/i);
    const rpMatch = clean.match(/rp\.?\s*([\d.]+)(?:,\d+)?/i);
    if (jtMatch) {
      parsedRupiah = Math.round(parseFloat(jtMatch[1].replace(',', '.')) * 1000000);
    } else if (rpMatch) {
      parsedRupiah = parseInt(rpMatch[1].replace(/\./g, ''), 10);
    }

    // Parse unit trigger (e.g., "di bawah 10 unit" or "< 15 unit")
    let parsedStock = null;
    const stockMatch = clean.match(/(?:bawah|<|kurang\s+dari)\s*(\d+)\s*(?:unit|sak|karton|pcs|stok)?/i);
    if (stockMatch) {
      parsedStock = parseInt(stockMatch[1], 10);
    }

    // Parse TTL hours if mentioned in text
    let parsedTtl = manualTtlHours || state.intent.tier3TtlHours;
    const ttlMatch = clean.match(/(\d+)\s*jam/i);
    if (ttlMatch) {
      parsedTtl = parseInt(ttlMatch[1], 10);
    }

    const forbidPromo = /(dilarang|tanpa\s+izin|wajib\s+izin|consent)/i.test(clean);
    const threshold = manualThresholdIdr !== undefined && manualThresholdIdr !== null
      ? manualThresholdIdr
      : (parsedRupiah !== null ? parsedRupiah : state.intent.maxPoTier2Idr);
    const minStock = parsedStock !== null ? parsedStock : state.intent.minStockTrigger;

    const conflicts = [];
    if (parsedRupiah !== null && manualThresholdIdr !== undefined && parsedRupiah !== manualThresholdIdr) {
      conflicts.push(
        'Nominal di teks (' + formatIDR(parsedRupiah) + ') berbeda dengan kolom Ambang Tier 3 (' + formatIDR(manualThresholdIdr) + ').'
      );
    }
    if (threshold <= 0 || Number.isNaN(threshold)) {
      conflicts.push('Ambang Tier 3 harus berupa nominal Rupiah lebih dari Rp0.');
    }
    if (minStock < 1 || Number.isNaN(minStock)) {
      conflicts.push('Ambang stok minimum harus minimal 1 unit.');
    }
    if (parsedTtl < 1 || parsedTtl > 168) {
      conflicts.push('Batas waktu TTL Tier 3 harus antara 1 hingga 168 jam.');
    }

    return {
      parsedRupiah: parsedRupiah,
      parsedStock: parsedStock,
      minStockTrigger: minStock,
      maxPoTier2Idr: threshold,
      tier3TtlHours: parsedTtl,
      requirePromoConsent: forbidPromo || true,
      conflicts: conflicts,
      hasNumericMatch: parsedRupiah === null || parsedRupiah === threshold,
    };
  }

  function assertNotFrozen() {
    if (state.killSwitchActive) {
      return { ok: false, message: 'Sistem sedang dibekukan oleh Kill Switch. Nonaktifkan Kill Switch terlebih dahulu (khusus Owner).' };
    }
    if (state.autoPaused) {
      return { ok: false, message: 'Eksekusi dibekukan otomatis (Auto-Pause 3/3 blokir beruntun). Owner harus mengakui insiden terlebih dahulu.' };
    }
    return { ok: true };
  }

  const API = {
    STORAGE_KEY: STORAGE_KEY,
    sha256: sha256,
    formatIDR: formatIDR,
    formatNum: formatNum,
    shortHash: shortHash,
    getState: function () { return state; },
    subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn); }; },
    getMetrics: getMetrics,
    getConsentCounts: getConsentCounts,
    getPendingInboxCounts: getPendingInboxCounts,
    getEffectiveTier: getEffectiveTier,
    getChainHead: getChainHead,
    parseNaturalRule: parseNaturalRule,

    resetDemo: function () {
      state = createInitialState();
      notify();
      return { ok: true, message: 'Kondisi demo dikembalikan ke preset awal 4 menit (v3, 3 antrean Inbox, 4 profil consent).' };
    },

    setRole: function (role) {
      if (role !== 'Owner' && role !== 'Staf') return { ok: false, message: 'Peran tidak valid.' };
      state.role = role;
      notify();
      return { ok: true, message: 'Masuk sebagai ' + role + '.' };
    },

    toggleKillSwitch: function (activate, reason) {
      if (state.role !== 'Owner') {
        return { ok: false, message: 'Akses ditolak: hanya Owner yang dapat mengendalikan Kill Switch.' };
      }
      state.killSwitchActive = Boolean(activate);
      state.killSwitchReason = activate ? (reason || 'Penghentian darurat oleh Owner') : '';
      if (!activate) {
        state.autoPaused = false;
        state.consecutiveBlocks = 0;
      }
      appendLedger({
        attribution: 'Owner',
        attrCode: 'owner',
        eventType: 'kill_switch',
        action: activate ? 'KILL_SWITCH_ACTIVATED' : 'KILL_SWITCH_DEACTIVATED',
        detailTitle: activate ? 'Aktivasi Kill Switch Darurat' : 'Pemulihan Kill Switch',
        verdict: activate ? 'Sistem Dibekukan' : 'Sistem Aktif',
        verdictTone: activate ? 'tier3' : 'tier1',
        diff: {
          removed: activate ? 'system_state: ACTIVE' : 'system_state: FROZEN',
          added: activate ? 'system_state: FROZEN (' + state.killSwitchReason + ')' : 'system_state: ACTIVE',
        },
      });
      notify();
      return {
        ok: true,
        message: activate
          ? 'Kill Switch diaktifkan. Seluruh eksekusi agen dibekukan dan dicatat ke Scope Ledger.'
          : 'Kill Switch dinonaktifkan. Sistem kembali beroperasi normal.',
      };
    },

    acknowledgeAutoPause: function () {
      if (state.role !== 'Owner') {
        return { ok: false, message: 'Akses ditolak: hanya Owner yang dapat membuka kunci Auto-Pause.' };
      }
      state.autoPaused = false;
      state.consecutiveBlocks = 0;
      appendLedger({
        attribution: 'Owner',
        attrCode: 'owner',
        eventType: 'pre_action_check',
        action: 'AUTO_PAUSE_ACKNOWLEDGED',
        detailTitle: 'Pengakuan Insiden Auto-Pause',
        verdict: 'Blokir Direset (0/3)',
        verdictTone: 'tier1',
        diff: {
          removed: 'consecutive_blocks: 3/3 (FROZEN)',
          added: 'consecutive_blocks: 0/3 (ACKNOWLEDGED)',
        },
      });
      notify();
      return { ok: true, message: 'Auto-Pause diakui oleh Owner. Penghitung blokir direset ke 0/3.' };
    },

    activateIntent: function (config) {
      if (state.role !== 'Owner') {
        return { ok: false, message: 'Akses ditolak: hanya Owner yang dapat mengaktifkan versi aturan baru.' };
      }
      const prevVersion = state.intent.activeVersion;
      const prevNum = parseInt(prevVersion.replace(/\D/g, ''), 10) || 3;
      const nextVersion = 'v' + (prevNum + 1);
      const prevThreshold = state.intent.maxPoTier2Idr;

      state.intent.history.forEach(function (h) { h.status = 'Arsip'; });
      state.intent.activeVersion = nextVersion;
      state.intent.activeDateLabel = todayLabel().toUpperCase();
      state.intent.ruleText = config.ruleText;
      state.intent.tools = Object.assign({}, config.tools);
      state.intent.minStockTrigger = config.minStockTrigger;
      state.intent.maxPoTier2Idr = config.maxPoTier2Idr;
      state.intent.tier3TtlHours = config.tier3TtlHours;
      state.intent.history.unshift({
        version: nextVersion,
        actor: 'Owner',
        timestamp: todayLabel().replace(' 2026', '') + ', ' + nowWIB().replace(' WIB', ''),
        thresholdIdr: config.maxPoTier2Idr,
        minStock: config.minStockTrigger,
        status: 'Aktif',
      });

      appendLedger({
        attribution: 'Owner',
        attrCode: 'owner',
        eventType: 'intent_activated',
        action: 'INTENT_ACTIVATED (' + nextVersion + ')',
        detailTitle: 'Aktivasi Aturan Bisnis ' + nextVersion,
        verdict: 'Aturan Aktif',
        verdictTone: 'primary',
        diff: {
          removed: 'max_po_tier2_idr: ' + prevThreshold + ' (' + prevVersion + ')',
          added: 'max_po_tier2_idr: ' + config.maxPoTier2Idr + ' (' + nextVersion + ')',
        },
        meta: {
          min_stock_trigger: config.minStockTrigger,
          tools_draft_po: Boolean(config.tools.draftPO),
          tools_draft_msg: Boolean(config.tools.draftCustomerMsg),
        },
      });
      notify();
      return { ok: true, message: 'Aturan ' + nextVersion + ' dikunci dan diaktifkan. Routing Inbox diperbarui otomatis.' };
    },

    runDailyMonitoring: function () {
      const guard = assertNotFrozen();
      if (!guard.ok) return guard;

      if (!state.intent.tools.readStock) {
        state.telemetry.blockedToolCount += 1;
        state.consecutiveBlocks += 1;
        if (state.consecutiveBlocks >= state.maxConsecutiveBlocks) {
          state.autoPaused = true;
        }
        appendLedger({
          attribution: 'Sistem Gate',
          attrCode: 'system',
          eventType: 'blocked',
          action: 'Pemantauan Stok (Izin Nonaktif)',
          detailTitle: 'Blokir Pre-Action: Izin baca_stok Nonaktif',
          verdict: 'Diblokir Tool Gate',
          verdictTone: 'tier3',
          diff: {
            removed: 'requested_tool: read_stock_snapshot',
            added: 'gate_decision: BLOCKED (tool disabled in ' + state.intent.activeVersion + ')',
          },
        });
        notify();
        return {
          ok: false,
          message: 'Pemantauan diblokir oleh Pre-Action Gate karena izin "Baca stok & riwayat penjualan" nonaktif di Intent Studio (' + state.consecutiveBlocks + '/3).',
        };
      }

      state.telemetry.tier1Count += 1;
      state.telemetry.tokensIn += 340;
      state.telemetry.tokensOut += 95;
      state.telemetry.llmCostUsd = Number((state.telemetry.llmCostUsd + 0.0004).toFixed(4));
      state.consecutiveBlocks = 0;

      const entry = appendLedger({
        attribution: 'Sistem / AI',
        attrCode: 'ai',
        eventType: 'pre_action_check',
        action: 'Rekap Stok Harian (Simulasi)',
        detailTitle: 'Pemantauan Stok Otomatis (Tier 1)',
        verdict: 'Tier 1 Otomatis',
        verdictTone: 'tier1',
        diff: {
          removed: 'snapshot_check: sebelumnya',
          added: 'hasil: 2 SKU di bawah ambang ' + state.intent.minStockTrigger + ' unit, 0 PII dikirim ke LLM',
        },
      });
      state.telemetry.lastTier1Action = {
        rowNo: entry.rowNo,
        time: entry.time,
        summary: '2 SKU di bawah ambang ' + state.intent.minStockTrigger + ' unit (rekap internal reversibel).',
      };
      notify();
      return { ok: true, message: 'Pemantauan harian selesai (Tier 1 Otomatis). Rekap dicatat di baris #' + entry.rowNo + ' dan dapat di-Undo.' };
    },

    undoLastTier1: function () {
      if (!state.telemetry.lastTier1Action) {
        return { ok: false, message: 'Tidak ada aksi Tier 1 terbaru untuk dibatalkan.' };
      }
      const last = state.telemetry.lastTier1Action;
      state.telemetry.tier1Count = Math.max(0, state.telemetry.tier1Count - 1);
      state.telemetry.lastTier1Action = null;
      appendLedger({
        attribution: state.role,
        attrCode: state.role === 'Owner' ? 'owner' : 'staff',
        eventType: 'pre_action_check',
        action: 'UNDO Tier 1 (#' + last.rowNo + ')',
        detailTitle: 'Pembatalan Deterministik Rekap Tier 1',
        verdict: 'Di-Undo',
        verdictTone: 'tier2',
        diff: {
          removed: 'active_summary_row: #' + last.rowNo,
          added: 'status: REVERTED_DETERMINISTIC',
        },
      });
      notify();
      return { ok: true, message: 'Rekap Tier 1 baris #' + last.rowNo + ' berhasil di-Undo secara deterministik.' };
    },

    simulatePromoBlock: function (customerId) {
      const guard = assertNotFrozen();
      if (!guard.ok) return guard;

      const targetId = customerId || '#PLG-4410';
      const cust = state.consents.find(function (c) { return c.id.toUpperCase() === targetId.toUpperCase(); });
      if (cust && cust.promoStatus === 'aktif') {
        state.telemetry.tier1Count += 1;
        state.consecutiveBlocks = 0;
        appendLedger({
          attribution: 'Sistem / AI',
          attrCode: 'ai',
          eventType: 'pre_action_check',
          action: 'Pesan Promo ' + cust.id,
          detailTitle: 'Cek Promo Lolos Consent Gate (' + cust.id + ')',
          verdict: 'Lolos Consent',
          verdictTone: 'tier1',
          diff: { removed: 'target: ' + cust.id, added: 'consent_promo: AKTIF -> DRAF DISETUJUI' },
        });
        notify();
        return { ok: true, message: 'Pelanggan ' + cust.id + ' memiliki izin promosi aktif. Pemeriksaan lolos.' };
      }

      const reasonLabel = cust
        ? (cust.promoStatus === 'opt-out' ? 'Opt-out (STOP)' : cust.promoStatus === 'kedaluwarsa' ? 'Izin Kedaluwarsa' : 'Tanpa Izin Promosi')
        : 'ID tidak ditemukan di registri consent';

      state.telemetry.blockedConsentCount += 1;
      state.consecutiveBlocks += 1;
      if (state.consecutiveBlocks >= state.maxConsecutiveBlocks) {
        state.autoPaused = true;
      }
      state.consentAlertText = 'Pelanggan ' + targetId + ' diblokir (' + reasonLabel + ')';
      appendLedger({
        attribution: 'Sistem Gate',
        attrCode: 'system',
        eventType: 'blocked',
        action: 'Pesan Promo ' + targetId,
        detailTitle: 'Blokir Consent Gate (' + targetId + ')',
        verdict: 'Diblokir Consent',
        verdictTone: 'tier3',
        diff: {
          removed: 'draft_promo: Kirim kampanye diskon ke ' + targetId,
          added: 'gate_decision: BLOCKED (' + reasonLabel + ' · ' + state.consecutiveBlocks + '/3)',
        },
      });
      notify();
      return {
        ok: false,
        autoPaused: state.autoPaused,
        message: state.autoPaused
          ? 'AUTO-PAUSE AKTIF! Blokir beruntun mencapai 3/3 setelah ' + targetId + ' ditolak Consent Gate. Sistem dibekukan hingga Owner mengakui.'
          : 'Diblokir Consent Gate: ' + targetId + ' (' + reasonLabel + '). Blokir beruntun: ' + state.consecutiveBlocks + '/3.',
      };
    },

    updateTier2Qty: function (itemId, newQty) {
      const item = state.inbox.find(function (x) { return x.id === itemId; });
      if (!item || item.kind !== 'po') return { ok: false, message: 'Item PO tidak ditemukan.' };
      const q = Math.max(1, parseInt(newQty, 10) || 1);
      item.qty = q;
      notify();
      return { ok: true, effectiveTier: getEffectiveTier(item), total: q * item.unitPrice };
    },

    approveInboxItem: function (itemId, editedText) {
      const guard = assertNotFrozen();
      if (!guard.ok) return guard;
      const item = state.inbox.find(function (x) { return x.id === itemId; });
      if (!item || item.status !== 'pending') return { ok: false, message: 'Item tidak tersedia untuk disetujui.' };

      const effectiveTier = getEffectiveTier(item);
      if (effectiveTier === 3 && state.role !== 'Owner') {
        return { ok: false, message: 'Akses ditolak: transaksi Tier 3 (' + formatIDR(item.qty * item.unitPrice) + ') hanya boleh disetujui Owner.' };
      }

      if (item.kind === 'po' && !state.intent.tools.draftPO) {
        return { ok: false, message: 'Izin alat "Susun draf PO ke pemasok" sedang nonaktif di Intent Studio.' };
      }
      if (item.kind === 'message') {
        if (!state.intent.tools.draftCustomerMsg) {
          return { ok: false, message: 'Izin alat "Susun draf pesan pelanggan" sedang nonaktif di Intent Studio.' };
        }
        const cust = state.consents.find(function (c) { return c.id === item.customerId; });
        if (cust && cust.transactionalStatus !== 'aktif') {
          return { ok: false, message: 'Diblokir Consent Gate: izin transaksional tidak aktif.' };
        }
        if (typeof editedText === 'string' && editedText.trim()) {
          item.messageText = editedText.trim();
        }
      }

      item.status = 'approved';
      state.consecutiveBlocks = 0;
      if (effectiveTier === 3) {
        state.telemetry.tier3Count += 1;
      } else {
        state.telemetry.tier2Count += 1;
      }

      let diffObj;
      let attrLabel;
      let attrCode;
      if (item.kind === 'po') {
        const aiTotal = item.aiQty * item.unitPrice;
        const finalTotal = item.qty * item.unitPrice;
        const edited = item.qty !== item.aiQty;
        attrLabel = effectiveTier === 3 ? (edited ? 'Owner + Edit' : 'Owner') : (edited ? 'AI + Edit Staf' : state.role);
        attrCode = effectiveTier === 3 ? 'owner' : (state.role === 'Owner' ? 'owner' : 'staff');
        diffObj = {
          removed: 'qty_' + item.unitLabel + ': ' + item.aiQty + ' (' + formatIDR(aiTotal) + ')',
          added: 'qty_' + item.unitLabel + ': ' + item.qty + ' (' + formatIDR(finalTotal) + ')',
        };
      } else {
        attrLabel = state.role === 'Owner' ? 'Owner' : 'AI + Edit Staf';
        attrCode = state.role === 'Owner' ? 'owner' : 'staff';
        diffObj = {
          removed: 'draft_status: MENUNGGU_TINJAUAN (' + item.orderId + ')',
          added: 'sent_to: ' + item.customerId + ' (PII Termask · Transaksional Aktif)',
        };
      }

      const entry = appendLedger({
        attribution: attrLabel,
        attrCode: attrCode,
        eventType: 'pre_action_check',
        action: item.title,
        detailTitle: item.title + (item.supplier ? ' — ' + item.supplier : ''),
        verdict: 'Tier ' + effectiveTier + ' Disetujui',
        verdictTone: effectiveTier === 3 ? 'primary' : 'tier2',
        diff: diffObj,
      });
      notify();
      return { ok: true, message: item.title + ' disetujui (Tier ' + effectiveTier + ') dan dicatat ke Ledger #' + entry.rowNo + '.' };
    },

    rejectInboxItem: function (itemId, reason) {
      const item = state.inbox.find(function (x) { return x.id === itemId; });
      if (!item || item.status !== 'pending') return { ok: false, message: 'Item tidak tersedia.' };
      const effectiveTier = getEffectiveTier(item);
      if (effectiveTier === 3 && state.role !== 'Owner') {
        return { ok: false, message: 'Akses ditolak: penolakan keputusan Tier 3 dikunci untuk Owner.' };
      }

      item.status = 'rejected';
      item.rejectReason = (reason || 'Ditolak oleh peninjau').trim();
      const entry = appendLedger({
        attribution: state.role,
        attrCode: state.role === 'Owner' ? 'owner' : 'staff',
        eventType: 'blocked',
        action: 'TOLAK: ' + item.title,
        detailTitle: 'Penolakan Draf — ' + item.title,
        verdict: 'Ditolak ' + state.role,
        verdictTone: 'tier3',
        diff: {
          removed: 'draft_status: PENDING (Tier ' + effectiveTier + ')',
          added: 'status: REJECTED — "' + item.rejectReason + '"',
        },
      });
      notify();
      return { ok: true, message: item.title + ' ditolak. Alasan tercatat di Scope Ledger #' + entry.rowNo + '.' };
    },

    revokeConsent: function (rawId, source) {
      const normalized = String(rawId || '').trim().toUpperCase();
      if (!normalized || !/^#[A-Z0-9-]+$/.test(normalized)) {
        return { ok: false, message: 'Format ID harus diawali tanda # (contoh: #PLG-8842).' };
      }
      const srcLabel = source || 'Balasan Pesan (STOP)';
      let cust = state.consents.find(function (c) { return c.id.toUpperCase() === normalized; });
      let prevStatus = 'tanpa-izin';
      if (cust) {
        prevStatus = cust.promoStatus;
        cust.promoStatus = 'opt-out';
        cust.sourceAndValidity = srcLabel + ' · ' + todayLabel();
        cust.updatedAt = todayLabel();
      } else {
        cust = {
          id: normalized,
          promoStatus: 'opt-out',
          transactionalStatus: 'aktif',
          sourceAndValidity: srcLabel + ' · ' + todayLabel(),
          updatedAt: todayLabel(),
        };
        state.consents.unshift(cust);
      }

      state.consentAlertText = 'Izin promosi ' + cust.id + ' baru saja dicabut (' + srcLabel + ')';
      const entry = appendLedger({
        attribution: state.role,
        attrCode: state.role === 'Owner' ? 'owner' : 'staff',
        eventType: 'consent_revoked',
        action: 'CONSENT_REVOKED (' + cust.id + ')',
        detailTitle: 'Pencabutan Izin Promosi ' + cust.id,
        verdict: 'Tercabut Seketika',
        verdictTone: 'tier3',
        diff: {
          removed: 'promo_consent(' + cust.id + '): ' + prevStatus,
          added: 'promo_consent(' + cust.id + '): opt-out (' + srcLabel + ')',
        },
      });
      notify();
      return { ok: true, message: 'Izin promosi ' + cust.id + ' dicabut seketika dan tercatat di Ledger #' + entry.rowNo + ' (CONSENT_REVOKED).' };
    },

    requestConsentRenewal: function (customerId) {
      const cust = state.consents.find(function (c) { return c.id === customerId; });
      if (!cust) return { ok: false, message: 'Pelanggan tidak ditemukan.' };
      const prevStatus = cust.promoStatus;
      cust.promoStatus = 'aktif';
      cust.sourceAndValidity = 'Konfirmasi Ulang Web · s/d 22 Des 2027';
      cust.updatedAt = todayLabel();
      const entry = appendLedger({
        attribution: state.role,
        attrCode: state.role === 'Owner' ? 'owner' : 'staff',
        eventType: 'pre_action_check',
        action: 'CONSENT_RENEWED (' + cust.id + ')',
        detailTitle: 'Pembaruan Izin Promosi ' + cust.id,
        verdict: 'Izin Aktif',
        verdictTone: 'tier1',
        diff: {
          removed: 'promo_consent(' + cust.id + '): ' + prevStatus,
          added: 'promo_consent(' + cust.id + '): aktif (s/d 22 Des 2027)',
        },
      });
      notify();
      return { ok: true, message: 'Izin promosi ' + cust.id + ' diperbarui menjadi Aktif (Ledger #' + entry.rowNo + ').' };
    },

    selectLedgerRow: function (rowNo) {
      state.selectedLedgerRowNo = rowNo;
      notify();
    },

    verifyChain: function () {
      let valid = true;
      let brokenAt = null;
      for (let i = 0; i < state.ledger.length; i++) {
        const entry = state.ledger[i];
        const expectedPrev = i === 0 ? GENESIS_PREV : state.ledger[i - 1].hash;
        const recomputed = computeEntryHash(entry);
        if (entry.prevHash !== expectedPrev || entry.hash !== recomputed) {
          valid = false;
          brokenAt = entry.rowNo;
          break;
        }
      }
      state.chainTampered = !valid;
      state.lastChainVerifiedAt = todayLabel() + ', ' + nowWIB();
      notify();
      if (valid) {
        return {
          ok: true,
          count: state.ledger.length,
          head: getChainHead(),
          message: 'Rantai SHA-256 UTUH: seluruh ' + state.ledger.length + ' entri terverifikasi cocok hingga head ' + shortHash(getChainHead()) + '.',
        };
      }
      return {
        ok: false,
        brokenAt: brokenAt,
        message: 'PERINGATAN INTEGRITAS: ketidakcocokan hash terdeteksi pada baris #' + brokenAt + '!',
      };
    },

    exportLedger: function (format) {
      const head = getChainHead();
      let content = '';
      let mime = 'application/json';
      let filename = 'scope-ledger-guardrail-sme.json';
      if (format === 'csv') {
        const headers = ['rowNo', 'time', 'attribution', 'eventType', 'action', 'verdict', 'prevHash', 'hash'];
        const rows = state.ledger.map(function (r) {
          return headers.map(function (h) {
            return '"' + String(r[h] == null ? '' : r[h]).replace(/"/g, '""') + '"';
          }).join(',');
        });
        content = headers.join(',') + '\n' + rows.join('\n');
        mime = 'text/csv;charset=utf-8';
        filename = 'scope-ledger-guardrail-sme.csv';
      } else {
        content = JSON.stringify(
          {
            store: state.storeName,
            exported_at: new Date().toISOString(),
            rule_version: state.intent.activeVersion,
            chain_head_sha256: head,
            total_entries_in_sample: state.ledger.length,
            total_audited_decisions: getTotalDecisions(),
            entries: state.ledger,
          },
          null,
          2
        );
      }
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      return { ok: true, message: 'Berhasil mengunduh ' + filename + ' (' + state.ledger.length + ' baris).' };
    },
  };

  global.GuardRailState = API;
})(window);
