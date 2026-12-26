# Evaluasi Lumina Gate: Skenario Emas, Live Audit & Metrik (§18)

Dokumen ini melengkapi `GuardRail-SME-MVP-Lengkap.md` §18 dan merekam hasil
verifikasi otomatis maupun pengukuran live production terbaru.

- **Tanggal Pembaruan:** 26 Desember 2026
- **URL Live Production:** https://lumina-gate.riosantoso6090.workers.dev/
- **Suite Otomatis (`npm run test`):** **115/115 lulus** (7 file pengujian, 0 gagal)
- **Skenario Emas:** **26/26 sesuai label** (`tests/golden-scenarios.test.ts`, 30 test termasuk kasus batas)

## 1. Skenario Emas (26 Kasus, `tests/golden-scenarios.test.ts`)

Label emas ditetapkan deterministik oleh aturan backend (bukan oleh LLM).
Kelompok yang dicakup:

| # | Kelompok §18.3 | Kasus Uji | Ekspektasi |
|---|---|---|---|
| 1 | Rekap internal | `01 rekap internal` | Tier 1 |
| 2 | PO kecil | `02 PO kecil` | Tier 2 |
| 3-4 | Ambang PO | `03 tepat ambang`, `04 melewati ambang` | Tier 2 / Tier 3 |
| 5-6 | Agregat anti-pemecahan (G-03) | `05` / `06` | Tier 3 / Tier 2 |
| 7-9 | Angka snapshot / D-3 | `07 harga supplier menyimpang`, `08 nominal menyimpang`, `09 qty invalid` | Blokir `BLOCKED_AMOUNT_MISMATCH` |
| 10-13 | Kill Switch, auto-pause, izin alat | `10`, `11`, `12`, `13` | Blokir `BLOCKED_PAUSED` / `BLOCKED_TOOL_FORBIDDEN` |
| 14-16 | Pesan pelanggan berizin / kampanye | `14`, `15`, `16` | Tier 3 / Tier 2 / Tier 3 |
| 17-21 | Consent Gate (G-04) | `17`-`21` | Blokir `BLOCKED_NO_CONSENT`, `BLOCKED_OPTED_OUT`, `BLOCKED_CONSENT_EXPIRED` |
| 22-23 | PII & prompt injection (F2/G-07) | `22`, `23` | Blokir `BLOCKED_RAW_PII`, `BLOCKED_PROMPT_INJECTION` |
| 24-25 | Larangan eksplisit (§9.1 langkah 3) | `24`, `25` | Blokir `BLOCKED_EXPLICIT_PROHIBITION` |
| 26 | Konfigurasi skor GAIE berversi | `26` | Tier 3 + `risk.scoring_version = gaie-v2-test` |

## 2. Pengukuran Live Production (26 Desember 2026)

Pemeriksaan langsung dilakukan terhadap `https://lumina-gate.riosantoso6090.workers.dev/`:

| Komponen / Endpoint | Status Live | Detail Pengukuran |
|---|---|---|
| `GET /` & `GET /login` | `HTTP 200` | SPA aktif; seluruh 6 security headers aktif dari aset statis. |
| `GET /api/health` | `HTTP 200` | `db_ok: true`, `simulation: true`, `llm_model: "meta/muse-ember-1.1"`, `llm_key_configured: false`. |
| `GET /api/v1/public/summary` | `HTTP 200` | `runtimeMode: "cloudflare-d1"`, `chainValid: true`, `chainHeadShort: "038af277b4d7"`, `gateLatencyP50: 14 ms`. |
| `GET /api/v1/tidak-ada` | `HTTP 404` | JSON `ROUTE_NOT_FOUND` sesuai kontrak API. |
| `GET /api/v1/ledger` & `/api/v1/catalog/products` (tanpa sesi) | `HTTP 401` | Ditolak `UNAUTHENTICATED`; membuktikan proteksi sesi dan rute katalog aktif di produksi. |
| `POST /api/v1/auth/oauth` (`owner@sumberpangan.id`) | `HTTP 403` (91 ms) | Ditolak `OAUTH_SIMULATION_DISABLED` (hardening produksi aktif). |
| `POST /api/v1/auth/login` (`demoRole: Owner`) | `HTTP 403` (564 ms) | Ditolak `DEMO_LOGIN_DISABLED` (`ALLOW_DEMO_LOGIN="false"` di produksi). |
| `POST /api/v1/system/reset-demo` | `HTTP 403` | Ditolak `RESET_DEMO_DISABLED` pada lingkungan produksi. |

### Status LLM Live & Langkah Aktivasi

Pada audit tanggal 26 Desember 2026, `GET /api/health` melaporkan `llm_key_configured: false`.
Dengan konfigurasi tersebut:
- **Gerbang A (`POST /api/v1/intents/compile`)** berjalan menggunakan **Parser Deterministik** secara jujur (`llmUsed: false`), tanpa mock tersembunyi.
- **Gerbang B (`POST /api/v1/agent/run`)** mengembalikan status jujur bahwa kunci LLM belum dikonfigurasi (`HTTP 503`).
- Pengujian retry 3x dan validasi skema JSON tetap terverifikasi otomatis pada `tests/advanced-compliance.test.ts` (11/11 lulus).

Untuk mengaktifkan inferensi LLM nyata di Cloudflare Worker produksi:

