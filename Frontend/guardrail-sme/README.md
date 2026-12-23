# GuardRail SME

Aplikasi web full-stack tata kelola agen AI untuk UMKM (studi kasus simulasi: **Toko Sumber Pangan Jaya**). Dibangun dengan **React 19 + Vite + TypeScript strict + Tailwind CSS (build-time) + Cloudflare Pages Functions + Cloudflare D1 + Cloudflare KV**.

## Fitur Utama

- **Intent Studio**: Kompilasi aturan bahasa alami ke skema JSON deterministik, deteksi konflik nominal & direktif izin promosi UU PDP, serta kontrol izin alat agen (aktivasi dikunci khusus `Owner` di server).
- **Inbox Tinjauan 3-Tier**: Pemisahan antrean Tier 1 (otomatis dengan Undo), Tier 2 (peninjauan Staf/Owner dengan validasi jumlah unit & eskalasi otomatis beranimasi ke Tier 3 saat melewati ambang), dan Tier 3 (dikunci khusus `Owner`).
- **Dasbor Observabilitas**: Telemetri latensi gate, penggunaan token/biaya, status Auto-Pause, dan rasio distribusi 3-Tier dengan pembulatan **Hamilton** agar total selalu tepat `100%`.
- **Scope Ledger Append-Only**: Jejak audit kronologis dengan rantai `SHA-256` dan tanda tangan `HMAC-SHA256` sisi server (Web Crypto API), verifikasi integritas, serta ekspor JSON/CSV yang aman dari Formula Injection.
- **Consent Pelanggan (UU PDP)**: Pengelolaan izin promosi dan transaksional per tujuan dengan tab filter akurat dan pencabutan opt-out instan (`CONSENT_REVOKED`).

## Struktur Direktori

```text
guardrail-sme/
├── db/
│   ├── schema.sql               # Skema Cloudflare D1 + trigger append-only ledger
│   └── seed.sql                 # Seed awal idempoten dengan hash sinkron & tanggal dinamis
├── docs/
│   ├── AUDIT_REPORT.md          # Laporan audit keamanan, bug fix, UI 9-pass & hasil test
│   └── DEPLOY_CLOUDFLARE.md     # Panduan deploy Cloudflare Pages + D1 + KV
├── functions/api/v1/            # Cloudflare Pages Functions REST API & router mock-edge
├── public/
│   ├── _headers                 # CSP ketat, HSTS, cache immutable
│   ├── _redirects               # SPA fallback routing
│   └── favicon.svg              # Logo monogram geometris G-Rail
├── shared/policy-engine/        # Modul bersama frontend & backend (parser, router, crypto, csv, types)
├── src/
│   ├── components/              # Brand mark, FloatingPillNav, AppShell, SiteFooter, Skeletons, diagram
│   ├── context/                 # AuthContext & ToastContext
│   ├── hooks/                   # useLenisScroll
│   ├── lib/                     # API client & TopProgressBar store
│   └── pages/                   # 7 halaman lazy-loaded
├── tests/                       # Unit & security tests (Vitest)
└── wrangler.toml                # Konfigurasi Cloudflare Pages + D1 + KV
```

## Perintah Pengembangan

```bash
npm install          # Pasang dependensi
npm run dev          # Dev server + mock-edge API otomatis di http://localhost:5173
npm run typecheck    # Pemeriksaan TypeScript strict (app + functions)
npm run test         # Jalankan suite unit & security test (Vitest)
npm run build        # Build produksi Vite dengan code-splitting
npm run cf:dev       # Preview lokal dengan Cloudflare Pages Functions
```

Lihat [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md) untuk ringkasan audit dan [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md) untuk panduan deployment produksi.
