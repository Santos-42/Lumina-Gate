# Panduan Deploy Cloudflare Worker + D1 + KV

Aplikasi **Lumina Gate (GuardRail SME)** berjalan penuh di infrastruktur edge Cloudflare:

- **Cloudflare Workers (Hono)** — satu Worker, entrypoint `src/app.ts`, endpoint `GET/POST/PATCH /api/v1/*`, fallback static assets.
- **Worker Static Assets** — UI React+Vite hasil build di `Frontend/dist` (`wrangler.jsonc` → `assets.directory`).
- **Cloudflare D1 (SQLite)** — satu skema: `users`, `sessions`, `policy_versions`, `inbox_items`, `customer_consents`, `ledger_entries` (append-only + trigger), `system_state`, `suppliers`, `products`, `customer_tickets`, `llm_calls`.
- **Cloudflare KV** — opsional, rate-limit autentikasi (tanpa KV, rate-limit tidak aktif).
- **LLM** — endpoint OpenAI-compatible (default OpenRouter, model Muse Ember 1.1). Tanpa `LLM_API_KEY`, gerbang compile tetap jalan dengan parser deterministik dan menyatakan `llmUsed:false` secara jujur; tidak ada mock tersembunyi.

## 1. Pengembangan Lokal

```bash
# root
npm install --include=dev
npx wrangler d1 execute lumina-gate-db --local --file=./db/schema.sql   # npm run db:init:local
npx wrangler d1 execute lumina-gate-db --local --file=./db/seed.sql     # npm run db:seed:local

# Frontend
npm --prefix Frontend install --include=dev
```

Jalankan **satu perintah**:

```bash
npm run dev
```

Script `scripts/dev.mjs` menyalakan keduanya sekaligus:

| Proses | Yang berjalan | URL |
|---|---|---|
| Worker Hono + D1 lokal (`wrangler dev`) | API `/api/v1/*` + `Frontend/dist` (hasil build) | http://127.0.0.1:8787 |
| Vite React (HMR) | UI dengan hot reload; `/api` diproxy ke `127.0.0.1:8787` | http://127.0.0.1:5173 |

- Buka **http://127.0.0.1:5173** untuk pengembangan UI (HMR). `http://127.0.0.1:8787` menyajikan API + hasil build terakhir.
- `npm run dev` otomatis menjalankan `vite build` bila `Frontend/dist` belum ada, dan menjalankan `db/schema.sql` + `db/seed.sql` ke D1 lokal bila database lokal belum ada. Ctrl+C menghentikan kedua proses.
- Perlu satu proses saja: `npm run dev:api` (Worker saja) atau `npm run dev:ui` (Vite saja; butuh API di 8787).
- Ubah source UI saat pakai `http://127.0.0.1:8787`? Worker menyajikan `dist` statis — pakai Vite (5173) atau jalankan `npm run build` untuk mem-refresh `dist`.
- Reset data lokal kapan pun: `npm run db:setup:local` (schema + seed ulang idempoten).

### Kredensial demo lokal

- **Owner**: `owner@sumberpangan.id` / `OwnerDemo#Pass`
- **Staf**: `staf@sumberpangan.id` / `StafDemo#Pass`
- Atau tombol **Masuk Demo Owner / Staf** di halaman `/login` bila `ALLOW_DEMO_LOGIN=true`.

## 2. Persiapan Resource Produksi Cloudflare

```bash
npx wrangler login

# 1) D1
npx wrangler d1 create lumina-gate-db
# salin database_id ke `wrangler.jsonc` → d1_databases[0].database_id (ganti placeholder 0000…)

# 2) KV (opsional, untuk rate-limit login/register)
npx wrangler kv namespace create KV
# salin id ke `wrangler.jsonc` → kv_namespaces[0].id (ganti placeholder 0000…)

# 3) Migrasi + seed remote
npx wrangler d1 execute lumina-gate-db --remote --file=./db/schema.sql
npx wrangler d1 execute lumina-gate-db --remote --file=./db/seed.sql
```

## 3. Atur Secret Produksi

Jangan tulis rahasia di `wrangler.jsonc` atau repo. Atur lewat Wrangler:

```bash
npx wrangler secret put LEDGER_HMAC_SECRET   # wajib produksi, ≥32 byte acak
npx wrangler secret put LLM_API_KEY          # untuk Gerbang A/B LLM
# opsional: LLM_BASE_URL, LLM_MODEL, LLM_TIMEOUT_MS, LLM_REASONING sudah punya default di wrangler.jsonc `vars`
```

Contoh pembuatan secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

> Catatan: seed ledger (baris 139–142) ditandatangani dengan default `lumina-gate-demo-hmac-key`. Jika produksi memakai `LEDGER_HMAC_SECRET` berbeda, `ledger/verify` akan melaporkan tanda tangan seed tidak cocok — perbarui seed, atau jalankan Reset Demo setelah secret diset, atau pakai secret yang sama untuk seed. Set `ALLOW_DEMO_LOGIN=false` di produksi bila tidak ingin tombol demo aktif.

## 4. Build & Deploy

```bash
npm run typecheck   # root (Hono) + Frontend (strict)
npm run test        # vitest root (4 file, 30 test)
npm run build       # vite build → Frontend/dist
npm run deploy      # = npm run build && wrangler deploy
```

Atau langsung `npx wrangler deploy` setelah build. Satu deploy menerbitkan Worker + assets. Untuk CI dashboard: build command `npm run build`, root directory = repo root, `wrangler.jsonc` sudah menunjuk `main` dan `assets`.

Verifikasi pasca-deploy:

```bash
curl -s https://<worker>.workers.dev/api/health
curl -s https://<worker>.workers.dev/api/v1/public/summary
```

## 5. Perintah lain

| Perintah | Fungsi |
|---|---|
| `npm run typecheck` | `tsc --noEmit` root + `tsc -p tsconfig.app.json --noEmit` Frontend |
| `npm run test` | Vitest root (`tests/`: policy-engine, security, workflows, md-gaps) |
| `npm run build` | build UI (Vite) ke `Frontend/dist` |
| `npm run dev:api` / `dev:ui` | jalankan Worker saja / Vite saja |
| `npm run db:setup:local` | D1 lokal: schema + seed (reset) |
| `npm run db:init:local` / `db:seed:local` | D1 lokal schema/seed terpisah |
| `npx wrangler deploy --dry-run` | simulasi deploy tanpa publish |

> Catatan: `Frontend/dist` adalah artefak build (gitignored). Jangan edit manual; selalu hasilkan lewat `npm run build`.
