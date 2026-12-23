# Laporan Audit Teknis & Keamanan GuardRail SME

Dokumen ini merangkum seluruh perbaikan keamanan, perbaikan bug logika, audit antarmuka 9-pass, serta hasil pengujian otomatis pada upgrade full-stack **GuardRail SME** (studi kasus: **Toko Sumber Pangan Jaya**).

## 1. Perbaikan Keamanan (Security Fixes)

| Kode | Temuan Prototipe | Perbaikan Produksi | Status |
| :--- | :--- | :--- | :--- |
| **SEC-01** | Autentikasi & otorisasi `Owner` vs `Staf` hanya di sisi klien (`localStorage`). | Dipindahkan ke backend Cloudflare Workers (Hono) (`/api/v1/auth/login`, `/session`, `/logout`, dan seluruh rute `/api/v1/*`) dengan sesi cookie `HttpOnly`, `SameSite=Lax`, dan `Secure` di HTTPS. Persetujuan/penolakan Tier 3, aktivasi Intent, ekspor audit, Reset Demo, dan Kill Switch dikunci di server (HTTP `401` tanpa sesi, HTTP `403` untuk Staf). Tombol cepat "Masuk Demo Owner / Staf" tetap memanggil `POST /api/v1/auth/login`. | Lulus (`tests/security.test.ts`) |
| **SEC-02** | Rantai SHA-256 dihitung di browser tanpa tanda tangan server dan bisa dimodifikasi di klien. | Rantai SHA-256 dan tanda tangan `HMAC-SHA256` dihitung di server menggunakan Web Crypto API (`crypto.subtle.digest` dan `crypto.subtle.sign`). Tabel `ledger_entries` di D1 dijaga trigger `BEFORE UPDATE` dan `BEFORE DELETE` agar bersifat append-only. | Lulus (`tests/security.test.ts`) |
| **SEC-03** | Ekspor CSV tidak memfilter awalan formula berbahaya. | Ditambahkan `sanitizeCsvCell()` pada `shared/policy-engine/csv.ts` untuk menetralkan sel yang diawali `=`, `+`, `-`, `@`, `\t`, atau `\r` dengan prefiks `'`, menghapus byte NUL, serta menerapkan RFC 4180 quoting. | Lulus (`tests/security.test.ts`) |

## 2. Perbaikan Bug Fungsional (BUG-01 s/d BUG-09)

| Kode | Deskripsi Bug Lama | Perbaikan | Status |
| :--- | :--- | :--- | :--- |
| **BUG-01** | `requirePromoConsent: forbidPromo \|\| true` selalu bernilai `true`. | Evaluasi direktif izin promosi secara akurat pada `shared/policy-engine/parser.ts`, lengkap dengan deteksi kontradiksi dan peringatan kepatuhan UU PDP bila dinonaktifkan secara eksplisit. | Lulus |
| **BUG-02** | Hardcode tahun pada label tanggal consent & riwayat versi. | Seluruh label tanggal menggunakan fungsi dinamis `Intl.DateTimeFormat` (`router.ts`) dan fungsi `date('now', ...)` / `strftime(...)` di `db/seed.sql`. | Lulus |
| **BUG-03** | Atribusi edit Tier 2 selalu tertulis `AI + Edit Staf` meski diedit oleh Owner. | `resolveEditAttribution()` mencatat `AI + Edit Owner` bila peran aktif `Owner`, dan `AI + Edit Staf` bila `Staf`. | Lulus |
| **BUG-04** | Waktu lokal browser tanpa penetapan zona waktu konsisten. | Seluruh pemformatan jam dan tanggal dikunci ke `Asia/Jakarta` (`WIB`). | Lulus |
| **BUG-05** | `updateTier2Qty` tidak memeriksa status `pending`, status beku sistem, atau batas maksimum. | `validateTier2QtyUpdate()` menolak perubahan jika bukan `pending`, sistem dibekukan (`HTTP 423`), nilai bukan bilangan bulat, `< 1`, atau `> 500`. | Lulus |
| **BUG-06** | Penyesuaian persentase Observabilitas berisiko tidak berjumlah tepat 100%. | Menggunakan algoritma pembulatan **Hamilton (Largest Remainder)** sehingga jumlah `p1 + p2 + p3 + p4` selalu tepat `100%` (atau `0%` jika total `0`). | Lulus |
| **BUG-07** | Kartu Hero Landing Page memuat teks/nominal statis. | Kartu Hero tersinkronisasi penuh dengan `GET /api/v1/public/summary`. | Lulus |
| **BUG-08** | Aksi penolakan item dapat berjalan saat sistem dibekukan dan tanpa batas integritas. | Penolakan item di server memeriksa status `killSwitchActive`, `autoPaused`, status `pending`, dan RBAC Tier 3. | Lulus |
| **BUG-09** | Penggunaan fungsi lawas untuk encoding UTF-8 saat hashing. | Diganti total dengan `TextEncoder` dan Web Crypto API. | Lulus |

