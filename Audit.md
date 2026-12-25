# Audit Lumina Gate

Tanggal pembaruan: 25 Desember 2026
Mode: read-only untuk kode aplikasi dan resource production. Tidak ada perubahan deployment, database remote, Worker Secret, atau akun Owner saat audit ini.

## Cara membaca dokumen ini

- **Audit baru — terbukti:** temuan yang saya reproduksi secara lokal pada audit terbaru. File test sementara sudah dihapus sesudah pengujian.
- **Audit lama — masih valid:** masalah pada audit 24 Desember 2026 yang masih terlihat pada kode/test saat ini dan belum diperbaiki sepenuhnya. Belum tentu sudah saya reproduksi ulang.
- **Partial / belum diverifikasi penuh:** perbaikan lama sudah ada, tetapi cakupan fix atau testnya belum lengkap.
- **Selesai terverifikasi:** temuan lama yang sudah diperbaiki dan memiliki regression test atau pemeriksaan langsung yang memadai.

Verifikasi lokal saat pembaruan ini: `npm run typecheck` lolos, `npm run test` **113/113** lolos di 7 file, `npm run build` lolos, dan `wrangler deploy --dry-run` lolos tanpa publish. Smoke remote read-only: health/UI/public summary 200, demo login 403, OAuth sandbox 403, ledger tanpa sesi 401, reset demo 403.

Asumsi beban: satu Owner, beberapa Staf, dan demo UMKM—bukan multi-tenant tinggi. Concurrency dibuktikan dengan reproduksi lokal yang dikontrol, bukan load test D1 multi-isolate.

## A. Audit baru — terbukti

### A1. Registrasi publik masih menghasilkan sesi Staf di production

- **File:** `src/api/v1/auth/register.ts:19-126`; akses baca terkait di `src/api/v1/consents/index.ts`, `src/api/v1/inbox/index.ts`, dan `src/api/v1/ledger/index.ts`.
- **Masalah:** Endpoint tidak memeriksa `APP_ENV`. Role dari body memang diabaikan dan akun baru menjadi `Staf`, tetapi sesi tetap dibuat. Staf dapat membaca inbox, consent, dan ledger.
- **Bukti lokal:** Dengan env `{ APP_ENV: 'production', ALLOW_DEMO_LOGIN: 'false' }`, registrasi anonim menghasilkan `201`; sesi tersebut kemudian membaca `/api/v1/inbox`, `/api/v1/consents`, dan `/api/v1/ledger` masing-masing `200`.
- **Perbaiki:** Untuk deployment single-Owner, nonaktifkan registrasi publik production (`403 PUBLIC_REGISTRATION_DISABLED`). Jika registrasi memang dibutuhkan, buat alur invite Owner dan batasi endpoint yang boleh diakses Staf.
- **Risiko:** Akun dan sesi operasional dapat dibuat anonim; data bisnis dan audit terbuka lebih luas dari kebutuhan Staf.

### A2. Bukti re-consent dapat menyimpan dan mengembalikan PII mentah

- **File:** `src/api/v1/consents/renew.ts:31,50-51`; response consent di `src/api/v1/consents/index.ts` dan `src/api/v1/inbox/index.ts`.
- **Masalah:** `reconsentEvidence` hanya divalidasi minimal 8 karakter lalu disimpan mentah dalam `sourceAndValidity` (maksimal 60 karakter). Response consent mengembalikan field tersebut ke semua pengguna terautentikasi, termasuk Staf.
- **Bukti lokal:** Owner melakukan renew dengan bukti `email pelanggan@example.id`; response Staf pada `/api/v1/consents` mengembalikan teks tersebut.
- **Perbaiki:** Simpan hanya metadata bukti yang perlu, misalnya waktu, kanal, dan referensi/hash. Jangan simpan isi bukti mentah; batasi field yang dikembalikan berdasarkan peran.
- **Risiko:** Email, telepon, NIK, atau alamat dapat tersimpan dan terbuka ke pengguna lain yang memiliki sesi.

### A3. Registrasi dapat membuat akun tanpa entri ledger

