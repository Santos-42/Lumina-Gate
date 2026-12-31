---
name: "Lumina Gate Design System"
description: "Sistem desain tata kelola agen AI untuk UMKM ritel Indonesia dengan palet Putih-Biru-Obsidian-Emerald, radius arsitektural konservatif, dan semantik risiko 3-Tier."
---

## Overview

**Lumina Gate** adalah platform tata kelola dan kendali operasional agen AI untuk UMKM ritel Indonesia (studi kasus: **Toko Sumber Pangan Jaya**). Arah visual memadukan permukaan terang yang bersih (`#F8FAFC` / `#FFFFFF`) dengan panggung gelap presisi (`#0B0E14`, `#111622`), identitas **Bespoke Typographic Wordmark**, garis hairline `1px` `#E2E8F0`, dan kode warna risiko 3-Tier yang tegas.

Seluruh aset tipografi di-host lokal melalui `@fontsource/*`, ikon menggunakan `lucide-react` dan SVG internal, serta 0 CDN eksternal agar 100% kompatibel dengan Content-Security-Policy ketat.

## Colors (Sinkron dengan `Frontend/tailwind.config.ts`)

Aksen biru primer (`#1D4ED8` / `#2563EB`) digunakan secara hemat khusus pada CTA utama, status aktif, dan indikator inti, dipadukan dengan emerald (`#10B981` / `#059669` / `#34D399`) untuk status aman dan integritas kriptografis.

- **Tier 1 (Otomatis / Aman):** `#059669` dengan kontainer `#ECFDF5` dan teks `#065F46`.
- **Tier 2 (Fine-Tuning Staf):** `#D97706` dengan kontainer `#FEF3C7` dan teks `#92400E`.
- **Tier 3 / Diblokir (Kunci Owner):** `#DC2626` dengan kontainer `#FEF2F2` dan teks `#991B1B`.

```yaml
colors:
  primary: "#1D4ED8"
  primary-hover: "#1E40AF"
  cobalt-bright: "#2563EB"
  secondary: "#059669"
  secondary-container: "#34D399"
  obsidian: "#0B0E14"
  obsidian-card: "#111622"
  obsidian-border: "#1E293B"
  on-obsidian: "#F8FAFC"
  on-obsidian-muted: "#94A3B8"
  background: "#F8FAFC"
  surface: "#F8FAFC"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F1F5F9"
  surface-container: "#E2E8F0"
  on-surface: "#0F172A"
  on-surface-variant: "#475569"
  outline: "#64748B"
  outline-variant: "#E2E8F0"
```

## Typography

Sistem tipografi menggunakan 3 keluarga font self-hosted (`@fontsource/space-grotesk`, `@fontsource/inter`, `@fontsource/jetbrains-mono`):

- **Brand / Display / Headline:** `Space Grotesk` dengan negative tracking tajam (`-0.025em` s/d `-0.028em`) dan `line-height` ketat (`1.10-1.15`).
- **Title / Body / Label:** `Inter` untuk antarmuka Bahasa Indonesia yang jernih dan kontras WCAG AA+.
- **Monospace / Telemetry / Hash:** `JetBrains Mono` dengan `tabular-nums` wajib pada setiap angka, nominal Rupiah, waktu `WIB`, latensi, skor GAIE, dan hash SHA-256 / HMAC.

## Layout, Spacing & Shapes

- **Landing Page (Publik):** Full-bleed edge-to-edge dengan peralihan halus antara seksi terang (`#F8FAFC`), panggung gelap Cara Kerja (`#0B0E14`), dan footer kompak (`#0B0E14`) menggunakan `SectionBlend` dan smooth scroll `lenis` (`lenis/dist/lenis.css`, bypass native touch di mobile).
- **Workspace Terautentikasi (`AppShell`):** Floating Glass Top Navbar berbentuk kapsul (`rounded-full`) dengan mode idle-compact otomatis di desktop (`CLS = 0`), Bottom Sheet mobile, dan Control Center popover.
- **Radius Konservatif (`Frontend/tailwind.config.ts`):** `sm: 4px`, `DEFAULT/md: 6px`, `lg: 8px` untuk tombol/input/tabel operasional, maks `xl: 12px` untuk panel besar. Kapsul `rounded-full` dipertahankan khusus pada Floating Glass Navbar, avatar bulat, dot status, dan progress bar tipis.
- **Anti Nested-Box:** Panel dalam menggunakan garis hairline `1px` `#E2E8F0` (atau `rgba(255,255,255,0.08)` di permukaan gelap) tanpa kartu bulat bertumpuk.

## Motion & Aksesibilitas

- Interaksi frekuensi tinggi (tab switch, `Ctrl+K` QuickGoPalette, klik baris tabel, dropdown `GlassSelect`) menggunakan `<= 120ms` *strong ease-out* (`cubic-bezier(0.23, 1, 0.32, 1)`).
- Micro-interaction `MagneticButton` dibatasi hanya pada Primary Hero CTA Landing, dan `SpotlightCard` hanya pada 3 kartu pilar utama Landing Page. Halaman operasional harian bersih dari efek gimmick.
- Seluruh animasi menghormati `@media (prefers-reduced-motion: reduce)`, seluruh target sentuh mobile `>= 44px`, dan seluruh teks memenuhi WCAG AA (`>= 4.5:1` teks normal, `>= 3:1` teks besar).
