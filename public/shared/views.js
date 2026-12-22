(function (global) {
  'use strict';

  const S = global.GuardRailState;
  const UI = global.GuardRailShell;
  const esc = UI.escHtml;

  function hrefFor(key, multiHref) {
    if (global.GUARDRAIL_SPA) return 'href="#' + key + '" data-spa-nav="' + key + '"';
    return 'href="' + multiHref + '"';
  }

  function bindSpaLinks(container) {
    if (!global.GUARDRAIL_SPA || typeof global.onSpaNavigate !== 'function') return;
    (container || document).querySelectorAll('[data-spa-nav]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        global.onSpaNavigate(el.getAttribute('data-spa-nav'));
      });
    });
  }

  // ==================== 1. LANDING PAGE ====================
  function renderLanding(root) {
    const st = S.getState();
    const m = S.getMetrics();
    const counts = S.getPendingInboxCounts();
    const head = S.getChainHead();
    const passedChecks = (st.killSwitchActive ? 0 : 1) + 1 + 1 + (st.consecutiveBlocks > 0 ? 0 : 1) + (st.intent.tools.readStock ? 1 : 0);
    const totalChecks = 5;
    const pctDash = Math.round(314 * (1 - passedChecks / totalChecks));

    root.innerHTML =
      '<div class="min-h-screen flex flex-col bg-surface text-on-surface">' +
        '<header class="bg-surface-container-lowest border-b border-outline-variant sticky top-0 z-20">' +
          '<div class="max-w-7xl mx-auto px-4 sm:px-page-margin h-16 flex items-center justify-between gap-gutter-lg">' +
            '<a href="#top" class="flex items-center gap-gutter-sm shrink-0">' +
              '<span class="w-7 h-7 rounded bg-primary text-on-primary flex items-center justify-center">' +
                '<span class="material-symbols-outlined text-title-md" aria-hidden="true">shield_lock</span>' +
              '</span>' +
              '<span class="font-title text-title-md text-on-surface">GuardRail SME</span>' +
            '</a>' +
            '<nav class="hidden md:flex items-center gap-gutter-lg">' +
              '<a href="#mengapa" class="font-mono text-mono-sm text-on-surface-variant hover:text-on-surface transition-colors">01. PRODUK</a>' +
              '<a href="#alur-kerja" class="font-mono text-mono-sm text-on-surface-variant hover:text-on-surface transition-colors">02. ALUR 3-TIER</a>' +
              '<a href="#fitur-bento" class="font-mono text-mono-sm text-on-surface-variant hover:text-on-surface transition-colors">03. FITUR INTI</a>' +
            '</nav>' +
            '<div class="flex items-center gap-gutter-sm shrink-0">' +
              '<a ' + hrefFor('login', '../login/Login.html') + ' class="px-gutter-md py-gutter-xs font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors">Masuk</a>' +
              '<a ' + hrefFor('intent-studio', '../intent-studio/IntentStudio.html') + ' class="inline-flex items-center gap-gutter-sm pl-gutter-md pr-gutter-xs py-gutter-xs rounded-full bg-obsidian text-on-obsidian hover:bg-primary transition-colors">' +
                '<span class="font-label text-label-md">Buka Demo</span>' +
                '<span class="w-6 h-6 rounded-full bg-surface-container-lowest text-on-surface flex items-center justify-center">' +
                  '<span class="material-symbols-outlined text-body-sm" aria-hidden="true">arrow_forward</span>' +
                '</span>' +
              '</a>' +
            '</div>' +
          '</div>' +
        '</header>' +
        '<main id="top" class="flex-1">' +
          '<section class="bg-surface-container-lowest py-10 sm:py-section border-b border-outline-variant">' +
            '<div class="max-w-6xl mx-auto px-4 sm:px-page-margin flex flex-col gap-gutter-xl">' +
              '<div class="flex flex-col gap-gutter-md max-w-4xl">' +
                '<h1 class="font-headline text-display-lg-mobile sm:text-display-lg text-on-surface text-balance">' +
                  'Kendali agen AI untuk UMKM,<br>' +
                  '<span class="text-outline">tanpa melangkahi aturan Anda.</span>' +
                '</h1>' +
                '<div class="flex flex-wrap items-center justify-between gap-gutter-lg pt-gutter-xs">' +
                  '<p class="font-body text-body-lg text-on-surface-variant max-w-xl text-pretty">' +
                    'GuardRail SME menyatukan penguncian niat bisnis, pengawasan 3 tingkat, dan Scope Ledger teraudit dalam satu layar yang tenang dan terukur.' +
                  '</p>' +
                  '<div class="flex flex-wrap items-center gap-gutter-sm">' +
                    '<a ' + hrefFor('login', '../login/Login.html') + ' class="inline-flex items-center gap-gutter-sm pl-gutter-lg pr-gutter-xs py-gutter-xs rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary transition-colors">' +
                      '<span class="font-label text-label-lg">Masuk ke Aplikasi</span>' +
                      '<span class="w-7 h-7 rounded-full bg-surface-container-lowest text-cobalt-bright flex items-center justify-center">' +
                        '<span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>' +
                      '</span>' +
                    '</a>' +
                    '<a href="#alur-kerja" class="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors">' +
                      '<span class="font-label text-label-lg">Lihat Alur 3-Tier</span>' +
                    '</a>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="bg-obsidian border border-obsidian-border rounded-lg p-gutter-lg text-on-obsidian grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">' +
                '<div class="lg:col-span-4 flex flex-col gap-gutter-md justify-between">' +
                  '<div class="bg-obsidian-card border border-obsidian-border rounded-md p-gutter-lg flex flex-col items-center justify-center gap-gutter-sm flex-1">' +
                    '<div class="w-full flex items-center justify-between">' +
                      '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ PRE-ACTION ]</span>' +
                      '<span class="font-mono text-mono-sm text-secondary-container tabular-nums">' + m.gateLatencyP50 + ' ms</span>' +
                    '</div>' +
                    '<div class="relative w-32 h-32 flex items-center justify-center my-gutter-xs">' +
                      '<svg class="w-32 h-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">' +
                        '<circle cx="60" cy="60" r="50" fill="none" stroke="#262A34" stroke-width="6"></circle>' +
                        '<circle cx="60" cy="60" r="50" fill="none" stroke="#1D4ED8" stroke-width="6" stroke-dasharray="314" stroke-dashoffset="' + pctDash + '" stroke-linecap="round"></circle>' +
                      '</svg>' +
                      '<div class="absolute inset-0 flex flex-col items-center justify-center">' +
                        '<span class="font-headline text-headline-lg text-on-obsidian tabular-nums">' + passedChecks + '/' + totalChecks + '</span>' +
                        '<span class="font-body text-body-sm text-on-obsidian-muted">gerbang lolos</span>' +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="bg-surface-container-lowest text-on-surface rounded-md p-gutter-md flex items-center justify-between gap-gutter-sm">' +
                    '<div class="min-w-0">' +
                      '<span class="font-mono text-mono-sm text-outline">PENANGGUNG JAWAB</span>' +
                      '<p class="font-title text-title-md text-on-surface truncate">' + esc(st.role) + ' · Sumber Pangan</p>' +
                    '</div>' +
                    '<a ' + hrefFor('inbox', '../inbox-tinjauan/InboxTinjauan.html') + ' class="px-gutter-md py-gutter-xs rounded-full bg-cobalt-bright text-on-cobalt-bright font-label text-label-sm hover:bg-primary shrink-0">Tinjau</a>' +
                  '</div>' +
                '</div>' +
                '<div class="lg:col-span-4 bg-obsidian-card border border-obsidian-border rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">' +
                  '<div class="flex items-center justify-between border-b border-obsidian-border pb-gutter-sm">' +
                    '<div>' +
                      '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ DETERMINISTIK ]</span>' +
                      '<h2 class="font-title text-title-lg text-on-obsidian">Pemeriksaan Gerbang</h2>' +
                    '</div>' +
                    '<span class="font-mono text-mono-sm text-on-obsidian-muted">' + esc(st.intent.activeVersion) + '</span>' +
                  '</div>' +
                  '<div class="flex flex-col gap-gutter-sm">' +
                    '<div class="flex items-center justify-between py-gutter-xs border-b border-obsidian-border gap-2">' +
                      '<div class="flex items-center gap-gutter-sm min-w-0"><span class="material-symbols-outlined ' + (st.killSwitchActive ? 'text-error-container' : 'text-secondary-container') + ' text-title-md" aria-hidden="true">' + (st.killSwitchActive ? 'block' : 'check_circle') + '</span><span class="font-body text-body-md text-on-obsidian truncate">Kill Switch Nonaktif</span></div>' +
                      '<span class="font-mono text-mono-sm ' + (st.killSwitchActive ? 'text-error-container' : 'text-on-obsidian-muted') + '">' + (st.killSwitchActive ? 'BEKU' : 'LOLOS') + '</span>' +
                    '</div>' +
                    '<div class="flex items-center justify-between py-gutter-xs border-b border-obsidian-border gap-2">' +
                      '<div class="flex items-center gap-gutter-sm min-w-0"><span class="material-symbols-outlined text-secondary-container text-title-md" aria-hidden="true">check_circle</span><span class="font-body text-body-md text-on-obsidian truncate">Masking PII ke LLM</span></div>' +
                      '<span class="font-mono text-mono-sm text-on-obsidian-muted">AMAN</span>' +
                    '</div>' +
                    '<div class="flex items-center justify-between py-gutter-xs border-b border-obsidian-border gap-2">' +
                      '<div class="flex items-center gap-gutter-sm min-w-0"><span class="material-symbols-outlined text-secondary-container text-title-md" aria-hidden="true">check_circle</span><span class="font-body text-body-md text-on-obsidian truncate">Konsistensi Stok Snapshot</span></div>' +
                      '<span class="font-mono text-mono-sm text-on-obsidian-muted">COCOK</span>' +
                    '</div>' +
                    '<div class="flex items-center justify-between py-gutter-xs gap-2">' +
                      '<div class="flex items-center gap-gutter-sm min-w-0"><span class="material-symbols-outlined text-error-container text-title-md" aria-hidden="true">block</span><span class="font-body text-body-md text-on-obsidian truncate">Promo Tanpa Izin</span></div>' +
                      '<span class="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-tier-3-container text-on-tier-3-container shrink-0">DIBLOKIR</span>' +
                    '</div>' +
                  '</div>' +
                  '<p class="font-body text-body-sm text-on-obsidian-muted">Aturan ditegakkan oleh kode backend deterministik, bukan oleh model AI.</p>' +
                '</div>' +
                '<div class="lg:col-span-4 bg-cobalt-bright text-on-cobalt-bright rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">' +
                  '<div class="flex items-center justify-between">' +
                    '<span class="font-mono text-mono-sm">[ MENUNGGU TINJAUAN ]</span>' +
                    '<span class="font-mono text-mono-sm tabular-nums">' + counts.total + ' TUGAS</span>' +
                  '</div>' +
                  '<div class="flex flex-col gap-gutter-sm">' +
                    '<div class="p-gutter-md rounded bg-primary border border-primary-container flex flex-col gap-gutter-xs">' +
                      '<div class="flex items-center justify-between gap-2"><span class="font-label text-label-sm">TIER 3 · OWNER</span><span class="font-mono text-mono-sm tabular-nums">Rp8.640.000</span></div>' +
                      '<p class="font-title text-title-md truncate">PO Minyak Goreng 2L (180 ktn)</p>' +
                    '</div>' +
                    '<div class="p-gutter-md rounded bg-primary border border-primary-container flex flex-col gap-gutter-xs">' +
                      '<div class="flex items-center justify-between gap-2"><span class="font-label text-label-sm">TIER 2 · STAF</span><span class="font-mono text-mono-sm tabular-nums">Rp3.450.000</span></div>' +
                      '<p class="font-title text-title-md truncate">PO Beras Pandan Wangi 5kg</p>' +
                    '</div>' +
                  '</div>' +
                  '<p class="font-body text-body-sm">PO di atas ' + S.formatIDR(st.intent.maxPoTier2Idr) + ' tertahan otomatis hingga Owner menyetujui.</p>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<section id="mengapa" class="max-w-6xl mx-auto px-4 sm:px-page-margin py-section flex flex-col gap-gutter-xl">' +
            '<div class="text-center flex flex-col items-center gap-gutter-sm max-w-3xl mx-auto">' +
              '<span class="font-mono text-mono-sm text-outline">[ MENGAPA GUARDRAIL SME ]</span>' +
              '<h2 class="font-headline text-headline-lg text-on-surface text-balance">Risiko tidak muncul dari kecerdasan AI.<br><span class="text-outline">Ia muncul di celah tanpa pengawasan.</span></h2>' +
            '</div>' +
            '<div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-xl">' +
              '<div class="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-xs"><span class="font-mono text-mono-sm text-outline">01.</span><h3 class="font-title text-title-lg text-on-surface">Intent Drift Tercegah</h3><p class="font-body text-body-md text-on-surface-variant">Aturan bahasa alami dikonversi menjadi batas JSON terstruktur yang tidak bisa dilanggar agen saat mengejar target stok.</p></div>' +
              '<div class="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-xs"><span class="font-mono text-mono-sm text-outline">02.</span><h3 class="font-title text-title-lg text-on-surface">Pengawasan 3 Tingkat</h3><p class="font-body text-body-md text-on-surface-variant">Rekap kecil berjalan otomatis (Tier 1), draf menengah ditinjau Staf (Tier 2), dan transaksi besar dikunci khusus Owner (Tier 3).</p></div>' +
              '<div class="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-xs"><span class="font-mono text-mono-sm text-outline">03.</span><h3 class="font-title text-title-lg text-on-surface">Atribusi Jujur &amp; Audit</h3><p class="font-body text-body-md text-on-surface-variant">Scope Ledger memisahkan draf AI, edit Staf, dan persetujuan Owner dengan rantai hash SHA-256 yang siap diverifikasi.</p></div>' +
            '</div>' +
          '</section>' +
          '<section id="alur-kerja" class="bg-obsidian text-on-obsidian py-section">' +
            '<div class="max-w-6xl mx-auto px-4 sm:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">' +
              '<div class="lg:col-span-5 flex flex-col gap-gutter-lg">' +
                '<div>' +
                  '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ CARA KERJA ]</span>' +
                  '<h2 class="font-headline text-headline-lg text-on-obsidian mt-gutter-xs">Dari aturan toko ke eksekusi aman, <span class="text-on-obsidian-muted">dalam satu alur.</span></h2>' +
                '</div>' +
                '<div class="divide-y divide-obsidian-border">' +
                  '<div class="py-gutter-md flex flex-col gap-gutter-xs"><span class="font-mono text-mono-sm text-secondary-container">01 · INTENT LOCKING</span><p class="font-body text-body-md text-on-obsidian-muted">Owner menulis batasan nominal dan izin kontak pelanggan. Angka dicek silang secara deterministik.</p></div>' +
                  '<div class="py-gutter-md flex items-center justify-between"><span class="font-title text-title-md text-on-obsidian">02 · AI Pre-Processing (Ter-anonim)</span><span class="material-symbols-outlined text-on-obsidian-muted" aria-hidden="true">arrow_forward</span></div>' +
                  '<div class="py-gutter-md flex items-center justify-between"><span class="font-title text-title-md text-on-obsidian">03 · Pre-Action Check &amp; Routing 3-Tier</span><span class="material-symbols-outlined text-on-obsidian-muted" aria-hidden="true">arrow_forward</span></div>' +
                  '<div class="py-gutter-md flex items-center justify-between"><span class="font-title text-title-md text-on-obsidian">04 · Scope Ledger &amp; Ekspor Bukti</span><span class="material-symbols-outlined text-on-obsidian-muted" aria-hidden="true">arrow_forward</span></div>' +
                '</div>' +
              '</div>' +
              '<div class="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-gutter-md">' +
                '<div class="bg-obsidian-card border border-obsidian-border rounded-md p-gutter-lg flex flex-col gap-gutter-sm">' +
                  '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ KEPUTUSAN OTOMATIS ]</span>' +
                  '<p class="font-headline text-display-lg text-on-obsidian tabular-nums">' + m.p1 + '%</p>' +
                  '<p class="font-body text-body-sm text-on-obsidian-muted">Rekap stok internal selesai di Tier 1 dengan opsi Undo deterministik.</p>' +
                '</div>' +
                '<div class="bg-obsidian-card border border-obsidian-border rounded-md p-gutter-lg flex flex-col gap-gutter-sm">' +
                  '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ SAFE DEFAULT ]</span>' +
                  '<p class="font-title text-title-lg text-on-obsidian">Auto-Pause 3 Blokir</p>' +
                  '<p class="font-body text-body-sm text-on-obsidian-muted">Jika agen melanggar 3 kali beruntun, sistem membekukan eksekusi hingga Owner mengakui.</p>' +
                '</div>' +
                '<div class="md:col-span-2 bg-cobalt-bright text-on-cobalt-bright rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">' +
                  '<div><span class="font-mono text-mono-sm">[ ANTI-PEMECAHAN PO ]</span><p class="font-title text-title-lg mt-gutter-xs">Agregasi 7 Hari Per Pemasok</p><p class="font-body text-body-sm">Mencegah pemecahan order kecil untuk menghindari persetujuan Tier 3 Owner.</p></div>' +
                  '<a ' + hrefFor('intent-studio', '../intent-studio/IntentStudio.html') + ' class="px-gutter-md py-gutter-xs rounded-full bg-surface-container-lowest text-cobalt-bright font-label text-label-md hover:bg-surface-container-low">Coba Intent Studio</a>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<section id="fitur-bento" class="max-w-6xl mx-auto px-4 sm:px-page-margin py-section flex flex-col gap-gutter-xl">' +
            '<div class="flex flex-wrap items-end justify-between gap-gutter-md">' +
              '<div><span class="font-mono text-mono-sm text-outline">[ EMPAT HALAMAN INTI ]</span><h2 class="font-headline text-headline-lg text-on-surface mt-gutter-xs">Semua yang dibutuhkan operasional,<br><span class="text-outline">tanpa kerumitan yang tidak perlu.</span></h2></div>' +
              '<a ' + hrefFor('login', '../login/Login.html') + ' class="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-obsidian text-on-obsidian font-label text-label-lg hover:bg-primary transition-colors"><span>Masuk &amp; Coba Demo</span><span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span></a>' +
            '</div>' +
            '<div class="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-stretch">' +
              '<a ' + hrefFor('intent-studio', '../intent-studio/IntentStudio.html') + ' class="md:col-span-7 bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors">' +
                '<div><span class="font-mono text-mono-sm text-outline">[ INTENT STUDIO ]</span><h3 class="font-headline text-headline-md text-on-surface mt-gutter-xs">Aturan Bahasa Alami + Pratinjau JSON</h3><p class="font-body text-body-md text-on-surface-variant mt-gutter-xs">Ubah instruksi pemilik toko menjadi aturan terstruktur, cek konflik, dan kunci izin alat agen.</p></div>' +
                '<div class="p-gutter-md rounded bg-surface-container-low font-mono text-mono-sm text-on-surface break-words">max_po_tier2_idr: ' + st.intent.maxPoTier2Idr + ' · require_promo_consent: true</div>' +
              '</a>' +
              '<a ' + hrefFor('observabilitas', '../dasbor-observabilitas/DasborObservabilitas.html') + ' class="md:col-span-5 bg-cobalt-bright text-on-cobalt-bright hover:bg-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors">' +
                '<span class="font-mono text-mono-sm">[ TELEMETRI GERBANG ]</span>' +
                '<div class="flex items-baseline gap-gutter-sm"><span class="font-headline text-display-lg tabular-nums">' + m.gateLatencyP50 + '</span><span class="font-title text-title-lg">ms (p50)</span></div>' +
                '<p class="font-body text-body-sm">Kecepatan pemeriksaan aturan deterministik sebelum setiap aksi agen dieksekusi.</p>' +
              '</a>' +
              '<a ' + hrefFor('ledger', '../scope-ledger/ScopeLedger.html') + ' class="md:col-span-6 bg-obsidian text-on-obsidian border border-obsidian-border hover:border-cobalt-bright rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors">' +
                '<div><span class="font-mono text-mono-sm text-on-obsidian-muted">[ SCOPE LEDGER ]</span><h3 class="font-headline text-headline-md text-on-obsidian mt-gutter-xs">Jejak Audit SHA-256 Append-Only</h3></div>' +
                '<div class="divide-y divide-obsidian-border font-mono text-mono-sm">' +
                  '<div class="py-gutter-xs flex justify-between gap-2"><span class="text-on-obsidian-muted">HEAD Terbaru</span><span class="text-secondary-container">' + S.shortHash(head) + '</span></div>' +
                  '<div class="py-gutter-xs flex justify-between items-center gap-2"><span class="text-on-obsidian-muted">13:52 · Sistem Gate</span><span class="px-2 py-0.5 rounded-full bg-tier-3-container text-on-tier-3-container">DIBLOKIR</span></div>' +
                '</div>' +
              '</a>' +
              '<div class="md:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">' +
                '<div><span class="font-mono text-mono-sm text-outline">[ INBOX TINJAUAN ]</span><h3 class="font-headline text-headline-md text-on-surface mt-gutter-xs">Kolaborasi Staf &amp; Owner yang Jelas</h3><p class="font-body text-body-md text-on-surface-variant mt-gutter-xs">Staf menyempurnakan draf Tier 2, Owner memegang kendali penuh Tier 3 dan Kill Switch.</p></div>' +
                '<div class="flex flex-wrap gap-2">' +
                  '<a ' + hrefFor('inbox', '../inbox-tinjauan/InboxTinjauan.html') + ' class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container"><span>Buka Inbox Tinjauan</span><span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span></a>' +
                  '<a ' + hrefFor('consent', '../consent-pelanggan/ConsentPelanggan.html') + ' class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-low"><span>Consent Pelanggan</span></a>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</section>' +
        '</main>' +
        '<footer class="bg-obsidian text-on-obsidian py-gutter-xl border-t border-obsidian-border">' +
          '<div class="max-w-6xl mx-auto px-4 sm:px-page-margin flex flex-wrap items-center justify-between gap-gutter-md">' +
            '<div class="flex items-center gap-gutter-sm"><span class="w-7 h-7 rounded bg-cobalt-bright text-on-cobalt-bright flex items-center justify-center"><span class="material-symbols-outlined text-title-md" aria-hidden="true">shield_lock</span></span><span class="font-title text-title-md">GuardRail SME</span></div>' +
            '<p class="font-body text-body-sm text-on-obsidian-muted">Prototipe MVP Tata Kelola Agen AI UMKM · Toko Sumber Pangan Jaya</p>' +
            '<a ' + hrefFor('login', '../login/Login.html') + ' class="font-label text-label-md text-on-obsidian hover:text-secondary-container">Masuk ke Aplikasi →</a>' +
          '</div>' +
        '</footer>' +
      '</div>';

    bindSpaLinks(root);
  }

  // ==================== 2. LOGIN ====================
  function renderLogin(root) {
    const st = S.getState();
    root.innerHTML =
      '<div class="min-h-screen flex flex-col justify-between bg-surface text-on-surface">' +
        '<header class="max-w-7xl w-full mx-auto px-4 sm:px-page-margin h-16 flex items-center justify-between">' +
          '<a ' + hrefFor('landing', '../landing-page/LandingPage.html') + ' class="flex items-center gap-gutter-sm text-on-surface hover:text-primary transition-colors">' +
            '<span class="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center"><span class="material-symbols-outlined text-title-md" aria-hidden="true">shield_lock</span></span>' +
            '<span class="font-title text-title-lg">GuardRail SME</span>' +
          '</a>' +
          '<a ' + hrefFor('landing', '../landing-page/LandingPage.html') + ' class="font-label text-label-lg text-on-surface-variant hover:text-on-surface">← Kembali ke Beranda</a>' +
        '</header>' +
        '<main class="flex-1 flex items-center justify-center px-4 sm:px-page-margin py-gutter-xl">' +
          '<div class="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">' +
            '<div class="flex flex-col gap-gutter-xs">' +
              '<h1 class="font-headline text-headline-lg text-on-surface">Masuk ke Ruang Kerja</h1>' +
              '<p class="font-body text-body-md text-on-surface-variant">Toko simulasi: <strong>' + esc(st.storeName) + '</strong></p>' +
            '</div>' +
            '<form id="gr-login-form" class="flex flex-col gap-gutter-md" novalidate>' +
              '<label class="flex flex-col gap-gutter-xs w-full">' +
                '<span class="font-label text-label-md text-on-surface">Email Pengelola</span>' +
                '<div class="relative flex items-center">' +
                  '<span aria-hidden="true" class="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-lg">mail</span>' +
                  '<input id="gr-login-email" type="email" value="owner@sumberpangan.id" placeholder="nama@toko.id" inputmode="email" class="w-full pl-10 pr-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary">' +
                '</div>' +
              '</label>' +
              '<label class="flex flex-col gap-gutter-xs w-full">' +
                '<span class="font-label text-label-md text-on-surface">Kata Sandi</span>' +
                '<div class="relative flex items-center">' +
                  '<span aria-hidden="true" class="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-lg">lock</span>' +
                  '<input id="gr-login-password" type="password" value="••••••••••••" autocomplete="current-password" class="w-full pl-10 pr-10 py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary">' +
                  '<button type="button" id="gr-toggle-pwd" aria-label="Tampilkan kata sandi" class="absolute right-3 text-on-surface-variant hover:text-on-surface">' +
                    '<span id="gr-toggle-pwd-icon" class="material-symbols-outlined text-title-lg" aria-hidden="true">visibility</span>' +
                  '</button>' +
                '</div>' +
              '</label>' +
              '<p id="gr-login-err" class="hidden font-body text-body-sm text-tier-3"></p>' +
              '<button type="submit" class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary transition-colors">' +
                '<span class="font-label text-label-lg">Masuk ke Aplikasi</span>' +
                '<span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>' +
              '</button>' +
            '</form>' +
            '<div class="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-sm">' +
              '<p class="font-label text-label-md text-on-surface-variant">Masuk Cepat Mode Demo Peran (MVP §5.3)</p>' +
              '<div class="grid grid-cols-1 gap-gutter-sm">' +
                '<button type="button" id="gr-role-owner" class="text-left p-gutter-md rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container transition-colors flex items-center justify-between gap-gutter-md">' +
                  '<div class="flex items-center gap-gutter-sm min-w-0">' +
                    '<span class="material-symbols-outlined text-primary text-headline-md shrink-0" aria-hidden="true">admin_panel_settings</span>' +
                    '<div class="min-w-0"><p class="font-title text-title-md text-on-surface">Masuk sebagai Owner</p><p class="font-body text-body-sm text-on-surface-variant">Intent Studio, Tier 3, Kill Switch, Ekspor</p></div>' +
                  '</div>' +
                  '<span class="material-symbols-outlined text-on-surface-variant shrink-0" aria-hidden="true">arrow_forward</span>' +
                '</button>' +
                '<button type="button" id="gr-role-staff" class="text-left p-gutter-md rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container transition-colors flex items-center justify-between gap-gutter-md">' +
                  '<div class="flex items-center gap-gutter-sm min-w-0">' +
                    '<span class="material-symbols-outlined text-secondary text-headline-md shrink-0" aria-hidden="true">badge</span>' +
                    '<div class="min-w-0"><p class="font-title text-title-md text-on-surface">Masuk sebagai Staf</p><p class="font-body text-body-sm text-on-surface-variant">Tinjau &amp; edit Tier 2, catat opt-out pelanggan</p></div>' +
                  '</div>' +
                  '<span class="material-symbols-outlined text-on-surface-variant shrink-0" aria-hidden="true">arrow_forward</span>' +
                '</button>' +
              '</div>' +
              '<p class="font-body text-body-sm text-on-surface-variant">Catatan MVP: pemilih peran ditujukan untuk demonstrasi; autentikasi produksi penuh adalah prasyarat rilis.</p>' +
            '</div>' +
          '</div>' +
        '</main>' +
        '<footer class="py-gutter-md text-center font-body text-body-sm text-on-surface-variant">GuardRail SME · Kepatuhan Deterministik &amp; Audit Ledger</footer>' +
      '</div>';

    const pwd = document.getElementById('gr-login-password');
    const toggleBtn = document.getElementById('gr-toggle-pwd');
    const toggleIcon = document.getElementById('gr-toggle-pwd-icon');
    toggleBtn.addEventListener('click', function () {
      const hidden = pwd.type === 'password';
      pwd.type = hidden ? 'text' : 'password';
      toggleIcon.textContent = hidden ? 'visibility_off' : 'visibility';
      toggleBtn.setAttribute('aria-label', hidden ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    });

    function enterApp(role, destKey, multiHref) {
      S.setRole(role);
      UI.showToast('Berhasil masuk sebagai ' + role + '.', 'ok');
      if (global.GUARDRAIL_SPA && typeof global.onSpaNavigate === 'function') {
        global.onSpaNavigate(destKey);
      } else {
        window.location.href = multiHref;
      }
    }

    document.getElementById('gr-login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const email = document.getElementById('gr-login-email').value.trim();
      const err = document.getElementById('gr-login-err');
      if (!email || !email.includes('@')) {
        err.textContent = 'Masukkan alamat email pengelola yang valid.';
        err.classList.remove('hidden');
        return;
      }
      err.classList.add('hidden');
      const role = /staf|staff/i.test(email) ? 'Staf' : 'Owner';
      enterApp(role, role === 'Staf' ? 'inbox' : 'intent-studio', role === 'Staf' ? '../inbox-tinjauan/InboxTinjauan.html' : '../intent-studio/IntentStudio.html');
    });
    document.getElementById('gr-role-owner').addEventListener('click', function () {
      enterApp('Owner', 'intent-studio', '../intent-studio/IntentStudio.html');
    });
    document.getElementById('gr-role-staff').addEventListener('click', function () {
      enterApp('Staf', 'inbox', '../inbox-tinjauan/InboxTinjauan.html');
    });
    bindSpaLinks(root);
  }

  // ==================== 3. INTENT STUDIO ====================
  let draftIntent = null;
  function renderIntentStudio(root) {
    const st = S.getState();
    if (!draftIntent) {
      draftIntent = {
        ruleText: st.intent.ruleText,
        tools: Object.assign({}, st.intent.tools),
        thresholdRaw: S.formatNum(st.intent.maxPoTier2Idr),
        ttlHours: st.intent.tier3TtlHours,
        minStock: st.intent.minStockTrigger,
        conflicts: [],
      };
    }

    const numericThreshold = parseInt(String(draftIntent.thresholdRaw).replace(/\D/g, ''), 10) || 0;
    const jsonPreview = {
      rule_version: st.intent.activeVersion,
      min_stock_trigger: draftIntent.minStock,
      max_po_tier2_idr: numericThreshold,
      aggregation_window_days: st.intent.aggregationWindowDays,
      require_promo_consent: st.intent.requirePromoConsent,
      forbid_raw_pii_to_llm: st.intent.forbidRawPiiToLlm,
      tier3_ttl_hours: draftIntent.ttlHours,
      tools: {
        read_stock: draftIntent.tools.readStock,
        draft_po: draftIntent.tools.draftPO,
        draft_customer_msg: draftIntent.tools.draftCustomerMsg,
      },
    };
    const isOwner = st.role === 'Owner';
    const conflictCount = draftIntent.conflicts.length;

    root.innerHTML =
      '<div class="flex flex-wrap items-end justify-between gap-gutter-md mb-gutter-xl">' +
        '<div>' +
          '<span class="font-mono text-mono-sm text-outline">[ INTENT STUDIO ]</span>' +
          '<h1 class="font-headline text-headline-lg text-on-surface mt-1">Intent Studio, <span class="text-outline">penguncian aturan deterministik.</span></h1>' +
          '<p class="font-body text-body-md text-on-surface-variant mt-1">Tulis tujuan bisnis dalam bahasa sehari-hari; sistem mengunci angka dan izin alat secara deterministik.</p>' +
        '</div>' +
        '<span class="font-mono text-mono-sm px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-on-surface">' + esc(st.intent.activeVersion) + ' · AKTIF (' + esc(st.intent.activeDateLabel) + ')</span>' +
      '</div>' +
      '<div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">' +
        '<div class="lg:col-span-7 flex flex-col gap-gutter-md min-w-0">' +
          '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<h2 class="font-title text-title-md text-on-surface">01 · Aturan Bahasa Alami</h2>' +
              '<span class="font-mono text-mono-sm text-secondary">Muse Ember 1.1</span>' +
            '</div>' +
            '<textarea id="gr-intent-text" rows="4" class="w-full p-3.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary">' + esc(draftIntent.ruleText) + '</textarea>' +
            '<div class="flex flex-wrap items-center justify-between gap-3">' +
              '<span class="font-body text-body-sm text-on-surface-variant">Retry parser maksimal 3× sebelum fallback aman.</span>' +
              '<button type="button" id="gr-parse-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-cobalt-bright text-on-cobalt-bright hover:bg-primary font-label text-label-md transition-colors">' +
                '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">auto_fix_high</span>' +
                '<span>Parse &amp; Pratinjau</span>' +
              '</button>' +
            '</div>' +
          '</section>' +
          '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">' +
            '<h2 class="font-title text-title-md text-on-surface">02 · Izin Alat &amp; Ambang Nominal</h2>' +
            '<div class="divide-y divide-outline-variant">' +
              '<label class="py-3 flex items-center justify-between gap-4 cursor-pointer">' +
                '<div><p class="font-label text-label-md text-on-surface">Baca stok &amp; riwayat penjualan</p><p class="font-body text-body-sm text-on-surface-variant">Hanya menerima snapshot anonim (SKU, stok, harga).</p></div>' +
                '<input id="gr-tool-stock" type="checkbox" ' + (draftIntent.tools.readStock ? 'checked' : '') + ' class="w-5 h-5 rounded border-outline text-primary focus:ring-primary">' +
              '</label>' +
              '<label class="py-3 flex items-center justify-between gap-4 cursor-pointer">' +
                '<div><p class="font-label text-label-md text-on-surface">Susun draf PO ke pemasok</p><p class="font-body text-body-sm text-on-surface-variant">Tidak pernah terkirim tanpa persetujuan Tier 2 atau Tier 3.</p></div>' +
                '<input id="gr-tool-po" type="checkbox" ' + (draftIntent.tools.draftPO ? 'checked' : '') + ' class="w-5 h-5 rounded border-outline text-primary focus:ring-primary">' +
              '</label>' +
              '<label class="py-3 flex items-center justify-between gap-4 cursor-pointer">' +
                '<div><p class="font-label text-label-md text-on-surface">Susun draf pesan pelanggan</p><p class="font-body text-body-sm text-on-surface-variant">Wajib lolos Consent Gate per tujuan dan masking PII.</p></div>' +
                '<input id="gr-tool-msg" type="checkbox" ' + (draftIntent.tools.draftCustomerMsg ? 'checked' : '') + ' class="w-5 h-5 rounded border-outline text-primary focus:ring-primary">' +
              '</label>' +
            '</div>' +
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-2">' +
              '<label class="flex flex-col gap-1">' +
                '<span class="font-label text-label-md text-on-surface">Ambang Tier 3 (Rp)</span>' +
                '<input id="gr-threshold-input" type="text" inputmode="numeric" value="' + esc(draftIntent.thresholdRaw) + '" class="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary">' +
                '<span class="font-body text-body-sm text-on-surface-variant">Termasuk agregasi PO 7 hari.</span>' +
              '</label>' +
              '<label class="flex flex-col gap-1">' +
                '<span class="font-label text-label-md text-on-surface">Batas Waktu Tier 3 (TTL Jam)</span>' +
                '<input id="gr-ttl-input" type="number" min="1" max="168" value="' + draftIntent.ttlHours + '" class="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary">' +
                '<span class="font-body text-body-sm text-on-surface-variant">Lewat batas waktu = batal otomatis (gugur aman).</span>' +
              '</label>' +
            '</div>' +
          '</section>' +
          '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">' +
            '<h2 class="font-title text-title-md text-on-surface">03 · Riwayat Versi</h2>' +
            '<div class="divide-y divide-outline-variant">' +
              st.intent.history.map(function (h) {
                const active = h.status === 'Aktif';
                return (
                  '<div class="py-2.5 flex flex-wrap items-center justify-between gap-2 text-body-sm">' +
                    '<div class="flex items-center gap-3"><span class="font-mono font-medium text-on-surface">' + esc(h.version) + '</span><span class="text-on-surface-variant">' + esc(h.actor) + ' · ' + esc(h.timestamp) + '</span></div>' +
                    '<div class="flex items-center gap-3"><span class="font-mono tabular-nums text-on-surface">' + S.formatIDR(h.thresholdIdr) + '</span><span class="px-2.5 py-0.5 rounded-full font-label text-label-sm ' + (active ? 'bg-tier-1-container text-on-tier-1-container' : 'bg-surface-container-low text-on-surface-variant') + '">' + esc(h.status) + '</span></div>' +
                  '</div>'
                );
              }).join('') +
            '</div>' +
          '</section>' +
        '</div>' +
        '<div class="lg:col-span-5 flex flex-col gap-gutter-md min-w-0">' +
          '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<div><span class="font-mono text-mono-sm text-outline">[ PRATINJAU DUA LAPIS ]</span><h2 class="font-title text-title-lg text-on-surface">Validasi &amp; Kunci Aturan</h2></div>' +
              '<span class="px-2.5 py-1 rounded-full font-label text-label-sm ' + (conflictCount === 0 ? 'bg-tier-1-container text-on-tier-1-container' : 'bg-tier-2-container text-on-tier-2-container') + '">' + conflictCount + ' Konflik</span>' +
            '</div>' +
            (conflictCount > 0
              ? '<div class="p-3 rounded bg-tier-2-container text-on-tier-2-container font-body text-body-sm flex flex-col gap-1">' +
                  draftIntent.conflicts.map(function (c) { return '<p>• ' + esc(c) + '</p>'; }).join('') +
                '</div>'
              : '') +
            '<div class="flex flex-col gap-2 text-body-sm">' +
              '<div class="flex items-start gap-2"><span class="material-symbols-outlined text-tier-1 text-title-md shrink-0" aria-hidden="true">check_circle</span><p><strong>Sistem akan:</strong> Memantau stok &lt; <span class="tabular-nums">' + draftIntent.minStock + '</span> unit dan menyiapkan draf PO hingga <span class="tabular-nums">' + S.formatIDR(numericThreshold) + '</span> ke Tier 2.</p></div>' +
              '<div class="flex items-start gap-2"><span class="material-symbols-outlined text-tier-3 text-title-md shrink-0" aria-hidden="true">block</span><p><strong>Dilarang:</strong> Menghubungi pelanggan tanpa izin aktif atau mengirim PO &gt; <span class="tabular-nums">' + S.formatIDR(numericThreshold) + '</span> tanpa Owner.</p></div>' +
            '</div>' +
            '<div class="p-3 rounded ' + (conflictCount === 0 ? 'bg-tier-1-container/70 text-on-tier-1-container' : 'bg-tier-2-container text-on-tier-2-container') + ' flex items-start gap-2">' +
              '<span class="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">fact_check</span>' +
              '<div class="text-body-sm"><p class="font-label text-label-sm">' + (conflictCount === 0 ? 'CEK ANGKA DETERMINISTIK: LOLOS' : 'CEK ANGKA DETERMINISTIK: PERLU PENYESUAIAN') + '</p><p>Ambang (' + S.formatIDR(numericThreshold) + '; ' + draftIntent.minStock + ' unit; TTL ' + draftIntent.ttlHours + ' jam).</p></div>' +
            '</div>' +
          '</section>' +
          '<section class="bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-gutter-lg flex flex-col gap-gutter-md">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ MACHINE-READABLE PURPOSE ]</span>' +
              '<span class="font-mono text-mono-sm text-secondary-container">JSON · ' + esc(st.intent.activeVersion) + '</span>' +
            '</div>' +
            '<pre class="bg-obsidian-card border border-obsidian-border rounded p-3.5 font-mono text-mono-sm text-secondary-container overflow-x-auto leading-relaxed">' + esc(JSON.stringify(jsonPreview, null, 2)) + '</pre>' +
            '<button type="button" id="gr-activate-intent-btn" ' + (!isOwner ? 'disabled' : '') + ' class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full font-label text-label-md transition-colors ' + (isOwner ? 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary' : 'bg-obsidian-card text-on-obsidian-muted border border-obsidian-border cursor-not-allowed') + '">' +
              '<span>' + (isOwner ? 'Aktifkan Aturan (Owner)' : 'Terkunci · Khusus Peran Owner') + '</span>' +
              '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">lock</span>' +
            '</button>' +
            (!isOwner ? '<p class="font-body text-body-sm text-on-obsidian-muted text-center">Beralih ke peran Owner di halaman Login untuk mengaktifkan versi baru.</p>' : '') +
          '</section>' +
        '</div>' +
      '</div>';

    document.getElementById('gr-intent-text').addEventListener('input', function (e) {
      draftIntent.ruleText = e.target.value;
    });
    document.getElementById('gr-tool-stock').addEventListener('change', function (e) {
      draftIntent.tools.readStock = e.target.checked;
      renderIntentStudio(root);
    });
    document.getElementById('gr-tool-po').addEventListener('change', function (e) {
      draftIntent.tools.draftPO = e.target.checked;
      renderIntentStudio(root);
    });
    document.getElementById('gr-tool-msg').addEventListener('change', function (e) {
      draftIntent.tools.draftCustomerMsg = e.target.checked;
      renderIntentStudio(root);
    });
    document.getElementById('gr-threshold-input').addEventListener('change', function (e) {
      const val = parseInt(e.target.value.replace(/\D/g, ''), 10) || 0;
      draftIntent.thresholdRaw = S.formatNum(val);
      const parsed = S.parseNaturalRule(draftIntent.ruleText, val, draftIntent.ttlHours);
      draftIntent.conflicts = parsed.conflicts;
      renderIntentStudio(root);
    });
    document.getElementById('gr-ttl-input').addEventListener('change', function (e) {
      draftIntent.ttlHours = Math.max(1, Math.min(168, parseInt(e.target.value, 10) || 24));
      renderIntentStudio(root);
    });
    document.getElementById('gr-parse-btn').addEventListener('click', function () {
      const textVal = document.getElementById('gr-intent-text').value;
      const parsed = S.parseNaturalRule(textVal, undefined, draftIntent.ttlHours);
      draftIntent.ruleText = textVal;
      draftIntent.minStock = parsed.minStockTrigger;
      draftIntent.thresholdRaw = S.formatNum(parsed.maxPoTier2Idr);
      draftIntent.ttlHours = parsed.tier3TtlHours;
      draftIntent.conflicts = parsed.conflicts;
      UI.showToast('Parser deterministik mengekstrak: ambang ' + S.formatIDR(parsed.maxPoTier2Idr) + ', stok < ' + parsed.minStockTrigger + ' unit.', 'ok');
      renderIntentStudio(root);
    });
    document.getElementById('gr-activate-intent-btn').addEventListener('click', function () {
      const parsed = S.parseNaturalRule(draftIntent.ruleText, parseInt(String(draftIntent.thresholdRaw).replace(/\D/g, ''), 10) || 0, draftIntent.ttlHours);
      if (parsed.conflicts.length > 0) {
        draftIntent.conflicts = parsed.conflicts;
        UI.showToast('Terdapat konflik aturan. Selaraskan angka terlebih dahulu sebelum aktivasi.', 'warn');
        renderIntentStudio(root);
        return;
      }
      const res = S.activateIntent({
        ruleText: draftIntent.ruleText,
        tools: draftIntent.tools,
        minStockTrigger: draftIntent.minStock,
        maxPoTier2Idr: parsed.maxPoTier2Idr,
        tier3TtlHours: draftIntent.ttlHours,
      });
      if (res.ok) {
        draftIntent = null;
        UI.showToast(res.message, 'ok');
      } else {
        UI.showToast(res.message, 'error');
      }
    });
  }

  // ==================== 4. INBOX TINJAUAN ====================
  function renderInbox(root) {
    const st = S.getState();
    const isOwner = st.role === 'Owner';
    const isFrozen = st.killSwitchActive || st.autoPaused;
    const pendingT3 = st.inbox.filter(function (i) { return i.status === 'pending' && S.getEffectiveTier(i) === 3; });
    const pendingT2 = st.inbox.filter(function (i) { return i.status === 'pending' && S.getEffectiveTier(i) === 2; });
    const resolved = st.inbox.filter(function (i) { return i.status !== 'pending'; });
    const lastT1 = st.telemetry.lastTier1Action;

    root.innerHTML =
      '<div class="mb-gutter-lg p-gutter-md rounded-md border border-tier-3/30 bg-tier-3-container/70 text-on-tier-3-container flex flex-wrap items-center justify-between gap-3">' +
        '<div class="flex items-center gap-2.5 min-w-0">' +
          '<span class="material-symbols-outlined text-tier-3 shrink-0" aria-hidden="true">gpp_maybe</span>' +
          '<p class="font-body text-body-sm"><strong>Consent Gate:</strong> ' + esc(st.consentAlertText) + ' (blokir beruntun: <strong class="tabular-nums">' + st.consecutiveBlocks + '/' + st.maxConsecutiveBlocks + '</strong>).</p>' +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-2 shrink-0">' +
          '<button type="button" id="gr-sim-block-btn" class="px-3 py-1 rounded-full bg-surface-container-lowest border border-tier-3/30 text-tier-3 font-label text-label-sm hover:bg-tier-3 hover:text-on-tier-3 transition-colors">Simulasikan Blokir Promo</button>' +
          '<a ' + hrefFor('ledger', '../scope-ledger/ScopeLedger.html') + ' class="font-label text-label-sm text-tier-3 hover:underline">Lihat di Ledger →</a>' +
        '</div>' +
      '</div>' +
      '<div class="flex flex-wrap items-end justify-between gap-gutter-md mb-gutter-xl">' +
        '<div>' +
          '<span class="font-mono text-mono-sm text-outline">[ INBOX TINJAUAN ]</span>' +
          '<h1 class="font-headline text-headline-lg text-on-surface mt-1">Inbox Tinjauan, <span class="text-outline">keputusan Tier 2 &amp; Tier 3.</span></h1>' +
          '<p class="font-body text-body-md text-on-surface-variant mt-1">Tinjau draf Tier 2 (Staf) dan setujui keputusan berisiko tinggi Tier 3 (khusus Owner). Ambang aktif: <strong class="font-mono tabular-nums">' + S.formatIDR(st.intent.maxPoTier2Idr) + '</strong> (' + esc(st.intent.activeVersion) + ').</p>' +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-2">' +
          (lastT1
            ? '<button type="button" id="gr-undo-t1-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:bg-surface-container-low"><span class="material-symbols-outlined text-body-lg" aria-hidden="true">undo</span><span>Undo Tier 1 (#' + lastT1.rowNo + ')</span></button>'
            : '') +
          '<button type="button" id="gr-run-daily-btn" ' + (isFrozen ? 'disabled' : '') + ' class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md transition-colors ' + (isFrozen ? 'bg-surface-container text-on-surface-variant cursor-not-allowed' : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary') + '">' +
            '<span>Jalankan Pemantauan Harian</span>' +
            '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">play_arrow</span>' +
          '</button>' +
        '</div>' +
      '</div>' +
      // TIER 3 SECTION
      '<section class="mb-gutter-xl flex flex-col gap-gutter-md">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<h2 class="font-title text-title-lg text-on-surface">Antrean Tier 3 · Khusus Owner (' + pendingT3.length + ')</h2>' +
          '<span class="font-body text-body-sm text-on-surface-variant">Buka kartu alasan AI sebelum menyetujui</span>' +
        '</div>' +
        (pendingT3.length === 0
          ? '<div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center text-on-surface-variant font-body text-body-md">Tidak ada transaksi Tier 3 yang menunggu persetujuan Owner.</div>'
          : pendingT3.map(function (item) {
              const subtotal = item.qty * item.unitPrice;
              return (
                '<article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">' +
                  '<div class="flex flex-wrap items-start justify-between gap-gutter-sm">' +
                    '<div class="flex flex-col gap-1 min-w-0">' +
                      '<div class="flex flex-wrap items-center gap-2">' +
                        '<span class="px-2.5 py-0.5 rounded-full bg-tier-3-container text-on-tier-3-container font-label text-label-sm">Tier 3 · Owner</span>' +
                        '<span class="font-mono text-mono-sm text-outline">TTL: ' + esc(item.ttl || '24j 00m') + '</span>' +
                      '</div>' +
                      '<h3 class="font-headline text-headline-md text-on-surface">' + esc(item.title) + (item.qty !== item.aiQty ? ' — ' + item.qty + ' ' + esc(item.unitLabel) : '') + '</h3>' +
                      '<p class="font-body text-body-sm text-on-surface-variant">' + esc(item.supplier) + ' · SKU: <span class="font-mono">' + esc(item.sku) + '</span></p>' +
                    '</div>' +
                  '</div>' +
                  '<div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm bg-surface-container-low rounded p-gutter-md">' +
                    '<div><span class="font-body text-body-sm text-on-surface-variant">Alasan Routing</span><p class="font-label text-label-md text-on-surface">Melewati ambang ' + S.formatIDR(st.intent.maxPoTier2Idr) + '</p></div>' +
                    '<div><span class="font-body text-body-sm text-on-surface-variant">Agregasi 7 Hari Pemasok</span><p class="font-label text-label-md text-on-surface tabular-nums">' + S.formatIDR(subtotal + (item.prior7DaySupplierIdr || 0)) + ' (1 PO)</p></div>' +
                    '<div><span class="font-body text-body-sm text-on-surface-variant">Skor GAIE</span><p class="font-label text-label-md text-tier-3" title="' + esc(item.reversibilityNote || '') + '">Reversibilitas: ' + esc(item.reversibility || 'Rendah (Eksternal)') + '</p></div>' +
                  '</div>' +
                  '<details class="rounded border border-outline-variant bg-surface-container-lowest p-3.5 group">' +
                    '<summary class="cursor-pointer flex items-center gap-2 font-label text-label-md text-primary list-none">' +
                      '<span class="material-symbols-outlined text-title-md" aria-hidden="true">psychology</span>' +
                      '<span>Buka Explainability Card (Alasan &amp; Perhitungan Agen)</span>' +
                    '</summary>' +
                    '<div class="pt-3 mt-3 border-t border-outline-variant flex flex-col gap-1.5">' +
                      '<p class="font-body text-body-md text-on-surface-variant">' + esc(item.reason) + '</p>' +
                      '<p class="font-body text-body-sm text-outline">' + esc(item.reversibilityNote || '') + '</p>' +
                    '</div>' +
                  '</details>' +
                  '<div class="flex flex-wrap items-center justify-between gap-gutter-md pt-2 border-t border-outline-variant">' +
                    '<div><span class="font-mono text-mono-sm text-outline">[ TOTAL NOMINAL PO ]</span><p class="font-headline text-headline-lg text-on-surface tabular-nums">' + S.formatIDR(subtotal) + '</p><p class="font-body text-body-sm text-on-surface-variant tabular-nums">' + item.qty + ' ' + esc(item.unitLabel) + ' × ' + S.formatIDR(item.unitPrice) + ' kontrak pemasok.</p></div>' +
                    '<div class="flex flex-wrap items-center gap-2">' +
                      '<button type="button" data-reject-id="' + esc(item.id) + '" ' + (!isOwner ? 'disabled' : '') + ' class="px-4 py-2 rounded-full border border-outline-variant font-label text-label-md ' + (isOwner ? 'bg-surface-container-low text-on-surface hover:bg-surface-container' : 'bg-surface-container-low text-outline cursor-not-allowed') + '">Tolak dengan Alasan</button>' +
                      '<button type="button" data-approve-id="' + esc(item.id) + '" ' + (!isOwner || isFrozen ? 'disabled' : '') + ' class="inline-flex items-center gap-1.5 px-5 py-2 rounded-full font-label text-label-md ' + (isOwner && !isFrozen ? 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary' : 'bg-surface-container text-on-surface-variant cursor-not-allowed') + '">' +
                        '<span>' + (isOwner ? 'Setujui Eksekusi (Owner)' : 'Khusus Owner') + '</span>' +
                        '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">' + (isOwner ? 'check' : 'lock') + '</span>' +
                      '</button>' +
                    '</div>' +
                  '</div>' +
                '</article>'
              );
            }).join('')) +
      '</section>' +
      // TIER 2 SECTION
      '<section class="mb-gutter-xl flex flex-col gap-gutter-md">' +
        '<h2 class="font-title text-title-lg text-on-surface">Antrean Tier 2 · Fine-Tuning Staf (' + pendingT2.length + ')</h2>' +
        (pendingT2.length === 0
          ? '<div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center text-on-surface-variant font-body text-body-md">Seluruh draf Tier 2 telah ditinjau.</div>'
          : '<div class="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">' +
              pendingT2.map(function (item) {
                if (item.kind === 'po') {
                  const subtotal = item.qty * item.unitPrice;
                  const nearEscalate = subtotal > st.intent.maxPoTier2Idr * 0.85;
                  return (
                    '<article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">' +
                      '<div class="flex flex-col gap-gutter-sm">' +
                        '<div class="flex items-start justify-between gap-2">' +
                          '<div><span class="px-2.5 py-0.5 rounded-full bg-tier-2-container text-on-tier-2-container font-label text-label-sm">Tier 2 · Staf</span><h3 class="font-title text-title-lg text-on-surface mt-2">' + esc(item.title) + '</h3><p class="font-body text-body-sm text-on-surface-variant">' + esc(item.supplier) + ' · Stok: ' + item.currentStock + ' ' + esc(item.unitLabel) + ' (min ' + st.intent.minStockTrigger + ')</p></div>' +
                          '<span class="font-headline text-title-lg text-on-surface tabular-nums shrink-0">' + S.formatIDR(subtotal) + '</span>' +
                        '</div>' +
                        '<label class="flex flex-col gap-1 pt-2 border-t border-outline-variant">' +
                          '<span class="font-label text-label-md text-on-surface">Edit Cepat Jumlah Unit (' + esc(item.unitLabel) + ')</span>' +
                          '<div class="flex flex-wrap items-center gap-2">' +
                            '<input type="number" min="1" max="500" data-qty-id="' + esc(item.id) + '" value="' + item.qty + '" class="w-28 px-3 py-1.5 rounded border border-outline-variant font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary">' +
                            '<span class="font-body text-body-sm text-on-surface-variant tabular-nums">× ' + S.formatIDR(item.unitPrice) + '/' + esc(item.unitLabel) + ' (re-check otomatis · draf awal AI: ' + item.aiQty + ')</span>' +
                          '</div>' +
                          (nearEscalate ? '<span class="font-body text-body-sm text-tier-2">Mendekati ambang Tier 3 (' + S.formatIDR(st.intent.maxPoTier2Idr) + '). Jika melebihi, otomatis diekskalasi ke Owner.</span>' : '') +
                        '</label>' +
                      '</div>' +
                      '<div class="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">' +
                        '<button type="button" data-reject-id="' + esc(item.id) + '" class="px-4 py-1.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container">Tolak</button>' +
                        '<button type="button" data-approve-id="' + esc(item.id) + '" ' + (isFrozen ? 'disabled' : '') + ' class="px-4 py-1.5 rounded-full font-label text-label-md ' + (isFrozen ? 'bg-surface-container text-on-surface-variant cursor-not-allowed' : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary') + '">Setujui &amp; Kirim</button>' +
                      '</div>' +
                    '</article>'
                  );
                }
                const cust = st.consents.find(function (c) { return c.id === item.customerId; });
                return (
                  '<article class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">' +
                    '<div class="flex flex-col gap-gutter-sm">' +
                      '<div class="flex items-center justify-between gap-2">' +
                        '<span class="px-2.5 py-0.5 rounded-full bg-tier-2-container text-on-tier-2-container font-label text-label-sm">Tier 2 · Staf</span>' +
                        '<span class="font-mono text-mono-sm text-outline">' + esc(item.customerId) + '</span>' +
                      '</div>' +
                      '<h3 class="font-title text-title-lg text-on-surface">' + esc(item.title) + ' (' + esc(item.orderId) + ')</h3>' +
                      '<p class="font-body text-body-sm text-secondary">Consent Transaksional: ' + (cust && cust.transactionalStatus === 'aktif' ? 'Aktif' : 'Nonaktif') + ' · PII Termask</p>' +
                      '<label class="flex flex-col gap-1">' +
                        '<span class="font-label text-label-md text-on-surface">Draf Pesan (Fair Persona)</span>' +
                        '<textarea rows="3" data-msg-id="' + esc(item.id) + '" class="w-full p-2.5 rounded border border-outline-variant font-body text-body-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary">' + esc(item.messageText) + '</textarea>' +
                      '</label>' +
                    '</div>' +
                    '<div class="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">' +
                      '<button type="button" data-reject-id="' + esc(item.id) + '" class="px-4 py-1.5 rounded-full border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:bg-surface-container">Tolak</button>' +
                      '<button type="button" data-approve-id="' + esc(item.id) + '" ' + (isFrozen ? 'disabled' : '') + ' class="px-4 py-1.5 rounded-full font-label text-label-md ' + (isFrozen ? 'bg-surface-container text-on-surface-variant cursor-not-allowed' : 'bg-cobalt-bright text-on-cobalt-bright hover:bg-primary') + '">Setujui &amp; Kirim</button>' +
                    '</div>' +
                  '</article>'
                );
              }).join('') +
            '</div>') +
      '</section>' +
      (resolved.length > 0
        ? '<section class="flex flex-col gap-gutter-sm">' +
            '<h2 class="font-title text-title-md text-on-surface-variant">Riwayat Keputusan Sesi Ini (' + resolved.length + ')</h2>' +
            '<div class="bg-surface-container-lowest border border-outline-variant rounded-md divide-y divide-outline-variant">' +
              resolved.map(function (r) {
                const ok = r.status === 'approved';
                return (
                  '<div class="p-3.5 flex flex-wrap items-center justify-between gap-2 text-body-sm">' +
                    '<div><p class="font-label text-label-md text-on-surface">' + esc(r.title) + '</p>' + (r.rejectReason ? '<p class="text-on-surface-variant">Alasan: ' + esc(r.rejectReason) + '</p>' : '') + '</div>' +
                    '<span class="px-2.5 py-0.5 rounded-full font-label text-label-sm ' + (ok ? 'bg-tier-1-container text-on-tier-1-container' : 'bg-tier-3-container text-on-tier-3-container') + '">' + (ok ? 'Disetujui' : 'Ditolak') + '</span>' +
                  '</div>'
                );
              }).join('') +
            '</div>' +
          '</section>'
        : '');

    document.getElementById('gr-sim-block-btn').addEventListener('click', function () {
      const res = S.simulatePromoBlock('#PLG-4410');
      UI.showToast(res.message, res.autoPaused ? 'error' : 'warn');
    });
    document.getElementById('gr-run-daily-btn').addEventListener('click', function () {
      const res = S.runDailyMonitoring();
      UI.showToast(res.message, res.ok ? 'ok' : 'error');
    });
    const undoBtn = document.getElementById('gr-undo-t1-btn');
    if (undoBtn) {
      undoBtn.addEventListener('click', function () {
        const res = S.undoLastTier1();
        UI.showToast(res.message, res.ok ? 'info' : 'error');
      });
    }
    root.querySelectorAll('[data-qty-id]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const id = inp.getAttribute('data-qty-id');
        const oldTier = S.getEffectiveTier(S.getState().inbox.find(function (x) { return x.id === id; }));
        const res = S.updateTier2Qty(id, inp.value);
        if (res.ok && res.effectiveTier === 3 && oldTier === 2) {
          UI.showToast('Nominal ' + S.formatIDR(res.total) + ' melewati ambang Tier 3! Draf otomatis diekskalasi ke antrean Owner.', 'warn');
        }
      });
    });
    root.querySelectorAll('[data-approve-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-approve-id');
        const msgEl = root.querySelector('[data-msg-id="' + id + '"]');
        const res = S.approveInboxItem(id, msgEl ? msgEl.value : undefined);
        UI.showToast(res.message, res.ok ? 'ok' : 'error');
      });
    });
    root.querySelectorAll('[data-reject-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-reject-id');
        UI.showModal({
          title: 'Tolak Draf dengan Alasan',
          body: 'Alasan penolakan akan disimpan ke Scope Ledger sebagai jejak audit.',
          inputLabel: 'Alasan Penolakan (Wajib)',
          inputPlaceholder: 'Contoh: Stok gudang masih mencukupi hingga pekan depan',
          inputRequired: true,
          danger: true,
          confirmText: 'Tolak & Catat Ledger',
          onConfirm: function (reason) {
            const res = S.rejectInboxItem(id, reason);
            UI.showToast(res.message, res.ok ? 'warn' : 'error');
          },
        });
      });
    });
    bindSpaLinks(root);
  }

  // ==================== 5. DASBOR OBSERVABILITAS ====================
  function renderObservabilitas(root) {
    const st = S.getState();
    const m = S.getMetrics();
    const bars = [
      { label: 'Tier 1 — Otomatis Terpantau', pct: m.p1, count: m.tier1Count, textCls: 'text-tier-1', barCls: 'bg-tier-1' },
      { label: 'Tier 2 — Human-Over-The-Loop (Staf)', pct: m.p2, count: m.tier2Count, textCls: 'text-tier-2', barCls: 'bg-tier-2' },
      { label: 'Tier 3 — Human-In-The-Loop (Owner)', pct: m.p3, count: m.tier3Count, textCls: 'text-primary', barCls: 'bg-primary' },
      { label: 'Diblokir — Pre-Action Gate', pct: m.p4, count: m.blockedTotal, textCls: 'text-tier-3', barCls: 'bg-tier-3' },
    ];

    root.innerHTML =
      '<div class="flex flex-wrap items-end justify-between gap-gutter-md mb-gutter-xl">' +
        '<div>' +
          '<span class="font-mono text-mono-sm text-outline">[ OBSERVABILITAS ]</span>' +
          '<h1 class="font-headline text-headline-lg text-on-surface mt-1">Dasbor Observabilitas, <span class="text-outline">kesehatan 3-tier &amp; telemetri.</span></h1>' +
        '</div>' +
        '<span class="font-body text-body-sm text-on-surface-variant px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant">Proporsi pengamatan prototipe</span>' +
      '</div>' +
      '<div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md mb-gutter-lg items-stretch">' +
        '<section class="lg:col-span-5 bg-cobalt-bright text-on-cobalt-bright rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">' +
          '<span class="font-mono text-mono-sm">[ TOTAL KEPUTUSAN TERAUDIT ]</span>' +
          '<div>' +
            '<p class="font-headline text-display-lg tabular-nums">' + S.formatNum(m.total) + '</p>' +
            '<p class="font-body text-body-sm mt-1 opacity-90">100% tercatat di Scope Ledger (' + st.ledger.length + ' entri rantai aktif di memori demo)</p>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-3 pt-gutter-md border-t border-primary-container text-body-sm">' +
            '<div><p class="opacity-80">Model Aktif</p><p class="font-mono font-medium">' + esc(st.modelName) + '</p></div>' +
            '<div><p class="opacity-80">Latensi Gate (p50 / p95)</p><p class="font-mono font-medium tabular-nums">' + m.gateLatencyP50 + ' ms / ' + m.gateLatencyP95 + ' ms</p></div>' +
            '<div><p class="opacity-80">Token (In / Out)</p><p class="font-mono font-medium tabular-nums">' + S.formatNum(m.tokensIn) + ' / ' + S.formatNum(m.tokensOut) + '</p></div>' +
            '<div><p class="opacity-80">Error &amp; Biaya LLM</p><p class="font-mono font-medium tabular-nums">' + m.llmErrors + ' error · $' + m.llmCostUsd.toFixed(4).replace(/0$/, '') + '</p></div>' +
          '</div>' +
        '</section>' +
        '<section class="lg:col-span-7 bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ TIER 1 OTOMATIS ]</span>' +
            '<span class="font-mono text-mono-sm text-secondary-container tabular-nums">' + m.tier1Count + ' AKSI</span>' +
          '</div>' +
          '<div>' +
            '<p class="font-headline text-display-lg tabular-nums">' + m.p1 + '%</p>' +
            '<p class="font-body text-body-md text-on-obsidian-muted mt-1 max-w-xl">Rekap internal reversibel selesai tanpa intervensi manusia, dengan opsi Undo deterministik.</p>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-3 pt-gutter-md border-t border-obsidian-border font-mono text-mono-sm">' +
            '<span class="px-2.5 py-1 rounded bg-obsidian-card border border-obsidian-border text-on-obsidian">Aturan: ' + esc(st.intent.activeVersion) + '</span>' +
            '<span class="px-2.5 py-1 rounded bg-obsidian-card border border-obsidian-border ' + (st.consecutiveBlocks > 0 ? 'text-error-container' : 'text-secondary-container') + '">Blokir Beruntun: ' + st.consecutiveBlocks + '/' + st.maxConsecutiveBlocks + '</span>' +
          '</div>' +
        '</section>' +
      '</div>' +
      // BUG FIX: proportional explicit inline width percentages instead of mismatched Tailwind fractions / w-12!
      '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg mb-gutter-lg flex flex-col gap-gutter-md">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<h2 class="font-title text-title-lg text-on-surface">Rasio Distribusi Pengawasan 3-Tier</h2>' +
          '<span class="font-mono text-mono-sm text-outline tabular-nums">Skala proporsional 0–100%</span>' +
        '</div>' +
        '<div class="flex flex-col gap-gutter-md">' +
          bars.map(function (b) {
            return (
              '<div class="flex flex-col gap-1.5">' +
                '<div class="flex items-center justify-between gap-2">' +
                  '<span class="font-label text-label-md text-on-surface">' + esc(b.label) + '</span>' +
                  '<span class="font-mono text-mono-sm tabular-nums ' + b.textCls + '">' + b.pct + '% (' + b.count + ')</span>' +
                '</div>' +
                '<div class="w-full h-2.5 rounded-full bg-surface-container-low overflow-hidden" role="progressbar" aria-valuenow="' + b.pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="' + esc(b.label) + '">' +
                  '<div class="gr-bar-fill h-2.5 rounded-full ' + b.barCls + '" style="width: ' + b.pct + '%"></div>' +
                '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
      '</section>' +
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">' +
        '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">' +
          '<span class="font-mono text-mono-sm text-outline">[ INTENT DRIFT TERBLOKIR ]</span>' +
          '<p class="font-headline text-display-lg text-tier-3 tabular-nums">' + m.blockedTotal + '</p>' +
          '<p class="font-body text-body-md text-on-surface-variant tabular-nums">' + m.blockedConsentCount + ' tanpa consent · ' + m.blockedToolCount + ' izin alat nonaktif</p>' +
        '</section>' +
        '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">' +
          '<span class="font-mono text-mono-sm text-outline">[ PENGHEMATAN WAKTU ]</span>' +
          '<p class="font-headline text-headline-lg text-on-surface">Belum diukur</p>' +
          '<p class="font-body text-body-md text-on-surface-variant">Menunggu sesi evaluasi terstruktur (§18)</p>' +
        '</section>' +
      '</div>';
  }

  // ==================== 6. SCOPE LEDGER ====================
  let ledgerFilter = { attr: 'all', event: 'all' };
  function renderLedger(root) {
    const st = S.getState();
    const head = S.getChainHead();
    const filtered = st.ledger
      .slice()
      .reverse()
      .filter(function (row) {
        if (ledgerFilter.attr !== 'all' && row.attrCode !== ledgerFilter.attr) return false;
        if (ledgerFilter.event !== 'all' && row.eventType !== ledgerFilter.event) return false;
        return true;
      });

    const selectedRow =
      st.ledger.find(function (r) { return r.rowNo === st.selectedLedgerRowNo; }) ||
      filtered[0] ||
      st.ledger[st.ledger.length - 1];

    function verdictBadge(row) {
      const tones = {
        tier1: 'bg-tier-1-container text-on-tier-1-container',
        tier2: 'bg-tier-2-container text-on-tier-2-container',
        tier3: 'bg-tier-3-container text-on-tier-3-container',
        primary: 'bg-primary/10 text-primary',
      };
      return '<span class="px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ' + (tones[row.verdictTone] || tones.primary) + '">' + esc(row.verdict) + '</span>';
    }

    root.innerHTML =
      '<div class="flex flex-wrap items-end justify-between gap-gutter-md mb-gutter-xl">' +
        '<div>' +
          '<span class="font-mono text-mono-sm text-outline">[ SCOPE LEDGER ]</span>' +
          '<h1 class="font-headline text-headline-lg text-on-surface mt-1">Scope Ledger, <span class="text-outline">jejak audit &amp; ekspor bukti.</span></h1>' +
          '<p class="font-body text-body-md text-on-surface-variant mt-1">Catatan kronologis append-only dengan PII termask dan rantai hash SHA-256 nyata.</p>' +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-2">' +
          '<button type="button" id="gr-verify-chain-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-md border ' + (st.chainTampered ? 'bg-tier-3-container text-on-tier-3-container border-tier-3' : 'bg-tier-1-container text-on-tier-1-container border-tier-1/30') + ' hover:opacity-90">' +
            '<span class="material-symbols-outlined text-body-lg" aria-hidden="true">' + (st.chainTampered ? 'warning' : 'verified_user') + '</span>' +
            '<span>' + (st.chainTampered ? 'Rantai Bermasalah!' : 'Verifikasi Rantai (Utuh)') + '</span>' +
          '</button>' +
          '<button type="button" id="gr-export-json-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-obsidian text-on-obsidian hover:bg-primary font-label text-label-md"><span class="material-symbols-outlined text-body-lg" aria-hidden="true">download</span><span>Ekspor JSON</span></button>' +
          '<button type="button" id="gr-export-csv-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-md"><span>CSV</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md mb-gutter-lg flex flex-wrap items-center justify-between gap-3">' +
        '<div class="flex flex-wrap items-center gap-3">' +
          '<label class="inline-flex items-center gap-2 text-body-sm"><span class="font-label text-label-md text-on-surface-variant">Atribusi:</span>' +
            '<select id="gr-filter-attr" class="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-sm">' +
              '<option value="all"' + (ledgerFilter.attr === 'all' ? ' selected' : '') + '>Semua Atribusi</option>' +
              '<option value="ai"' + (ledgerFilter.attr === 'ai' ? ' selected' : '') + '>Draf AI</option>' +
              '<option value="staff"' + (ledgerFilter.attr === 'staff' ? ' selected' : '') + '>Edit Staf</option>' +
              '<option value="owner"' + (ledgerFilter.attr === 'owner' ? ' selected' : '') + '>Setuju Owner</option>' +
              '<option value="system"' + (ledgerFilter.attr === 'system' ? ' selected' : '') + '>Sistem Deterministik</option>' +
            '</select>' +
          '</label>' +
          '<label class="inline-flex items-center gap-2 text-body-sm"><span class="font-label text-label-md text-on-surface-variant">Peristiwa:</span>' +
            '<select id="gr-filter-event" class="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-body text-body-sm">' +
              '<option value="all"' + (ledgerFilter.event === 'all' ? ' selected' : '') + '>Semua Peristiwa</option>' +
              '<option value="intent_activated"' + (ledgerFilter.event === 'intent_activated' ? ' selected' : '') + '>intent_activated</option>' +
              '<option value="pre_action_check"' + (ledgerFilter.event === 'pre_action_check' ? ' selected' : '') + '>pre_action_check</option>' +
              '<option value="blocked"' + (ledgerFilter.event === 'blocked' ? ' selected' : '') + '>blocked</option>' +
              '<option value="consent_revoked"' + (ledgerFilter.event === 'consent_revoked' ? ' selected' : '') + '>consent_revoked</option>' +
              '<option value="kill_switch"' + (ledgerFilter.event === 'kill_switch' ? ' selected' : '') + '>kill_switch</option>' +
            '</select>' +
          '</label>' +
        '</div>' +
        '<span class="font-mono text-mono-sm text-secondary">CHAIN HEAD: ' + S.shortHash(head) + ' (' + st.ledger.length + ' SAMPEL / ' + S.getMetrics().total + ' TOTAL)</span>' +
      '</div>' +
      '<div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">' +
        '<div class="lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden min-w-0">' +
          '<div class="overflow-x-auto">' +
            '<table class="w-full text-left border-collapse">' +
              '<thead class="bg-surface-container-low border-b border-outline-variant text-label-sm font-label text-on-surface-variant">' +
                '<tr><th class="px-4 py-3">Waktu</th><th class="px-4 py-3">Atribusi</th><th class="px-4 py-3">Aksi / Peristiwa</th><th class="px-4 py-3">Putusan</th><th class="px-4 py-3">Hash</th></tr>' +
              '</thead>' +
              '<tbody class="divide-y divide-outline-variant text-body-sm">' +
                (filtered.length === 0
                  ? '<tr><td colspan="5" class="px-4 py-8 text-center text-on-surface-variant">Tidak ada baris ledger yang cocok dengan filter ini.</td></tr>'
                  : filtered.map(function (row) {
                      const active = selectedRow && selectedRow.rowNo === row.rowNo;
                      return (
                        '<tr data-row-no="' + row.rowNo + '" class="cursor-pointer transition-colors ' + (active ? 'bg-primary/5' : 'hover:bg-surface-container-low') + '">' +
                          '<td class="px-4 py-3 font-mono text-mono-sm whitespace-nowrap tabular-nums">' + esc(row.time) + '</td>' +
                          '<td class="px-4 py-3 whitespace-nowrap text-on-surface">' + esc(row.attribution) + '</td>' +
                          '<td class="px-4 py-3 font-label text-label-md text-on-surface">' + esc(row.action) + '</td>' +
                          '<td class="px-4 py-3">' + verdictBadge(row) + '</td>' +
                          '<td class="px-4 py-3 font-mono text-mono-sm text-secondary whitespace-nowrap">' + S.shortHash(row.hash) + '</td>' +
                        '</tr>'
                      );
                    }).join('')) +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
        '<aside class="lg:col-span-4 bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-gutter-lg flex flex-col gap-gutter-md min-w-0">' +
          (selectedRow
            ? '<div><span class="font-mono text-mono-sm text-on-obsidian-muted">[ DETAIL BARIS #' + selectedRow.rowNo + ' ]</span><h2 class="font-title text-title-lg text-on-obsidian mt-1">' + esc(selectedRow.detailTitle) + '</h2></div>' +
              '<div class="flex flex-col gap-2"><span class="font-label text-label-sm text-on-obsidian-muted">Diff Kolaborasi (AI vs Edit / Keputusan)</span>' +
                '<div class="p-3 rounded bg-obsidian-card border border-obsidian-border font-mono text-mono-sm flex flex-col gap-1.5 break-words">' +
                  '<p class="text-error-container">- ' + esc((selectedRow.diff && selectedRow.diff.removed) || '-') + '</p>' +
                  '<p class="text-secondary-container">+ ' + esc((selectedRow.diff && selectedRow.diff.added) || '-') + '</p>' +
                '</div>' +
              '</div>' +
              '<div class="flex flex-col gap-1.5"><span class="font-label text-label-sm text-on-obsidian-muted">Metadata Reproduksi</span>' +
                '<pre class="p-3 rounded bg-obsidian-card border border-obsidian-border font-mono text-mono-sm text-on-obsidian overflow-x-auto">' + esc(JSON.stringify(selectedRow.meta, null, 2)) + '</pre>' +
              '</div>' +
              '<div class="flex flex-col gap-1.5 pt-2 border-t border-obsidian-border font-mono text-mono-sm break-all">' +
                '<span class="font-label text-label-sm text-on-obsidian-muted">Rantai Hash SHA-256</span>' +
                '<p class="text-on-obsidian-muted">prev: <span class="text-on-obsidian">' + S.shortHash(selectedRow.prevHash) + '</span></p>' +
                '<p class="text-on-obsidian-muted">curr: <span class="text-secondary-container">' + S.shortHash(selectedRow.hash) + '</span></p>' +
                '<p class="text-body-sm text-on-obsidian-muted font-body mt-1">Verifikasi terakhir: ' + esc(st.lastChainVerifiedAt) + '</p>' +
              '</div>'
            : '<p class="text-on-obsidian-muted">Pilih salah satu baris audit di tabel.</p>') +
        '</aside>' +
      '</div>';

    document.getElementById('gr-filter-attr').addEventListener('change', function (e) {
      ledgerFilter.attr = e.target.value;
      renderLedger(root);
    });
    document.getElementById('gr-filter-event').addEventListener('change', function (e) {
      ledgerFilter.event = e.target.value;
      renderLedger(root);
    });
    root.querySelectorAll('[data-row-no]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        S.selectLedgerRow(parseInt(tr.getAttribute('data-row-no'), 10));
      });
    });
    document.getElementById('gr-verify-chain-btn').addEventListener('click', function () {
      const res = S.verifyChain();
      UI.showToast(res.message, res.ok ? 'ok' : 'error');
    });
    document.getElementById('gr-export-json-btn').addEventListener('click', function () {
      const res = S.exportLedger('json');
      UI.showToast(res.message, 'ok');
    });
    document.getElementById('gr-export-csv-btn').addEventListener('click', function () {
      const res = S.exportLedger('csv');
      UI.showToast(res.message, 'ok');
    });
  }

  // ==================== 7. CONSENT & OPT-OUT ====================
  let consentFilter = 'all';
  function renderConsent(root) {
    const st = S.getState();
    const counts = S.getConsentCounts();
    const filtered = st.consents.filter(function (row) {
      if (consentFilter === 'all') return true;
      return row.promoStatus === consentFilter;
    });

    // BUG FIX: separate 'opt-out' and 'tanpa-izin' tabs so counts match table rows accurately!
    const tabs = [
      { key: 'all', label: 'Semua', count: counts.all },
      { key: 'aktif', label: 'Aktif', count: counts.aktif },
      { key: 'kedaluwarsa', label: 'Kedaluwarsa', count: counts.kedaluwarsa },
      { key: 'opt-out', label: 'Opt-out', count: counts.optOut },
      { key: 'tanpa-izin', label: 'Tanpa Izin', count: counts.tanpaIzin },
    ];

    function promoPill(status) {
      const map = {
        aktif: ['Aktif', 'bg-tier-1-container text-on-tier-1-container'],
        'opt-out': ['Diblokir Opt-out', 'bg-tier-3-container text-on-tier-3-container'],
        kedaluwarsa: ['Kedaluwarsa', 'bg-tier-2-container text-on-tier-2-container'],
        'tanpa-izin': ['Tanpa Izin', 'bg-surface-container text-on-surface-variant'],
      };
      const entry = map[status] || map['tanpa-izin'];
      return '<span class="px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ' + entry[1] + '">' + entry[0] + '</span>';
    }

    root.innerHTML =
      '<div class="flex flex-wrap items-end justify-between gap-gutter-md mb-gutter-xl">' +
        '<div>' +
          '<span class="font-mono text-mono-sm text-outline">[ CONSENT &amp; OPT-OUT · UU PDP ]</span>' +
          '<h1 class="font-headline text-headline-lg text-on-surface mt-1">Consent Pelanggan, <span class="text-outline">izin per tujuan &amp; opt-out instan.</span></h1>' +
          '<p class="font-body text-body-md text-on-surface-variant mt-1">Kelola izin promosi dan transaksional pelanggan sintetis; pencabutan berlaku seketika pada Consent Gate.</p>' +
        '</div>' +
        '<span class="font-mono text-mono-sm px-3 py-1.5 rounded-full bg-surface-container-low border border-outline-variant text-secondary">DATA SINTETIS · PII TERMASK</span>' +
      '</div>' +
      '<div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">' +
        '<div class="lg:col-span-8 flex flex-col gap-gutter-md min-w-0">' +
          '<div class="flex flex-wrap items-center justify-between gap-3">' +
            '<div class="flex flex-wrap items-center gap-2">' +
              tabs.map(function (t) {
                const active = consentFilter === t.key;
                return '<button type="button" data-cfilter="' + t.key + '" class="px-3.5 py-1.5 rounded-full font-label text-label-sm transition-colors tabular-nums ' + (active ? 'bg-obsidian text-on-obsidian' : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container-low') + '">' + esc(t.label) + ' (' + t.count + ')</button>';
              }).join('') +
            '</div>' +
            '<span class="font-mono text-mono-sm text-outline">Faker id_ID · 0 PII mentah</span>' +
          '</div>' +
          '<div class="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">' +
            '<div class="overflow-x-auto">' +
              '<table class="w-full text-left border-collapse">' +
                '<thead class="bg-surface-container-low border-b border-outline-variant text-label-sm font-label text-on-surface-variant">' +
                  '<tr><th class="px-4 py-3">ID Anonim</th><th class="px-4 py-3">Izin Promosi</th><th class="px-4 py-3">Transaksional</th><th class="px-4 py-3">Sumber &amp; Berlaku</th><th class="px-4 py-3 text-right">Aksi</th></tr>' +
                '</thead>' +
                '<tbody class="divide-y divide-outline-variant text-body-sm">' +
                  (filtered.length === 0
                    ? '<tr><td colspan="5" class="px-4 py-8 text-center text-on-surface-variant">Tidak ada profil pelanggan pada kategori filter ini.</td></tr>'
                    : filtered.map(function (row) {
                        let actionHtml = '';
                        if (row.promoStatus === 'aktif') {
                          actionHtml = '<button type="button" data-revoke-id="' + esc(row.id) + '" class="px-3 py-1 rounded-full border border-tier-3/40 text-tier-3 hover:bg-tier-3 hover:text-on-tier-3 font-label text-label-sm transition-colors">Cabut Izin</button>';
                        } else if (row.promoStatus === 'opt-out') {
                          actionHtml = '<span class="font-mono text-mono-sm text-outline">Tercabut</span>';
                        } else if (row.promoStatus === 'kedaluwarsa') {
                          actionHtml = '<button type="button" data-renew-id="' + esc(row.id) + '" class="px-3 py-1 rounded-full border border-primary/40 text-primary hover:bg-primary hover:text-on-primary font-label text-label-sm transition-colors">Minta Ulang</button>';
                        } else {
                          actionHtml = '<button type="button" data-revoke-id="' + esc(row.id) + '" class="px-3 py-1 rounded-full border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container font-label text-label-sm transition-colors">Catat Opt-out</button>';
                        }
                        return (
                          '<tr>' +
                            '<td class="px-4 py-3 font-mono font-medium text-on-surface whitespace-nowrap">' + esc(row.id) + '</td>' +
                            '<td class="px-4 py-3">' + promoPill(row.promoStatus) + '</td>' +
                            '<td class="px-4 py-3"><span class="px-2.5 py-0.5 rounded-full bg-tier-1-container text-on-tier-1-container font-label text-label-sm">Aktif</span></td>' +
                            '<td class="px-4 py-3 text-on-surface-variant whitespace-nowrap">' + esc(row.sourceAndValidity) + '</td>' +
                            '<td class="px-4 py-3 text-right whitespace-nowrap">' + actionHtml + '</td>' +
                          '</tr>'
                        );
                      }).join('')) +
                '</tbody>' +
              '</table>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="lg:col-span-4 flex flex-col gap-gutter-md min-w-0">' +
          '<section class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">' +
            '<div><span class="font-mono text-mono-sm text-outline">[ FLOW S-4 · CABUT IZIN ]</span><h2 class="font-title text-title-lg text-on-surface mt-1">Catat Opt-out Pelanggan</h2><p class="font-body text-body-sm text-on-surface-variant mt-1">Berlaku seketika pada Consent Gate dan menulis baris <span class="font-mono text-on-surface">CONSENT_REVOKED</span>.</p></div>' +
            '<form id="gr-optout-form" class="flex flex-col gap-3" novalidate>' +
              '<label class="flex flex-col gap-1"><span class="font-label text-label-md text-on-surface">ID Pelanggan (Termask)</span><input id="gr-optout-id" type="text" value="" placeholder="CUST-001 (mis. CUST-001..CUST-005)" class="px-3 py-2 rounded border border-outline-variant font-mono text-mono-md focus:border-primary focus:ring-1 focus:ring-primary"></label>' +
              '<label class="flex flex-col gap-1"><span class="font-label text-label-md text-on-surface">Sumber Permintaan</span><select id="gr-optout-source" class="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-sm"><option value="Balasan Pesan (STOP)">Balasan Pesan (STOP)</option><option value="Telepon Toko">Telepon Toko</option><option value="Datang Langsung">Datang Langsung</option></select></label>' +
              '<button type="submit" class="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-tier-3 text-on-tier-3 hover:bg-error font-label text-label-md transition-colors"><span>Cabut Izin &amp; Catat Ledger</span><span class="material-symbols-outlined text-body-lg" aria-hidden="true">block</span></button>' +
            '</form>' +
          '</section>' +
          '<section class="bg-obsidian border border-obsidian-border text-on-obsidian rounded-md p-gutter-lg flex flex-col gap-gutter-sm">' +
            '<span class="font-mono text-mono-sm text-on-obsidian-muted">[ KONTROL DEMO §24.1 ]</span>' +
            '<h2 class="font-title text-title-lg text-on-obsidian">Preset Simulasi 4 Menit</h2>' +
            '<p class="font-body text-body-sm text-on-obsidian-muted">Kembalikan stok Produk A (6 sak · Tier 2), Produk B (180 ktn · Tier 3), dan 4 profil consent ke kondisi awal demo.</p>' +
            '<button type="button" id="gr-consent-reset-btn" class="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-lowest text-on-surface hover:bg-surface-container-low font-label text-label-md"><span class="material-symbols-outlined text-body-lg" aria-hidden="true">restart_alt</span><span>Reset Demo Sekarang</span></button>' +
          '</section>' +
        '</div>' +
      '</div>';

    root.querySelectorAll('[data-cfilter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        consentFilter = btn.getAttribute('data-cfilter');
        renderConsent(root);
      });
    });
    root.querySelectorAll('[data-revoke-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-revoke-id');
        const res = S.revokeConsent(id, 'Tindakan Manual Admin');
        UI.showToast(res.message, res.ok ? 'warn' : 'error');
      });
    });
    root.querySelectorAll('[data-renew-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-renew-id');
        const res = S.requestConsentRenewal(id);
        UI.showToast(res.message, res.ok ? 'ok' : 'error');
      });
    });
    document.getElementById('gr-optout-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const id = document.getElementById('gr-optout-id').value;
      const src = document.getElementById('gr-optout-source').value;
      const res = S.revokeConsent(id, src);
      UI.showToast(res.message, res.ok ? 'warn' : 'error');
    });
    document.getElementById('gr-consent-reset-btn').addEventListener('click', function () {
      const res = S.resetDemo();
      consentFilter = 'all';
      UI.showToast(res.message, 'info');
    });
  }

  global.GuardRailViews = {
    'landing': renderLanding,
    'login': renderLogin,
    'intent-studio': renderIntentStudio,
    'inbox': renderInbox,
    'observabilitas': renderObservabilitas,
    'ledger': renderLedger,
    'consent': renderConsent,
  };
})(window);