- **File:** `src/api/v1/auth/register.ts:89-115`.
- **Masalah:** `createUser`, `createSessionForUser`, dan `appendLedger` adalah operasi terpisah. Kegagalan ledger tidak mengembalikan akun yang sudah dibuat.
- **Bukti lokal:** Saat `appendLedger` dipaksakan gagal, exception `forced ledger failure` terjadi tetapi akun `atomic@example.id` sudah terbuat; ledger tetap 4 baris tanpa entri registrasi.
- **Perbaiki:** Buat transaksi store khusus registrasi agar pembuatan akun dan ledger atomik. Sesi sebaiknya dibuat setelah transaksi sukses.
- **Risiko:** Akun dapat digunakan tanpa jejak audit yang sesuai saat ledger atau D1 gagal.

### A4. Guard demo/reset produksi fail-open

- **File:** `src/api/v1/auth/login.ts:31-33`; `src/api/v1/system/reset-demo.ts:11-17`.
- **Masalah:** Demo login dan reset demo hanya ditolak bila `ALLOW_DEMO_LOGIN` eksplisit bernilai `"false"`. `APP_ENV=production` saja tidak cukup.
- **Bukti lokal:** Dengan env hanya `{ APP_ENV: 'production' }`, demo login Owner menghasilkan `200`; Owner yang sudah login juga dapat menjalankan reset demo dengan `200`.
- **Perbaiki:** Pada production, tolak demo login dan reset demo secara default/fail-closed. Gunakan satu helper konfigurasi produksi agar aturan tidak berbeda antar endpoint.
- **Risiko:** Konfigurasi produksi yang kehilangan flag dapat membuka login demo dan penghapusan/reseed data.

### A5. Rate limit KV non-atomik

- **File:** `src/api/v1/_lib/rate-limit.ts:56-66`.
- **Masalah:** Counter dibaca dengan `get`, lalu ditulis ulang dengan `put(count + 1)`. Request paralel dapat membaca nilai yang sama dan sama-sama lolos.
- **Bukti lokal:** Dua request paralel dengan KV stub yang menunda `get` dan mengembalikan `null`, limit 1, keduanya menghasilkan `200` (tidak ada `429`).
- **Perbaiki:** Gunakan counter atomik di D1 atau Durable Object. Jika hanya untuk demo, dokumentasikan batasannya sebelum production dengan beban nyata.
- **Risiko:** Batas brute-force/rate limit dapat dilewati pada request paralel.

### A6. Counter approval dapat hilang saat request paralel

- **File:** `src/api/v1/inbox/[id]/approve.ts:280-288`; update absolut di `src/api/v1/_lib/store.ts` (`systemStateAssignments`).
- **Masalah:** Patch `tier2Count`/`tier3Count` dihitung dari snapshot `system` sebelum commit lalu ditulis sebagai nilai absolut.
- **Bukti lokal:** Dua approval item berbeda dengan snapshot system yang sama-sama dibaca menghasilkan dua respons `200`; dari 30 menjadi 31, bukan 32. Counter yang seharusnya naik dua kali hanya naik satu kali.
- **Perbaiki:** Lakukan increment atomik di SQL (`tier2_count = tier2_count + 1`, dst.) atau baca nilai di dalam transaksi commit; jangan kirim nilai absolut dari snapshot handler.
- **Risiko:** Telemetri jumlah tier dan auto-pause menjadi tidak akurat.

### A7. Membuka kartu Tier 3 berulang menambah ledger berulang

- **File:** handler di `src/api/v1/inbox/[id]/open.ts:46-61`; implementasi di `src/api/v1/_lib/store.ts:1022-1043` dan D1 `2332-2358`.
- **Masalah:** Guard hanya memeriksa item ada, bukan apakah `reviewOpenedAtIso` masih kosong.
- **Bukti lokal:** Dua `commitReviewOpened` untuk item yang sama menghasilkan dua entri ledger baru.
- **Perbaiki:** Gunakan guard `review_opened_at IS NULL` untuk D1 dan pemeriksaan yang setara di Memory. Request berikutnya dapat menjadi idempoten tanpa menambah ledger.
- **Risiko:** Rantai audit tetap valid secara hash tetapi berisi event review ganda yang menyesatkan.

