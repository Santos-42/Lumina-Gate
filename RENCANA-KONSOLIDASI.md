# Rencana Konsolidasi Codebase — Lumina Gate

> Status: **RENCANA — belum dieksekusi**
> Acuan: `GuardRail-SME-MVP-Lengkap.md` (§11, §12, §13–15, §17, §22)
> Keputusan terkunci: **TypeScript + Hono di Cloudflare Workers** (§11 opsi A) · UI memakai **`Frontend/` (React + Vite)** untuk sekarang.

---

## 1. Kondisi sekarang (hasil cek ulang)

Ada **dua implementasi** yang hidup berdampingan dan saling melengkapi tapi belum menyatu:

| Lapisan | Root Hono Worker (lama) | `Frontend/` (baru) |
|---|---|---|
| Backend | `src/*.ts` 3.932 baris, Hono, rute `/api/*` | `functions/api/v1/**` 3.928 baris, Cloudflare Pages Functions, rute `/api/v1/*` |
| UI | `public/` SPA vanilla 3.741 baris | React 19 + Vite: `src/pages` 3.499 baris + `src/components` 3.139 baris → `dist/` |
| Database | `db/schema.sql` skema MD (`intent_versions`, `actions`, `customers`, `suppliers`, `products`, `customer_tickets`, `llm_calls`, …) | `Frontend/db/schema.sql` skema berbeda (`users`, `sessions`, `policy_versions`, `inbox_items`, `customer_consents`, `ledger_entries`, `system_state`) |
| Auth | Header `X-Demo-Role` (tanpa autentikasi) | Sesi cookie HttpOnly + register/OAuth + rate-limit KV (SEC-01) |
| Inti guardrail | 9 langkah pre-action check lengkap, consent gate, cross-check angka, idempotensi, TTL, `review_opened`, redaksi UU PDP, prompt-injection, PII masking | Tersebar di handler; parser deterministik; agregasi 7 hari via model; belum ada TTL / review_open / idempotensi / redaksi PII |
| LLM | `llm.ts`: 2 gerbang, Muse Ember 1.1 (OpenRouter), retry 3×, daily cap, log `llm_calls` | **Tidak ada** (parser deterministik saja) |
| Ledger | SHA-256 chain + verifikasi | SHA-256 + **HMAC-SHA256 server**, CSV sanitizer, verifikasi |
| Test | tidak ada | 3 file Vitest (policy-engine, security, workflows); **tidak bisa jalan di mesin ini** karena `node_modules` kopian Windows (rollup/esbuild win32, bin tanpa `+x`); `tsc` lulus via `node` |
| Deploy | `wrangler.jsonc` (Worker + assets `./public`); `database_id` placeholder | `wrangler.toml` (Pages + D1 + KV); semua ID placeholder; `docs/DEPLOY_CLOUDFLARE.md` |
| Lain-lain | `.env.example`, `.dev.vars.example` | `src/pages/LoginPage.tsx` yatim; `Frontend/functions`, `Frontend/db`, `Frontend/wrangler.toml` adalah duplikat yang akan diserap; `dist/` gitignored |

Ringkasan selisih terhadap MD: fitur MD yang paling utuh ada di **root Hono**; hardenserver (auth, HMAC, CSV, CSP, test) ada di **Frontend**. Konsolidasi = menjadikan Hono satu-satunya backend, UI `Frontend/` satu-satunya frontend, satu schema, satu seed, satu set test, satu deploy.

---

## 2. Arsitektur target (satu kesatuan)