## 3. Audit Antarmuka & Kebersihan 9-Pass

1. **Zero CDN Eksternal**: Tailwind CSS dikompilasi saat build-time; `Material Symbols` diganti `lucide-react`; font `Plus Jakarta Sans`, `Inter`, dan `JetBrains Mono` di-self-host lewat `@fontsource/*`.
2. **CSP & Header Keamanan**: `public/_headers` menetapkan CSP ketat (`script-src 'self'`, `font-src 'self'`, `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, dan cache immutable `/assets/*`.
3. **Identitas Visual & Logo**: Monogram geometris vektor **G-Rail** (`GuardRailMark.tsx` & `public/favicon.svg`) di latar `#0F1115`, tanpa ikon tameng/gembok generik.
4. **Interaksi & Floating Pill Navbar**: Melayang di tengah atas (`rounded-full`, frosted glass). Saat `scrollY > 72` dan kursor/fokus keluar, menunggu jeda `1500ms` lalu mengecil halus ke pil ringkas; langsung mengembang tanpa jeda saat hover atau fokus keyboard.
5. **Smooth Scroll & Motion**: `lenis` dipasang pada Landing Page (dengan `data-lenis-prevent` di modal, drawer, dan kontainer scroll internal). Framer Motion memakai `MotionConfig reducedMotion="user"` serta `layout` spring saat item Tier 2 naik otomatis ke Tier 3.
6. **Ilustrasi Teknis Isometrik**: Diagram 5-lapisan `GuardRailAnatomyDiagram.tsx` dibangun dengan SVG interaktif tanpa menambah dependency npm baru.
7. **Status UI Lengkap**: `TopProgressBar` (2.5px) untuk navigasi rute dan request API, `Skeletons` di seluruh halaman data (Intent Studio, Inbox, Observabilitas, Ledger, Consent), status empty/error, serta indikator loading inline pada tombol aksi.
8. **Aksesibilitas & Copy**: Seluruh tombol/tautan memiliki label aksesibel, `focus-visible` outline `#1D4ED8`, navigasi keyboard & `Escape` dialog, kontras WCAG AA, Bahasa Indonesia natural tanpa karakter em-dash atau emoji sebagai ikon.
9. **Kejujuran Klaim & Data**: Penghematan waktu tetap ditandai "Belum diukur", kepatuhan UU PDP dan ISO/IEC 42001 dirumuskan sebagai dukungan kontrol teknis.

## 4. Hasil Verifikasi Otomatis

- `npm run typecheck`: **LULUS (exit code 0)** pada `tsconfig.json` (Worker Hono, strict) dan `Frontend/tsconfig.app.json` (UI, strict).
- `npm run test` (`vitest run`, root): **LULUS (4 test files, 30 tests passed, 0 failed)**.
  - `tests/policy-engine.test.ts`: 9/9 passed.
  - `tests/security.test.ts`: 14/14 passed.
  - `tests/workflows.test.ts`: 3/3 passed.
  - `tests/md-gaps.test.ts`: 4/4 passed (TTL Tier 3, review-open G-11, redaksi UU PDP, compile tanpa LLM key).
- `npm run build` (`vite build`): **LULUS (exit code 0)**, menghasilkan bundle code-split per halaman (`LandingPage`, `LoginPage`, `IntentStudioPage`, `InboxPage`, `ObservabilitasPage`, `LedgerPage`, `ConsentPage`) serta aset font `.woff2` lokal.
- Catatan runtime: Pengujian visual penuh pada Cloudflare D1 jarak jauh membutuhkan deployment ke akun Cloudflare dengan ID D1/KV valid (lihat `docs/DEPLOY_CLOUDFLARE.md`). Mode `npm run dev` menjalankan Worker Hono lokal (`wrangler dev`) dengan D1 lokal (migrate+seed) dan logika RBAC/Web Crypto yang identik; HMR UI lewat `npm run dev:ui` (Vite proxy `/api` ke 8787).