### A8. Operasi state dan ledger masih terpisah di beberapa endpoint

- **File:** contoh `src/api/v1/inbox/simulate.ts`, `src/api/v1/intents/activate.ts`, dan `src/api/v1/auth/register.ts`.
- **Masalah:** Beberapa endpoint mengubah state lalu memanggil `appendLedger` secara terpisah. Kegagalan ledger dapat meninggalkan state berubah tanpa audit.
- **Bukti:** Reproduksi pada registrasi pada A3. Pola yang sama terlihat pada `simulate.ts`; belum diuji semua caller satu per satu.
- **Perbaiki:** Terapkan pola `commit*` yang sudah ada pada approve/qty/catalog/consent/open/expiry ke endpoint yang mengubah state operasional.
- **Risiko:** State dan jejak audit bisa tidak konsisten saat terjadi kegagalan.

### A9. Error internal dapat diteruskan ke client

- **File:** `src/api/v1/_router.ts:144-146`; `src/app.ts:27-32`.
- **Masalah:** `err.message` dikirim dalam response `500`. Pada production, ini dapat membocorkan detail SQL, binding, atau internal lainnya.
- **Bukti:** Pemeriksaan kode menunjukkan pesan exception dikirim langsung. Reproduksi dengan store palsu tidak digunakan sebagai klaim karena jalur Hono menangkap error tersebut menjadi response generic.
- **Perbaiki:** Log detail di server dan kirim pesan generik di production. Simpan kode error yang aman untuk client.
- **Risiko:** Informasi internal dapat terbuka saat terjadi exception yang lolos ke handler.

### A10. Batas panjang input belum konsisten

- **File:** `src/api/v1/_lib/http.ts` (`readJsonBody`, batas 64 KB) dan handler registrasi/consent/agent yang membaca string tanpa batas field spesifik.
- **Masalah:** Batas body ada, tetapi nama, email, store name, bukti consent, source revoke, dan instruction belum memiliki batas field yang ketat.
- **Perbaiki:** Tambahkan batas panjang dan validasi tipe pada setiap field yang masuk dari client sebelum disimpan/dikirim ke LLM.
- **Risiko:** Payload besar per-field dapat memenuhi storage/ledger dan mempermudah penyalahgunaan input.

### A11. Dependency development masih memiliki advisori

- **File:** `package.json`, `Frontend/package.json`, lockfile masing-masing.
- **Masalah:** `npm audit --include=dev` saat audit ini masih melaporkan 2 critical + 1 moderate melalui Vitest/tinypool.
- **Perbaiki:** Upgrade ke Vitest patched yang kompatibel dengan Vite 6; jangan gunakan `npm audit fix --force`.
- **Risiko:** Tooling development tetap terpapar advisory. Ini bukan advisory produksi (`--omit=dev`).

## B. Audit lama — masih valid / belum selesai

Item berikut berasal dari `Audit.md` commit `da606d8` (24 Desember 2026). Status menunjukkan apa yang masih terlihat saat audit terbaru, bukan klaim bahwa seluruh masalah sudah direproduksi ulang.

### B1. Registrasi publik dapat membuat akun baru dan sesi (bagian dari temuan lama #2)

- **Status:** **Masih valid, tetapi sudah partial.** Role dari body diabaikan dan akun baru selalu `Staf`; kemampuan membuat Owner melalui body sudah tertutup oleh test. Namun registrasi publik production sendiri tetap terbuka dan menjadi temuan aktif A1.
- **Bukti:** `src/api/v1/auth/register.ts` masih menerima registrasi tanpa pemeriksaan environment dan membuat sesi. Test RBAC Staf memang ada.
- **Tindak lanjut:** Lihat A1. Jangan menandai temuan lama #2 sebagai selesai hanya karena role Owner sudah tertutup.

### B2. Reset demo masih merupakan jalur penghapusan/reseed ledger (temuan lama #8)

