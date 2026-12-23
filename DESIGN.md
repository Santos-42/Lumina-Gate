---
name: "Lumina Gate Design System"
description: "Modern Indonesian corporate-government AI governance design system for retail SMEs, anchored in deep navy authority and strict 3-tier risk semantics."
---

## Overview

**Lumina Gate (GuardRail SME)** is an AI governance and operational control platform for Indonesian retail SMEs (UMKM ritel Indonesia). The visual direction is a **soft, modern SaaS** aesthetic—pairing generous whitespace, ultra-subtle elevation, large 20–28px rounded cards, and two-tone display typography (deep near-black primary lines paired with soft muted gray secondary lines).

Public marketing and onboarding views alternate cleanly between crisp light sections and deep navy-slate dark sections (`#0B1120`), while the authenticated workspace uses a persistent left sidebar navigation shell.

## Colors

One **electric blue accent (`#2563EB`)** is used sparingly and exclusively for primary CTAs and active navigation states. Deep navy (`#0F2B46`) anchors dark editorial panels and brand identity. Semantic tier colors use **softer pastel containers** with high-contrast text paired with explicit tier labels (`Tier 1`, `Tier 2`, `Tier 3`, `Diblokir`):

- **Tier 1 (Otomatis / Aman):** Soft emerald (`#ECFDF5` / `#065F46`) with `#15803D` indicator.
- **Tier 2 (Tinjauan Staf):** Soft amber (`#FFFBEB` / `#92400E`) with `#B45309` indicator.
- **Tier 3 / Diblokir:** Soft rose-red (`#FEF2F2` / `#991B1B`) with `#B91C1C` indicator.

```yaml
colors:
  primary: "#0F2B46"
  on-primary: "#FFFFFF"
  primary-container: "#EFF6FF"
  on-primary-container: "#1E3A8A"
  accent: "#2563EB"
  on-accent: "#FFFFFF"
  accent-container: "#EFF6FF"
  on-accent-container: "#1D4ED8"
  secondary: "#475569"
  on-secondary: "#FFFFFF"
  secondary-container: "#F1F5F9"
  on-secondary-container: "#1E293B"
  tier-1: "#15803D"
  on-tier-1: "#FFFFFF"
  tier-1-container: "#ECFDF5"
  on-tier-1-container: "#065F46"
  tier-2: "#B45309"
  on-tier-2: "#FFFFFF"
  tier-2-container: "#FFFBEB"
  on-tier-2-container: "#92400E"
  tier-3: "#B91C1C"
  on-tier-3: "#FFFFFF"
  tier-3-container: "#FEF2F2"
  on-tier-3-container: "#991B1B"
  error: "#B91C1C"
  on-error: "#FFFFFF"
  error-container: "#FEF2F2"
  on-error-container: "#991B1B"
  background: "#F8FAFC"
  on-background: "#0F172A"
  surface: "#F8FAFC"
  surface-dim: "#E2E8F0"
  surface-bright: "#FFFFFF"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F8FAFC"
  surface-container: "#F1F5F9"
  surface-container-high: "#E2E8F0"
  surface-container-highest: "#CBD5E1"
  on-surface: "#0F172A"
  on-surface-variant: "#64748B"
  outline: "#64748B"
  outline-variant: "#E2E8F0"
  dark-surface: "#0B1120"
  dark-surface-container: "#131C31"
  on-dark-surface: "#F8FAFC"
  on-dark-surface-variant: "#94A3B8"
  dark-outline: "#1E293B"
  inverse-surface: "#0B1120"
  inverse-on-surface: "#F8FAFC"
```

## Typography

The system pairs **Wix Madefor Display** (at lighter 600 weight for modern editorial warmth) with **Instrument Sans** for crisp Indonesian UI copy and **Source Code Pro** for JSON, hashes, and telemetry. Two-tone display headlines pair `text-on-surface` on the first line with `text-on-surface-variant` on the second line.

```yaml
typography:
  display-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 56px
    fontWeight: 600
    lineHeight: 64px
    letterSpacing: -1.0px
  display-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.5px
  display-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.35px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.6px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Designed for a **1440px desktop** viewport with airy whitespace. Authenticated application screens use a **persistent left sidebar (`272px`)** paired with a fluid main content workspace (`40px` padding, `28px` gutters). Public landing and authentication pages use centered `max-w-[1280px]` containers with generous `64px` vertical section rhythm.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 40px
```

## Elevation & Depth

Hierarchy relies on **clean tonal contrast** and **ultra-subtle ambient shadows** (`shadow-sm` with low opacity) paired with `1px` `outline-variant` borders. Avoid heavy drop shadows or rigid bureaucratic borders.

## Shapes

Large cards and feature containers use **generously rounded corners (`20px`–`28px`)** (`rounded-md: 20px`, `rounded-lg: 24px`, `rounded-xl: 28px`), while buttons and inputs use `12px` (`rounded`), inner chips use `8px` (`rounded-sm`), and status badges use `9999px` (`rounded-full`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 20px
  lg: 24px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp, understated, and functional—signaling state certainty rather than playfulness. Interactive buttons, toggles, and table row hovers respond within `120ms`. Panels and drawers enter with a decelerating curve (`200ms`). Never animate layout geometry (`width`, `height`); animate only `opacity`, `transform`, and color properties.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

All UI copy is written in **formal-yet-clear Indonesian (Bahasa Indonesia)** tailored for Indonesian retail SME owners and operations staff:

- **Tone of voice:** Direct, transparent, and trustworthy—explaining AI decisions in plain operational terms without technical jargon unless inside technical telemetry or JSON blocks.
- **Capitalisation:** Title Case for navigation items, screen titles, and primary button labels (`Intent Studio`, `Inbox Tinjauan`, `Setujui & Kirim`); Sentence case for explanations, conflict warnings, and audit descriptions.
- **Numbers & Currency:** Indonesian Rupiah format without decimals for whole amounts (`Rp3.200.000`, `Rp5.000.000`, `Rp6.500.000`), Indonesian timezone `WIB` for timestamps (`14:32:08 WIB`), and `tabular-nums` on all numeric columns.
- **Action Labels:** Verb-first, outcome-specific labels (`Parse / Pratinjau`, `Aktifkan Aturan`, `Setujui & Kirim`, `Verifikasi Rantai`, `Ekspor JSON`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Toggle** → `@components/toggle.html` — `toggle-standard`, `toggle-label`, `toggle-description`
