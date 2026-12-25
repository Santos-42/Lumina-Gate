# Laporan Audit Teknis, Keamanan & Visual Lumina Gate

Dokumen ini merangkum seluruh peningkatan visual, **Bespoke Typographic Wordmark** berbasis `Space Grotesk`, perbaikan Double Slider Auth + OAuth pihak ketiga, footer penuh 12 kolom bertekstur, penyempurnaan UX dashboard Owner & Staf, penutupan temuan audit (`SEC-01`..`03`, `BUG-01`..`09`, `NEW-01`..`06`), integrasi arsitektur monorepo Cloudflare Workers (Hono) + `@cloudflare/vite-plugin` + D1/KV, serta hasil pengujian otomatis.

## 1. Perbaikan Keamanan, Autentikasi & Backend

| Kode / Fitur | Perubahan | Status |
| :--- | :--- | :--- |
| **SEC-01** | Sesi cookie `lg_session` (`HttpOnly`, `SameSite=Lax`, `Secure` di HTTPS) + RBAC `Owner` vs `Staf` di Cloudflare Workers (Hono) (`/api/v1/*`, `401`/`403`). Tombol cepat Demo Owner/Staf tetap memanggil `POST /api/v1/auth/login`. | Lulus (`tests/security.test.ts`, `tests/workflows.test.ts`) |
| **SEC-02** | Rantai `SHA-256` + tanda tangan server `HMAC-SHA256` via Web Crypto API; trigger append-only `BEFORE UPDATE` & `BEFORE DELETE` di D1. | Lulus (`tests/security.test.ts`) |
| **SEC-03** | Sanitasi ekspor CSV (`sanitizeCsvCell`) terhadap Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r`). | Lulus (`tests/security.test.ts`) |
| **AUTH-REG** | `POST /api/v1/auth/register` dengan validasi ketat, duplikasi email `409 EMAIL_ALREADY_EXISTS`, PBKDF2-SHA256 100.000 iterasi, cookie `HttpOnly`, dan pencatatan `USER_REGISTERED` tanpa PII mentah. | Lulus (`tests/security.test.ts`, `tests/workflows.test.ts`) |
| **AUTH-OAUTH** | `POST /api/v1/auth/oauth` untuk penyedia **Google**, **Microsoft**, dan **GitHub** (dilengkapi hook env `GOOGLE_CLIENT_ID`, `MICROSOFT_CLIENT_ID`, `GITHUB_CLIENT_ID`), rate-limit KV, pembuatan/masuk akun otomatis, cookie `HttpOnly`, dan pencatatan `OAUTH_SIGNED_IN` tanpa PII mentah. | Lulus (`tests/security.test.ts`) |
| **NEW-01..06** | Sinkronisasi error `409`/`423` di Inbox, sakelar `ALLOW_DEMO_LOGIN`, reset batch D1 atomik, rate-limit KV (maks 20 req/IP/menit, `429`), retry loop `appendLedger`, serta `[[catchall]].ts` JSON `404 ROUTE_NOT_FOUND`. | Lulus (`tests/security.test.ts`) |
| **SPRINT-1 P0** | Penutupan temuan audit P0 (#1 s/d #17): OAuth conflict `409` & disable `403`, register publik dipaksa `Staf`, blokir edit qty/open Tier 3 non-Owner + floor `baseTier`, canonical ledger hash diperluas + `EMPTY_CHAIN`, `consents/renew` khusus Owner + `reconsentEvidence`, atomic `WHERE status = 'pending'` (`409 ALREADY_PROCESSED`), `updateSystemState` lengkap (`llm_errors`, latensi), rolling aggregate `datetime(...)`, fail-fast produksi (`LEDGER_HMAC_SECRET` & `DB`), `reset-demo` guard produksi, `maskFreeText` pada `draft.reasoning`, rate-limit `/agent/run` & `/intents/compile` dengan fallback in-memory, D1 authoritative session, dan sanitasi `public/summary`. | Lulus (`tests/security.test.ts`, `tests/workflows.test.ts`) |
| **COMPLIANCE** | Validasi TTL Tier 3, penandaan `review_opened`, redaksi PII pelanggan UU PDP (`/api/v1/customers/:id/redact`), retry LLM 3x dengan validasi skema, dan 30 skenario emas. | Lulus (`tests/md-gaps.test.ts`, `tests/advanced-compliance.test.ts`, `tests/golden-scenarios.test.ts`) |

## 2. Perbaikan Bug Fungsional (BUG-01 s/d BUG-09)

| Kode | Deskripsi Bug Lama | Perbaikan | Status |
| :--- | :--- | :--- | :--- |
| **BUG-01** | `requirePromoConsent: forbidPromo \|\| true` selalu bernilai `true`. | Evaluasi direktif izin promosi secara akurat pada `shared/policy-engine/parser.ts`, lengkap dengan deteksi kontradiksi dan peringatan kepatuhan UU PDP. | Lulus |
| **BUG-02** | Hardcode tahun pada label tanggal consent & riwayat versi. | Seluruh label tanggal menggunakan fungsi dinamis `Intl.DateTimeFormat` (`router.ts`) dan fungsi `date('now', ...)` / `strftime(...)` di `db/seed.sql`. | Lulus |
| **BUG-03** | Atribusi edit Tier 2 selalu tertulis `AI + Edit Staf` meski diedit oleh Owner. | `resolveEditAttribution()` mencatat `AI + Edit Owner` bila peran aktif `Owner`, dan `AI + Edit Staf` bila `Staf`. | Lulus |
| **BUG-04** | Waktu lokal browser tanpa penetapan zona waktu konsisten. | Seluruh pemformatan jam dan tanggal dikunci ke `Asia/Jakarta` (`WIB`). | Lulus |
| **BUG-05** | `updateTier2Qty` tidak memeriksa status `pending`, status beku sistem, atau batas maksimum. | `validateTier2QtyUpdate()` menolak perubahan jika bukan `pending`, sistem dibekukan (`HTTP 423`), nilai bukan bilangan bulat, `< 1`, atau `> 500`. | Lulus |
| **BUG-06** | Penyesuaian persentase Observabilitas berisiko tidak berjumlah tepat 100%. | Menggunakan algoritma pembulatan **Hamilton (Largest Remainder)** sehingga jumlah `p1 + p2 + p3 + p4` selalu tepat `100%` (atau `0%` jika total `0`). | Lulus |
| **BUG-07** | Kartu Hero Landing Page memuat teks/nominal statis. | Kartu Hero tersinkronisasi penuh dengan `GET /api/v1/public/summary`. | Lulus |
| **BUG-08** | Aksi penolakan item dapat berjalan saat sistem dibekukan dan tanpa batas integritas. | Penolakan item di server memeriksa status `killSwitchActive`, `autoPaused`, status `pending`, dan RBAC Tier 3. | Lulus |
| **BUG-09** | Penggunaan fungsi lawas untuk encoding UTF-8 saat hashing. | Diganti total dengan `TextEncoder` dan Web Crypto API. | Lulus |

## 3. Penyempurnaan Logo, Navbar, Auth, Footer & Workspace

- **Bespoke Typographic Wordmark (`LuminaGateWordmark.tsx` & `LuminaGateLoader.tsx`)**: Menghapus total ikon kotak/squircle/lingkaran dan memakai font self-hosted **`Space Grotesk`** (`@fontsource/space-grotesk` weights 400/500/600/700, body `Inter`, hash `JetBrains Mono`). Titik huruf `"i"` memakai dotless `\u0131` dengan animasi lampu kelap-kelip organik (`~3.2s`, `opacity: 0.35 <-> 1.0` + pendar halo `#2563EB -> #38BDF8 -> #86F2E4`), dipisahkan bilah vertikal **Light-Slit** `1.5px` (`3.8s`). `LuminaGateLoader` dipakai resmi pada `Suspense`, `ProtectedRoute`, proses verifikasi rantai Ledger (`LedgerPage.tsx`), dan reset ruang kerja (`AppShell.tsx`).
- **Favicon Transparan & Adaptif (`Frontend/public/favicon.svg`)**: Kotak hitam dihapus total; monogram `"L"` dan `"G"` dengan bilah biru-teal dan titik lumen di atas latar transparan, adaptif via `@media (prefers-color-scheme: dark)` (`#F8FAFC` pada tab gelap, `#0F1115` pada tab terang).
- **Floating Pill Navbar (`FloatingPillNav.tsx`)**: Kaca berlapis `bg-white/85 backdrop-blur-xl`, label sans-serif bersih (`Produk`, `Alur 3-Tier`, `Fitur Inti`) dalam track pil dengan indikator meluncur `layoutId="landing-nav-pill"`, pemisah vertikal halus, tombol `Masuk` / `Daftar` / `Buka Demo`, serta auto-shrink `1500ms` setelah `scrollY > 72px` dengan `LuminaGateWordmark` mode ringkas.
- **Kartu Pilar `#mengapa` (`WhyLuminaSection.tsx`) & Transition Bridges (`LandingPage.tsx`)**: 3 kartu pilar interaktif dengan micro-UI asli (*Explainability Trace*, *3-Track Signal Bar*, *Linked Hash Chain*) serta *atmospheric multi-stop gradient transition bridge* + garis horizon kobalt-teal di setiap pergantian seksi terang/gelap.
- **Seksi Cara Kerja 2 Kolom (`HowItWorksSection.tsx`)**: Interactive 4-Step Vertical Stepper Timeline + Live Product Preview Stage (`AnimatePresence`) tersinkronisasi dengan `/api/v1/public/summary`.
- **Blending Halus Double Slider Auth (`AuthPage.tsx` & `LuminaGateMotionCanvas.tsx`)**: Feathered gradient mask `~96px` + aksen horizon kobalt-teal menyatukan panel form dan kanvas animasi `LuminaGateMotionCanvas`, spring lembut (`stiffness: 240, damping: 30, mass: 0.95`), blur-dissolve cross-fade, micro-motion tombol, panel tertutup `inert`/`aria-hidden`, tombol **Demo Cepat** (`Owner` & `Staf`) di pojok kanan atas, checkbox **Ingat saya**, modal **Lupa kata sandi?**, serta tombol OAuth **Google**, **Microsoft**, dan **GitHub** (`OAuthModal.tsx`).
- **Shortcut Global `Esc` (`QuickGoPalette.tsx`)**: Navigasi cepat click-to-go dengan prioritas aman (biarkan dialog/drawer tertutup dulu -> `blur()` input dulu -> toggle palette), aksi **Kembali**, **Ke Atas**, semua section Landing Page & rute Workspace, navigasi panah + `Enter`, dan indikator klik `Esc · Navigasi Cepat` di pojok kanan bawah desktop.
- **Tekstur Tematik Footer (`SiteFooter.tsx`)**: Band CTA atas dengan lencana status live, grid 12 kolom (5 bagian lengkap dengan modal detail teknis & kepatuhan nyata), pola blueprint micro-grid (`opacity-[0.05]`) dengan radial fade mask, radial lumen glow atas, garis vertikal light-slit dekoratif, grain SVG data-URI ringan (aman CSP), dan watermark tipografi `LUMINA | GATE` (`opacity-[0.03]`).
- **Dashboard Owner & Staf (`AppShell.tsx` & 5 halaman workspace)**: Nama toko tampil dinamis mengikuti `user.storeName`, indikator sidebar aktif meluncur `layoutId="sidebar-active-nav"`, top workspace bar desktop, serta tetap menjaga penuh fitur backend tim (`openInbox`, `redactCustomer`, `runAgent`, `expireCheck`, dan tampilan filter/skor audit di `LedgerPage.tsx`).

