# Audit Menyeluruh — Lumina Gate

Tanggal audit: 24 Desember 2026  
Mode: read-only; tidak ada perubahan kode aplikasi.  
Asumsi beban: satu presenter atau tim kecil yang menjalankan demo lokal, bukan deployment multi-tenant dengan trafik tinggi.

## Ringkasan

Lumina Gate adalah aplikasi tata kelola UMKM dengan React UI, Hono Worker, D1 storage, pemeriksaan tier/consent deterministik, drafting LLM opsional, dan Scope Ledger SHA-256/HMAC.

Build dan pengujian berjalan:

- `npm run typecheck`: lolos.
- `npm run test`: **113/113** lolos (setelah Sprint 3 lokal + perbaikan review keamanan + kesiapan Cloudflare).
- `npm run build`: lolos.
- `wrangler deploy --dry-run --config Frontend/dist/lumina_gate/wrangler.json`: lolos sebelum upload.
- Laporan audit produksi tanpa dev dependency: 0 advisory.
- Laporan audit root dan Frontend dengan `--include=dev`: masing-masing 2 critical + 1 moderate melalui Vitest/tinypool.

**Verdict awal (24 Des 2026):** belum aman untuk deploy. Perbaiki temuan **Must fix 1–11** terlebih dahulu, terutama OAuth, registrasi Owner, bypass Tier 3, dan integritas ledger.

