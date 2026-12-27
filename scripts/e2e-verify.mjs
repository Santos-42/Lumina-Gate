#!/usr/bin/env node
// Full-coverage E2E functional + visual/design + typography verification for Lumina Gate.
// Covers Desktop (1440x900) and Mobile (360x800, 390x844, 430x932):
// - Royal Heritage palette (Swan Wing #F5F0E9, Royal Blue #112250, Shellstone #D9CBC2)
// - Self-hosted typography (Newsreader, IBM Plex Sans, IBM Plex Mono, fonts.status === 'loaded')
// - Single-shell Royal Blue glass navbar 7/7 hit-tests + idle-compact -> hover expand cycle
// - Compact architectural SiteFooter (<= 340px on 1440x900)
// - SpotlightCard, MagneticButton, BackToTopButton, TopProgressBar
// - Near-action InlineFeedback on Auth, Intent Studio, Inbox, Ledger, Consent
// - Owner & Staf login, RBAC locks, QuickGoPalette, GlassSelect, split Dari/Sampai, wheel scroll
// - Mobile Card Views, Dark Bottom Sheet, and 0px horizontal overflow on all 8 routes

import { execSync, spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baseUrl = (process.env.E2E_BASE_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
    const candidates = [
      path.join(globalRoot, 'playwright', 'index.mjs'),
      path.join(globalRoot, 'playwright', 'index.js'),
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        return await import(pathToFileURL(candidate).href);
      }
    }
    throw new Error(
      'Playwright tidak ditemukan di node_modules lokal maupun global. Pasang dengan: npm install -g playwright'
    );
  }
}

async function isServerHealthy(url) {
  try {
    const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.ok === true);
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isServerHealthy(url)) return true;
    await new Promise((r) => setTimeout(r, 750));
  }
  return false;
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`E2E Assertion Failed: ${message}`);
  }
}

async function assertNoHorizontalOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert(
    dims.scrollWidth <= dims.clientWidth + 1,
    `Horizontal overflow on ${label}: scrollWidth=${dims.scrollWidth} > clientWidth=${dims.clientWidth}`
  );
}

async function loginAs(page, email, password, expectedPath) {
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  const emailInput = page.locator('input[type="email"]').first();
  const passwordInput = page.locator('input[type="password"]').first();
  await emailInput.waitFor({ state: 'visible', timeout: 15000 });
  await emailInput.fill(email);
  await passwordInput.fill(password);
  const submitBtn = page.locator('form button[type="submit"]').first();
  await submitBtn.click();
  await page.waitForURL((u) => u.pathname === expectedPath, { timeout: 15000 });
  await page.waitForLoadState('networkidle');
}

async function verifyNavbarHitTests(page, phaseLabel) {
  const result = await page.evaluate(() => {
    const selectors = [
      { name: 'Intent Studio', sel: '[data-nav-layer="expanded"] a[data-nav-item="/intent-studio"]' },
      { name: 'Inbox', sel: '[data-nav-layer="expanded"] a[data-nav-item="/inbox"]' },
      { name: 'Observabilitas', sel: '[data-nav-layer="expanded"] a[data-nav-item="/observabilitas"]' },
      { name: 'Ledger', sel: '[data-nav-layer="expanded"] a[data-nav-item="/ledger"]' },
      { name: 'Consent', sel: '[data-nav-layer="expanded"] a[data-nav-item="/consent"]' },
      { name: 'CmdK', sel: '[data-nav-layer="expanded"] button[aria-label*="Command K"]' },
      { name: 'Account', sel: '[data-nav-layer="expanded"] button[aria-haspopup="menu"]' },
    ];
    const failures = [];
    for (const item of selectors) {
      const el = document.querySelector(item.sel);
      if (!el) {
        failures.push(`${item.name}: missing`);
        continue;
      }
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !el.contains(hit)) {
        failures.push(`${item.name}: blocked by ${hit ? hit.tagName + '.' + hit.className : 'null'}`);
      }
    }
    return { total: selectors.length, failures };
  });
  assert(
    result.failures.length === 0,
    `Navbar hit-test failed (${phaseLabel}): ${result.failures.join('; ')}`
  );
}