## 4. Hasil Pengujian & Verifikasi Otomatis

- **`npm run typecheck`**: **Lulus (exit code 0)** pada `tsconfig.json` (Worker Hono, strict) dan `Frontend/tsconfig.app.json` (UI, strict).
- **`npm run test` (`vitest run`)**: **Lulus (6 test files passed, 86/86 tests passed, 0 failed, 3.97s)**:
  - `tests/policy-engine.test.ts`: 9/9 passed (`BUG-01` s/d `BUG-06`).
  - `tests/golden-scenarios.test.ts`: 30/30 passed.
  - `tests/workflows.test.ts`: 3/3 passed (registrasi `storeName` dinamis dengan peran `Staf`, alur penuh **Owner**, dan RBAC penuh **Staf**).
  - `tests/security.test.ts`: 21/21 passed (`SEC-01`..`03`, `AUTH-REG`, `AUTH-OAUTH`, `NEW-02`, `NEW-04`, `NEW-06`, serta seluruh regression test Sprint 1 P0).
  - `tests/md-gaps.test.ts`: 12/12 passed (TTL Tier 3, review-open, redaksi UU PDP, compile tanpa LLM key).
  - `tests/advanced-compliance.test.ts`: 11/11 passed (retry LLM 3x & skema JSON).
- **`npm run build` (`npm --prefix Frontend run build` / `vite build`)**: **Lulus (exit code 0, 5.76s total)**:
  - Bundle Worker SSR (`dist/lumina_gate/index.js`): `258.49 kB` (`2.60s`, `74 modules`).
  - Bundle Client SPA (`dist/client/`): `2046 modules` (`3.16s`), code-splitting per halaman (`LandingPage` `45.13 kB`, `AuthPage` `37.40 kB`, `InboxPage` `26.97 kB`, `SiteFooter` `21.48 kB`, `Skeletons` `18.18 kB`, `IntentStudioPage` `14.59 kB`, `LedgerPage` `13.72 kB`, `ConsentPage` `11.46 kB`, `ObservabilitasPage` `10.76 kB`, `motion` `156.04 kB`, `vendor` `51.69 kB`, `icons` `23.13 kB`, `index` `233.16 kB`), serta aset font `.woff2` lokal (`@fontsource/space-grotesk`, `plus-jakarta-sans`, `inter`, `jetbrains-mono`).
- **Audit Kebersihan (`Frontend/` & `docs/AUDIT_REPORT.md`)**: `36` file aktif `Frontend/` teraudit dengan `0` kata terlarang, `0` CDN eksternal, dan `0` em-dash pada seluruh file baru/yang diperbarui.
- **Catatan Runtime**: Mode `npm run dev` menjalankan satu server Vite + `@cloudflare/vite-plugin` dengan Worker Hono (`workerd`), D1 lokal, dan HMR UI di `http://127.0.0.1:5173`. Pengujian D1/KV jarak jauh membutuhkan deployment ke akun Cloudflare dengan ID binding valid (lihat `docs/DEPLOY_CLOUDFLARE.md`).