**Pembaruan Sprint 1 P0 Hardening (25 Des 2026, branch `fix/sprint1-security-hardening`):** seluruh temuan **Must fix #1 s/d #11** serta sebagian **Should fix (#12 s/d #17)** telah ditutup di kode dan diverifikasi oleh suite regresi otomatis (`npm run typecheck` EXIT 0, `npm run test` **86/86 lulus**, `npm run build` EXIT 0):
- **#1 OAuth bypass**: ditolak `403 OAUTH_SIMULATION_DISABLED` saat `ALLOW_DEMO_LOGIN="false"` atau `APP_ENV="production"`; akun lokal eksisting ditolak `409 OAUTH_ACCOUNT_CONFLICT`; role dari body diabaikan dan akun sandbox baru dipaksa `Staf`.
- **#2 Registrasi publik Owner**: `role` dari body diabaikan; seluruh registrasi publik selalu menghasilkan peran `Staf`.
- **#3 Bypass Tier 3 via qty/open**: `qty.ts` menolak non-Owner pada `baseTier === 3` / `effectiveTier === 3` (`403 TIER3_OWNER_ONLY`); `getEffectiveTier` & `preaction.ts` menegakkan `effectiveTier >= baseTier`; `open.ts` mengembalikan `403 OWNER_ONLY` untuk non-Owner.
- **#4 & #9 Integritas Ledger**: canonical hash mencakup `detailTitle`, `decision`, `reason`, `amountIdr`; chain kosong mengembalikan `valid: false` dengan `code: 'EMPTY_CHAIN'`; hash & HMAC `db/seed.sql` baris #139-#142 dihitung ulang.
- **#5, #7 & #8 Fail-fast produksi & Reset Demo**: `LEDGER_HMAC_SECRET` dan binding D1 `DB` wajib ada saat `APP_ENV="production"` (tanpa fallback publik/`MemoryEdgeStore`); `reset-demo` ditolak `403 RESET_DEMO_DISABLED` saat `APP_ENV="production"` dan `ALLOW_DEMO_LOGIN="false"`.
- **#6 Consent renew**: dikunci khusus Owner (`403`); status `opt-out` wajib menyertakan `reconsentEvidence` minimal 8 karakter (`400 RECONSENT_EVIDENCE_REQUIRED`).
- **#10 Atomicity approval/reject**: `updateInboxResolution` memakai conditional update `WHERE id = ? AND status = 'pending'` + cek `meta.changes === 1`; race paralel mengembalikan `409 ALREADY_PROCESSED`.
- **#11 & #12 D1 store**: `updateSystemState` menyimpan `llm_errors`, `gate_latency_p50`, `gate_latency_p95`, `model_status`, `updated_at`; rolling aggregate memakai `datetime(updated_at) >= datetime(?)` dengan cutoff ISO.
- **#13-#17 Rate-limit, Public Summary, Session KV & PII masking**: `enforceRateLimit` memprioritaskan `CF-Connecting-IP` / `userId` dengan fallback in-memory serta dipasang pada `/api/v1/agent/run` & `/api/v1/intents/compile`; `public/summary` disanitasi dari nama pelanggan/produk/order; `getSession` menjadikan D1 sumber kebenaran & `deleteSession` membersihkan KV; `draft.reasoning` & `draft_text` disaring `maskFreeText`.
**Pembaruan Sprint 3 lokal (25 Des 2026, tanpa deploy Cloudflare/API key):**
- **#4 Canonical ledger v3:** payload JSON-encoded mencakup seluruh field tersimpan + marker `ledger-v3`, tanpa delimiter ambigu (`|`) dan membedakan `null` vs string kosong; seed SQL #139–#142 dihitung ulang dengan `created_at` tetap `2026-12-25T00:00:00.000Z`; test tamper per-field + anti-kolisi ditambahkan.
- **#10 Atomicity:** approve/reject/qty/catalog/consent/redact/kill-switch/ack, item agen (`commitInboxItem`), pembukaan kartu Owner (`commitReviewOpened`), dan expiry Tier 3 (`expireStaleTier3`) memakai commit store (Memory rollback, D1 `db.batch()`); guard update D1 memakai `INSERT ... SELECT ... WHERE changes() = 1` dan update `system_state` dikunci pada baris ledger yang baru masuk, sehingga guard gagal tidak menyisakan ledger/counter; test D1 asli via `node:sqlite` ditambahkan; append Memory diserialisasi; D1 append retry+backoff; `updateSystemState` D1 parsial per-kolom; `createInboxItem` menangani UNIQUE idempotency.
- **Hardening lanjutan:** rate-limit hanya mempercayai `CF-Connecting-IP` saat `APP_ENV=production` (non-produksi memakai bucket lokal tetap; spoof header tidak menambah bucket); `agent/run` menolak instruction injeksi + masking PII; `public/summary` hanya mengirim status operasional/`passedChecks`/`lastBlockedLabel` ke sesi terautentikasi (client anonim tidak menerima status kill switch/auto-pause); kill-switch deaktivasi tidak mereset auto-pause; `expire-check` Owner-only; `open` Staf non-Tier-3 mengembalikan state aktual; `consents/revoke` ID tak dikenal → 404; `ledger` menambah `filteredCount`; `readJsonBody` byte-accurate; helper mati `maskObjectStrings`/`detectRawPii` dihapus.
- **Dependency dev (residual):** advisory Vitest/tinypool tetap ada karena upgrade ke Vitest 4.1.12 terblokir bug npm lokal `Cannot read properties of null (reading 'edgesOut')` + timeout registry; `npm audit --omit=dev` tetap 0. Target upgrade tetap Vitest `^4.1.12` (kompatibel Vite 6) saat npm/registry pulih. Produksi tanpa dev dependency tidak terdampak.
- **Kesiapan Cloudflare (lokal, belum deploy):** ditambahkan `scripts/prepare-production-seed.mjs` (`npm run cf:seed:prod`) yang membuat Owner/policy/katalog/ledger genesis production tanpa akun/ledger demo, ditandatangani `LEDGER_HMAC_SECRET` production; `scripts/cloudflare-configure.mjs` (`npm run cf:configure -- --d1-id ... --kv-id ...`) mengganti ID placeholder dan memaksa `APP_ENV=production`/`ALLOW_DEMO_LOGIN=false`; `scripts/cloudflare-preflight.mjs` (`npm run cf:preflight`) memeriksa prasyarat lokal sebelum deploy. Panduan lengkap di `docs/DEPLOY_CLOUDFLARE.md`.
- **Sisa prasyarat deploy produksi (hanya user/Cloudflare):** login/akun Cloudflare, create D1/KV dan berikan ID-nya, sediakan `LEDGER_HMAC_SECRET` production (sama dengan saat generate seed), kredensial Owner production, dan persetujuan eksplisit untuk migrasi remote + deploy. **LLM ditunda: `LLM_API_KEY` tidak diperlukan** pada tahap ini (Gate A deterministik, Gate B 503).

## Must fix

### 1. OAuth login bypass verifikasi identitas

