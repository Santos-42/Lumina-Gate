# Lumina Gate

Aplikasi web full-stack tata kelola agen AI untuk UMKM (studi kasus operasional: **Toko Sumber Pangan Jaya**). **Lumina** menghadirkan kejelasan alasan di balik keputusan agen AI, sedangkan **Gate** menegakkan gerbang validasi deterministik 3-Tier sebelum eksekusi.

Dibangun dengan **React 19 + Vite + TypeScript strict + Tailwind CSS (build-time) + Cloudflare Worker + D1 + KV (opsional)**; dev lokal satu port `5173` lewat `@cloudflare/vite-plugin`.

## Fitur Utama

- **Landing Page & Cara Kerja Interaktif**: Floating Pill Navbar, hero live tersinkronisasi `/api/v1/public/summary`, seksi "Cara Kerja" 2 kolom (Vertical Stepper 4 tahap + Live Product Preview Stage), dan footer 4 kolom.
- **Double Slider Login & Register**: Rute terpadu `/login` dan `/register` dengan animasi latar HTML5 Canvas 60fps bertema **Lumina Gate**, indikator kekuatan kata sandi real-time, registrasi akun penuh (`POST /api/v1/auth/register`), dan tombol demo cepat terkendali (`ALLOW_DEMO_LOGIN`).
- **Intent Studio**: Kompilasi aturan bahasa alami ke skema JSON deterministik, deteksi konflik nominal & direktif consent UU PDP, serta aktivasi khusus `Owner`.
- **Inbox Tinjauan 3-Tier**: Antrean Tier 1 (otomatis + Undo), Tier 2 (edit jumlah unit dengan validasi & eskalasi otomatis beranimasi ke Tier 3), dan Tier 3 (khusus `Owner`).
- **Dasbor Observabilitas**: Telemetri latensi gerbang, token/biaya, Auto-Pause, dan rasio 3-Tier dengan pembulatan **Hamilton** tepat `100%`.
- **Scope Ledger Append-Only**: Rantai hash `SHA-256` dan tanda tangan server `HMAC-SHA256`, verifikasi integritas, serta ekspor `scope-ledger-lumina-gate.json` dan `.csv` anti Formula Injection.
- **Consent Pelanggan (UU PDP)**: Filter tab akurat per status izin dan pencabutan opt-out instan (`CONSENT_REVOKED`).

## Struktur Direktori

```text
lumina-gate/
├── db/
│   ├── schema.sql               # Skema Cloudflare D1 + trigger append-only ledger
│   └── seed.sql                 # Seed awal idempoten dengan hash sinkron & tanggal dinamis
├── docs/
│   ├── AUDIT_REPORT.md          # Laporan audit keamanan, NEW-01 s/d NEW-06 & hasil test
│   └── DEPLOY_CLOUDFLARE.md     # Panduan deploy Cloudflare Pages + D1 + KV
├── functions/api/v1/            # REST API Pages Functions, rate-limit KV & catch-all JSON 404
├── public/
│   ├── _headers                 # CSP ketat, HSTS, cache immutable
│   ├── _redirects               # SPA fallback routing
│   └── favicon.svg              # Monogram portal gerbang bercahaya Lumina Gate
├── shared/policy-engine/        # Modul bersama (parser, router, crypto, csv, types)
├── src/
│   ├── components/
│   │   ├── auth/                # LuminaGateMotionCanvas (HTML5 Canvas 60fps)
│   │   ├── brand/               # LuminaGateMark (monogram portal gerbang)
│   │   ├── landing/             # HowItWorksSection (stepper + preview stage)
│   │   ├── layout/              # FloatingPillNav, AppShell, SiteFooter
│   │   └── ui/                  # TopProgressBar, Skeletons, ConfirmModal
│   └── pages/                   # LandingPage, AuthPage, IntentStudio, Inbox, Observabilitas, Ledger, Consent
├── tests/                       # Unit & security tests (Vitest)
└── wrangler.jsonc              # Konfigurasi Cloudflare Worker + D1 + KV + ALLOW_DEMO_LOGIN (root repo)
```

## Perintah Pengembangan

```bash
npm install --include=dev   # Pasang dependensi (mesin ini memakai omit=dev)
npm run dev          # Vite + @cloudflare/vite-plugin: UI + Worker API + D1 lokal di http://localhost:5173
npm run typecheck    # Pemeriksaan TypeScript strict (app + Worker)
npm run test         # Jalankan suite unit & security test (Vitest)
npm run build        # Build produksi Vite dengan code-splitting
```

Lihat [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md) untuk laporan audit lengkap dan [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md) untuk panduan deploy.