- **Status:** **Masih valid pada environment non-production atau konfigurasi flag yang tidak lengkap.** Pada production dengan `ALLOW_DEMO_LOGIN=false`, endpoint ditolak `403`; endpoint juga telah memiliki batch D1 dan flag `reset_in_progress` yang direset pada akhir batch.
- **Bukti:** `src/api/v1/system/reset-demo.ts` dan `src/api/v1/_lib/store.ts` (reset batch). Test lama hanya menguji production dengan flag eksplisit `false`.
- **Tindak lanjut:** Lihat A4 untuk guard fail-open. Jika reset memang tidak dibutuhkan production, lebih aman menghapus endpoint tersebut daripada mengandalkan flag.

### B3. Rate limiting dapat di-bypass (temuan lama #13)

- **Status:** **Masih valid sebagian.** Header IP client telah dibatasi dan fallback non-produksi memakai bucket lokal, tetapi KV masih non-atomik dan tanpa KV limiter memakai in-memory per-isolate.
- **Bukti:** `src/api/v1/_lib/rate-limit.ts`; reproduksi KV pada A5. Test KV lama hanya menguji sequence, bukan race.
- **Tindak lanjut:** Gunakan counter atomik; tambahkan test paralel.

### B4. Public summary dapat mengekspos data operasional (temuan lama #14)

- **Status:** **Partial / belum diverifikasi penuh.** Field `chainHead`, `ledgerCount`, `operationalStatus`, `passedChecks`, dan `lastBlockedLabel` sudah dibatasi untuk client anonim, tetapi `pendingTotal`, `pendingTier2`, `pendingTier3`, `heroTasks`, `chainHeadShort`, dan `chainValid` masih dikirim ke publik.
- **Bukti:** `src/api/v1/public/summary.ts` hanya menghapus beberapa field; `buildPublicSummarySnapshot` masih menyiapkan field antrean/chain. Test lama hanya memastikan nama pelanggan/produk/order tidak muncul.
- **Tindak lanjut:** Putuskan field publik minimum berdasarkan kebutuhan landing page; jangan menganggap exposure sudah selesai hanya karena head penuh dan counter sudah disembunyikan.

### B5. Sesi KV dapat menyimpan role lama atau bertahan setelah logout (temuan lama #15)

- **Status:** **Masih valid sebagai risiko desain, belum diverifikasi penuh.** `getSession` D1 sudah menjadi sumber kebenaran role/expiry dan KV hanya cache, tetapi `saveSession` menulis D1 lalu KV tanpa rollback, dan tidak ada test perubahan role/stale session pada codebase.
- **Bukti:** `src/api/v1/_lib/store.ts` (`saveSession`, `getSession`, `deleteSession`). Test yang ada hanya menguji rate-limit KV, bukan sesi KV.
- **Tindak lanjut:** Tambah regression test untuk role berubah, sesi kedaluwarsa, dan kegagalan KV; pertimbangkan tidak memakai KV sebagai cache sesi jika tidak diperlukan.

### B6. Endpoint LLM tanpa rate/cost limit yang memadai (temuan lama #16)

- **Status:** **Partial.** Rate limit per user sudah ada pada `/agent/run` dan `/intents/compile`, serta instruction diperiksa untuk injeksi/PII. Namun tidak ada batas biaya/tokens per pengguna atau durasi; rate limit KV juga non-atomik (A5).
- **Bukti:** `src/api/v1/agent/run.ts`, `src/api/v1/intents/compile.ts`, `src/core/llm-*.ts`.
- **Tindak lanjut:** Tambah cost/token quota bila LLM diaktifkan; jangan menganggap rate limit request saja sudah cukup untuk biaya.

### B7. Reasoning PO dapat menyimpan PII mentah (temuan lama #17)

- **Status:** **Partial / belum diverifikasi penuh.** `maskFreeText` sudah diterapkan pada `draft.reasoning` sebelum item dibuat, tetapi pola regex masking bukan jaminan untuk seluruh bentuk PII dan test khusus reasoning PII tidak ditemukan.
- **Bukti:** `src/api/v1/agent/run.ts` (`safeReasoning`) dan response masking; grep test tidak menemukan kasus khusus reasoning PII.
- **Tindak lanjut:** Tambah test dengan email/telepon/NIK/alamat pada `draft.reasoning` dan verifikasi nilai yang tersimpan di inbox/ledger.

### B8. Rolling aggregate D1 mencampur format timestamp (temuan lama #12)

