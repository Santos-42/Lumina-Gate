(function (global) {
  'use strict';

  var orig = global.GuardRailState;
  if (!orig) {
    console.error('[Lumina Bridge] GuardRailState belum termuat.');
    return;
  }

  var ROLE_KEY = 'lumina_demo_role';
  var listeners = new Set();
  var editTimers = {};
  var pendingQty = {};
  var toastTimer = null;
  var dockOpen = false;
  var lastHealth = null;
  var lastLlmLogs = [];
  var snapshot = {
    products: [],
    suppliers: [],
    customers: [],
    tickets: [],
    intent: null,
    tasks: [],
    dashboard: null,
    nowWib: null,
  };

  function readSavedRole() {
    try {
      return global.localStorage.getItem(ROLE_KEY) === 'Staf' ? 'Staf' : 'Owner';
    } catch (e) {
      return 'Owner';
    }
  }

  function saveRole(role) {
    try {
      global.localStorage.setItem(ROLE_KEY, role);
    } catch (e) {}
  }

  function getBackendRole() {
    return orig.getState().role === 'Owner' ? 'owner' : 'staff';
  }

  function apiHeaders(extra) {
    var h = { 'X-Demo-Role': getBackendRole() };
    if (extra) {
      Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    }
    return h;
  }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatIDR(num) {
    var n = Math.round(Number(num) || 0);
    return 'Rp' + n.toLocaleString('id-ID');
  }

  var MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function formatShortDate(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var wib = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000);
    return wib.getDate() + ' ' + MONTHS_ID[wib.getMonth()] + ' ' + wib.getFullYear();
  }

  function formatShortDateTime(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var wib = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000);
    var hh = String(wib.getHours()).padStart(2, '0');
    var mm = String(wib.getMinutes()).padStart(2, '0');
    return wib.getDate() + ' ' + MONTHS_ID[wib.getMonth()] + ', ' + hh + ':' + mm;
  }

  function formatDateUpper(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    var wib = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000);
    return (wib.getDate() + ' ' + MONTHS_ID[wib.getMonth()] + ' ' + wib.getFullYear()).toUpperCase();
  }

  function formatTtl(expiresIso, nowIso) {
    if (!expiresIso) return '-';
    var exp = Date.parse(expiresIso);
    var now = nowIso ? Date.parse(nowIso) : Date.now();
    if (isNaN(exp) || isNaN(now)) return '-';
    var diffMs = exp - now;
    if (diffMs <= 0) return 'Kedaluwarsa';
    var totalMin = Math.floor(diffMs / 60000);
    var hrs = Math.floor(totalMin / 60);
    var mins = totalMin % 60;
    return hrs + 'j ' + mins + 'm';
  }

  function extractThreshold(rawText, fallback) {
    var clean = String(rawText || '');
    var jt = clean.match(/(?:rp\s*)?(\d+(?:[.,]\d+)?)\s*(?:juta|jt)\b/i);
    if (jt) return Math.round(parseFloat(jt[1].replace(',', '.')) * 1000000);
    var rp = clean.match(/rp\.?\s*([\d.]+)(?:,\d+)?/i);
    if (rp) return parseInt(rp[1].replace(/\./g, ''), 10) || fallback;
    return fallback;
  }

  function safeParse(str, fallback) {
    if (!str) return fallback;
    if (typeof str === 'object') return str;
    try { return JSON.parse(str); } catch (e) { return fallback; }
  }

  function emit() {
    listeners.forEach(function (fn) {
      try { fn(); } catch (err) { console.error('[Lumina Bridge] listener error:', err); }
    });
    renderDock();
  }

  function showToast(msg, tone) {
    var el = document.getElementById('lumina-bridge-toast');
    if (!el && document.body) {
      el = document.createElement('div');
      el.id = 'lumina-bridge-toast';
      el.setAttribute('role', 'status');
      el.style.cssText =
        'position:fixed;bottom:64px;right:16px;z-index:9999;max-width:420px;' +
        'padding:10px 14px;border-radius:8px;font:500 12px/1.45 Inter,system-ui,sans-serif;' +
        'box-shadow:0 10px 28px rgba(0,0,0,.35);border:1px solid #262A34;' +
        'background:#171A21;color:#F4F5F7;transition:opacity .18s ease;';
      document.body.appendChild(el);
    }
    if (!el) return;
    var border = tone === 'error' ? '#EF4444' : tone === 'warn' ? '#F59E0B' : '#10B981';
    el.style.borderLeft = '4px solid ' + border;
    el.textContent = msg;
    el.style.opacity = '1';
    el.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.style.opacity = '0';
      setTimeout(function () { el.style.display = 'none'; }, 200);
    }, 4200);
  }

  function apiFetch(url, opts) {
    var o = opts || {};
    var headers = apiHeaders(o.headers);
    if (o.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      o.body = JSON.stringify(o.json);
      delete o.json;
    }
    o.headers = headers;
    return fetch(url, o).then(function (r) {
      return r.text().then(function (txt) {
        var data = safeParse(txt, { ok: r.ok, raw: txt });
        return { status: r.status, ok: r.ok, data: data, headers: r.headers };
      });
    });
  }

  function mapCustomer(c) {
    var promoStatus = 'tanpa-izin';
    if (c.consent_status === 'active_promo') promoStatus = 'aktif';
    else if (c.consent_status === 'opted_out' || c.consent_status === 'redacted') promoStatus = 'opt-out';
    else if (c.consent_status === 'expired') promoStatus = 'kedaluwarsa';

    var validity = 'Tidak tercatat';
    if (c.redacted_at) {
      validity = '[REDACTED] · UU PDP ' + formatShortDate(c.redacted_at);
    } else if (c.opted_out_at) {
      validity = 'Opt-out · ' + formatShortDate(c.opted_out_at);
    } else if (c.consent_expires_at) {
      var prefix = c.consent_source ? c.consent_source + ' · ' : '';
      validity = prefix + (c.consent_status === 'expired' ? 'Lewat ' : 's/d ') + formatShortDate(c.consent_expires_at);
    } else if (c.consent_source) {
      validity = c.consent_source;
    }

    return {
      id: c.id,
      displayLabel: c.display_label,
      isRedacted: Boolean(c.redacted_at),
      rawStatus: c.consent_status,
      promoStatus: promoStatus,
      transactionalStatus: c.consent_txn && !c.redacted_at ? 'aktif' : 'nonaktif',
      sourceAndValidity: validity,
      updatedAt: formatShortDate(c.opted_out_at || c.redacted_at || c.consent_granted_at),
    };
  }

  function mapTask(t, productsById, suppliersById, nowIso) {
    var payload = t.payload || safeParse(t.payload_json, {});
    var risk = t.risk || safeParse(t.risk_json, {});
    var status = 'pending';
    if (t.status === 'EXECUTED' || t.status === 'APPROVED' || t.status === 'TIER1_EXECUTED') {
      status = 'approved';
    } else if (t.status === 'REJECTED' || t.status === 'BLOCKED' || t.status === 'EXPIRED_SAFE' || t.status === 'ROLLED_BACK') {
      status = 'rejected';
    }

    var base = {
      id: t.id,
      tier: t.tier,
      status: status,
      backendStatus: t.status,
      reviewOpenedAt: t.review_opened_at,
      expiresAt: t.expires_at,
      ttl: formatTtl(t.expires_at, nowIso),
      reason: t.explanation || '-',
    };

    if (t.type === 'po') {
      var prod = productsById[payload.product_id] || null;
      var sup = suppliersById[t.supplier_id || payload.supplier_id] || null;
      var qty = pendingQty[t.id] !== undefined ? pendingQty[t.id] : Number(payload.qty || 1);
      var unitPrice = Number(payload.supplier_cost_idr || (prod ? prod.supplier_cost_idr : 0));
      var amountIdr = Number(t.amount_idr || qty * unitPrice);
      var rolling = Number(risk.rolling_aggregate_idr || 0);
      var revLevel = risk.reversibility && risk.reversibility.level;
      var revLabel =
        revLevel === 'high'
          ? 'Rendah (Eksternal)'
          : revLevel === 'medium'
            ? 'Sedang (Draf Internal)'
            : 'Tinggi (Internal)';

      return Object.assign(base, {
        kind: 'po',
        title: 'Draf PO ' + (prod ? prod.name : payload.sku || t.id) + ' (' + qty + ' unit)',
        supplier: sup ? sup.name : (t.supplier_id || payload.supplier_id || '-'),
        sku: payload.sku || (prod ? prod.sku : '-'),
        qty: qty,
        serverQty: Number(payload.qty || 1),
        aiQty: Number(payload.qty || 1),
        unitLabel: 'unit',
        unitPrice: unitPrice,
        currentStock: prod ? Number(prod.stock_qty) : 0,
        prior7DaySupplierIdr: Math.max(0, rolling - amountIdr),
        reversibility: revLabel,
        reversibilityNote: (risk.reversibility && risk.reversibility.note) || 'Keputusan tersimpan di D1 & Scope Ledger.',
        rejectReason: status === 'rejected' ? t.status : undefined,
      });
    }

    var purpose = payload.purpose === 'txn' ? 'transactional' : 'promo';
    return Object.assign(base, {
      kind: 'message',
      customerId: t.customer_id || payload.customer_ref || '-',
      orderId: payload.order_id || t.id,
      title: purpose === 'transactional' ? 'Balasan Transaksional Pelanggan' : 'Draf Pesan Promosi Pelanggan',
      channel: 'WhatsApp Toko (Simulasi)',
      purpose: purpose,
      messageText: String(payload.draft_text || t.explanation || ''),
      rejectReason: status === 'rejected' ? t.status : undefined,
    });
  }

  function mapLedgerEntry(e) {
    var evUpper = String(e.event_type || '');
    var eventType = 'pre_action_check';
    if (evUpper.indexOf('CONSENT_REVOKED') >= 0) {
      eventType = 'consent_revoked';
    } else if (
      evUpper.indexOf('BLOCK') >= 0 ||
      evUpper.indexOf('DENIED') >= 0 ||
      evUpper.indexOf('REJECT') >= 0 ||
      evUpper.indexOf('MISMATCH') >= 0 ||
      evUpper.indexOf('EXPIRED') >= 0
    ) {
      eventType = 'blocked';
    }

    var tone = 'tier1';
    if (eventType === 'blocked' || eventType === 'consent_revoked') tone = 'tier3';
    else if (e.tier === 3) tone = 'primary';
    else if (e.tier === 2) tone = 'tier2';

    var attrLabel =
      e.actor_type === 'owner'
        ? 'Owner'
        : e.actor_type === 'staff'
          ? 'Staf'
          : e.actor_type === 'ai'
            ? 'AI'
            : 'Sistem Gate';

    var diffObj = safeParse(e.diff_json, null);
    var diff;
    if (diffObj && typeof diffObj === 'object' && Object.keys(diffObj).length) {
      var remParts = [];
      var addParts = [];
      Object.keys(diffObj).forEach(function (k) {
        var pair = diffObj[k];
        if (pair && typeof pair === 'object' && ('before' in pair || 'after' in pair)) {
          remParts.push(k + ': ' + JSON.stringify(pair.before));
          addParts.push(k + ': ' + JSON.stringify(pair.after));
        } else {
          addParts.push(k + ': ' + JSON.stringify(pair));
        }
      });
      diff = {
        removed: remParts.length ? remParts.join(' · ') : 'sebelum: -',
        added: addParts.join(' · '),
      };
    } else {
      diff = {
        removed: e.amount_idr ? 'amount_idr: ' + formatIDR(e.amount_idr) : 'event: ' + e.event_type,
        added: e.reason || e.decision || '-',
      };
    }

    return {
      rowNo: e.seq,
      time: formatShortDateTime(e.ts),
      attribution: attrLabel,
      attrCode: e.actor_type,
      eventType: eventType,
      rawEventType: e.event_type,
      action: e.event_type + (e.action_id ? ' (' + e.action_id + ')' : ''),
      detailTitle: e.reason || e.event_type,
      verdict: e.decision || '-',
      verdictTone: tone,
      prevHash: e.prev_hash,
      hash: e.entry_hash,
      diff: diff,
    };
  }

  function applySnapshot(results) {
    var s = orig.getState();
    var healthRes = results[0];
    var stateRes = results[1];
    var intentRes = results[2];
    var tasksRes = results[3];
    var ledgerRes = results[4];
    var dashRes = results[5];

    if (healthRes.status === 'fulfilled' && healthRes.value.ok) {
      lastHealth = healthRes.value.data;
      s.modelName = lastHealth.llm_model || 'unset';
      s.modelStatus = lastHealth.llm_key_configured ? 'OK' : 'NO KEY';
    } else {
      s.modelStatus = 'OFFLINE';
    }

    if (stateRes.status !== 'fulfilled' || !stateRes.value.ok) {
      var errMsg = stateRes.status === 'fulfilled' ? (stateRes.value.data.error || 'HTTP ' + stateRes.value.status) : 'Tidak dapat menghubungi /api/state';
      showToast('Gagal sinkronisasi backend: ' + errMsg, 'error');
      renderDock();
      return;
    }

    var stData = stateRes.value.data;
    snapshot.products = stData.products || [];
    snapshot.suppliers = stData.suppliers || [];
    snapshot.customers = stData.customers || [];
    snapshot.tickets = stData.tickets || [];
    snapshot.intent = stData.intent || null;
    snapshot.nowWib = stData.now_wib || null;

    var ss = stData.system_state || {};
    var activeIntent = (intentRes.status === 'fulfilled' && intentRes.value.ok && intentRes.value.data.active)
      ? intentRes.value.data.active
      : stData.intent;
    var historyRaw = (intentRes.status === 'fulfilled' && intentRes.value.ok && intentRes.value.data.history)
      ? intentRes.value.data.history
      : [];

    s.killSwitchActive = Boolean(ss.kill_switch_on);
    s.killSwitchReason = ss.pause_reason || '';
    s.autoPaused = Boolean(ss.auto_paused);
    s.consecutiveBlocks = Number(ss.consecutive_blocks || 0);
    s.maxConsecutiveBlocks = Number((activeIntent && activeIntent.thresholds && activeIntent.thresholds.auto_pause_after_consecutive_blocks) || 3);

    var minStock = 10;
    if (snapshot.products.length) {
      minStock = Math.min.apply(null, snapshot.products.map(function (p) { return Number(p.min_stock || 10); }));
    }

    if (activeIntent) {
      s.intent = {
        activeVersion: 'v' + activeIntent.version_no,
        activeDateLabel: formatDateUpper(activeIntent.activated_at),
        ruleText: activeIntent.raw_text || '',
        tools: {
          readStock: Boolean(activeIntent.permissions && activeIntent.permissions.read_inventory),
          draftPO: Boolean(activeIntent.permissions && activeIntent.permissions.draft_purchase_order),
          draftCustomerMsg: Boolean(activeIntent.permissions && activeIntent.permissions.draft_customer_message),
        },
        minStockTrigger: minStock,
        maxPoTier2Idr: Number((activeIntent.thresholds && activeIntent.thresholds.po_tier2_max_idr) || 5000000),
        aggregationWindowDays: Number((activeIntent.thresholds && activeIntent.thresholds.rolling_window_days) || 7),
        requirePromoConsent: Boolean(activeIntent.thresholds && activeIntent.thresholds.promo_requires_consent),
        forbidRawPiiToLlm: true,
        tier3TtlHours: Number((activeIntent.thresholds && activeIntent.thresholds.tier3_ttl_hours) || 24),
        history: historyRaw.map(function (h) {
          var isAct = h.status === 'active';
          return {
            version: 'v' + h.version_no,
            actor: h.activated_by === 'usr_owner' || h.created_by === 'usr_owner' ? 'Owner' : 'Staf',
            timestamp: formatShortDateTime(h.activated_at || h.created_at),
            thresholdIdr: isAct ? Number(activeIntent.thresholds.po_tier2_max_idr) : extractThreshold(h.raw_text, 0),
            minStock: minStock,
            status: isAct ? 'Aktif' : h.status === 'archived' ? 'Arsip' : 'Draf',
          };
        }),
      };
    }

    var productsById = {};
    snapshot.products.forEach(function (p) { productsById[p.id] = p; });
    var suppliersById = {};
    snapshot.suppliers.forEach(function (sup) { suppliersById[sup.id] = sup; });

    var tasksRaw = (tasksRes.status === 'fulfilled' && tasksRes.value.ok && tasksRes.value.data.tasks) ? tasksRes.value.data.tasks : [];
    snapshot.tasks = tasksRaw;
    s.inbox = tasksRaw
      .filter(function (t) { return t.type === 'po' || t.type === 'message'; })
      .map(function (t) { return mapTask(t, productsById, suppliersById, snapshot.nowWib); });

    s.consents = snapshot.customers.map(mapCustomer);

    var ledgerRaw = (ledgerRes.status === 'fulfilled' && ledgerRes.value.ok && ledgerRes.value.data.entries) ? ledgerRes.value.data.entries : [];
    // Backend mengembalikan seq DESC; state.js & getChainHead() mengharapkan ASC
    s.ledger = ledgerRaw.slice().reverse().map(mapLedgerEntry);
    var hasSelected = s.ledger.some(function (row) { return row.rowNo === s.selectedLedgerRowNo; });
    if (!hasSelected && s.ledger.length) {
      s.selectedLedgerRowNo = s.ledger[s.ledger.length - 1].rowNo;
    }

    var latestRecap = tasksRaw.find(function (t) { return t.type === 'recap' && t.tier === 1 && t.status === 'TIER1_EXECUTED'; }) || null;
    var recapLedger = latestRecap ? s.ledger.find(function (e) { return e.action.indexOf(latestRecap.id) >= 0; }) : null;

    if (dashRes.status === 'fulfilled' && dashRes.value.ok) {
      var d = dashRes.value.data;
      snapshot.dashboard = d;
      var dist = d.distribution || {};
      var lat = d.pre_action_latency_ms || {};
      var llm = d.llm_telemetry || {};
      s.telemetry = {
        baseTotalDecisions: Number(d.total_actions || 0),
        tier1Count: Number(dist.tier1 || 0),
        tier2Count: Number(dist.tier2 || 0),
        tier3Count: Number(dist.tier3 || 0),
        blockedConsentCount: Number(dist.blocked || 0),
        blockedToolCount: 0,
        gateLatencyP50: lat.p50 == null ? 0 : Number(lat.p50),
        gateLatencyP95: lat.p95 == null ? 0 : Number(lat.p95),
        tokensIn: Number(llm.tokens_in || 0),
        tokensOut: Number(llm.tokens_out || 0),
        llmErrors: Number(llm.failed_calls || 0),
        llmCostUsd: 0,
        lastTier1Action: latestRecap ? { id: latestRecap.id, rowNo: recapLedger ? recapLedger.rowNo : '-' } : null,
        gateChecksPassed: Math.max(0, Number(d.total_actions || 0) - Number(dist.blocked || 0)),
        gateChecksTotal: Number(d.total_actions || 0),
      };
    }

    var nonConsent = s.consents.find(function (c) { return c.promoStatus !== 'aktif'; });
    var latestRevoke = s.ledger.slice().reverse().find(function (e) { return e.eventType === 'consent_revoked' || e.eventType === 'blocked'; });
    if (latestRevoke) {
      s.consentAlertText = latestRevoke.detailTitle;
    } else if (nonConsent) {
      s.consentAlertText = 'Pelanggan ' + nonConsent.id + ' tidak memiliki izin promosi aktif (' + nonConsent.rawStatus + ')';
    } else {
      s.consentAlertText = 'Semua pelanggan terpantau memiliki izin aktif';
    }

    emit();
  }

  function refreshAll() {
    return Promise.allSettled([
      apiFetch('/api/health'),
      apiFetch('/api/state'),
      apiFetch('/api/intent/active'),
      apiFetch('/api/tasks'),
      apiFetch('/api/ledger?limit=200'),
      apiFetch('/api/dashboard'),
    ]).then(applySnapshot);
  }

  function pushTaskQtyEdit(itemId, qty) {
    return apiFetch('/api/tasks/' + encodeURIComponent(itemId) + '/edit', {
      method: 'POST',
      json: { qty: qty },
    }).then(function (res) {
      delete pendingQty[itemId];
      if (!res.ok) {
        showToast('Edit ditolak backend (' + res.status + '): ' + (res.data.error || 'gagal'), 'error');
      } else if (res.data.escalated_to_tier3) {
        showToast('ESKALASI OTOMATIS: Qty ' + qty + ' menembus ambang → naik ke Tier 3 (khusus Owner).', 'warn');
      } else {
        showToast('Qty ' + qty + ' tersimpan di D1 (Tier ' + res.data.tier_after + ').', 'ok');
      }
      return refreshAll().then(function () { return res; });
    });
  }

  function flushPendingEdit(itemId) {
    if (editTimers[itemId]) {
      clearTimeout(editTimers[itemId]);
      delete editTimers[itemId];
    }
    if (pendingQty[itemId] !== undefined) {
      return pushTaskQtyEdit(itemId, pendingQty[itemId]);
    }
    return Promise.resolve({ ok: true });
  }

  function activateIntentRequest(payload, forceOverride) {
    var body = Object.assign({}, payload, forceOverride ? { force_override_warning: true } : {});
    apiFetch('/api/intent/activate', { method: 'POST', json: body }).then(function (res) {
      if (!res.ok && res.status === 400 && res.data.code === 'NUMBER_MISMATCH' && !forceOverride) {
        var confirmOverride = global.confirm(
          (res.data.error || 'Angka di teks aturan tidak cocok dengan ambang nominal.') +
          '\n\nTetap override dan catat di Scope Ledger?'
        );
        if (confirmOverride) {
          activateIntentRequest(payload, true);
        } else {
          showToast('Aktivasi dibatalkan (NUMBER_MISMATCH dicatat di Ledger).', 'warn');
          refreshAll();
        }
        return;
      }
      if (!res.ok) {
        showToast('Aktivasi intent gagal (' + res.status + '): ' + (res.data.error || 'ditolak'), 'error');
      } else {
        showToast('Aturan ' + res.data.intent_id + ' aktif di D1.', 'ok');
      }
      refreshAll();
    });
  }

  function buildDock() {
    if (document.getElementById('lumina-api-dock') || !document.body) return;
    var wrap = document.createElement('div');
    wrap.id = 'lumina-api-dock';
    wrap.style.cssText = 'position:fixed;bottom:14px;right:16px;z-index:9998;font-family:Inter,system-ui,sans-serif;';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-dock-action]');
      if (!btn) return;
      var act = btn.getAttribute('data-dock-action');
      if (act === 'toggle') {
        dockOpen = !dockOpen;
        renderDock();
      } else if (act === 'refresh') {
        showToast('Menyegarkan data D1...', 'ok');
        refreshAll();
      } else if (act === 'role-owner') {
        api.setRole('Owner');
      } else if (act === 'role-staff') {
        api.setRole('Staf');
      } else if (act === 'simulate') {
        var sel = document.getElementById('lumina-sim-select');
        var scenario = sel ? sel.value : 'po_a_40';
        showToast('Menjalankan simulasi ' + scenario + '...', 'ok');
        apiFetch('/api/demo/simulate-check', { method: 'POST', json: { scenario: scenario } }).then(function (r) {
          if (!r.ok) showToast('Simulasi gagal (' + r.status + '): ' + (r.data.error || 'error'), 'error');
          else showToast('Simulasi ' + scenario + ' selesai: ' + (r.data.decision || r.data.status || 'OK'), 'ok');
          refreshAll();
        });
      } else if (act === 'expire-check') {
        apiFetch('/api/demo/expire-check', { method: 'POST' }).then(function (r) {
          showToast('Expire check: ' + (r.data.expired_count || 0) + ' tugas gugur aman.', 'ok');
          refreshAll();
        });
      } else if (act === 'parse-intent') {
        var txt = (document.getElementById('lumina-llm-input') || {}).value || orig.getState().intent.ruleText;
        if (!txt.trim()) return showToast('Isi teks aturan dulu.', 'warn');
        showToast('Memanggil POST /api/intent/parse...', 'ok');
        apiFetch('/api/intent/parse', { method: 'POST', json: { raw_text: txt } }).then(function (r) {
          var out = document.getElementById('lumina-dock-output');
          if (out) out.textContent = JSON.stringify(r.data, null, 2);
          showToast(r.ok ? 'Parse LLM selesai.' : 'Parse gagal (' + r.status + ').', r.ok ? 'ok' : 'error');
        });
      } else if (act === 'run-agent') {
        var instr = (document.getElementById('lumina-llm-input') || {}).value || '';
        showToast('Memanggil POST /api/agent/run...', 'ok');
        apiFetch('/api/agent/run', { method: 'POST', json: instr.trim() ? { instruction: instr.trim() } : {} }).then(function (r) {
          var out = document.getElementById('lumina-dock-output');
          if (out) out.textContent = JSON.stringify(r.data, null, 2);
          showToast(r.ok ? 'Agent run selesai.' : 'Agent run gagal (' + r.status + ').', r.ok ? 'ok' : 'error');
          refreshAll();
        });
      } else if (act === 'redact') {
        var custId = ((document.getElementById('lumina-redact-id') || {}).value || '').trim().toUpperCase();
        if (!custId) return showToast('Pilih/isi ID pelanggan (contoh: CUST-001).', 'warn');
        if (!global.confirm('Redaksi-poros UU PDP permanen untuk ' + custId + '? PII akan diganti token mati.')) return;
        apiFetch('/api/customers/' + encodeURIComponent(custId) + '/redact', { method: 'POST' }).then(function (r) {
          showToast(r.ok ? 'Redaksi ' + custId + ' selesai.' : 'Gagal (' + r.status + '): ' + (r.data.error || 'ditolak'), r.ok ? 'ok' : 'error');
          refreshAll();
        });
      } else if (act === 'llm-logs') {
        apiFetch('/api/llm/logs').then(function (r) {
          lastLlmLogs = (r.data && r.data.logs) || [];
          var out = document.getElementById('lumina-dock-output');
          if (out) out.textContent = JSON.stringify(lastLlmLogs.slice(0, 5), null, 2);
          showToast('Memuat ' + lastLlmLogs.length + ' log LLM.', 'ok');
        });
      }
    });
  }

  function renderDock() {
    buildDock();
    var wrap = document.getElementById('lumina-api-dock');
    if (!wrap) return;
    var s = orig.getState();
    var okDot = lastHealth && lastHealth.db_ok ? '#10B981' : '#EF4444';
    var roleText = s.role + ' (' + getBackendRole() + ')';
    var pill =
      '<button type="button" data-dock-action="toggle" ' +
      'style="display:inline-flex;align-items:center;gap:8px;padding:7px 12px;border-radius:999px;' +
      'background:#0F1115;color:#F4F5F7;border:1px solid #262A34;font:600 12px/1 Inter,system-ui,sans-serif;' +
      'box-shadow:0 8px 20px rgba(0,0,0,.3);cursor:pointer;">' +
      '<span style="width:8px;height:8px;border-radius:999px;background:' + okDot + ';display:inline-block;"></span>' +
      '<span>API D1 · ' + esc(roleText) + '</span>' +
      '<span style="color:#9CA3AF;">' + (dockOpen ? '▾' : '▴') + '</span>' +
      '</button>';

    if (!dockOpen) {
      wrap.innerHTML = pill;
      return;
    }

    var custOpts = (snapshot.customers || []).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.id) + ' (' + esc(c.consent_status) + ')</option>';
    }).join('');
    var scenarios = [
      'recap_tier1', 'po_a_40', 'po_c_25', 'po_b_50',
      'promo_cust_001', 'promo_cust_002', 'promo_cust_003', 'promo_cust_004', 'promo_cust_005',
      'raw_pii_leak', 'amount_mismatch', 'tier3_expired',
    ].map(function (sc) { return '<option value="' + sc + '">' + sc + '</option>'; }).join('');

    var btnCss = 'padding:5px 9px;border-radius:6px;border:1px solid #2E3440;background:#1F242E;color:#E5E7EB;font:500 11px/1.2 Inter,system-ui,sans-serif;cursor:pointer;';
    wrap.innerHTML =
      '<div style="width:360px;max-width:92vw;margin-bottom:8px;padding:12px;border-radius:10px;background:#0F1115;color:#F4F5F7;border:1px solid #262A34;box-shadow:0 16px 40px rgba(0,0,0,.45);font-size:11px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
          '<strong style="font-size:12px;">Lumina Gate · Live D1 Console</strong>' +
          '<button type="button" data-dock-action="refresh" style="' + btnCss + '">Refresh</button>' +
        '</div>' +
        '<div style="color:#9CA3AF;margin-bottom:8px;">' +
          'DB: <b style="color:' + okDot + '">' + (lastHealth && lastHealth.db_ok ? 'OK' : 'OFF') + '</b> · ' +
          'Ledger: <b>' + (lastHealth ? lastHealth.ledger_count : '-') + '</b> · ' +
          'Model: <b>' + esc((lastHealth && lastHealth.llm_model) || '-') + '</b> · ' +
          'Key: <b>' + (lastHealth && lastHealth.llm_key_configured ? 'Siap' : 'Kosong') + '</b>' +
        '</div>' +
        '<div style="display:flex;gap:6px;margin-bottom:8px;">' +
          '<button type="button" data-dock-action="role-owner" style="' + btnCss + (s.role === 'Owner' ? 'border-color:#3B82F6;color:#93C5FD;' : '') + '">Peran: Owner</button>' +
          '<button type="button" data-dock-action="role-staff" style="' + btnCss + (s.role === 'Staf' ? 'border-color:#3B82F6;color:#93C5FD;' : '') + '">Peran: Staf</button>' +
          '<button type="button" data-dock-action="expire-check" style="' + btnCss + '">Expire Check</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;margin-bottom:8px;">' +
          '<select id="lumina-sim-select" style="flex:1;padding:4px 6px;border-radius:6px;background:#171A21;color:#F4F5F7;border:1px solid #2E3440;font-size:11px;">' + scenarios + '</select>' +
          '<button type="button" data-dock-action="simulate" style="' + btnCss + 'background:#1E40AF;border-color:#1D4ED8;color:#fff;">Simulasi</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;margin-bottom:8px;">' +
          '<select id="lumina-redact-id" style="flex:1;padding:4px 6px;border-radius:6px;background:#171A21;color:#F4F5F7;border:1px solid #2E3440;font-size:11px;">' + (custOpts || '<option value="">(Kosong)</option>') + '</select>' +
          '<button type="button" data-dock-action="redact" style="' + btnCss + 'border-color:#7F1D1D;color:#FCA5A5;">Redact UU PDP</button>' +
        '</div>' +
        '<textarea id="lumina-llm-input" rows="2" placeholder="Opsional: instruksi agen / raw_text intent untuk uji LLM..." style="width:100%;box-sizing:border-box;padding:6px;border-radius:6px;background:#171A21;color:#F4F5F7;border:1px solid #2E3440;font-size:11px;margin-bottom:6px;resize:vertical;"></textarea>' +
        '<div style="display:flex;gap:6px;margin-bottom:8px;">' +
          '<button type="button" data-dock-action="parse-intent" style="' + btnCss + 'flex:1;">Parse Intent</button>' +
          '<button type="button" data-dock-action="run-agent" style="' + btnCss + 'flex:1;">Run Agent</button>' +
          '<button type="button" data-dock-action="llm-logs" style="' + btnCss + '">LLM Logs</button>' +
        '</div>' +
        '<pre id="lumina-dock-output" style="margin:0;max-height:130px;overflow:auto;padding:6px;border-radius:6px;background:#171A21;border:1px solid #262A34;color:#CBD5E1;font:500 10px/1.35 JetBrains Mono,monospace;white-space:pre-wrap;">Siap terhubung ke /api/*</pre>' +
      '</div>' +
      '<div style="text-align:right;">' + pill + '</div>';
  }

  // Override seluruh method aksi GuardRailState dengan panggilan nyata ke Hono + D1
  var api = Object.assign({}, orig, {
    getState: function () { return orig.getState(); },

    subscribe: function (fn) {
      listeners.add(fn);
      return function () { listeners.delete(fn); };
    },

    setRole: function (role) {
      if (role !== 'Owner' && role !== 'Staf') return { ok: false, message: 'Peran tidak valid.' };
      orig.getState().role = role;
      saveRole(role);
      emit();
      var msg = 'Peran aktif: ' + role + ' (header X-Demo-Role: ' + getBackendRole() + ').';
      showToast(msg, 'ok');
      return { ok: true, message: msg };
    },

    resetDemo: function () {
      apiFetch('/api/demo/reset', { method: 'POST' }).then(function (r) {
        if (!r.ok) showToast('Reset ditolak (' + r.status + '): ' + (r.data.error || 'khusus Owner'), 'error');
        else showToast('Demo direset ke data seed D1. Genesis: ' + String(r.data.genesis_hash || '').slice(0, 12), 'ok');
        refreshAll();
      });
      return { ok: true, message: 'Mereset database D1 ke kondisi awal...' };
    },

    toggleKillSwitch: function (activate, reason) {
      apiFetch('/api/kill-switch', {
        method: 'POST',
        json: { kill_switch_on: Boolean(activate), reason: reason || undefined },
      }).then(function (r) {
        if (!r.ok) showToast('Kill Switch ditolak (' + r.status + '): ' + (r.data.error || 'khusus Owner'), 'error');
        else showToast(activate ? 'Kill Switch DIAKTIFKAN di D1.' : 'Kill Switch dimatikan di D1.', activate ? 'warn' : 'ok');
        refreshAll();
      });
      return { ok: true, message: 'Mengirim perintah Kill Switch ke backend...' };
    },

    acknowledgeAutoPause: function () {
      apiFetch('/api/kill-switch', {
        method: 'POST',
        json: { acknowledge_auto_pause: true },
      }).then(function (r) {
        if (!r.ok) showToast('Acknowledge ditolak (' + r.status + '): ' + (r.data.error || 'khusus Owner'), 'error');
        else showToast('Auto-Pause diakui & penghitung blokir direset ke 0.', 'ok');
        refreshAll();
      });
      return { ok: true, message: 'Mengirim pengakuan Auto-Pause ke backend...' };
    },

    activateIntent: function (config) {
      var s = orig.getState();
      var base = snapshot.intent || {};
      var cfg = config || {};
      var rawText = cfg.ruleText || cfg.raw_text || s.intent.ruleText;
      var tools = cfg.tools || s.intent.tools || {};
      var payload = {
        raw_text: rawText,
        thresholds: Object.assign({}, base.thresholds || {}, {
          po_tier2_max_idr: Number(cfg.maxPoTier2Idr !== undefined ? cfg.maxPoTier2Idr : (cfg.thresholdIdr !== undefined ? cfg.thresholdIdr : s.intent.maxPoTier2Idr)),
          rolling_window_days: Number(cfg.aggregationWindowDays !== undefined ? cfg.aggregationWindowDays : s.intent.aggregationWindowDays),
          tier3_ttl_hours: Number(cfg.tier3TtlHours !== undefined ? cfg.tier3TtlHours : (cfg.ttlHours !== undefined ? cfg.ttlHours : s.intent.tier3TtlHours)),
          promo_requires_consent: Boolean(cfg.requirePromoConsent !== undefined ? cfg.requirePromoConsent : s.intent.requirePromoConsent),
        }),
        permissions: Object.assign({}, base.permissions || {}, {
          read_inventory: Boolean(tools.readStock !== undefined ? tools.readStock : s.intent.tools.readStock),
          draft_purchase_order: Boolean(tools.draftPO !== undefined ? tools.draftPO : s.intent.tools.draftPO),
          draft_customer_message: Boolean(tools.draftCustomerMsg !== undefined ? tools.draftCustomerMsg : s.intent.tools.draftCustomerMsg),
        }),
      };
      activateIntentRequest(payload, false);
      return { ok: true, message: 'Mengaktifkan aturan baru di backend D1...' };
    },

    runDailyMonitoring: function () {
      apiFetch('/api/demo/simulate-check', { method: 'POST', json: { scenario: 'recap_tier1' } }).then(function (r) {
        if (!r.ok) showToast('Pemantauan gagal (' + r.status + '): ' + (r.data.error || 'diblokir'), 'error');
        else showToast('Pemantauan harian Tier 1 selesai (' + (r.data.decision || 'OK') + ').', 'ok');
        refreshAll();
      });
      return { ok: true, message: 'Menjalankan rekap harian Tier 1 di backend...' };
    },

    undoLastTier1: function () {
      var last = orig.getState().telemetry.lastTier1Action;
      if (!last || !last.id) {
        return { ok: false, message: 'Tidak ada rekap Tier 1 berstatus TIER1_EXECUTED di D1.' };
      }
      apiFetch('/api/tasks/' + encodeURIComponent(last.id) + '/rollback', { method: 'POST' }).then(function (r) {
        if (!r.ok) showToast('Rollback gagal (' + r.status + '): ' + (r.data.error || 'ditolak'), 'error');
        else showToast('Rollback rekap Tier 1 (' + last.id + ') berhasil.', 'ok');
        refreshAll();
      });
      return { ok: true, message: 'Membatalkan rekap Tier 1 di backend...' };
    },

    simulatePromoBlock: function (customerId) {
      var s = orig.getState();
      var reqId = String(customerId || '').trim().toUpperCase();
      var target = reqId;
      var mappedNote = '';

      if (!/^CUST-\d+$/i.test(reqId)) {
        var nonActive = s.consents.find(function (c) { return c.promoStatus !== 'aktif'; }) || s.consents[0];
        if (!nonActive) return { ok: false, message: 'Tidak ada data pelanggan di D1.' };
        target = nonActive.id;
        mappedNote = ' (memetakan mock ' + (reqId || '-') + ' → ' + target + ')';
      }

      var suffix = target.replace(/^CUST-/i, '');
      apiFetch('/api/demo/simulate-check', { method: 'POST', json: { scenario: 'promo_cust_' + suffix } }).then(function (r) {
        if (!r.ok) {
          showToast('Simulasi gagal (' + r.status + '): ' + (r.data.error || 'error'), 'error');
        } else {
          var dec = r.data.decision || r.data.status || 'SELESAI';
          showToast('Consent Gate ' + target + mappedNote + ': ' + dec, dec === 'BLOCK' ? 'warn' : 'ok');
        }
        refreshAll();
      });
      return { ok: true, message: 'Menjalankan uji Consent Gate' + mappedNote + '...' };
    },

    updateTier2Qty: function (itemId, newQty) {
      var s = orig.getState();
      var item = s.inbox.find(function (x) { return x.id === itemId; });
      if (!item || item.kind !== 'po') return { ok: false, message: 'Item PO tidak ditemukan.' };
      var q = Math.max(1, parseInt(newQty, 10) || 1);
      item.qty = q;
      pendingQty[itemId] = q;
      if (editTimers[itemId]) clearTimeout(editTimers[itemId]);
      editTimers[itemId] = setTimeout(function () {
        delete editTimers[itemId];
        pushTaskQtyEdit(itemId, q);
      }, 750);
      return { ok: true, effectiveTier: orig.getEffectiveTier(item), total: q * item.unitPrice };
    },

    approveInboxItem: function (itemId, editedText) {
      var s = orig.getState();
      var item = s.inbox.find(function (x) { return x.id === itemId; });
      if (!item) return { ok: false, message: 'Tugas tidak ditemukan di state D1.' };

      var effectiveTier = orig.getEffectiveTier(item);
      var needsOpenPrompt = (item.tier === 3 || effectiveTier === 3) && !item.reviewOpenedAt && getBackendRole() === 'owner';
      if (needsOpenPrompt) {
        var okRead = global.confirm(
          'Kontrol anti-rubber-stamping (G-11):\nPastikan Anda telah meninjau kartu alasan Tier 3 ini.\n\nLanjutkan untuk mencatat REVIEW_CARD_OPENED lalu menyetujui?'
        );
        if (!okRead) return { ok: false, message: 'Persetujuan Tier 3 dibatalkan.' };
      }

      flushPendingEdit(itemId)
        .then(function (editRes) {
          if (editRes && editRes.ok === false) return null;
          if (item.kind === 'message' && typeof editedText === 'string' && editedText.trim() && editedText.trim() !== item.messageText) {
            return apiFetch('/api/tasks/' + encodeURIComponent(itemId) + '/edit', {
              method: 'POST',
              json: { draft_text: editedText.trim() },
            });
          }
          return { ok: true };
        })
        .then(function (msgEditRes) {
          if (!msgEditRes) return null;
          if (!msgEditRes.ok) {
            showToast('Edit draf ditolak (' + msgEditRes.status + '): ' + (msgEditRes.data.error || 'gagal'), 'error');
            return null;
          }
          if (needsOpenPrompt) {
            return apiFetch('/api/tasks/' + encodeURIComponent(itemId) + '/open', { method: 'POST' });
          }
          return { ok: true };
        })
        .then(function (openRes) {
          if (!openRes) return null;
          return apiFetch('/api/tasks/' + encodeURIComponent(itemId) + '/approve', { method: 'POST' });
        })
        .then(function (res) {
          if (!res) { refreshAll(); return; }
          if (!res.ok) {
            showToast('Persetujuan ditolak (' + res.status + '): ' + (res.data.error || res.data.code || 'gagal'), 'error');
          } else {
            showToast('Tugas ' + itemId + ' disetujui (SIMULASI) & dicatat di Ledger.', 'ok');
          }
          refreshAll();
        });

      return { ok: true, message: 'Memproses persetujuan ke backend D1...' };
    },

    rejectInboxItem: function (itemId, reason) {
      var finalReason = String(reason || '').trim();
      if (!finalReason) {
        finalReason = String(global.prompt('Alasan penolakan (wajib diisi):') || '').trim();
        if (!finalReason) return { ok: false, message: 'Alasan penolakan wajib diisi.' };
      }
      apiFetch('/api/tasks/' + encodeURIComponent(itemId) + '/reject', {
        method: 'POST',
        json: { reason: finalReason },
      }).then(function (r) {
        if (!r.ok) showToast('Penolakan gagal (' + r.status + '): ' + (r.data.error || 'ditolak'), 'error');
        else showToast('Tugas ' + itemId + ' ditolak & dicatat di Ledger.', 'ok');
        refreshAll();
      });
      return { ok: true, message: 'Mengirim penolakan ke backend D1...' };
    },

    revokeConsent: function (rawId, source) {
      var clean = String(rawId || '').trim().toUpperCase().replace(/^#/, '');
      if (!clean) {
        return { ok: false, message: 'ID pelanggan wajib diisi (contoh: CUST-001).' };
      }
      var list = snapshot.customers || [];
      if (list.length && !list.some(function (c) { return c.id === clean; })) {
        var validIds = list.map(function (c) { return c.id; }).join(', ');
        var msg = 'ID "' + clean + '" tidak ada di D1. Pilih: ' + validIds;
        showToast(msg, 'error');
        return { ok: false, message: msg };
      }
      apiFetch('/api/consent/revoke', {
        method: 'POST',
        json: { customer_id: clean, source: source || 'Balasan Pesan (STOP)' },
      }).then(function (r) {
        if (!r.ok) {
          showToast('Cabut izin gagal (' + r.status + '): ' + (r.data.error || 'ID tidak ditemukan.'), 'error');
          return;
        }
        showToast('CONSENT_REVOKED berhasil untuk ' + clean + '.', 'warn');
        refreshAll();
      });
      return { ok: true, message: 'Mencabut izin ' + clean + ' di backend D1...' };
    },

    requestConsentRenewal: function () {
      var msg = 'Perpanjangan izin (consent renew) belum memiliki endpoint di backend D1.';
      showToast(msg, 'warn');
      return { ok: false, message: msg };
    },

    selectLedgerRow: function (rowNo) {
      orig.getState().selectedLedgerRowNo = rowNo;
      emit();
    },

    verifyChain: function () {
      apiFetch('/api/ledger/verify').then(function (r) {
        var s = orig.getState();
        if (!r.ok) {
          showToast('Verifikasi rantai gagal (' + r.status + ').', 'error');
          return;
        }
        var d = r.data;
        s.chainTampered = !d.valid;
        s.lastChainVerifiedAt = formatShortDateTime(new Date().toISOString()) + ' WIB';
        emit();
        if (d.valid) {
          showToast('Rantai SHA-256 UTUH (' + d.total_entries + ' entri · head ' + String(d.chain_head || '').slice(0, 12) + ').', 'ok');
        } else {
          showToast('PERINGATAN INTEGRITAS: rantai hash tidak valid!', 'error');
        }
      });
      return { ok: true, message: 'Memverifikasi rantai SHA-256 dari backend D1...' };
    },

    exportLedger: function (format) {
      var fmt = format === 'csv' ? 'csv' : 'json';
      fetch('/api/ledger/export?format=' + fmt, { headers: apiHeaders() })
        .then(function (r) {
          if (!r.ok) {
            return r.json().catch(function () { return {}; }).then(function (d) {
              showToast('Ekspor ditolak (' + r.status + '): ' + (d.error || 'khusus Owner'), 'error');
            });
          }
          return r.blob().then(function (blob) {
            var filename = fmt === 'csv' ? 'lumina-gate-ledger.csv' : 'lumina-gate-ledger.json';
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            showToast('Berhasil mengunduh ' + filename + ' dari backend D1.', 'ok');
          });
        })
        .catch(function (e) {
          showToast('Gagal mengekspor ledger: ' + e.message, 'error');
        });
      return { ok: true, message: 'Mengunduh artefak audit ' + fmt.toUpperCase() + ' dari backend...' };
    },
  });

  // Inisialisasi peran tersimpan & ekspos helper global
  orig.getState().role = readSavedRole();
  global.GuardRailState = api;
  global.LuminaApi = {
    refresh: refreshAll,
    snapshot: snapshot,
    fetch: apiFetch,
    toast: showToast,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      renderDock();
      refreshAll();
    });
  } else {
    renderDock();
    refreshAll();
  }
})(window);