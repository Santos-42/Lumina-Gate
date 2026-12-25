# Panduan Deploy Cloudflare Worker + D1 + KV

Aplikasi **Lumina Gate** berjalan penuh di infrastruktur edge Cloudflare:

- **Cloudflare Workers (Hono)** — satu Worker, entrypoint `src/app.ts`, endpoint `GET/POST/PATCH /api/v1/*`, fallback static assets.
- **Worker Static Assets** — UI React+Vite dibangun oleh `@cloudflare/vite-plugin`: aset klien di `Frontend/dist/client`, bundle Worker + `wrangler.json` hasil build di `Frontend/dist/lumina_gate`.
- **Cloudflare D1 (SQLite)** — satu skema: `users`, `sessions`, `policy_versions`, `inbox_items`, `customer_consents`, `ledger_entries` (append-only + trigger), `system_state`, `suppliers`, `products`, `customer_tickets`, `llm_calls`.
- **Cloudflare KV** — opsional, rate-limit autentikasi (tanpa KV, rate-limit tidak aktif).
- **LLM (ditunda)** — tidak perlu `LLM_API_KEY` untuk deploy saat ini. Tanpa key, Gerbang A memakai parser deterministik (`llmUsed:false`) dan Gerbang B mengembalikan `503 LLM_NOT_CONFIGURED`; tidak ada mock tersembunyi. Konfigurasi LLM dapat ditambahkan nanti tanpa mengubah langkah deploy dasar.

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

## 2. Yang Harus Disiapkan User untuk Cloudflare

Codebase sudah memiliki konfigurasi production, guard produksi (`APP_ENV=production`, `ALLOW_DEMO_LOGIN=false`), schema D1, script konfigurasi ID, generator seed production (tanpa akun demo), dan preflight lokal. Yang hanya dapat disediakan oleh Anda:

1. **Akun Cloudflare + autentikasi Wrangler** — jalankan `npx wrangler login` atau siapkan `CLOUDFLARE_API_TOKEN` dengan izin Workers Scripts, D1, dan Workers KV.
2. **Resource D1 dan KV nyata** — buat di akun Cloudflare, lalu berikan dua ID:
   - `database_id` D1 (format UUID) dari `npx wrangler d1 create lumina-gate-db`.
   - `id` KV namespace (32 karakter hex) dari `npx wrangler kv namespace create KV`.