- **File:** `src/api/v1/auth/oauth.ts:51-131`
- **Masalah:** Endpoint menerima email dan role langsung dari request tanpa verifikasi ID token, authorization code, atau password.
- **Bukti:** Saya reproduksi login sebagai Owner `owner@sumberpangan.id` hanya dengan email tersebut; server mengembalikan sesi Owner valid.
- **Perbaikan:** Hapus endpoint sampai alur OAuth dengan verifikasi ID token tersedia. Jangan terima `role` dari client.
- **Risiko jika dibiarkan:** Siapa pun yang mengetahui email dapat mengambil alih akun tersebut.

### 2. Registrasi publik dapat membuat Owner

- **File:** `src/api/v1/auth/register.ts:34`
- **Masalah:** Registrasi publik menerima `role: "Owner"` dan default role adalah Owner.
- **Bukti:** Saya reproduksi akun baru unauthenticated menerima sesi Owner valid.
- **Perbaikan:** Default baru ke Staf. Penugasan Owner hanya melalui alur Owner yang sudah terautentikasi.
- **Risiko jika dibiarkan:** Siapa pun dapat memperoleh hak Owner penuh.

### 3. Staf dapat menurunkan dan menyetujui tugas Tier 3

- **File:** `src/api/v1/inbox/[id]/qty.ts:31-120`, `shared/policy-engine/router.ts:65-81`
- **Masalah:** Edit qty tidak memiliki pemeriksaan peran Tier 3, dan perhitungan tier mengabaikan `baseTier`.
- **Bukti:** Saya reproduksi Staf mengubah `t3-mgr-2l` dari qty 180 menjadi 10; item menjadi Tier 2 dan approve berhasil.
- **Perbaikan:** Larang edit non-Owner saat `baseTier === 3`; jangan pernah mengembalikan effective tier di bawah `baseTier`.
- **Risiko jika dibiarkan:** Kontrol Owner untuk PO bernilai tinggi dapat dilewati.

### 4. Hash ledger tidak mencakup seluruh field audit

- **File:** `shared/policy-engine/crypto.ts:56-96`
- **Masalah:** Canonical payload hanya mencakup sebagian field yang disimpan.
- **Bukti:** Saya mengubah `detailTitle`, `decision`, `reason`, dan `amountIdr`; `verifyLedgerChain` tetap mengembalikan `valid: true`.
- **Perbaikan:** Sertakan seluruh field audit yang disimpan dalam canonical payload dan tambahkan test tamper untuk tiap field.
- **Risiko jika dibiarkan:** Ledger dapat diubah tanpa terdeteksi.

### 5. HMAC secret memiliki fallback publik

- **File:** `src/api/v1/_lib/types.ts:33-35`
- **Masalah:** Tanpa `LEDGER_HMAC_SECRET`, aplikasi diam-diam memakai `lumina-gate-demo-hmac-key`.
- **Bukti:** Secret tersebut tertulis di source dan digunakan untuk menandatangani seed ledger.
- **Perbaikan:** Wajibkan secret eksplisit di produksi dan gagalkan startup bila kosong; pisahkan secret demo dan produksi.
- **Risiko jika dibiarkan:** Tanda tangan HMAC dapat dipalsukan oleh pihak yang mengetahui source.

### 6. Staf dapat mengaktifkan kembali consent opt-out

- **File:** `src/api/v1/consents/renew.ts:18`
- **Masalah:** Renew memakai autentikasi umum dan langsung mengatur `promoStatus: 'aktif'` tanpa bukti re-consent.
- **Bukti:** Saya reproduksi Staf mengubah `#PLG-4410` dari `opt-out` menjadi `aktif` melalui endpoint renew.
- **Perbaikan:** Wajibkan Owner dan verifikasi re-consent pelanggan; jangan otomatis me-renew opt-out.
- **Risiko jika dibiarkan:** Consent Gate dapat dilewati.

### 7. Konfigurasi produksi membuka demo dan fallback in-memory