```
Lumina Gate/  (root = Worker Hono)
├─ src/                      # SATU-SATUNYA backend (TypeScript + Hono)
│  ├─ index.ts               # app Hono: middleware, mount /api/v1, fallback ASSETS
│  ├─ routes/                # auth, intents, inbox, consents, ledger, telemetry, system, public
│  ├─ core/                  # guardrail.ts, engine.ts, ledger.ts, privacy.ts, llm.ts, time.ts, types.ts
│  └─ data/                  # repo D1 (produksi) + MemoryStore (dev/test), seed generator
├─ shared/
│  └─ policy-engine/         # diangkat dari Frontend/shared — dipakai Worker DAN UI
├─ Frontend/                 # UI React 19 + Vite (folder dikunci "untuk sekarang")
│  ├─ src/                   # pages, components, lib/api.ts (kontrak /api/v1 tetap)
│  ├─ public/                # favicon, _headers (CSP)
│  └─ dist/                  # build output (gitignored) -> assets Worker
├─ db/
│  ├─ schema.sql             # SATU skema gabungan
│  └─ seed.sql               # seed deterministik (hash & HMAC sinkron)
├─ tests/                    # Vitest: policy-engine, security, workflows, + test gap MD
├─ docs/DEPLOY_CLOUDFLARE.md # panduan deploy Worker + D1 (+KV opsional) + secrets
├─ wrangler.jsonc            # Worker: main=src/index.ts, assets=./Frontend/dist, D1 binding
├─ package.json              # script orkestrasi root (dev, build, test, typecheck, deploy, db:*)
├─ tsconfig.json             # worker tsconfig (src + shared)
└─ GuardRail-SME-MVP-Lengkap.md  # spesifikasi; diperbarui setelah konsolidasi
```

Yang **dihapus** setelah migrasi: `public/` (SPA vanilla lama), `Frontend/functions/`, `Frontend/db/`, `Frontend/wrangler.toml`, `Frontend/tsconfig.functions.json`, `Frontend/src/pages/LoginPage.tsx` (yatim), plugin mock-edge di `Frontend/vite.config.ts`, duplikat `seed-data` (`src/seed-data.ts` vs `Frontend/functions/.../seed-data.ts`).

---

## 3. Keputusan desain yang dikunci di rencana ini

| # | Keputusan | Alasan |
|---|---|---|
| K1 | API prefix tunggal **`/api/v1/*`** (kontrak yang sudah dipakai `Frontend/src/lib/api.ts`), rute `/api/*` lama dipensiunkan | UI React tidak perlu diubah endpoint-nya; 24 path sudah aktif di UI |
| K2 | Auth: **sesi server cookie HttpOnly** (dari Frontend) di Hono middleware, menggantikan `X-Demo-Role`; demo login tetap ada via `ALLOW_DEMO_LOGIN` | MD §5.3 mengizinkan mode demo; SEC-01 menjadikan RBAC ditegakkan server. UI sudah login via `/auth/login` |
| K3 | **Skema gabungan** berbasis `Frontend/db/schema.sql` + kolom/tabel MD yang hilang (§5 di bawah) | UI, `api.ts`, auth, seed, dan 3 file tests sudah di atas nama-nama ini; lebih sedikit churn daripada ganti nama balik |
| K4 | Ledger memakai **keduanya**: `entry_hash` (SHA-256 chain) + `hmac_signature` (HMAC-SHA256 server), seed dihitung dengan fungsi yang sama | Memenuhi MD G-05 dan SEC-02 sekaligus; `verify` memeriksa keduanya |
| K5 | LLM: modul `src/core/llm.ts` (dari root) dipakai `/api/v1/intents/compile` (Gerbang A) dan `/api/v1/agent/run` (Gerbang B); **parser deterministik tetap ada** untuk cross-check/validasi input, bukan pengganti LLM | MD §13–14 (Muse Ember 1.1, retry 3×, gagal jujur, tanpa mock tersembunyi) |
| K6 | Satu pipeline gerbang: `evaluatePreActionCheck` 9 langkah + `executePipeline` (dari `src/guardrail.ts` + `engine.ts`) dipanggil oleh SEMUA aksi (approve, qty/edit, simulate) — bukan logika tersebar di handler | MD §9 + G-01/G-03/G-12 |
| K7 | Dev flow: Vite proxying `/api/v1` → `wrangler dev` (Worker lokal, D1 lokal). Plugin mock-edge dihapus | Satu backend nyata, tidak ada duplikasi router di Vite |
| K8 | Deploy: satu `wrangler.jsonc` (Worker + assets `./Frontend/dist`), bukan Pages Functions | MD §11 opsi A; satu artefak deploy |

