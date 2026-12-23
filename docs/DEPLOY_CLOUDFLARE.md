# Panduan Deploy Cloudflare Worker + D1 + KV

Aplikasi **Lumina Gate (GuardRail SME)** berjalan penuh di infrastruktur edge Cloudflare:

- **Cloudflare Workers (Hono)** — satu Worker, entrypoint `src/app.ts`, endpoint `GET/POST/PATCH /api/v1/*`, fallback static assets.
- **Worker Static Assets** — UI React+Vite dibangun oleh `@cloudflare/vite-plugin`: aset klien di `Frontend/dist/client`, bundle Worker + `wrangler.json` hasil build di `Frontend/dist/lumina_gate`.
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

Script `scripts/dev.mjs` menjalankan **satu server Vite** di **http://127.0.0.1:5173** dengan `@cloudflare/vite-plugin` (`Frontend/vite.config.ts`):

| Yang berjalan dalam server yang sama | Detail |
|---|---|
| UI React (Vite + HMR) | Semua halaman, aset, dan hot reload |
| Worker Hono `/api/v1/*` | Entrypoint `src/index.ts`/`src/app.ts` berjalan di `workerd` lewat plugin |
| Binding D1 + KV lokal | `DB`/`KV` dari `wrangler.jsonc`; state D1 di root `.wrangler/state` (sama dengan `npm run db:setup:local`) |

- `npm run dev` otomatis menjalankan `db/schema.sql` + `db/seed.sql` ke D1 lokal bila database lokal belum ada. Ctrl+C menghentikan server.
- Tidak ada lagi proses/port 8787 terpisah; `/api` tidak diproxy karena ditangani plugin dalam server Vite yang sama.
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
npm run test        # vitest root (6 file, 79 test)
npm run build       # Vite plugin → Frontend/dist/client + Frontend/dist/lumina_gate
npm run deploy      # = npm run build && wrangler deploy --config Frontend/dist/lumina_gate/wrangler.json
```

Satu deploy menerbitkan Worker + assets. Config `wrangler.jsonc` di root adalah sumber konfigurasi untuk plugin saat dev/build; hasil build menghasilkan config deploy `Frontend/dist/lumina_gate/wrangler.json` yang dipakai `npm run deploy`. Jangan jalankan `wrangler deploy` polos dari `Frontend/` karena redirect `.wrangler/deploy/config.json` berada di luar folder config user — gunakan `npm run deploy` atau `--config Frontend/dist/lumina_gate/wrangler.json`.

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
| `npm run build` | build UI + bundle Worker (plugin Cloudflare) ke `Frontend/dist` |
| `npm run db:setup:local` | D1 lokal: schema + seed (reset) |
| `npm run db:init:local` / `db:seed:local` | D1 lokal schema/seed terpisah |
| `npx wrangler deploy --dry-run --config Frontend/dist/lumina_gate/wrangler.json` | simulasi deploy tanpa publish |

> Catatan: `Frontend/dist` dan `.wrangler/` adalah artefak build/state (gitignored). Jangan edit manual; selalu hasilkan lewat `npm run dev` / `npm run build`.