- **File:** `wrangler.jsonc:24-27`, `src/api/v1/_lib/store.ts:2271-2287`
- **Masalah:** `APP_ENV=production` tetapi `ALLOW_DEMO_LOGIN=true`. Tanpa binding D1, aplikasi jatuh ke `mock-edge`; state tersimpan hanya di isolate dan hilang saat restart.
- **Perbaikan:** Nonaktifkan demo login di produksi, wajibkan binding D1, dan gagal cepat bila binding produksi tidak tersedia.
- **Risiko jika dibiarkan:** Sesi tanpa kredensial dan kehilangan data dapat terjadi.

### 8. Reset Demo adalah jalur penghapusan ledger

- **File:** `src/api/v1/system/reset-demo.ts:13-20`, `src/api/v1/_lib/store.ts:2049-2268`
- **Masalah:** Endpoint menghapus ledger lalu mengisi ulang seed. Pada D1, trigger delete di-bypass saat `reset_in_progress=1`; jika proses terputus, flag dapat tertinggal.
- **Perbaikan:** Nonaktifkan endpoint ini di produksi atau pisahkan ke environment admin/demo terisolasi. Tambahkan proteksi agar flag reset tidak berlaku selamanya.
- **Risiko jika dibiarkan:** Riwayat audit dapat dihapus.

### 9. Ledger kosong dianggap “utuh”

- **File:** `shared/policy-engine/crypto.ts:106-168`
- **Masalah:** Untuk array kosong, loop verifikasi tidak berjalan dan fungsi tetap kembali `valid: true`.
- **Perbaikan:** Kembalikan hasil khusus `empty` atau tidak valid untuk chain kosong.
- **Risiko jika dibiarkan:** Monitor integritas memberikan false positive.

### 10. Approval dan penulisan ledger tidak atomik

- **File:** `src/api/v1/inbox/[id]/approve.ts:44-62,271`, `src/api/v1/_lib/store.ts:1850-1971`
- **Masalah:** Pada D1, dua request dapat sama-sama membaca status `pending`; UPDATE tidak memiliki `AND status='pending'`. Retry penulisan ledger dapat gagal setelah beberapa percobaan.
- **Perbaikan:** Gunakan UPDATE bersyarat, tangani UNIQUE dengan mengembalikan item lama, dan pastikan kegagalan penulisan ledger menggagalkan operasi terkait.
- **Risiko jika dibiarkan:** Approval ganda dan celah audit.

### 11. D1 `updateSystemState` kehilangan beberapa patch

- **File:** `src/api/v1/_lib/store.ts:1383-1427`
- **Masalah:** `llmErrors` di-patch oleh telemetri, tetapi kolom `llm_errors` dan bind-nya tidak ada di UPDATE. Field latensi dan beberapa field lain juga tidak tercakup.
- **Perbaikan:** Perbarui hanya field yang dipatch atau tambahkan seluruh kolom yang dipakai caller.
- **Risiko jika dibiarkan:** Telemetri error dan latensi salah secara diam-diam.

## Should fix

### 12. Rolling aggregate D1 mencampur format timestamp

- **File:** `src/api/v1/_lib/store.ts:1501-1517`
- **Masalah:** Cutoff ISO memakai `T...Z`, sedangkan seed memakai SQLite `datetime('now')`. Perbandingan string dapat mengeluarkan baris yang sebenarnya masih dalam jendela 7 hari.
- **Perbaikan:** Gunakan `datetime(updated_at) >= datetime(?)` atau satu format timestamp.
- **Risiko jika dibiarkan:** Agregat supplier dan routing tier menjadi salah.

### 13. Rate limiting dapat di-bypass

- **File:** `src/api/v1/_lib/rate-limit.ts:4-44`
- **Masalah:** IP diambil dari header yang dikontrol client; tanpa KV, limiter tidak berjalan sama sekali. Counter KV juga non-atomik.
- **Perbaikan:** Gunakan identitas IP tepercaya dan fallback server-side yang atomik.
- **Risiko jika dibiarkan:** Brute-force login tidak terbatas.

### 14. Public summary mengekspos data operasional

- **File:** `src/api/v1/public/summary.ts:5-8`, `src/api/v1/_lib/store.ts:290-354`
- **Masalah:** Tanpa sesi, endpoint mengembalikan jumlah antrean, chain head, ledger count, consent alert, dan detail tugas.
- **Perbaikan:** Wajibkan autentikasi atau batasi hanya field landing page yang benar-benar publik.
- **Risiko jika dibiarkan:** Informasi operasional terbuka.

