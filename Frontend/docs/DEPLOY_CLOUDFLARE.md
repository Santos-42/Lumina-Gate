# Panduan Deploy Cloudflare Pages, D1, dan KV

Aplikasi **GuardRail SME** dirancang untuk berjalan penuh di infrastruktur edge Cloudflare:
- **Cloudflare Pages**: Hosting frontend statis Vite (`dist/`).
- **Cloudflare Pages Functions (Workers)**: Endpoint REST `/api/v1/*`.
- **Cloudflare D1 (SQLite)**: Penyimpanan persisten `users`, `sessions`, `policy_versions`, `inbox_items`, `customer_consents`, `ledger_entries` (append-only), dan `system_state`.
- **Cloudflare KV**: Cache cepat untuk sesi aktif dan status pembekuan sistem (Kill Switch / Auto-Pause).

## 1. Pengembangan Lokal

### Mode Cepat (`mock-edge` otomatis)
Tidak memerlukan akun Cloudflare atau konfigurasi binding:
```bash
npm install
npm run dev
```
Vite otomatis mengarahkan `/api/v1/*` ke `functions/api/v1/_router.ts` dengan `MemoryEdgeStore`, lengkap dengan sesi cookie `HttpOnly`, RBAC server-side, dan rantai SHA-256 + HMAC-SHA256.

### Mode Cloudflare Pages Functions + D1 Lokal
```bash
npm run build
npm run db:migrate:local
npm run db:seed:local
npm run cf:dev
```

### Kredensial Akun Demo Lokal
- **Owner**: `owner@sumberpangan.id` / `OwnerDemo#Pass`
- **Staf**: `staf@sumberpangan.id` / `StafDemo#Pass`

> Atau gunakan tombol **Masuk Demo Owner** dan **Masuk Demo Staf** di halaman `/login` yang tetap memanggil `POST /api/v1/auth/login`.

## 2. Persiapan Resource Produksi Cloudflare

1. Login Wrangler:
   ```bash
   npx wrangler login
   ```
2. Buat database D1:
   ```bash
   npx wrangler d1 create guardrail-sme-db
   ```
   Salin `database_id` ke `wrangler.toml` pada bagian `[[d1_databases]]`.
3. Buat KV Namespace:
   ```bash
   npx wrangler kv namespace create KV
   ```
   Salin `id` ke `wrangler.toml` pada bagian `[[kv_namespaces]]`.
4. Jalankan migrasi dan seed pada D1 remote:
   ```bash
   npx wrangler d1 execute guardrail-sme-db --remote --file=./db/schema.sql
   npx wrangler d1 execute guardrail-sme-db --remote --file=./db/seed.sql
   ```

## 3. Atur Secret Produksi

Jangan pernah menuliskan kunci rahasia di dalam `wrangler.toml` atau repositori Git. Atur secret HMAC ledger melalui Wrangler:
```bash
npx wrangler pages secret put LEDGER_HMAC_SECRET --project-name=guardrail-sme
```
Gunakan string acak kriptografis minimal 32 byte (contoh pembuatan lokal: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

> Catatan: jika `db/seed.sql` dipakai di produksi bersama secret HMAC baru, jalankan Reset Demo atau perbarui `hmac_signature` baris seed agar sesuai dengan secret produksi.

## 4. Deploy ke Cloudflare Pages

```bash
npm run typecheck
npm run test
npm run build
npx wrangler pages deploy dist --project-name=guardrail-sme
```

Atau hubungkan repositori Git langsung di Dashboard Cloudflare Pages:
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Bindings**: D1 (`DB` -> `guardrail-sme-db`), KV (`KV` -> namespace KV)
- **Environment Variable / Secret**: `LEDGER_HMAC_SECRET`
