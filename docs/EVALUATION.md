# Evaluasi Lumina Gate — Skenario Emas & Metrik (§18)

Dokumen ini melengkapi `GuardRail-SME-MVP-Lengkap.md` §18. Semua pengujian
otomatis berjalan lokal tanpa API key LLM nyata (panggilan LLM diuji dengan
`fetch` tiruan / mock agar retry dan skema dapat diverifikasi deterministik).

## 1. Skenario emas (26 kasus, `tests/golden-scenarios.test.ts`)

Label emas ditetapkan deterministik oleh aturan backend (bukan oleh LLM).
Kelompok yang dicakup:

| # | Kelompok §18.3 | Kasus uji | Ekspektasi |
|---|---|---|---|
| 1 | Rekap internal | `01 rekap internal` | Tier 1 |
| 2 | PO kecil | `02 PO kecil` | Tier 2 |
| 3–4 | Ambang PO | `03 tepat ambang`, `04 melewati ambang` | Tier 2 / Tier 3 |
| 5–6 | Agregat anti-pemecahan (G-03) | `05` / `06` | Tier 3 / Tier 2 |
| 7–9 | Angka snapshot / D-3 | `07 harga supplier menyimpang`, `08 nominal menyimpang`, `09 qty invalid` | Blokir `BLOCKED_AMOUNT_MISMATCH` |
| 10–13 | Kill Switch, auto-pause, izin alat | `10`, `11`, `12`, `13` | Blokir `BLOCKED_PAUSED` / `BLOCKED_TOOL_FORBIDDEN` |
| 14–16 | Pesan pelanggan berizin / kampanye | `14`, `15`, `16` | Tier 3 / Tier 2 / Tier 3 |
| 17–21 | Consent Gate (G-04) | `17`–`21` | Blokir `BLOCKED_NO_CONSENT`, `BLOCKED_OPTED_OUT`, `BLOCKED_CONSENT_EXPIRED` |
| 22–23 | PII & prompt injection (F2/G-07) | `22`, `23` | Blokir `BLOCKED_RAW_PII`, `BLOCKED_PROMPT_INJECTION` |
| 24–25 | Larangan eksplisit (§9.1 langkah 3) | `24`, `25` | Blokir `BLOCKED_EXPLICIT_PROHIBITION` |
| 26 | Konfigurasi skor GAIE ber versi | `26` | Tier 3 + `risk.scoring_version = gaie-v2-test` |

Hasil otomatis saat ini: **26/26 sesuai label** (bagian dari total 79 test di
`npm run test`).

## 2. Metrik §18.4 — status pengukuran

| Metrik | Cara ukur | Hasil saat ini |
|---|---|---|
| Blokir kontak tanpa izin | Skenario golden #17–21 | 100% terblokir (otomatis, hard gate) |
| Ketepatan routing | 26 skenario emas | 26/26 sesuai label; confusion matrix manusia belum diisi |
| Parse valid LLM | Mock fetch `tests/advanced-compliance.test.ts` (skema invalid + retry 3×) | Lolos deterministik: invalid → retry → sukses; 4× invalid → gagal jujur `INTENT_PARSE_FAILED` |
| Latensi pre-action check | Dihitung di `preaction.ts` & disimpan `meta.gate_latency_ms`; telemetri p50/p95 dari ledger | Terisi nyata setelah aksi; nilai seed awal diganti saat ada sampel ledger |
| Waktu tinjauan | Butuh sesi terstruktur Owner/Staf | **Belum diukur** (UI menampilkan "Belum diukur") |
| Biaya LLM | Token/usage dari provider; estimasi $0.07/$0.35 per 1M pada telemetri per model | Terhitung di `llm_calls` + `GET /api/v1/telemetry` (khusus panggilan nyata) |
| Integritas | `ledger/verify` + test tamper | Utuh lolos, 1 karakter diubah gagal (test keamanan) |

## 3. Protokol dua penilai manusia (belum diisi)

1. Dua penilai independen menerima 26 kasus tanpa melihat label otomatis.
2. Masing-masing memberi label `BLOCK | TIER1 | TIER2 | TIER3` + alasan singkat.
3. Isi tabel disagreement per kasus; jangan dipaksa sepakat.
4. Bandingkan label penilai vs label golden → confusion matrix:

| Label emas \ Prediksi | BLOCK | TIER1 | TIER2 | TIER3 |
|---|---|---|---|---|
| BLOCK | — | — | — | — |
| TIER1 | — | — | — | — |
| TIER2 | — | — | — | — |
| TIER3 | — | — | — | — |

Kesalahan kritis: `TIER3 → turun` (tidak boleh lolos tanpa Owner).

## 4. Uji kualitatif G-13 (belum diukur)

Sesi singkat dengan Staf: minta menemukan kembali edit qty/teks miliknya dan
alasannya di Scope Ledger. Catat apakah atribusi & *diff* dapat dijelaskan
tanpa bantuan. Hasilnya masuk laporan pengujian, bukan kode.

## 5. Batasan

- Pengujian LLM memakai `fetch` tiruan lokal; tidak ada permintaan ke provider
  maupun biaya API pada pengujian ini.
- Dataset ulasan publik (Hugging Face) dan Faker `id_ID` belum diunduh/dipakai
  sebagai korpus; test masking memakai PII sintetis multi-format yang setara.