---

## 4. Sumber kanonik per modul (yang dipertahankan)

| Modul | Ambil dari |
|---|---|
| Pre-action check 9 langkah, consent gate per tujuan, cross-check angka intent, idempotensi, TTL `EXPIRED_SAFE`, `review_opened_at`, redaksi UU PDP, `detectRawPii`, prompt-injection + `<customer_text untrusted>`, LLM 2 gerbang + log, seed products/suppliers/customers/tickets | **root `src/`** (`guardrail.ts`, `engine.ts`, `privacy.ts`, `llm.ts`, `ledger.ts`, `types.ts`, `time.ts`) |
| Sesi server cookie, register/OAuth/login/logout, rate-limit KV, RBAC server, HMAC ledger, CSV formula-injection sanitizer, Hamilton 100%, `validateTier2QtyUpdate`, `resolveEditAttribution`, formatter WIB tanggal, `public/_headers`, docs deploy, tests | **`Frontend/functions/...`, `shared/policy-engine/`, `tests/`, `docs/`** |
| `parseNaturalRule` (parser bahasa Indonesia deterministik) | `Frontend/shared/policy-engine/parser.ts` → `shared/policy-engine/`; dipakai sebagai validator/cross-check di gerbang LLM |
| UI React 19 + Vite + Tailwind build-time + font self-host + komponen | **`Frontend/src`, `Frontend/index.html`, `Frontend/tailwind.config.ts`, `Frontend/src/styles/`** |

Yang **diduplikasi lalu dibuang**: store Frontend 1.593 baris (`_lib/store.ts`) → digantikan repo D1 Node Hono + `MemoryStore` untuk test; `_router.ts` → digantikan router Hono; `seed-data.ts` dua-duanya → satu.

---

## 5. Skema data gabungan (K3)

Basis: `Frontend/db/schema.sql` (7 tabel) + tambahan MD:

| Tabel | Aksi |
|---|---|
| `users`, `sessions` | Dipertahankan (auth) |
| `policy_versions` | Pertahankan + tambah `structured_json`, `thresholds_json`, `tool_permissions_json` (atau normalkan dari `tool_*`), `activated_by`, `raw_text` sudah ada (`rule_text`) |
| `inbox_items` | Pertahankan + tambah kolom MD: `review_opened_at`, `expires_at`, `idempotency_key UNIQUE`, `model_id`, `prompt_version`, `base_version_id`, `risk_json`, `supplier_id`, `amount_idr` (atau pakai qty×unit_price), `tier_before`/`tier_after`, `tier3_ttl_hours` |
| `customer_consents` | Pertahankan (status per tujuan) + tambah `consent_source`, `consent_granted_at`, `consent_expires_at`, `opted_out_at`, `redacted_at` (redaksi-poros) |
| `ledger_entries` | Pertahankan (kolom UI + `hmac_signature`) + tambah kolom MD: `action_id`, `rule_version_id`, `tier`, `tier_before`, `tier_after`, `decision`, `reason`, `amount_idr`, `payload_masked_json` (dari `meta_json`), `model_id`, `prompt_version`; trigger append-only dipertahankan |
| `system_state` | Gabungkan: tambah `pause_reason`, `updated_by`, `updated_at` (dari MD) di samping `kill_switch_active`, `auto_paused`, `consecutive_blocks`, counter, telemetry |
| `suppliers`, `products` (dengan `supplier_cost_idr` & `selling_price_idr`), `customer_tickets`, `llm_calls` | Tambah (dari root `db/schema.sql`, MD §12) |