- **Status:** **Mitigasi sudah ada, belum diverifikasi penuh.** Query D1 kini memakai `datetime(updated_at) >= datetime(?)`, tetapi test yang ada hanya untuk Memory rolling window, bukan format timestamp D1.
- **Bukti:** `src/api/v1/_lib/store.ts` (`getSupplierRollingAggregate`) dan `tests/advanced-compliance.test.ts` hanya menguji Memory.
- **Tindak lanjut:** Tambah test D1 dengan timestamp ISO dan SQLite `datetime('now')` pada batas 7 hari.

### B9. Dependency test memiliki known vulnerabilities (temuan lama #20)

- **Status:** **Masih valid.** `npm audit --include=dev` saat audit ini masih menunjukkan 2 critical + 1 moderate melalui Vitest/tinypool.
- **Tindak lanjut:** Lihat A11.

## C. Perbaikan lama yang belum diverifikasi penuh

Item berikut sudah diubah pada kode, tetapi saya tidak menemukan bukti verifikasi yang cukup untuk menyatakan seluruh masalah lama selesai:

- **C1. Frontend/API dan `/open` (temuan lama #18 dan #24):** fallback JSON non-JSON, logout hanya pada 401, dan response Staf `/open` sudah diubah. Regression test untuk parsing non-JSON dan perilaku jaringan belum ditemukan; open berulang juga masih menjadi A7.
- **C2. Reasoning/draft masking (temuan lama #17):** masking sudah ada pada jalur tertentu, tetapi cakupan penyimpanan dan test khusus belum lengkap (B7).
- **C3. Public summary (temuan lama #14):** sanitasi nama pelanggan/produk/order dan beberapa field operasional sudah diuji, tetapi field publik lainnya masih perlu diputuskan (B4).
- **C4. Reset demo/trigger append-only (temuan lama #8):** reset D1 memakai batch dan flag `reset_in_progress=0` di akhir, tetapi belum ada test kegagalan batch di tengah reset. Guard fail-open masih A4.
- **C5. Sesi D1/KV (temuan lama #15):** D1 menjadi sumber kebenaran, tetapi stale session dan kegagalan KV belum diuji (B5).
- **C6. Semua caller state + ledger:** commit store sudah diperluas, tetapi belum semua endpoint diverifikasi (A8).

## D. Perbaikan lama yang sudah terverifikasi

Item berikut memiliki regression test atau pemeriksaan langsung yang memadai pada codebase saat ini:

- **D1. OAuth sandbox production ditolak (temuan lama #1, sebagian):** `src/api/v1/auth/oauth.ts` menolak saat production atau demo login false; test `security.test.ts` memeriksa `403 OAUTH_SIMULATION_DISABLED`. Ini tidak berarti OAuth provider nyata sudah diimplementasikan.
- **D2. Role Owner dari body registrasi (temuan lama #2, sebagian):** body `role` diabaikan dan akun baru selalu `Staf`; test RBAC Staf ada. Registrasi publik sendiri masih A1.
- **D3. Bypass Tier 3 via qty/open/baseTier (temuan lama #3):** RBAC dan `baseTier` diterapkan; test `mencegah bypass Tier 3 via edit qty, open kartu oleh Staf, dan penurunan baseTier` ada.
- **D4. Canonical ledger tidak lengkap dan chain kosong (temuan lama #4 dan #9):** canonical sudah `ledger-v3`, test tamper per-field dan `EMPTY_CHAIN` ada.
- **D5. HMAC fallback produksi dan binding D1 (temuan lama #5, sebagian):** `resolveHmacSecret` dan `getStore` menolak konfigurasi produksi tanpa secret/D1; test fail-fast ada.
- **D6. Staf dapat renew consent opt-out (temuan lama #6, sebagian):** renew dikunci Owner dan wajib `reconsentEvidence`; test ada. Penyimpanan evidence mentah masih A2.
- **D7. Approval ganda/race status pending (temuan lama #10, sebagian):** guard `WHERE status='pending'` dan test `ALREADY_PROCESSED` ada. Masalah counter absolut dan atomicity endpoint lain tetap A6/A8.
- **D8. `updateSystemState` kehilangan patch (temuan lama #11):** UPDATE D1 sekarang per kolom dan mencakup field yang digunakan. Race nilai absolut dari handler masih A6.
- **D9. Frontend/API dasar (temuan lama #18, sebagian):** non-JSON response menjadi `ApiError`, logout hanya pada 401, dan `/open` Staf tidak lagi mengembalikan timestamp palsu. Test khusus belum lengkap (C1).
- **D10. Ekspor/filter CSV (temuan lama #19 dan #24, sebagian):** CSV 15 kolom, sanitasi formula, filter query, dan WIB sudah diuji. `/open` idempoten masih A7.
- **D11. TTL parser UI (temuan lama #21):** `manualTtlHours` hanya dikirim bila TTL diedit manual; kode sesuai perbaikan tersebut.
- **D12. Komponen/helper mati (temuan lama #22):** dua komponen lama dan helper `maskObjectStrings`/`detectRawPii` sudah dihapus.
- **D13. Status riwayat Inbox (temuan lama #23):** `resolvedBadgeMeta` membedakan `approved`, `rejected`, `expired_safe`, dan `rolled_back`.
- **D14. Rolling aggregate Memory (bagian dari temuan lama #12):** test rolling window Memory 7 hari ada; D1 masih B8.

## E. Operasional production yang perlu dibereskan

1. **Owner/toko masih placeholder.** Query read-only D1 remote memakai binding `DB` menunjukkan Owner `email-owner-baru@domain.id`, nama `Nama Owner`, dan toko `Nama Toko`. Ganti melalui alur seed/reset yang terkontrol; jangan mengedit ledger secara langsung.
2. **Nama D1 pada dokumentasi tidak sama.** Dokumentasi memakai `lumina-gate-db`, tetapi binding yang berhasil dipakai remote adalah `DB`; nama database remote `lumina_gate_db`. Gunakan `npx wrangler d1 execute DB --remote ...` atau nama database remote yang benar.
3. **Registrasi publik production.** Jika belum menjadi kebutuhan bisnis, nonaktifkan sementara sambil menunggu A1 diperbaiki. Ini mitigasi sementara, bukan pengganti fix kode.

## F. Temuan yang tidak terbukti pada audit ini

- SQL injection melalui parameter body: query D1 memakai `.bind()`; interpolasi SQL hanya untuk clause yang dibangun dari nama field internal.
- XSS melalui `dangerouslySetInnerHTML`/`innerHTML`: tidak ditemukan pada kode frontend yang diperiksa.
- Secret HMAC/LLM yang ter-commit: grep tidak menemukan nilai secret aktual; file lokal `.dev.vars`, `.env`, dan `db/seed.production.sql` tetap gitignored.
- Consent revoke oleh Staf sebagai privilege escalation: endpoint memperketat izin; masalah yang terbukti ada pada penyimpanan evidence dan batas akses, bukan pada escalation role.

## G. Batasan audit

Saya tidak menguji:

- beban D1 multi-isolate Cloudflare secara nyata;
- alur browser end-to-end dengan browser sungguhan;
- panggilan LLM provider nyata;
- semua caller yang mengubah state satu per satu;
- apakah secret runtime remote masih cocok dengan seed setelah audit ini;
- setiap perbaikan lama yang hanya ditandai “Selesai terverifikasi” jika tidak memiliki test khusus—status tersebut merujuk pada regression test yang disebutkan, bukan audit ulang menyeluruh.

Reproduksi keamanan dilakukan secara lokal dengan store/test sementara; file test sementara sudah dihapus setelah pengujian. Smoke remote hanya bersifat read-only dan tidak mengubah akun, consent, ledger, atau sistem remote.

## H. Prioritas perbaikan

1. Selesaikan A1–A4 terlebih dahulu: registrasi publik, PII evidence, atomicity registrasi, dan guard demo/reset produksi.
2. Perbaiki A5–A7: rate limit atomik, counter approval, dan open kartu idempoten.
3. Selesaikan A8–A10 dan item lama B/C yang masih partial sesuai kebutuhan production.
4. Perbaiki dependency dev serta data Owner/nama D1 pada dokumentasi.
