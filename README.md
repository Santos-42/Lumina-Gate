# Lumina Gate

Platform tata kelola agen AI untuk UMKM ritel: Intent Studio, pengawasan 3-tier,
Privacy Proxy & Consent Gate, Scope Ledger + HMAC, dan ekspor bukti audit.

**Arsitektur (setelah konsolidasi):**

- Backend: **TypeScript + Hono** di Cloudflare Workers (`src/`, entrypoint `src/app.ts`) — prefix API `/api/v1/*`, auth sesi cookie HttpOnly, RBAC Owner/Staf di server.
- Frontend: **React 19 + Vite** di `Frontend/` dengan **`@cloudflare/vite-plugin`** (satu dev server untuk UI + Worker + D1; build ke `Frontend/dist/client` + bundle Worker `Frontend/dist/lumina_gate`).
- Data: **D1** satu skema `db/schema.sql`, seed lokal demo `db/seed.sql` (JANGAN dipakai remote), seed production terpisah lewat `npm run cf:seed:prod`; kode bersama `shared/policy-engine/`. LLM ditunda: tanpa `LLM_API_KEY`, Gate A deterministik dan Gate B 503. Lihat `docs/DEPLOY_CLOUDFLARE.md`.
- LLM: Muse Ember 1.1 via OpenAI-compatible endpoint (Gerbang A compile intent; memakai parser deterministik sebagai cross-check bila key kosong — selalu `llmUsed` dinyatakan jujur, tanpa mock).

Extensi MD yang sudah disatukan: TTL Tier 3 `EXPIRED_SAFE`, `POST /inbox/:id/open` (review-open G-11), `POST /system/expire-check`, `POST /customers/:id/redact` (redaksi-poros UU PDP), kolom `review_opened_at/expires_at/idempotency_key/model_id/prompt_version`.

## Perintah

```bash
npm install --include=dev          # root (config mesin ini omit=dev secara default)
npm --prefix Frontend install --include=dev
npm run dev                        # SATU server Vite (5173): UI + Worker Hono /api/v1 + D1 lokal
```
`npm run dev` otomatis menginisialisasi D1 lokal (`db/schema.sql` + `db/seed.sql`) bila belum ada, lalu menjalankan satu server Vite di **http://127.0.0.1:5173**: UI React dengan HMR sekaligus Worker Hono (`/api/v1/*`) dan binding D1/KV lewat runtime `workerd` (`@cloudflare/vite-plugin`). Tidak ada port 8787 terpisah.

```bash
npm run typecheck                  # root + Frontend
npm run test                       # vitest root (tests/)
npm run build                      # build UI + bundle Worker via plugin Cloudflare
npm run db:setup:local             # D1 lokal: schema + seed (reset)
npm run db:init:local              # D1 lokal schema saja
npm run db:seed:local              # D1 lokal seed saja
npm run cf:configure -- --d1-id <uuid> --kv-id <hex>  # isi ID D1/KV production (setelah resource Cloudflare dibuat)
npm run cf:seed:prod                # generate db/seed.production.sql (Owner/policy/ledger genesis HMAC production; tanpa demo/LLM)
npm run cf:preflight                # validasi lokal sebelum deploy
npm run deploy                     # build + wrangler deploy --config Frontend/dist/lumina_gate/wrangler.json
```

Login demo: `owner@sumberpangan.id / OwnerDemo#Pass` dan `staf@sumberpangan.id / StafDemo#Pass`, atau tombol demo cepat bila `ALLOW_DEMO_LOGIN=true`.

Lihat `docs/DEPLOY_CLOUDFLARE.md` (dipindah ke root `docs/` bila ada) dan `GuardRail-SME-MVP-Lengkap.md` §11–§24.
