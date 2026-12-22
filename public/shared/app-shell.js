(function (global) {
  'use strict';

  const NAV_ITEMS = [
    { key: 'intent-studio', label: 'Intent Studio', icon: 'tune', href: '../intent-studio/IntentStudio.html' },
    { key: 'inbox', label: 'Inbox Tinjauan', icon: 'inbox', href: '../inbox-tinjauan/InboxTinjauan.html', badge: true },
    { key: 'observabilitas', label: 'Observabilitas', icon: 'monitoring', href: '../dasbor-observabilitas/DasborObservabilitas.html' },
    { key: 'ledger', label: 'Scope Ledger', icon: 'receipt_long', href: '../scope-ledger/ScopeLedger.html' },
    { key: 'consent', label: 'Consent Pelanggan', icon: 'how_to_reg', href: '../consent-pelanggan/ConsentPelanggan.html' },
  ];

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function ensureOverlays() {
    if (!document.getElementById('gr-toast-root')) {
      const toastRoot = document.createElement('div');
      toastRoot.id = 'gr-toast-root';
      toastRoot.setAttribute('aria-live', 'polite');
      toastRoot.className = 'fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none';
      document.body.appendChild(toastRoot);
    }
    if (!document.getElementById('gr-modal-root')) {
      const modalRoot = document.createElement('div');
      modalRoot.id = 'gr-modal-root';
      modalRoot.className = 'hidden fixed inset-0 z-50 items-center justify-center p-4 bg-obsidian/60';
      modalRoot.setAttribute('role', 'dialog');
      modalRoot.setAttribute('aria-modal', 'true');
      document.body.appendChild(modalRoot);
    }
  }

  function showToast(message, tone) {
    ensureOverlays();
    const root = document.getElementById('gr-toast-root');
    const tones = {
      ok: 'bg-obsidian text-on-obsidian border-secondary-container/40',
      error: 'bg-tier-3 text-on-tier-3 border-tier-3',
      warn: 'bg-tier-2 text-on-tier-2 border-tier-2',
      info: 'bg-primary text-on-primary border-primary',
    };
    const icons = { ok: 'check_circle', error: 'error', warn: 'warning', info: 'info' };
    const t = tone || 'ok';
    const el = document.createElement('div');
    el.className = 'gr-toast pointer-events-auto rounded-md border px-4 py-3 shadow-lg flex items-start gap-2.5 text-body-sm ' + (tones[t] || tones.ok);
    el.innerHTML =
      '<span class="material-symbols-outlined text-title-md shrink-0 mt-0.5" aria-hidden="true">' + (icons[t] || 'info') + '</span>' +
      '<div class="flex-1 min-w-0 break-words">' + escHtml(message) + '</div>' +
      '<button type="button" aria-label="Tutup notifikasi" class="opacity-80 hover:opacity-100 shrink-0"><span class="material-symbols-outlined text-body-md" aria-hidden="true">close</span></button>';
    el.querySelector('button').addEventListener('click', function () { el.remove(); });
    root.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.remove();
    }, 4500);
  }

  function closeModal() {
    const root = document.getElementById('gr-modal-root');
    if (root) {
      root.classList.add('hidden');
      root.classList.remove('flex');
      root.innerHTML = '';
    }
  }

  function showModal(opts) {
    ensureOverlays();
    const root = document.getElementById('gr-modal-root');
    const showInput = Boolean(opts.inputLabel);
    const toneBtn = opts.danger
      ? 'bg-tier-3 text-on-tier-3 hover:bg-error'
      : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary';
    root.innerHTML =
      '<div class="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xl">' +
        '<div class="flex items-start justify-between gap-gutter-sm">' +
          '<div>' +
            '<h2 class="font-headline text-title-lg text-on-surface">' + escHtml(opts.title) + '</h2>' +
            '<p class="font-body text-body-sm text-on-surface-variant mt-1">' + escHtml(opts.body) + '</p>' +
          '</div>' +
          '<button type="button" id="gr-modal-x" aria-label="Tutup dialog" class="text-on-surface-variant hover:text-on-surface">' +
            '<span class="material-symbols-outlined" aria-hidden="true">close</span>' +
          '</button>' +
        '</div>' +
        (showInput
          ? '<label class="flex flex-col gap-1.5">' +
              '<span class="font-label text-label-md text-on-surface">' + escHtml(opts.inputLabel) + '</span>' +
              '<textarea id="gr-modal-input" rows="3" placeholder="' + escHtml(opts.inputPlaceholder || '') + '" class="w-full px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary">' + escHtml(opts.defaultValue || '') + '</textarea>' +
              '<span id="gr-modal-err" class="hidden font-body text-body-sm text-tier-3"></span>' +
            '</label>'
          : '') +
        '<div class="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">' +
          '<button type="button" id="gr-modal-cancel" class="px-4 py-2 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container">' + escHtml(opts.cancelText || 'Batal') + '</button>' +
          '<button type="button" id="gr-modal-confirm" class="px-4 py-2 rounded-full font-label text-label-md ' + toneBtn + '">' + escHtml(opts.confirmText || 'Konfirmasi') + '</button>' +
        '</div>' +
      '</div>';
    root.classList.remove('hidden');
    root.classList.add('flex');

    const inputEl = document.getElementById('gr-modal-input');
    const errEl = document.getElementById('gr-modal-err');
    const onCancel = function () { closeModal(); };
    document.getElementById('gr-modal-cancel').addEventListener('click', onCancel);
    document.getElementById('gr-modal-x').addEventListener('click', onCancel);
    root.onclick = function (e) { if (e.target === root) onCancel(); };

    document.getElementById('gr-modal-confirm').addEventListener('click', function () {
      const val = inputEl ? inputEl.value.trim() : '';
      if (showInput && opts.inputRequired && !val) {
        errEl.textContent = opts.inputRequiredMessage || 'Kolom ini wajib diisi.';
        errEl.classList.remove('hidden');
        inputEl.focus();
        return;
      }
      closeModal();
      if (typeof opts.onConfirm === 'function') opts.onConfirm(val);
    });
    if (inputEl) inputEl.focus();
    else document.getElementById('gr-modal-confirm').focus();
  }

  function linkAttr(routeKey, defaultHref) {
    if (global.GUARDRAIL_SPA) {
      return 'href="#' + routeKey + '" data-spa-nav="' + routeKey + '"';
    }
    return 'href="' + defaultHref + '"';
  }

  function renderSidebarHTML(activeKey) {
    const S = global.GuardRailState;
    const st = S.getState();
    const counts = S.getPendingInboxCounts();
    const isFrozen = st.killSwitchActive || st.autoPaused;
    const statusLabel = st.killSwitchActive
      ? 'Dibekukan'
      : st.autoPaused
        ? 'Auto-Pause'
        : 'Aktif';
    const statusClass = isFrozen
      ? 'bg-tier-3-container text-on-tier-3-container'
      : 'bg-tier-1-container text-on-tier-1-container';
    const dotClass = isFrozen ? 'bg-tier-3' : 'bg-tier-1';

    const navHtml = NAV_ITEMS.map(function (item) {
      const active = item.key === activeKey;
      const cls = active
        ? 'flex items-center justify-between px-3.5 py-2.5 rounded-full bg-obsidian text-on-obsidian font-label text-label-md whitespace-nowrap'
        : 'flex items-center justify-between px-3.5 py-2.5 rounded-full text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-label text-label-md whitespace-nowrap transition-colors duration-state-change';
      const badgeHtml = item.badge && counts.total > 0
        ? '<span class="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-tier-3 text-on-tier-3 font-label text-label-sm tabular-nums">' + counts.total + '</span>'
        : (item.badge ? '<span class="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm tabular-nums">0</span>' : '');
      return (
        '<a ' + linkAttr(item.key, item.href) + ' ' + (active ? 'aria-current="page"' : '') + ' class="' + cls + '">' +
          '<span class="inline-flex items-center gap-2.5">' +
            '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">' + item.icon + '</span>' +
            '<span>' + escHtml(item.label) + '</span>' +
          '</span>' +
          badgeHtml +
        '</a>'
      );
    }).join('');

    const killBtnLabel = st.killSwitchActive ? 'Pulihkan Sistem' : 'Kill Switch';
    const killBtnClass = st.killSwitchActive
      ? 'w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-obsidian text-on-obsidian hover:bg-primary font-label text-label-md transition-colors duration-state-change whitespace-nowrap'
      : 'w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-tier-3 text-on-tier-3 hover:bg-error font-label text-label-md transition-colors duration-state-change whitespace-nowrap';

    return (
      '<div class="flex flex-col gap-gutter-lg">' +
        '<div class="flex flex-col gap-gutter-xs px-1">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<a ' + linkAttr('landing', '../landing-page/LandingPage.html') + ' class="flex items-center gap-gutter-sm whitespace-nowrap">' +
              '<span class="w-8 h-8 rounded bg-obsidian text-on-obsidian flex items-center justify-center shrink-0">' +
                '<span class="material-symbols-outlined text-title-md" aria-hidden="true">shield_lock</span>' +
              '</span>' +
              '<span class="font-title text-title-md text-on-surface">GuardRail SME</span>' +
            '</a>' +
            '<button type="button" id="gr-drawer-close" aria-label="Tutup menu navigasi" class="lg:hidden p-1 rounded text-on-surface-variant hover:bg-surface-container-low">' +
              '<span class="material-symbols-outlined" aria-hidden="true">close</span>' +
            '</button>' +
          '</div>' +
          '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low font-label text-label-sm text-on-surface-variant w-fit mt-1 whitespace-nowrap">' +
            '<span class="material-symbols-outlined text-body-sm" aria-hidden="true">storefront</span>' +
            '<span>Sumber Pangan Jaya</span>' +
          '</span>' +
        '</div>' +
        '<nav class="flex flex-col gap-1" aria-label="Navigasi Utama">' +
          '<span class="font-mono text-mono-sm text-outline px-3 mb-1">[ NAVIGASI ]</span>' +
          navHtml +
        '</nav>' +
      '</div>' +
      '<div class="flex flex-col gap-2.5 pt-gutter-md border-t border-outline-variant">' +
        '<div class="flex items-center justify-between px-1">' +
          '<span class="font-mono text-mono-sm text-secondary">Muse Ember · ' + escHtml(st.modelStatus) + '</span>' +
          '<span class="font-mono text-mono-sm px-2 py-0.5 rounded bg-surface-container-low text-on-surface-variant">SIMULASI</span>' +
        '</div>' +
        '<button type="button" id="gr-reset-demo-btn" class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors duration-state-change whitespace-nowrap">' +
          '<span class="material-symbols-outlined text-body-md" aria-hidden="true">restart_alt</span>' +
          '<span class="font-label text-label-sm">Reset Demo 1-Klik</span>' +
        '</button>' +
        '<div class="flex items-center justify-between gap-2">' +
          '<div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ' + statusClass + ' whitespace-nowrap">' +
            '<span class="w-2 h-2 rounded-full ' + dotClass + '" aria-hidden="true"></span>' +
            '<span class="font-label text-label-sm">' + statusLabel + '</span>' +
          '</div>' +
          '<a ' + linkAttr('login', '../login/Login.html') + ' title="Ganti peran demo" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low whitespace-nowrap">' +
            '<span class="material-symbols-outlined text-body-md text-on-surface-variant" aria-hidden="true">' + (st.role === 'Owner' ? 'admin_panel_settings' : 'badge') + '</span>' +
            '<span class="font-label text-label-sm">' + escHtml(st.role) + '</span>' +
          '</a>' +
        '</div>' +
        '<button type="button" id="gr-kill-switch-btn" class="' + killBtnClass + '">' +
          '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">power_settings_new</span>' +
          '<span>' + killBtnLabel + '</span>' +
        '</button>' +
      '</div>'
    );
  }

  function renderGlobalBannerHTML() {
    const st = global.GuardRailState.getState();
    if (st.killSwitchActive) {
      return (
        '<div class="bg-tier-3 text-on-tier-3 rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-lg" role="alert">' +
          '<div class="flex items-center gap-gutter-sm min-w-0">' +
            '<span class="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">power_off</span>' +
            '<div class="min-w-0">' +
              '<p class="font-label text-label-md">KILL SWITCH AKTIF — Seluruh eksekusi agen dibekukan</p>' +
              '<p class="font-body text-body-sm opacity-90">Alasan: ' + escHtml(st.killSwitchReason || 'Penghentian darurat') + '. Tidak ada PO atau pesan pelanggan yang dapat dieksekusi.</p>' +
            '</div>' +
          '</div>' +
          (st.role === 'Owner'
            ? '<button type="button" id="gr-banner-unfreeze" class="px-4 py-1.5 rounded-full bg-surface-container-lowest text-tier-3 font-label text-label-sm hover:bg-surface-container-low shrink-0">Pulihkan Sistem</button>'
            : '<span class="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-obsidian/30">Menunggu Owner</span>') +
        '</div>'
      );
    }
    if (st.autoPaused) {
      return (
        '<div class="bg-tier-3-container border border-tier-3/40 text-on-tier-3-container rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-lg" role="alert">' +
          '<div class="flex items-center gap-gutter-sm min-w-0">' +
            '<span class="material-symbols-outlined text-tier-3 text-title-lg shrink-0" aria-hidden="true">gpp_bad</span>' +
            '<div class="min-w-0">' +
              '<p class="font-label text-label-md">AUTO-PAUSE AKTIF — 3/3 Blokir Beruntun Tercapai</p>' +
              '<p class="font-body text-body-sm">Pre-Action Gate membekukan agen otomatis karena melanggar batas berulang kali. Owner harus mengakui insiden ini sebelum melanjutkan.</p>' +
            '</div>' +
          '</div>' +
          (st.role === 'Owner'
            ? '<button type="button" id="gr-banner-ack" class="px-4 py-1.5 rounded-full bg-tier-3 text-on-tier-3 font-label text-label-sm hover:bg-error shrink-0">Akui &amp; Reset (Owner)</button>'
            : '<span class="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-surface-container-lowest border border-tier-3/30">Khusus Owner</span>') +
        '</div>'
      );
    }
    return '';
  }

  function renderMobileBarHTML(activeKey) {
    const st = global.GuardRailState.getState();
    const isFrozen = st.killSwitchActive || st.autoPaused;
    return (
      '<header class="lg:hidden sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant px-4 h-14 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-2.5 min-w-0">' +
          '<button type="button" id="gr-drawer-open" aria-label="Buka menu navigasi" class="p-1.5 -ml-1.5 rounded hover:bg-surface-container-low text-on-surface">' +
            '<span class="material-symbols-outlined" aria-hidden="true">menu</span>' +
          '</button>' +
          '<span class="w-7 h-7 rounded bg-obsidian text-on-obsidian flex items-center justify-center shrink-0">' +
            '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">shield_lock</span>' +
          '</span>' +
          '<span class="font-title text-title-md text-on-surface truncate">GuardRail SME</span>' +
        '</div>' +
        '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-label-sm font-label shrink-0 ' + (isFrozen ? 'bg-tier-3-container text-on-tier-3-container' : 'bg-tier-1-container text-on-tier-1-container') + '">' +
          '<span class="w-1.5 h-1.5 rounded-full ' + (isFrozen ? 'bg-tier-3' : 'bg-tier-1') + '"></span>' +
          (st.killSwitchActive ? 'Beku' : st.autoPaused ? 'Pause' : escHtml(st.role)) +
        '</span>' +
      '</header>'
    );
  }

  function bindShellEvents() {
    const S = global.GuardRailState;
    const aside = document.getElementById('gr-sidebar');
    const backdrop = document.getElementById('gr-drawer-backdrop');
    const openBtn = document.getElementById('gr-drawer-open');
    const closeBtn = document.getElementById('gr-drawer-close');

    function closeDrawer() {
      if (aside) aside.classList.remove('gr-drawer-open');
      if (backdrop) backdrop.classList.add('hidden');
    }
    if (openBtn && aside && backdrop) {
      openBtn.onclick = function () {
        aside.classList.add('gr-drawer-open');
        backdrop.classList.remove('hidden');
      };
    }
    if (closeBtn) closeBtn.onclick = closeDrawer;
    if (backdrop) backdrop.onclick = closeDrawer;

    const resetBtn = document.getElementById('gr-reset-demo-btn');
    if (resetBtn) {
      resetBtn.onclick = function () {
        showModal({
          title: 'Reset Demo 1-Klik?',
          body: 'Seluruh perubahan aturan, keputusan Inbox, profil consent, dan log baru akan dikembalikan ke preset simulasi awal (v3, 3 antrean, 4 profil).',
          confirmText: 'Ya, Reset Demo',
          onConfirm: function () {
            const res = S.resetDemo();
            showToast(res.message, 'info');
          },
        });
      };
    }

    const killBtn = document.getElementById('gr-kill-switch-btn');
    if (killBtn) {
      killBtn.onclick = function () {
        const st = S.getState();
        if (st.role !== 'Owner') {
          showToast('Akses ditolak: hanya Owner yang dapat mengendalikan Kill Switch.', 'error');
          return;
        }
        if (st.killSwitchActive) {
          showModal({
            title: 'Pulihkan Sistem dari Kill Switch?',
            body: 'Agen AI akan kembali diizinkan menyiapkan draf sesuai aturan aktif dan Consent Gate.',
            confirmText: 'Pulihkan Sistem',
            onConfirm: function () {
              const res = S.toggleKillSwitch(false);
              showToast(res.message, res.ok ? 'ok' : 'error');
            },
          });
        } else {
          showModal({
            title: 'Aktifkan Kill Switch Darurat?',
            body: 'Tindakan ini membekukan seluruh eksekusi agen secara seketika dan menulis entri KILL_SWITCH_ACTIVATED ke Scope Ledger.',
            inputLabel: 'Alasan Penghentian (Wajib)',
            inputPlaceholder: 'Contoh: Anomali lonjakan harga pemasok / audit mendadak',
            defaultValue: 'Penghentian darurat oleh Owner',
            inputRequired: true,
            danger: true,
            confirmText: 'Aktifkan Kill Switch',
            onConfirm: function (reason) {
              const res = S.toggleKillSwitch(true, reason);
              showToast(res.message, res.ok ? 'warn' : 'error');
            },
          });
        }
      };
    }

    const unfreezeBtn = document.getElementById('gr-banner-unfreeze');
    if (unfreezeBtn) {
      unfreezeBtn.onclick = function () {
        const res = S.toggleKillSwitch(false);
        showToast(res.message, res.ok ? 'ok' : 'error');
      };
    }

    const ackBtn = document.getElementById('gr-banner-ack');
    if (ackBtn) {
      ackBtn.onclick = function () {
        const res = S.acknowledgeAutoPause();
        showToast(res.message, res.ok ? 'ok' : 'error');
      };
    }

    // Intercept SPA links when running single-file SPA mode
    if (global.GUARDRAIL_SPA && typeof global.onSpaNavigate === 'function') {
      document.querySelectorAll('[data-spa-nav]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          closeDrawer();
          global.onSpaNavigate(a.getAttribute('data-spa-nav'));
        };
      });
    }
  }

  function mountShell(activeKey) {
    const mobileHost = document.getElementById('gr-mobile-header');
    const sidebarHost = document.getElementById('gr-sidebar');
    const bannerHost = document.getElementById('gr-global-banner');
    if (mobileHost) mobileHost.innerHTML = renderMobileBarHTML(activeKey);
    if (sidebarHost) sidebarHost.innerHTML = renderSidebarHTML(activeKey);
    if (bannerHost) bannerHost.innerHTML = renderGlobalBannerHTML();
    bindShellEvents();
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeModal();
      const aside = document.getElementById('gr-sidebar');
      const backdrop = document.getElementById('gr-drawer-backdrop');
      if (aside) aside.classList.remove('gr-drawer-open');
      if (backdrop) backdrop.classList.add('hidden');
    }
  });

  global.GuardRailShell = {
    escHtml: escHtml,
    showToast: showToast,
    showModal: showModal,
    closeModal: closeModal,
    mountShell: mountShell,
    renderSidebarHTML: renderSidebarHTML,
    renderGlobalBannerHTML: renderGlobalBannerHTML,
    renderMobileBarHTML: renderMobileBarHTML,
    bindShellEvents: bindShellEvents,
  };
})(window);
