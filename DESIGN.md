---
name: "Lumina Gate Design System"
description: "Sistem desain tata kelola agen AI untuk UMKM ritel Indonesia dengan tipografi Space Grotesk, kontras terang-gelap presisi, dan semantik risiko 3-Tier."
---

## Overview

**Lumina Gate** adalah platform tata kelola dan kendali operasional agen AI untuk UMKM ritel Indonesia (studi kasus: **Toko Sumber Pangan Jaya**). Arah visual memadukan permukaan terang yang bersih (`#FAFAFC`) dengan panggung editorial gelap presisi (`#0B0E14`, `#0F1115`, `#0B0D12`), identitas **Bespoke Typographic Wordmark**, dan kode warna risiko 3-Tier yang tegas.

Seluruh aset tipografi di-host lokal melalui `@fontsource/*`, ikon menggunakan `lucide-react` dan SVG internal, serta 0 CDN eksternal agar 100% kompatibel dengan Content-Security-Policy ketat.

## Colors (Sinkron dengan `Frontend/tailwind.config.ts`)

Aksen biru kobalt (`#1D4ED8`) dan biru primer (`#00288E`) digunakan secara terukur untuk aksi utama dan status navigasi aktif, dipadukan dengan aksen lumen teal (`#006A61` / `#86F2E4`) untuk indikator verifikasi kriptografis.

- **Tier 1 (Otomatis / Aman):** `#15803D` dengan kontainer `#DCFCE7` dan teks `#14532D`.
- **Tier 2 (Fine-Tuning Staf):** `#B45309` dengan kontainer `#FEF3C7` dan teks `#78350F`.
- **Tier 3 / Diblokir (Kunci Owner):** `#B91C1C` dengan kontainer `#FEE2E2` dan teks `#7F1D1D`.

```yaml
colors:
  primary: "#00288E"
  on-primary: "#FFFFFF"
  primary-container: "#1E40AF"
  cobalt-bright: "#1D4ED8"
  on-cobalt-bright: "#FFFFFF"
  secondary: "#006A61"
  secondary-container: "#86F2E4"
  on-secondary-container: "#003732"
  obsidian: "#0F1115"
  obsidian-card: "#171A21"
  obsidian-border: "#262A34"
  on-obsidian: "#F4F5F7"
  on-obsidian-muted: "#9CA3AF"
  dark-stage: "#0B0E14"
  footer-monolith: "#0B0D12"
  background: "#FAFAFC"
  surface: "#FAFAFC"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F3F4F6"
  surface-container: "#E5E7EB"
  on-surface: "#111318"
  on-surface-variant: "#4B5563"
  outline: "#6B7280"
  outline-variant: "#E5E7EB"
  tier-1: "#15803D"
  tier-1-container: "#DCFCE7"
  on-tier-1-container: "#14532D"
  tier-2: "#B45309"
  tier-2-container: "#FEF3C7"
  on-tier-2-container: "#78350F"
  tier-3: "#B91C1C"
  tier-3-container: "#FEE2E2"
  on-tier-3-container: "#7F1D1D"
```

## Typography

Sistem tipografi menggunakan 3 keluarga font self-hosted (`@fontsource/space-grotesk`, `@fontsource/plus-jakarta-sans`, `@fontsource/inter`, `@fontsource/jetbrains-mono`):

- **Brand / Display / Headline:** `Space Grotesk` (fallback `Plus Jakarta Sans`, `system-ui`, `sans-serif`) untuk wordmark `Lumina | Gate` dan judul utama.
- **Title / Body / Label:** `Inter` untuk antarmuka Bahasa Indonesia yang jernih dan mudah dipindai.
- **Monospace / Telemetry / Hash:** `JetBrains Mono` dengan `tabular-nums` untuk nominal Rupiah, waktu `WIB`, JSON aturan, skor GAIE, dan hash SHA-256 / HMAC.

```yaml
typography:
  display-lg: "Space Grotesk 48px/56px (600, -0.75px)"
  display-lg-mobile: "Space Grotesk 32px/38px (600, -0.5px)"
  headline-lg: "Space Grotesk 30px/38px (600, -0.4px)"
  headline-md: "Space Grotesk 22px/28px (600, -0.25px)"
  title-lg: "Inter 18px/24px (600, -0.1px)"
  title-md: "Inter 15px/22px (600)"
  body-lg: "Inter 16px/24px (400)"
  body-md: "Inter 14px/20px (400)"
  body-sm: "Inter 12px/18px (400)"
  label-lg: "Inter 14px/20px (600)"
  label-md: "Inter 12px/16px (600)"
  label-sm: "Inter 12px/14px (600)"
  mono-md: "JetBrains Mono 13px/20px (500)"
  mono-sm: "JetBrains Mono 12px/16px (500)"
```