### 15. Sesi KV dapat menyimpan role lama atau bertahan setelah logout

- **File:** `src/api/v1/_lib/store.ts:1316-1371`
- **Masalah:** `getSession` membaca KV lebih dulu; perubahan role tidak meng-invalidate sesi, dan kegagalan delete KV dapat meninggalkan sesi lama.
- **Perbaikan:** Jadikan D1 sumber kebenaran role/expiry atau invalidate sesi pada perubahan role/logout.
- **Risiko jika dibiarkan:** Hak akses lama tetap aktif.

### 16. Endpoint LLM tanpa rate limit dan menerima instruksi mentah

- **File:** `src/api/v1/agent/run.ts:44`, `src/api/v1/intents/compile.ts:24`, `src/core/llm-agent.ts:130-132`
- **Masalah:** Request berulang dapat memicu panggilan berbayar tanpa batas; `instruction` dimasukkan langsung ke prompt.
- **Perbaikan:** Tambahkan rate/cost limit per pengguna dan perlakukan instruksi sebagai input tidak tepercaya.
- **Risiko jika dibiarkan:** Biaya membengkak dan perilaku agen tidak terduga.

### 17. Reasoning PO dapat menyimpan PII mentah

- **File:** `src/api/v1/agent/run.ts:388-390`
- **Masalah:** Jika LLM mengembalikan email, telepon, NIK, atau alamat pada `draft.reasoning`, field itu disimpan sebagai `reason` tanpa masking.
- **Perbaikan:** Terapkan masking sebelum menyimpan dan mengembalikan reasoning.
- **Risiko jika dibiarkan:** PII masuk database meski Privacy Proxy aktif.

### 18. Frontend tidak konsisten dengan kontrak API

- **File:** `Frontend/src/lib/api.ts:46-47`, `Frontend/src/context/AuthContext.tsx:57-69`, `src/api/v1/inbox/[id]/open.ts:20-33`
- **Masalah:** Body non-JSON menyebabkan `SyntaxError`; error jaringan mengubah user menjadi `null`; Staf menerima `200` dari `/open` tanpa timestamp yang disimpan.
- **Perbaikan:** Tambahkan fallback parse, hanya logout pada 401 definitif, dan buat response `/open` sesuai status sebenarnya.
- **Risiko jika dibiarkan:** Logout palsu dan alur approval yang menyesatkan.

### 19. Ekspor/filter ledger tidak lengkap dan tidak konsisten

- **File:** `shared/policy-engine/csv.ts:14-46`, `src/api/v1/ledger/export.ts:25-36`, `Frontend/src/pages/LedgerPage.tsx:94-99`
- **Masalah:** CSV hanya memuat 9 field; ekspor mengabaikan filter UI; filter tanggal memakai UTC sedangkan tampilan memakai WIB.
- **Perbaikan:** Tambahkan field audit penting, terapkan filter yang sama di server, dan gunakan zona `Asia/Jakarta`.
- **Risiko jika dibiarkan:** Bukti audit tidak lengkap atau tidak sesuai filter.

### 20. Dependency test memiliki known vulnerabilities

- **File:** `package.json`, `Frontend/package.json`
- **Masalah:** Audit dengan `--include=dev` pada root dan Frontend masing-masing melaporkan 2 critical + 1 moderate melalui Vitest/tinypool. Audit produksi tanpa dev menunjukkan 0.
- **Perbaikan:** Upgrade Vitest dan transitive dependency ke versi yang memuat perbaikan; hindari `audit fix --force`.
- **Risiko jika dibiarkan:** Tooling pengembangan tetap terpapar advisori.

## Nice to have

### 21. Intent TTL parsing diblokir oleh payload UI

- **File:** `Frontend/src/pages/IntentStudioPage.tsx:75-85`, `shared/policy-engine/parser.ts:55`
- **Masalah:** Compile selalu mengirim draft TTL sebagai nilai manual; teks seperti “TTL 48 jam” tidak dapat di-parse.
- **Perbaikan:** Kirim `manualTtlHours` hanya ketika pengguna secara eksplisit mengedit TTL.
- **Risiko jika dibiarkan:** Aturan natural-language TTL tetap memakai nilai lama.