3. **Secret `LEDGER_HMAC_SECRET` production** — string acak minimal 32 byte/karakter (mis. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Simpan di password manager; JANGAN pakai `lumina-gate-demo-hmac-key`. Secret yang sama dipakai saat generate seed dan saat `wrangler secret put`.
4. **Kredensial Owner production** — email, nama, password minimal 12 karakter, dan nama toko. Akun ini dibuat oleh generator seed production; akun demo lokal tidak pernah dibawa ke production.
5. **Persetujuan eksplisit** sebelum menjalankan perintah `--remote` (migrasi schema, seed production, set secret, `npm run deploy`). Saya tidak akan menghubungi Cloudflare tanpa itu.

**Tidak diperlukan untuk tahap ini:** `LLM_API_KEY` atau secret LLM lain. Biarkan LLM dalam mode deterministik/disabled.

## 3. Konfigurasi Sesudah Resource Cloudflare Dibuat

```bash
# setelah wrangler login dan D1/KV sudah dibuat:
npm run cf:configure -- --d1-id <database-uuid-dari-wrangler> --kv-id <32-hex-id-dari-wrangler>
```

`cf:configure` mengganti placeholder `00000000-...`/`000...` di `wrangler.jsonc`, memastikan `APP_ENV=production` dan `ALLOW_DEMO_LOGIN=false`, serta menolak ID placeholder.

Lalu buat seed production **tanpa akun demo** (file di-ignore Git, mode 600):

```bash
export PROD_OWNER_EMAIL="owner@tokoanda.id"
export PROD_OWNER_NAME="Nama Owner"
export PROD_STORE_NAME="Nama Toko"
# gunakan prompt aman agar password tidak masuk shell history:
read -r -s -p "Password Owner (min 12): " PROD_OWNER_PASSWORD; echo
export PROD_OWNER_PASSWORD
export LEDGER_HMAC_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
npm run cf:seed:prod
```

Script menulis `db/seed.production.sql` berisi: satu akun Owner (PBKDF2-HMAC-SHA256), policy awal `v1`, `system_state` bersih, katalog supplier/produk awal, dan ledger genesis baris #139 yang ditandatangani `LEDGER_HMAC_SECRET` production. Tidak ada user demo, password demo, consent/tiket pelanggan demo, atau konfigurasi LLM. Setelah selesai, hapus variabel password dari shell (`unset PROD_OWNER_PASSWORD`) dan jangan commit file seed.

## 4. Migrasi, Secret, Preflight, dan Deploy

Jalankan setelah semua item di §2 tersedia dan Anda setuju menyentuh resource remote:

```bash
# 1) Skema remote (jangan pakai db/seed.sql demo!)
npx wrangler d1 execute lumina-gate-db --remote --file=./db/schema.sql
npx wrangler d1 execute lumina-gate-db --remote --file=./db/seed.production.sql

# 2) Secret production (nilai harus sama dengan saat generate seed)
npx wrangler secret put LEDGER_HMAC_SECRET
# JANGAN jalankan LLM_API_KEY dulu untuk tahap ini.

# 3) Validasi lokal wajib sebelum publish
npm run typecheck
npm run test
npm run build
npm run cf:preflight

# 4) Deploy Worker + static assets
npm run deploy
```

Catatan keamanan:
- JANGAN pernah menjalankan `npx wrangler d1 execute ... --remote --file=./db/seed.sql`: file itu berisi akun/ledger demo yang ditandatangani key demo.
- `.dev.vars` lokal (`APP_ENV=development`, demo login, tanpa LLM key) tidak ikut ter-upload ke Cloudflare; jangan ubah menjadi production secret.
- `wrangler.jsonc` harus `APP_ENV=production` dan `ALLOW_DEMO_LOGIN=false`; `cf:configure` mengunci ini. Produksi tanpa `LEDGER_HMAC_SECRET` akan fail-fast 500 dan preflight akan mengingatkan sebelum deploy.
- `LEDGER_HMAC_SECRET` harus sama persis dengan yang dipakai generator seed; jika diubah setelah seed, `ledger/verify` akan menolak HMAC genesis dan Anda harus regenerate seed/reset D1.
- LLM ditunda: Gate A deterministik (`llmUsed:false`), Gate B `503 LLM_NOT_CONFIGURED`. Jika nanti diaktifkan, tambahkan Worker Secret `LLM_API_KEY` (tidak perlu mengubah seed). `wrangler.jsonc` boleh tetap memuat var `LLM_BASE_URL`/`LLM_MODEL`; tanpa key fitur LLM tidak aktif.

### Verifikasi pasca-deploy

```bash
curl -s https://<worker>.workers.dev/api/health
curl -s https://<worker>.workers.dev/api/v1/public/summary
curl -s https://<worker>.workers.dev/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"<owner-production>","password":"<password>"}'
```

Cek wajib setelah login Owner production (simpan cookie sesi):
- `GET /api/health` → `db_ok:true`, `llm_key_configured:false`.
- `POST /api/v1/ledger/verify` → `valid:true`, `hmacVerified:true`, `count:1`.
- `GET /api/v1/public/summary` tanpa cookie → tanpa `operationalStatus`/`passedChecks`/`lastBlockedLabel`.
- `POST /api/v1/system/reset-demo` → `403 RESET_DEMO_DISABLED`.
- Login demo (`demoRole`) → `403 DEMO_LOGIN_DISABLED`; OAuth sandbox → `403 OAUTH_SIMULATION_DISABLED`.
- Uji paralel approval pada item yang sama → satu `200`, satu `409`, satu baris ledger.
- Backup/export ledger JSON + CSV, lalu simpan bukti deploy.

## 6. Rebuild dari Nol + Auto-Deploy dari GitHub (Workers Builds)

Kondisi saat ini: repo **belum** punya `.github/workflows`, dan deploy sebelumnya dilakukan manual lewat `npm run deploy` dari working tree lokal. Push ke `main` tidak akan mengubah Worker sampai Workers Builds Git integration dihubungkan.

Urutan rebuild yang aman:

1. **Hapus resource Cloudflare lama** (tidak bisa dibatalkan; pastikan data lama tidak dibutuhkan). Lewat dashboard Cloudflare lebih aman, atau CLI:
   ```bash
   npx wrangler delete lumina-gate
   npx wrangler kv namespace delete --namespace-id 884618c0eacc48029dd029245ca61e5f
   npx wrangler d1 delete lumina-gate-db
   ```
   Worker dihapus lebih dulu, lalu KV dan D1. Hapus juga file lokal `db/seed.production.sql` (`rm db/seed.production.sql`) karena seed itu terikat ke HMAC secret lama.
2. **Buat resource baru** D1 dan KV di akun Cloudflare, lalu jalankan:
   ```bash
   npm run cf:configure -- --d1-id <database-uuid-baru> --kv-id <32-hex-id-baru>
   ```
   Config akan mempertahankan `APP_ENV=production`, `ALLOW_DEMO_LOGIN=false`, `workers_dev: true`, `preview_urls: false`, dan tidak menulis secret LLM.
3. **Buat seed production baru** dengan Owner + `LEDGER_HMAC_SECRET` baru (lihat §3), lalu terapkan schema + `db/seed.production.sql` ke D1 baru (lihat §4). Jangan pernah pakai `db/seed.sql` remote.
4. **Commit + push ke GitHub `main`**:
   - Semua perubahan kode (termasuk penghapusan `Frontend/public/_redirects`, script `scripts/*`, `wrangler.jsonc` dengan ID baru) harus sudah di-commit dan di-push ke branch `main`.
   - Pastikan `db/seed.production.sql`, `.dev.vars`, `.env`, `Frontend/dist`, `.wrangler` tidak ikut ter-commit (semuanya gitignored).
5. **Hubungkan Worker ke GitHub lewat Cloudflare Workers Builds**:
   - Cloudflare Dashboard → **Workers & Pages** → **Create / Import a repository** → pilih repo `Santos-42/Lumina-Gate`, branch `main`, root `/`.
   - **Build command**:
     ```bash
     npm ci --include=dev && npm --prefix Frontend ci --include=dev && npm run build
     ```
     Jangan menaruh `npm run cf:preflight` di build command CI: preflight memerlukan `db/seed.production.sql` lokal yang sengaja tidak di-commit.
   - **Deploy command**:
     ```bash
     npx wrangler deploy --config Frontend/dist/lumina_gate/wrangler.json
     ```
     Pakai config hasil build Vite plugin, bukan `wrangler deploy` polos dari root.
   - Set **Worker Secret** `LEDGER_HMAC_SECRET` di dashboard Worker → Settings → Variables and Secrets (nilai yang sama dengan saat generate seed). Jangan set `LLM_API_KEY` dulu. Secret tidak boleh masuk GitHub.
6. **Setelah terhubung**, setiap push ke `main` akan memicu build + deploy otomatis. Yang tetap manual (tidak ikut GitHub push): perubahan schema/seed D1 (`wrangler d1 execute --remote`), pembuatan KV/D1, dan perubahan Worker Secrets.
7. **Verifikasi** setelah build GitHub pertama: health, public summary, login Owner production, `ledger/verify` valid+HMAC, `reset-demo` 403, login demo 403, dan approval paralel.

Alternatif jika tidak ingin Workers Builds dashboard: tambahkan GitHub Actions yang menjalankan build + `wrangler deploy` dengan secret repo `CLOUDFLARE_API_TOKEN` dan `CLOUDFLARE_ACCOUNT_ID`; tetapi integrasi Workers Builds lebih langsung dan tidak menyimpan token Cloudflare di GitHub.

## Perintah Persiapan Cloudflare

| Perintah | Fungsi |
|---|---|
| `npm run cf:configure -- --d1-id <uuid> --kv-id <hex>` | Isi ID D1/KV asli ke `wrangler.jsonc`, paksa default production aman |
| `npm run cf:seed:prod` | Generate `db/seed.production.sql` (Owner + policy + katalog + ledger genesis HMAC production; tanpa LLM/demo) |
| `npm run cf:preflight` | Validasi lokal sebelum deploy (ID asli, flag production, seed production ada, layout aman) |
| `npm run deploy` | Build lalu deploy Worker + assets via config hasil build |
| `npx wrangler deploy --dry-run --config Frontend/dist/lumina_gate/wrangler.json` | Simulasi deploy tanpa publish |

## 5. Perintah lain

| Perintah | Fungsi |
|---|---|
| `npm run typecheck` | `tsc --noEmit` root + `tsc -p tsconfig.app.json --noEmit` Frontend |
| `npm run test` | Vitest root (`tests/`: policy-engine, security, workflows, md-gaps, golden, advanced-compliance, d1-atomicity) |
| `npm run build` | build UI + bundle Worker (plugin Cloudflare) ke `Frontend/dist` |
| `npm run db:setup:local` | D1 lokal: schema + seed (reset) |
| `npm run db:init:local` / `db:seed:local` | D1 lokal schema/seed terpisah |
| `npx wrangler deploy --dry-run --config Frontend/dist/lumina_gate/wrangler.json` | simulasi deploy tanpa publish |

> Catatan: `Frontend/dist` dan `.wrangler/` adalah artefak build/state (gitignored). Jangan edit manual; selalu hasilkan lewat `npm run dev` / `npm run build`.