Seed: satu `db/seed.sql` / generator TS dengan hash + HMAC dihitung dari satu fungsi; `reset-demo` memakai seed yang sama (`reset_in_progress` disediakan untuk bypass trigger delete — sudah ada).

---

## 6. Kontrak API `/api/v1` (yang harus ada di Hono)

Paritas dengan yang sudah dipakai `Frontend/src/lib/api.ts` (24 path):
`POST auth/login`, `POST auth/register`, `POST auth/oauth`, `POST auth/logout`, `GET auth/session`, `GET public/summary`, `GET intents`, `POST intents/compile`, `POST intents/activate`, `GET inbox`, `POST inbox/simulate`, `PATCH inbox/:id/qty`, `POST inbox/:id/approve`, `POST inbox/:id/reject`, `GET consents`, `POST consents/revoke`, `POST consents/renew`, `GET ledger`, `POST ledger/verify`, `GET ledger/export`, `GET telemetry`, `POST system/kill-switch`, `POST system/acknowledge-auto-pause`, `POST system/reset-demo`.

Tambahan dari MD yang belum ada di kontrak Frontend (ditambahkan tanpa mengubah path lama):
`POST /api/v1/inbox/:id/open` (G-11 card-opened), `POST /api/v1/system/expire-check` (G-12 TTL), `POST /api/v1/customers/:id/redact` (G-04 redaksi-poros), `POST /api/v1/agent/run` (Gerbang B LLM), `GET /api/v1/llm/logs`, `GET /api/v1/health` (DB/LLM status). `POST intents/compile` menelepon LLM Gerbang A + `crossCheckIntentNumbers`; `POST inbox/:id/approve` dan `PATCH qty` melewati `evaluatePreActionCheck` + `executePipeline` (K6).

---

## 7. Fase eksekusi (berurutan; tiap fase satu commit yang bisa di-revert)

### Fase 0 — Baseline & lingkungan
- `npm ci` di `Frontend/` pada Linux (memperbaiki native `@rollup/rollup-linux-x64-gnu`, bin `+x`) → jalankan `npm run typecheck`, `npm test`, `npm run build` sebagai baseline tercatat.
- `npm install` di root (hono, wrangler, workers-types, typescript).
- Catat hasil baseline di `docs/AUDIT_REPORT.md` (fakta: 3 file test, jumlah test).
- **Terima**: `typecheck` + `test` + `build` Frontend hijau di mesin ini.

### Fase 1 — Shared core (tanpa framework)
- Pindahkan `Frontend/shared/policy-engine/` → `shared/policy-engine/`; perbarui alias Vite `@shared` → `../shared/policy-engine`, `tsconfig.app.json`, dan impor Worker.
- Satukan formatter/middleware kecil yang dobel (`src/time.ts` vs `router.ts`: `formatIDR`, tanggal WIB, `shortHash` → satu definisi di `shared`).
- Hapus tipe yang duplikat (`src/types.ts` domain internal vs `shared/policy-engine/types.ts` kontrak API) — pertahankan keduanya hanya jika beda peran, dokumentasikan.
- **Terima**: `tsc` root + Frontend lulus; `tests/policy-engine.test.ts` tetap lulus.

### Fase 2 — Backend Hono `/api/v1` (satu gerbang)
- Pecah `src/index.ts` menjadi `src/routes/*.ts` (auth, intents, inbox, consents, ledger, telemetry, system, public, agent) + `src/index.ts` sebagai perakit Hono + `notFound` ke `ASSETS.fetch`.
- Port semua handler Frontend ke Hono dengan **bentuk JSON yang sama** agar `Frontend/src/lib/api.ts` tidak berubah; auth memakai cookie session + middleware `requireAuth`/`requireRole` (pengganti `X-Demo-Role`).
- Pasang `evaluatePreActionCheck` 9 langkah + `executePipeline` dari `src/guardrail.ts`/`engine.ts` ke semua aksi; sambungkan `compileIntentWithLlm` ke `POST intents/compile`, `runAgentWithToolCalling` ke `POST agent/run`.
- Tambah endpoint MD yang belum ada (daftar §6).
- **Terima**: semua 24 path Frontend berfungsi lewat Hono (uji dengan kontrak yang sama + test); 403/401 RBAC sesuai; `simulate` + `approve` melewati pipeline gerbang yang sama.

