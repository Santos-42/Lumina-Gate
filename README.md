# Lumina Gate

**Live Demo (Cloudflare Workers + D1):** https://lumina-gate.riosantoso6090.workers.dev/

Platform tata kelola agen AI untuk UMKM ritel Indonesia (studi kasus: **Toko Sumber Pangan Jaya**) yang menggabungkan penguncian niat bisnis, Pre-Action Gate deterministik, pengawasan 3-Tier, Privacy Proxy + Consent Gate (UU PDP), dan Scope Ledger append-only bertanda tangan SHA-256 + HMAC-SHA256.

## Arsitektur Inti: 9-Step Pre-Action Gate & 3-Tier Oversight

Setiap usulan tindakan agen AI wajib melewati **9-Step Pre-Action Gate** deterministik di server sebelum dapat dieksekusi:
1. Cek status **Kill Switch** & **Auto-Pause** (blokir 3/3 beruntun membekukan sistem).
2. Verifikasi **Izin Alat** (`readStock`, `draftPO`, `draftCustomerMsg`) pada versi kebijakan aktif.
3. Evaluasi **Larangan Eksplisit** pada aturan bahasa alami yang dikunci di Intent Studio.
4. Validasi **Angka Snapshot & Anti-Pemecahan PO** (harga kontrak pemasok + agregasi PO 7 hari).
5. Pemeriksaan **Masking PII** (`0 PII` mentah ke LLM; ID pelanggan anonim `#PLG-*`).
6. Deteksi **Prompt Injection** pada konten tiket/pesan tak tepercaya.
7. Penegakan **Consent Gate per Tujuan** (`promosi` vs `transaksional`, status `aktif` / `opt-out` / `kedaluwarsa` / `tanpa-izin`, serta redaksi UU PDP).
8. Penilaian **Skor Risiko GAIE 4-Dimensi** (`Regulasi`, `Kedekatan Pelanggan`, `Reversibilitas`, `Sensitivitas Data`) dan **Routing 3-Tier**:
   - **Tier 1 (Otomatis + Undo):** Pemantauan internal tanpa komitmen eksternal.
   - **Tier 2 (Fine-Tuning Staf):** Draf PO di bawah ambang atau balasan transaksional berizin (edit tercatat jujur sebagai `AI + Edit Staf` / `AI + Edit Owner`).
   - **Tier 3 (Kunci Owner):** PO melewati ambang, agregasi 7 hari, atau kampanye promosi. Wajib membuka Explainability Card (G-11) sebelum menyetujui, dengan batas waktu TTL **Gugur Aman (`EXPIRED_SAFE`)**.
9. Pencatatan **Scope Ledger Append-Only** di Cloudflare D1 (dirantai SHA-256 + HMAC-SHA256, trigger `BEFORE UPDATE`/`BEFORE DELETE`, dan ekspor CSV 15 kolom bebas Formula Injection).

### Stack Teknis

- **Backend:** TypeScript + Hono di Cloudflare Workers (`src/`, entrypoint `src/app.ts`), prefix API `/api/v1/*`, sesi cookie `HttpOnly`, RBAC `Owner` vs `Staf` di server, middleware 6 security headers + `Cache-Control: no-store`.
- **Frontend:** React 19 + Vite + Tailwind CSS di `Frontend/` via `@cloudflare/vite-plugin`, font self-hosted `@fontsource/*` (`Space Grotesk`, `Inter`, `JetBrains Mono`), 0 CDN eksternal.
- **Data & Edge:** Cloudflare D1 (`db/schema.sql`, `db/seed.sql` lokal, `npm run cf:seed:prod` untuk produksi), Cloudflare KV (rate-limit), dan kode kebijakan bersama di `shared/policy-engine/`.
- **LLM:** OpenAI-compatible endpoint (default `mistralai/mistral-5-nano`). Tanpa `LLM_API_KEY`, Gerbang A berjalan deterministik (`llmUsed: false`) dan Gerbang B melaporkan `503` secara jujur tanpa mock tersembunyi.

## Akun Uji & Kebijakan Autentikasi (Opsi B: Produksi Ketat + Autofill)

Seluruh login pada lingkungan produksi maupun lokal melewati jalur autentikasi penuh (**PBKDF2-SHA256** di Cloudflare D1 + cookie sesi `HttpOnly`). `ALLOW_DEMO_LOGIN="false"` diaktifkan pada `wrangler.jsonc` sehingga tidak ada bypass `demoRole`. Tombol **Isi Akun Demo Owner / Staf** di pojok kanan atas `/login` serta tautan `?preset=owner` / `?preset=staf` dari footer berfungsi murni sebagai *credential autofill* ke form login.

| Peran | Email | Kata Sandi | Hak Akses Utama |
| :--- | :--- | :--- | :--- |
| **Owner** | `owner@sumberpangan.id` | `OwnerDemo#Pass` | Penuh (Intent Studio, persetujuan Tier 3, Kill Switch, ekspor Ledger, atur stok simulasi) |
| **Staf** | `staf@sumberpangan.id` | `StafDemo#Pass` | Tinjauan & edit Tier 2, pemantauan harian, catat opt-out pelanggan (endpoint Owner ditolak `403`) |

- **Pengembangan Lokal:** Salin blok `.dev.vars` di `.env.example` ke file `.dev.vars` (gitignored) dengan `APP_ENV="development"`, `ALLOW_DEMO_LOGIN="false"`, dan `LEDGER_HMAC_SECRET` lokal agar `npm run dev` berjalan identik dengan perilaku Opsi B di produksi.

## Menjalankan Lokal (1 Perintah)

```bash
npm install --include=dev
npm --prefix Frontend install --include=dev
npm run dev
```

`npm run dev` otomatis menyiapkan D1 lokal (`db/schema.sql` + `db/seed.sql`) bila belum ada, lalu menjalankan satu server Vite di **http://127.0.0.1:5173** yang melayani UI React (HMR) sekaligus Worker Hono (`/api/v1/*`) dan binding D1/KV lewat runtime `workerd` (`@cloudflare/vite-plugin`).

### Perintah Pengembangan & Deploy

```bash
npm run typecheck                  # TypeScript strict (Worker + Frontend)
npm run test                       # Vitest suite penuh (tests/)
npm run build                      # Build UI SPA + bundle Worker Cloudflare
npm run db:setup:local             # Reset & isi ulang D1 lokal (schema + seed)
npm run cf:configure -- --d1-id <uuid> --kv-id <hex>
npm run cf:seed:prod               # Generate seed produksi terpisah (tanpa akun demo)
npm run cf:preflight               # Validasi lokal sebelum deploy
npm run deploy                     # Build + wrangler deploy ke Cloudflare Workers
```

## Ringkasan Verifikasi Terbaru (26 Desember 2026)

- **`npm run typecheck`**: Lulus (EXIT 0, Worker + Frontend).
- **`npm run test`**: **115/115 lulus** (7 file pengujian: `policy-engine`, `golden-scenarios` 26/26, `d1-atomicity`, `workflows`, `md-gaps`, `security` termasuk middleware security headers, dan `advanced-compliance`).
- **`npm run build`**: Lulus (EXIT 0, SSR Worker + Client SPA).
- **Audit Live Edge**: Terverifikasi di `https://lumina-gate.riosantoso6090.workers.dev/` (`db_ok: true`, `chainValid: true`, hardening produksi aktif). Detail lengkap tersedia di `docs/AUDIT_REPORT.md`, `docs/EVALUATION.md`, `docs/DEPLOY_CLOUDFLARE.md`, dan spesifikasi awal `GuardRail-SME-MVP-Lengkap.md` §11-§24.