async function main() {
  const { chromium } = await loadPlaywright();
  let devProc = null;
  let browser = null;

  const alreadyRunning = await isServerHealthy(baseUrl);
  if (!alreadyRunning) {
    console.log(`[e2e] Starting local dev server via scripts/dev.mjs (${baseUrl})...`);
    devProc = spawn(process.execPath, [path.join(root, 'scripts', 'dev.mjs')], {
      cwd: root,
      stdio: 'pipe',
    });
    const ready = await waitForServer(baseUrl, 45000);
    if (!ready) {
      killProcessTree(devProc);
      throw new Error(`Server lokal tidak siap dalam 45 detik pada ${baseUrl}.`);
    }
  }

  const consoleErrors = [];
  const pageErrors = [];

  const attachErrorListeners = (page, tag) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (txt.includes('401') && tag === 'desktop') return;
        consoleErrors.push(`[${tag}] ${txt}`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(`[${tag}] ${err instanceof Error ? err.message : String(err)}`);
    });
  };

  try {
    browser = await chromium.launch({ headless: true });

    // =========================================================================
    // PART A: DESKTOP (1440x900)
    // =========================================================================
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    attachErrorListeners(page, 'desktop');

    // 1. Landing Page Royal Heritage Palette, Typography, LCP, Spotlight, Magnetic, Footer, BackToTop
    console.log('[e2e] 1/8 Testing Landing Page palette, Newsreader/IBM Plex fonts, LCP, Spotlight, Footer & BackToTop...');
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await assertNoHorizontalOverflow(page, 'desktop /');

    const landingMetrics = await page.evaluate(async () => {
      await document.fonts.ready;
      const h1 = document.querySelector('h1');
      const h1Style = h1 ? getComputedStyle(h1) : null;
      const bodyStyle = getComputedStyle(document.body);
      const monoEl = document.querySelector('code, .font-mono');
      const monoStyle = monoEl ? getComputedStyle(monoEl) : null;
      const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
      const footer = document.querySelector('footer');
      const footerRect = footer ? footer.getBoundingClientRect() : null;
      const footerBg = footer ? getComputedStyle(footer).backgroundColor : '';
      const hasProgressBar = Boolean(document.querySelector('[data-top-progress-bar="true"]'));
      const magneticCount = document.querySelectorAll('[data-magnetic="true"]').length;
      const spotlightCount = document.querySelectorAll('[data-spotlight="true"]').length;

      const probe = document.createElement('div');
      probe.className = 'gr-skeleton';
      probe.style.position = 'fixed';
      probe.style.left = '-9999px';
      document.body.appendChild(probe);
      const skelBg = getComputedStyle(probe).backgroundColor;
      probe.remove();

      return {
        fontsStatus: document.fonts.status,
        h1Opacity: h1Style ? parseFloat(h1Style.opacity) : 0,
        h1Font: h1Style ? h1Style.fontFamily : '',
        bodyFont: bodyStyle.fontFamily,
        monoFont: monoStyle ? monoStyle.fontFamily : '',
        htmlBg,
        footerHeight: footerRect ? Math.round(footerRect.height) : 9999,
        footerBg,
        hasProgressBar,
        magneticCount,
        spotlightCount,
        skelBg,
      };
    });

    assert(landingMetrics.fontsStatus === 'loaded', `Expected document.fonts.status === 'loaded', got ${landingMetrics.fontsStatus}`);
    assert(landingMetrics.h1Font.includes('Newsreader'), `Expected h1 fontFamily to include Newsreader, got ${landingMetrics.h1Font}`);
    assert(landingMetrics.bodyFont.includes('IBM Plex Sans'), `Expected body fontFamily to include IBM Plex Sans, got ${landingMetrics.bodyFont}`);
    assert(landingMetrics.monoFont.includes('IBM Plex Mono'), `Expected mono fontFamily to include IBM Plex Mono, got ${landingMetrics.monoFont}`);
    assert(landingMetrics.h1Opacity === 1, `Hero LCP H1 opacity expected 1, got ${landingMetrics.h1Opacity}`);
    assert(
      landingMetrics.htmlBg === 'rgb(245, 240, 233)',
      `Expected Swan Wing html bg rgb(245, 240, 233), got ${landingMetrics.htmlBg}`
    );
    assert(
      landingMetrics.footerBg === 'rgb(17, 34, 80)',
      `Expected Royal Blue footer bg rgb(17, 34, 80), got ${landingMetrics.footerBg}`
    );
    assert(
      landingMetrics.footerHeight <= 340,
      `Expected compact SiteFooter height <= 340px on 1440px, got ${landingMetrics.footerHeight}px`
    );
    assert(landingMetrics.hasProgressBar, 'Expected TopProgressBar mounted');
    assert(landingMetrics.magneticCount >= 1, 'Expected at least 1 MagneticButton on Landing Page');
    assert(landingMetrics.spotlightCount >= 3, 'Expected at least 3 SpotlightCards on Landing Page');
    assert(
      landingMetrics.skelBg === 'rgb(217, 203, 194)',
      `Expected Shellstone skeleton bg rgb(217, 203, 194), got ${landingMetrics.skelBg}`
    );

    const firstSpotlight = page.locator('[data-spotlight="true"]').first();
    await firstSpotlight.scrollIntoViewIfNeeded();
    const sBox = await firstSpotlight.boundingBox();
    assert(Boolean(sBox), 'SpotlightCard boundingBox missing');
    await page.mouse.move(sBox.x + 48, sBox.y + 36);
    const spotlightVars = await firstSpotlight.evaluate((el) => ({
      mx: el.style.getPropertyValue('--mx'),
      my: el.style.getPropertyValue('--my'),
    }));
    assert(
      spotlightVars.mx.endsWith('px') && spotlightVars.my.endsWith('px'),
      `SpotlightCard failed to update --mx/--my: ${JSON.stringify(spotlightVars)}`
    );

    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(350);
    const backToTop = page.locator('[data-back-to-top="true"]');
    await backToTop.waitFor({ state: 'visible', timeout: 5000 });
    await backToTop.click();
    await page.waitForTimeout(950);
    const scrollAfterTop = await page.evaluate(() => window.scrollY);
    assert(scrollAfterTop <= 30, `BackToTop expected scrollY <= 30, got ${scrollAfterTop}`);

    // 2. Auth InlineFeedback + Owner Login
    console.log('[e2e] 2/8 Testing Auth InlineFeedback & Owner login...');
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type="email"]').first().fill('owner@sumberpangan.id');
    await page.locator('input[type="password"]').first().fill('WrongPassword#123');
    await page.locator('form button[type="submit"]').first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 8000 });

    await loginAs(page, 'owner@sumberpangan.id', 'OwnerDemo#Pass', '/intent-studio');

    // 3. Royal Blue Navbar computed bg + 7/7 hit-tests + idle-compact -> hover expand cycle
    console.log('[e2e] 3/8 Testing Royal Blue Navbar 7/7 hit-tests & idle-compact -> hover expand...');
    await page.locator('header nav').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(350);

    const navBg = await page.evaluate(() => {
      const nav = document.querySelector('header nav');
      return nav ? getComputedStyle(nav).backgroundColor : '';
    });
    assert(
      navBg === 'rgba(17, 34, 80, 0.92)' || navBg === 'rgb(17, 34, 80)',
      `Expected Royal Blue navbar bg rgba(17, 34, 80, 0.92), got ${navBg}`
    );

    const overlapCount = await page.evaluate(() => {
      const lastTab = document.querySelector('[data-nav-layer="expanded"] a[data-nav-item="/consent"]');
      const telemetry = document.querySelector('[data-nav-layer="expanded"] [data-nav-telemetry="true"]');
      if (!lastTab || !telemetry) return 1;
      return lastTab.getBoundingClientRect().right >= telemetry.getBoundingClientRect().left ? 1 : 0;
    });
    assert(overlapCount === 0, `Navbar expanded items overlap telemetry pill (overlapCount=${overlapCount})`);

    await verifyNavbarHitTests(page, 'before-compact');

    // Trigger idle-compact by moving pointer away from top zone (<108px) and waiting ~6.5s
    const mainTopBefore = await page.evaluate(() => document.querySelector('main')?.getBoundingClientRect().top ?? 0);
    await page.mouse.move(720, 460);
    await page.locator('header nav[data-nav-mode="compact"]').waitFor({ state: 'visible', timeout: 9000 });
    await page.waitForTimeout(420);

    const compactCheck = await page.evaluate(() => {
      const nav = document.querySelector('header nav');
      const rect = nav ? nav.getBoundingClientRect() : null;
      const op = nav ? parseFloat(getComputedStyle(nav).opacity) : 0;
      const mainTop = document.querySelector('main')?.getBoundingClientRect().top ?? 0;
      return {
        width: rect ? Math.round(rect.width) : 0,
        opacity: op,
        mainTop,
      };
    });
    assert(compactCheck.width >= 340, `Navbar compact width too small: ${compactCheck.width}`);
    assert(compactCheck.opacity >= 0.99, `Navbar opacity dropped during compact: ${compactCheck.opacity}`);
    assert(
      Math.abs(compactCheck.mainTop - mainTopBefore) <= 1,
      `CLS detected on main during compact (before=${mainTopBefore}, after=${compactCheck.mainTop})`
    );

    // Hover back over navbar to expand
    const navBox = await page.locator('header nav').first().boundingBox();
    assert(Boolean(navBox), 'Navbar boundingBox missing');
    await page.mouse.move(navBox.x + navBox.width / 2, navBox.y + navBox.height / 2);
    await page.locator('header nav[data-nav-mode="expanded"]').waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(420);

    await verifyNavbarHitTests(page, 'after-expand');

    // Real clicks on CmdK and Account button after expand
    await page.locator('[data-nav-layer="expanded"] button[aria-label*="Command K"]').first().click();
    await page.locator('[data-quick-go="true"]').waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.locator('[data-quick-go="true"]').waitFor({ state: 'hidden', timeout: 5000 });

    await page.locator('[data-nav-layer="expanded"] button[aria-haspopup="menu"]').first().click();
    await page.locator('[data-control-popover="true"]').waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.locator('[data-control-popover="true"]').waitFor({ state: 'hidden', timeout: 5000 });

    // Real clicks across all 5 routes
    console.log('[e2e] 4/8 Testing real clicks across 5 workspace routes...');
    const navSteps = [
      { label: 'Inbox', path: '/inbox' },
      { label: 'Observabilitas', path: '/observabilitas' },
      { label: 'Ledger', path: '/ledger' },
      { label: 'Consent', path: '/consent' },
      { label: 'Intent Studio', path: '/intent-studio' },
    ];
    for (const step of navSteps) {
      const link = page.locator('[data-nav-layer="expanded"] a', { hasText: step.label }).first();
      await link.waitFor({ state: 'visible', timeout: 8000 });
      await link.click();
      await page.waitForURL((u) => u.pathname === step.path, { timeout: 10000 });
      await page.waitForLoadState('networkidle');
      await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 10000 });
      await assertNoHorizontalOverflow(page, `desktop ${step.path}`);
    }

    // 5. QuickGoPalette (Ctrl+K)
    console.log('[e2e] 5/8 Testing QuickGoPalette (Ctrl+K)...');
    await page.waitForTimeout(250);
    await page.keyboard.press('Control+k');
    const palette = page.locator('[data-quick-go="true"]');
    await palette.waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(220);
    const paletteInput = palette.locator('input').first();
    await paletteInput.fill('Scope Ledger');
    await palette.locator('button', { hasText: 'Scope Ledger' }).first().waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await page.waitForURL((u) => u.pathname === '/ledger', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 10000 });

    // 6. Feature + Near-Action InlineFeedback across Ledger, Intent Studio, Inbox, Consent
    console.log('[e2e] 6/8 Testing Ledger (Royal Detail + GlassSelect + Wheel + 3-Tab), Intent Studio, Inbox, Consent...');
    await page.locator('aside').first().waitFor({ state: 'visible', timeout: 10000 });
    const detailAsideBg = await page.evaluate(() => {
      const aside = document.querySelector('aside');
      return aside ? getComputedStyle(aside).backgroundColor : '';
    });
    assert(
      detailAsideBg === 'rgb(17, 34, 80)',
      `Expected Royal Blue Ledger Detail bg rgb(17, 34, 80), got ${detailAsideBg}`
    );

    const selectTrigger = page.locator('button[aria-haspopup="listbox"]').first();
    await selectTrigger.click();
    const listbox = page.locator('ul[role="listbox"]').first();
    await listbox.waitFor({ state: 'visible', timeout: 8000 });
    await listbox.locator('button', { hasText: /^Owner$/ }).first().click();
    await listbox.waitFor({ state: 'hidden', timeout: 8000 });
    assert((await selectTrigger.innerText()).includes('Owner'), 'GlassSelect did not select Owner');

    await selectTrigger.click();
    await listbox.waitFor({ state: 'visible', timeout: 8000 });
    await listbox.locator('button', { hasText: /^Semua Atribusi$/ }).first().click();
    await listbox.waitFor({ state: 'hidden', timeout: 8000 });

    assert(
      (await page.locator('input[aria-label="Dari tanggal"]').count()) === 1 &&
        (await page.locator('input[aria-label="Sampai tanggal"]').count()) === 1,
      'Split Dari:/Sampai: date inputs missing on /ledger'
    );

    await page.locator('button', { hasText: 'Verifikasi Rantai' }).first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.locator('aside button[role="tab"]', { hasText: 'Payload' }).first().click();
    await page.locator('aside button[role="tab"]', { hasText: 'Kriptografi' }).first().click();
    await page.locator('aside button[role="tab"]', { hasText: 'Ringkasan' }).first().click();

    const tblBox = await page.locator('table').first().boundingBox();
    if (tblBox) {
      await page.mouse.move(tblBox.x + tblBox.width / 2, tblBox.y + 120);
      await page.mouse.wheel(0, 350);
      await page.waitForTimeout(250);
    }

    await page.goto(`${baseUrl}/intent-studio`, { waitUntil: 'networkidle' });
    await page.locator('button', { hasText: 'Uji Aturan' }).first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.goto(`${baseUrl}/inbox`, { waitUntil: 'networkidle' });
    await page.locator('button', { hasText: 'Pemantauan Harian' }).first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.goto(`${baseUrl}/consent`, { waitUntil: 'networkidle' });
    await page.locator('button[type="submit"]', { hasText: 'Simpan Opt-Out' }).first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 10000 });

    // 7. Logout Owner & Staf RBAC Locks
    console.log('[e2e] 7/8 Testing Owner logout & Staf RBAC locks...');
    const logoutStatus = await page.evaluate(async () => {
      const res = await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
      return res.status;
    });
    assert(logoutStatus === 200, `Expected logout HTTP 200, got ${logoutStatus}`);

    await loginAs(page, 'staf@sumberpangan.id', 'StafDemo#Pass', '/inbox');
    await page.locator('button[disabled]', { hasText: 'Khusus Owner' }).first().waitFor({ state: 'visible', timeout: 10000 });

    await page.goto(`${baseUrl}/intent-studio`, { waitUntil: 'networkidle' });
    assert((await page.locator('main').innerText()).includes('Mode Baca (Staf)'), 'Missing Mode Baca (Staf) on /intent-studio');
    assert(await page.locator('textarea').first().isDisabled(), 'Textarea should be disabled for Staf');

    await page.goto(`${baseUrl}/ledger`, { waitUntil: 'networkidle' });
    assert(await page.locator('button', { hasText: 'Ekspor JSON' }).first().isDisabled(), 'Ekspor JSON should be disabled for Staf');
    assert(await page.locator('button', { hasText: /^CSV$/ }).first().isDisabled(), 'CSV should be disabled for Staf');

    await page.goto(`${baseUrl}/consent`, { waitUntil: 'networkidle' });
    await page.locator('button[disabled]', { hasText: 'Khusus Owner' }).first().waitFor({ state: 'visible', timeout: 10000 });
    assert((await page.locator('button', { hasText: 'Redaksi UU PDP' }).count()) === 0, 'Redaksi UU PDP must be hidden for Staf');

    await context.close();

    // =========================================================================
    // PART B: MOBILE CHROME (360x800, 390x844, 430x932)
    // =========================================================================
    console.log('[e2e] 8/8 Testing Mobile Chrome (360x800, 390x844, 430x932) across all 8 routes...');
    for (const vp of [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
    ]) {
      const mCtx = await browser.newContext({
        viewport: vp,
        deviceScaleFactor: 2,
        hasTouch: true,
        isMobile: true,
      });
      const mPage = await mCtx.newPage();
      attachErrorListeners(mPage, `mobile-${vp.width}`);

      for (const pubRoute of ['/', '/login', '/register']) {
        await mPage.goto(`${baseUrl}${pubRoute}`, { waitUntil: 'networkidle' });
        await assertNoHorizontalOverflow(mPage, `mobile ${vp.width} ${pubRoute}`);
      }

      await loginAs(mPage, 'owner@sumberpangan.id', 'OwnerDemo#Pass', '/intent-studio');
      for (const wsRoute of ['/intent-studio', '/inbox', '/observabilitas', '/ledger', '/consent']) {
        await mPage.goto(`${baseUrl}${wsRoute}`, { waitUntil: 'networkidle' });
        await assertNoHorizontalOverflow(mPage, `mobile ${vp.width} ${wsRoute}`);
      }

      if (vp.width === 390) {
        await mPage.goto(`${baseUrl}/ledger`, { waitUntil: 'networkidle' });
        const card = mPage.locator('[data-ledger-mobile-card="true"]').first();
        await card.waitFor({ state: 'visible', timeout: 8000 });
        await card.click();
        const sheet = mPage.locator('[data-ledger-detail-sheet="true"]');
        await sheet.waitFor({ state: 'visible', timeout: 8000 });
        await mPage.keyboard.press('Escape');
        await sheet.waitFor({ state: 'hidden', timeout: 8000 });
      }

      await mCtx.close();
    }

    assert(
      consoleErrors.length === 0,
      `Detected ${consoleErrors.length} console error(s): ${consoleErrors.join(' | ')}`
    );
    assert(
      pageErrors.length === 0,
      `Detected ${pageErrors.length} uncaught page error(s): ${pageErrors.join(' | ')}`
    );

    console.log(
      `[e2e] PASS: Desktop (1440x900) + Mobile (360/390/430) | html=${landingMetrics.htmlBg} | nav=${navBg} | footer=${landingMetrics.footerBg} (${landingMetrics.footerHeight}px) | detail=${detailAsideBg} | skeleton=${landingMetrics.skelBg} | fonts=[${landingMetrics.h1Font} | ${landingMetrics.bodyFont} | ${landingMetrics.monoFont}] (${landingMetrics.fontsStatus}) | 7/7 hit-tests + compact/expand + RBAC + 0px overflow | 0 console/page errors.`
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (devProc) {
      killProcessTree(devProc);
    }
  }
}

main().catch((err) => {
  console.error('[e2e] FAIL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