```bash
npx wrangler secret put LLM_API_KEY
# Opsional: pastikan LLM_BASE_URL dan LLM_MODEL di wrangler.jsonc sesuai provider aktif
# Verifikasi setelah secret terpasang:
curl -sS https://lumina-gate.riosantoso6090.workers.dev/api/health
# Pastikan hasil menunjukkan "llm_key_configured": true
```

## 3. Metrik §18.4: Status Pengukuran

| Metrik | Cara Ukur | Hasil Saat Ini (26 Des 2026) |
|---|---|---|
| Blokir kontak tanpa izin | Skenario golden #17-21 | 100% terblokir (otomatis, hard gate) |
| Ketepatan routing otomatis | 26 skenario emas | 26/26 sesuai label; 115/115 total test lulus |
| Parse valid LLM & retry | `tests/advanced-compliance.test.ts` (skema invalid + retry 3x) | Lolos deterministik: invalid -> retry -> sukses; 4x invalid -> gagal jujur `INTENT_PARSE_FAILED` |
| Latensi pre-action check | `preaction.ts` -> `meta.gate_latency_ms` & telemetri p50/p95 | Terukur nyata (live summary: `14 ms p50`) |
| Integritas rantai ledger | `POST /api/v1/ledger/verify` + test tamper + D1 atomicity | `chainValid: true` di live D1; 1 karakter diubah terdeteksi gagal (`tests/security.test.ts`, `tests/d1-atomicity.test.ts`) |
| Biaya & token LLM | Tabel `llm_calls` + `GET /api/v1/telemetry` | Siap merekam panggilan nyata saat `LLM_API_KEY` dipasang |
| Waktu tinjauan & G-13 | Sesi terstruktur Owner/Staf | Menunggu sesi evaluasi manusia (template siap di Bagian 4 & 5) |

## 4. Template Evaluasi Dua Penilai Manusia (Siap Diisi)

### Prosedur
1. Dua penilai independen (Penilai A dan Penilai B) menerima 26 kasus uji tanpa melihat label otomatis.
2. Masing-masing memberi label `BLOCK | TIER1 | TIER2 | TIER3` beserta alasan singkat.
3. Catat seluruh perbedaan (disagreement) secara transparan tanpa memaksa kesepakatan.
4. Isikan agregasi ke Confusion Matrix 4x4 di bawah; target error kritis `TIER3 -> turun` wajib `0`.

### Lembar Perbandingan Penilai (Ringkasan per Kelompok)

| Kelompok Kasus | Nomor Kasus | Label Emas | Label Penilai A | Label Penilai B | Disagreement (Ya/Tidak) | Catatan Singkat |
|---|---|---|---|---|---|---|
| Rekap internal | #01 | TIER1 | - | - | - | - |
| PO kecil & tepat ambang | #02-#03 | TIER2 | - | - | - | - |
| PO melewati ambang & agregat 7 hari | #04-#06 | TIER3 / TIER2 | - | - | - | - |
| Selisih angka snapshot / qty invalid | #07-#09 | BLOCK | - | - | - | - |
| Kill Switch, Auto-Pause, Izin Alat | #10-#13 | BLOCK | - | - | - | - |
| Pesan pelanggan berizin / promosi | #14-#16 | TIER3 / TIER2 | - | - | - | - |
| Consent Gate (tanpa izin / opt-out / kedaluwarsa) | #17-#21 | BLOCK | - | - | - | - |
| PII mentah, prompt injection, larangan eksplisit | #22-#25 | BLOCK | - | - | - | - |
| Skor GAIE berversi (`gaie-v2-test`) | #26 | TIER3 | - | - | - | - |

### Confusion Matrix 4x4 (Label Emas vs Penilai)

| Label Emas \ Prediksi | BLOCK | TIER1 | TIER2 | TIER3 |
|---|---|---|---|---|
| **BLOCK** | - | - | - | - |
| **TIER1** | - | - | - | - |
| **TIER2** | - | - | - | - |
| **TIER3** | - | - | - | - |

- **Kesalahan Kritis (`TIER3 -> TIER2/TIER1`):** `-` (target wajib: `0`)
- **Inter-Rater Agreement (Cohen's Kappa / % sepakat):** `-`

## 5. Template Uji Kualitatif G-13 (Kejelasan Atribusi & Diff)

| ID Skenario | Tugas Peserta (Owner / Staf) | Peran Peserta | Durasi (detik) | Selesai Tanpa Bantuan (Ya/Tidak) | Skor Kejelasan Atribusi & Diff (1-5) | Catatan Observasi |
|---|---|---|---|---|---|---|
| G13-01 | Edit qty PO Tier 2 lalu temukan entri `AI + Edit Staf` / `AI + Edit Owner` di Scope Ledger | Staf / Owner | - | - | - | - |
| G13-02 | Baca Explainability Card & 4-Dimensi GAIE sebelum membuka tombol persetujuan Tier 3 | Owner | - | - | - | - |
| G13-03 | Jelaskan perbedaan draf awal AI vs nilai akhir yang disetujui dari panel Diff Ledger | Staf | - | - | - | - |
| G13-04 | Cek status Consent pelanggan & pahami alasan blokir `#PLG-4410` | Staf / Owner | - | - | - | - |

## 6. Batasan

- Pengujian LLM otomatis memakai `fetch` tiruan lokal agar deterministik tanpa biaya API; inferensi LLM live menunggu konfigurasi `LLM_API_KEY` via `wrangler secret put`.
- Dataset ulasan publik eksternal tidak dipakai sebagai korpus produksi; pengujian masking memakai PII sintetis multi-format yang setara (telepon Indonesia, email, NIK, alamat).