### Fase 3 — Skema & seed tunggal
- Tulis `db/schema.sql` gabungan (§5), migrasi SQL dari `Frontend/db/schema.sql`, hapus `Frontend/db/`.
- Satu generator seed (`src/data/seed.ts` + `db/seed.sql`) dengan hash chain + HMAC sinkron; seed memuat suppliers/products/customers/tickets/llm_calls (MD) dan users/sessions demo (Frontend).
- **Terima**: fresh `db:migrate:local` + `db:seed:local`; `ledger/verify` mengembalikan `valid:true` (SHA+HMAC); `reset-demo` jalan; test `security` + `workflows` lulus di atas store baru.

### Fase 4 — Integrasi UI `Frontend/` + Worker
- `Frontend/vite.config.ts`: hapus plugin mock-edge; tambah `server.proxy['/api/v1'] = 'http://127.0.0.1:8787'`.
- Root `wrangler.jsonc` (menggantikan `Frontend/wrangler.toml`): `main: src/index.ts`, `assets.directory: "./Frontend/dist"`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`, binding D1 (`DB`), KV opsional (`KV` bila rate-limit/session tetap di KV).
- Root `package.json` orkestrasi: `dev` (api + ui), `build`, `typecheck` (root + Frontend), `test` (vitest), `deploy`, `db:migrate:local`, `db:seed:local`. Hapus `Frontend/wrangler.toml`, `Frontend/tsconfig.functions.json`, `Frontend/public/_redirects` (SPA fallback sudah di wrangler), pertahankan `public/_headers` bila kompatibel dengan assets Worker (verifikasi).
- UI: sesuaikan tipe response untuk field/tambahan MD (`expires_at`, `review_opened_at`, error `LLM_NOT_CONFIGURED` / `LLM_DAILY_CAP` dengan tampilan jujur), tombol buka kartu Tier 3 (G-11), tampilan TTL, dan pesan LLM gagal; hapus `src/pages/LoginPage.tsx` yatim.
- **Terima**: `npm run build` Frontend → `Frontend/dist`; `wrangler dev` menyajikan UI + `/api/v1` dari satu Worker; alur login → intent → inbox → approve/reject → ledger/verify/export berjalan end-to-end lokal dengan D1 lokal.

### Fase 5 — Test, dokumentasi, pembersihan
- Pindahkan `Frontend/tests/*` → `tests/` root; tambah test untuk celah MD yang baru disatukan: TTL expire, card-open, idempotensi, retry LLM & gagal jujur, prompt injection, PII masking, redaksi-poros, cross-check angka, auto-pause 3 blokir, aggregation anti-structuring.
- Hapus `public/` SPA vanilla lama, `Frontend/functions/`, `Frontend/functions/api/v1/_router.ts`, `src/seed-data.ts` duplikat (pilih satu), `Frontend/src/pages/LoginPage.tsx`.
- `README.md` root = runbook tunggal (gabung `Frontend/README.md`); pindahkan `docs/AUDIT_REPORT.md`, `docs/DEPLOY_CLOUDFLARE.md` ke root `docs/` (perbarui buat Worker + secrets: `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL`, `LLM_REASONING`, `LEDGER_HMAC_SECRET`, `ALLOW_DEMO_LOGIN`).
- Perbarui `GuardRail-SME-MVP-Lengkap.md` §11/§12/§22: stack **terkunci TS + Hono Worker**, UI React `Frontend/`, skema final, auth server-side; §24 D-7 runbook tercapai.
- **Terima**: `npm run typecheck` + `npm test` + `npm run build` + `wrangler deploy --dry-run` hijau; `git status` hanya berisi file final; nol duplikat backend/schema/seed.

---

## 8. Risiko & mitigasi

| Risiko | Mitigasi |
|---|---|
| Dua skema dengan nama tabel berbeda → data/seed bentrok | Skema gabungan ditetapkan di Fase 3 (§5); migration SQL eksplisit; seed dibuat ulang (data demo, aman di-reset) |
| Seed hash/HMAC tidak cocok setelah penggabungan ledger | Satu fungsi `computeEntryHash` + `computeEntryHmac` dipakai seed, `appendLedger`, dan `verify`; test `security.test.ts` memverifikasi |
| Mengganti `X-Demo-Role` ke session cookie bisa merusak UI lama | UI React sudah memakai `/api/v1/auth/*` + cookie — tinggal middleware Hono; tests login disesuaikan |
| `compile` berubah dari parser deterministik ke LLM → UI/test bisa pecah saat key belum ada | Kontrak: `503 LLM_NOT_CONFIGURED` ditampilkan jujur; UI punya fallback *prefill* parser deterministik + cross-check; test memakai LLM mock |
| `node_modules` kopian Windows (rollup/esbuild) | `npm ci` di Linux sebelum Fase 0; `dist` gitignored; jangan commit `node_modules` |
| `wrangler.toml` Pages dan `wrangler.jsonc` Worker bentrok / static assets + `_headers` | Satu config Worker (K8); cek `_headers` didukung assets Worker atau pindahkan aturan CSP ke response headers Worker |
| Kehilangan fitur Frontend saat menulis ulang ke Hono (rate-limit, OAuth, CSP, Hamilton, CSV) | Checklist paritas di Fase 2 + test `security`/`workflows` dipindah ke root sebagai gate |
| D1/KV ID masih placeholder | Tidak menghalangi pengembangan lokal (D1 local Miniflare); deploy nyata menunggu ID dari dashboard Cloudflare (`docs/DEPLOY_CLOUDFLARE.md`) |

---

## 9. Definition of Done

1. Satu sumber backend: `src/` Hono Worker dengan `/api/v1/*`; `public/` lama dan `Frontend/functions` terhapus.
2. Satu frontend: `Frontend/` React build → `Frontend/dist` disentuh `wrangler.jsonc` sebagai assets Worker.
3. Satu schema: `db/schema.sql` + `db/seed.sql`; `reset-demo` dan `ledger/verify` lulus.
4. Semua fitur MD (9 langkah pre-action check, consent per tujuan, G-01..G-14, LLM Muse Ember dua gerbang + retry 3×, TTL, review-open, idempotensi, redaksi UU PDP, prompt injection, hash chain + HMAC) dan semua fitur hardening Frontend (auth cookie/RBAC server, rate-limit, CSP, CSV sanitizer, Hamilton) berjalan di satu kode.
5. `npm run typecheck`, `npm test`, `npm run build`, `wrangler deploy --dry-run` hijau di mesin ini; didokumentasikan di `docs/AUDIT_REPORT.md`.
6. `README.md` root runbook + `docs/DEPLOY_CLOUDFLARE.md` + `GuardRail-SME-MVP-Lengkap.md` §11/§12/§22 sinkron dengan kode.

## 10. Sengaja ditunda (bukan bagian konsolidasi)

- Autentikasi produksi penuh (2FA, reset kata sandi via email) — mode demo server-side cukup untuk MVP.
- Layar pendukung Stitch yang belum ada di React (`Stok & Supplier`, `Demo Control Panel`, `Detail Tugas`, `Detail Ledger & Insiden`) — ditambahkan setelah konsolidasi backend.
- Ekspor PDF (tetap JSON/CSV), deploy nyata ke akun Cloudflare (ID D1/KV nyata).
