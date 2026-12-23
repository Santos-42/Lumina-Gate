# Lumina Gate — GuardRail SME

Platform tata kelola agen AI untuk UMKM ritel: Intent Studio, pengawasan 3-tier,
Privacy Proxy & Consent Gate, Scope Ledger + HMAC, dan ekspor bukti audit.

**Arsitektur (setelah konsolidasi):**

- Backend: **TypeScript + Hono** di Cloudflare Workers (`src/`, entrypoint `src/app.ts`) — prefix API `/api/v1/*`, auth sesi cookie HttpOnly, RBAC Owner/Staf di server.
- Frontend: **React 19 + Vite** di `Frontend/` (build ke `Frontend/dist`, disajikan sebagai Worker Assets).
- Data: **D1** satu skema `db/schema.sql`, seed `db/seed.sql`; kode bersama `shared/policy-engine/`.
- LLM: Muse Ember 1.1 via OpenAI-compatible endpoint (Gerbang A compile intent; memakai parser deterministik sebagai cross-check bila key kosong — selalu `llmUsed` dinyatakan jujur, tanpa mock).

Extensi MD yang sudah disatukan: TTL Tier 3 `EXPIRED_SAFE`, `POST /inbox/:id/open` (review-open G-11), `POST /system/expire-check`, `POST /customers/:id/redact` (redaksi-poros UU PDP), kolom `review_opened_at/expires_at/idempotency_key/model_id/prompt_version`.

## Perintah

```bash
npm install --include=dev          # root (config mesin ini omit=dev secara default)
npm --prefix Frontend install --include=dev
npm run dev                        # SATU perintah: Worker (8787) + Vite UI (5173, HMR, proxy /api)
```
`npm run dev` otomatis: build `Frontend/dist` bila belum ada, inisialisasi D1 lokal (`db/schema.sql` + `db/seed.sql`) bila belum ada, lalu menjalankan Worker Hono dan Vite sekaligus. Buka **http://127.0.0.1:5173** untuk UI dengan HMR; `http://127.0.0.1:8787` melayani API + hasil build.

```bash
npm run typecheck                  # root + Frontend
npm run test                       # vitest root (tests/)
npm run build                      # build Frontend/dist
npm run dev:api                    # Worker saja (tanpa Vite)
npm run dev:ui                     # Vite saja (butuh API di 8787)
npm run db:setup:local             # D1 lokal: schema + seed (reset)
npm run db:init:local              # D1 lokal schema saja
npm run db:seed:local              # D1 lokal seed saja
npm run deploy                     # build + wrangler deploy (perlu ID D1/KV asli di wrangler.jsonc)
```

Login demo: `owner@sumberpangan.id / OwnerDemo#Pass` dan `staf@sumberpangan.id / StafDemo#Pass`, atau tombol demo cepat bila `ALLOW_DEMO_LOGIN=true`.

Lihat `docs/DEPLOY_CLOUDFLARE.md` (dipindah ke root `docs/` bila ada) dan `GuardRail-SME-MVP-Lengkap.md` §11–§24.