### 22. Komponen dan helper yang tidak dipakai

- **File:** `Frontend/src/components/brand/GuardRailMark.tsx`, `Frontend/src/components/illustrations/GuardRailAnatomyDiagram.tsx`, `shared/policy-engine/privacy.ts:52-85`
- **Masalah:** Dua komponen tidak memiliki consumer dan dua helper privacy tidak memiliki caller.
- **Perbaikan:** Hapus setelah memastikan tidak ada import eksternal yang dibutuhkan.
- **Estimasi:** sekitar **253 baris** komponen tidak terpakai plus helper yang tidak dipanggil.

### 23. Status riwayat Inbox menyesatkan

- **File:** `Frontend/src/pages/InboxPage.tsx:841-862`
- **Masalah:** Semua status selain `approved` ditampilkan sebagai “Ditolak”, termasuk `expired_safe` dan `rolled_back`.
- **Perbaikan:** Petakan label per status: disetujui, ditolak, kedaluwarsa/gugur aman, dan dibatalkan.

### 24. Ekspor ledger tidak mengikuti filter dan detail `/open` mengembalikan data semu

- **File:** `src/api/v1/ledger/export.ts:25-36`, `src/api/v1/inbox/[id]/open.ts:20-33`
- **Masalah:** Ekspor tidak memakai filter aktif; response `/open` untuk Staf mengembalikan timestamp yang tidak disimpan.
- **Perbaikan:** Terapkan filter yang sama di server dan kembalikan `reviewOpened: false` atau 403 untuk non-Owner.

## Catatan tambahan dari audit store/ledger

- `D1EdgeStore.createInboxItem` dan `createUser` memiliki pola check-then-insert. UNIQUE pada D1 membantu, tetapi error harus dikonversi menjadi rujukan item lama; pada Memory mode tidak ada constraint untuk idempotency key.
- `saveSession` menulis D1 lalu KV; `getSession` membaca KV lebih dulu. D1 sebaiknya tetap menjadi sumber kebenaran untuk role dan expiry.
- `handleOpenInboxItem` mengembalikan `ok: true` untuk Staf meskipun `markReviewOpened` tidak dipanggil.
- `handleListLedger` menggabungkan entries terfilter dengan `totalCount` dan `chainHead` global; dokumentasikan atau pisahkan metrik tersebut.
- Seed ledger dan password hash yang diuji ternyata konsisten dengan fungsi crypto; trigger append-only bekerja sesuai tulisan, dan `db.batch()` bersifat atomik saat terjadi error biasa.

## Temuan yang tidak terbukti

Saya tidak menemukan kasus konkret untuk:

- SQL injection pada D1: query memakai parameter `.bind()`; interpolasi hanya untuk clause boolean tetap.
- Prototype pollution melalui `JSON.parse()` body.
- Path traversal pada backend router: parameter tidak dipakai untuk filesystem.
- XSS melalui error backend: response berupa JSON, bukan HTML.
- Consent revoke oleh Staf sebagai vulnerability: revoke justru memperketat izin; masalahnya ada pada renew.
- `editedText` approve yang melewati masking: Step 5 pre-action memang memeriksa PII dan prompt injection untuk message.

## Batasan audit

Saya tidak menguji:

- Real D1 concurrency under load.
- Alur browser end-to-end dengan browser sungguhan.
- Panggilan ke LLM provider nyata.
- Deploy Cloudflare nyata.

Temuan concurrency tertentu berasal dari analisis kode, bukan load test. Audit store/ledger akhirnya selesai dan sudah digabung ke laporan ini.

## Prioritas perbaikan

1. Nonaktifkan atau ganti OAuth tanpa verifikasi.
2. Nonaktifkan registrasi Owner publik dan demo login produksi.
3. Tutup bypass Tier 3 pada qty/baseTier.
4. Lengkapi canonical ledger dan perbaiki verifikasi chain kosong.
5. Wajibkan HMAC secret dan binding D1 produksi.
6. Perbaiki renew consent, atomic approval/ledger, dan `updateSystemState`.
7. Perbaiki rate limiting, sesi KV, masking reasoning, dan inkonsistensi frontend/API.
8. Lengkapi ekspor audit dan upgrade dependency test.