## Layout, Spacing & Shapes

- **Landing Page (Publik):** Full-bleed edge-to-edge dengan peralihan halus antara seksi terang (`#FAFAFC`), panggung gelap Cara Kerja (`#0B0E14`), dan footer gelap (`#0B0D12`) menggunakan `SectionBlend` (14-stop cubic-eased gradient + micro-dither SVG anti-banding). Smooth scroll menggunakan `lenis` dengan `data-lenis-prevent` pada drawer, modal, dan area scroll internal.
- **Workspace Terautentikasi (`AppShell`):** Sidebar kiri tetap `256px` (`w-64`) di desktop + drawer mobile + top workspace bar dengan breadcrumb, indikator `Mode Simulasi`, status live `/api/health` (`DB OK` & status LLM), serta indikator peran `Owner` / `Staf`.
- **Radius (`Frontend/tailwind.config.ts`):** `sm: 4px`, `DEFAULT: 8px`, `md: 12px`, `lg: 16px`, `full: 9999px`.

## Komponen Utama Produk

- **`LuminaGateWordmark` (`Frontend/src/components/brand/LuminaGateWordmark.tsx`):** Wordmark tipografi murni `Lumina | Gate` (tanpa kotak background) dengan huruf dotless `i` bertitik lumen biru-cyan yang bernapas halus (`3.4s ease-in-out infinite`) dan bilah pemisah vertikal **Light-Slit** (`3.8s`). Mode ringkas `L | G` dipakai saat navbar mengecil dan pada header mobile.
- **`LuminaGateLoader` (`Frontend/src/components/ui/LuminaGateLoader.tsx`):** Branded loading screen untuk transisi `Suspense`, verifikasi rantai Ledger, dan reset ruang kerja.
- **`FloatingPillNav` (`Frontend/src/components/layout/FloatingPillNav.tsx`):** Navbar pil kaca melayang (`bg-white/85 backdrop-blur-xl`), indikator aktif `layoutId="landing-nav-pill"`, dan mekanisme auto-shrink setelah `scrollY > 72px` dengan jeda `1500ms`.
- **`SectionBlend` (`Frontend/src/components/landing/SectionBlend.tsx`):** Transisi full-bleed 14-stop non-linear dengan lapisan micro-dither SVG anti-banding antar-section terang dan gelap.
- **`SiteFooter` (`Frontend/src/components/layout/SiteFooter.tsx`):** Footer **Swiss Ledger Monolith** (`#0B0D12`) 12 kolom dengan band CTA terintegrasi, garis pemisah vertikal Light-Slit, penanda registrasi mikro `+`, Chain Head copyable, modal kepatuhan/arsitektur nyata, dan jam server `Asia/Jakarta`.
- **`AuthPage` + `LuminaGateMotionCanvas` + `OAuthModal`:** Double Slider Login & Register dengan kanvas partikel 3-Tier 60fps, tombol **Demo Cepat** (`Owner`/`Staf`) di pojok kanan atas, dan modal OAuth pihak ketiga (sandbox terkunci `Staf`).
- **`QuickGoPalette` (`Frontend/src/components/layout/QuickGoPalette.tsx`):** Navigasi cepat global berbasis tombol `Esc` dengan prioritas aman terhadap modal/drawer dan fokus input.
- **`InboxPage` (`Frontend/src/pages/InboxPage.tsx`):** Antrean Tier 3 & Tier 2 lengkap dengan strip Alur Gerbang Pra-Aksi, kunci persetujuan G-11 (wajib buka Explainability Card), **Breakdown Risiko GAIE 4-Dimensi**, kotak instruksi agen + preset **Uji Tekanan Intent Drift**, dan drawer **Katalog Stok Simulasi**.

## Motion & Aksesibilitas

- Menggunakan Framer Motion (`AnimatePresence`, `layoutId`, fisika spring lembut) dengan durasi cepat (`120ms` state-change, `200ms` surface-enter).
- Seluruh animasi wordmark, kanvas, smooth scroll, dan transisi menghormati `@media (prefers-reduced-motion: reduce)`.
- Seluruh teks copy menggunakan Bahasa Indonesia profesional yang jernih, tegas, konsisten zona waktu `WIB`, format Rupiah tanpa desimal (`Rp3.500.000`), dan kontras WCAG AA.
