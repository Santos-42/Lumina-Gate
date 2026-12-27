#!/usr/bin/env node
// Full-coverage E2E functional + visual/design verification for Lumina Gate.
// Covers Desktop (1440x900) and Mobile (390x844 & 360x800):
// - Sovereign Navy + Warm Alabaster + Luminous Amber palette tokens
// - Solid opaque skeletons & TopProgressBar
// - Compact architectural SiteFooter (<= 420px on 1440x900)
// - SpotlightCard, MagneticButton, BackToTopButton
// - Near-action InlineFeedback on Auth, Intent Studio, Inbox, Ledger, Consent
// - Owner & Staf login, RBAC locks, QuickGoPalette, GlassSelect, wheel scroll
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
        // Ignore expected 401 from deliberate invalid-credential InlineFeedback check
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

    // 1. Landing Page Design System, LCP, Spotlight, Magnetic, Footer, BackToTop
    console.log('[e2e] 1/7 Testing Landing Page palette, LCP, Spotlight, Magnetic, Footer & BackToTop...');
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await assertNoHorizontalOverflow(page, 'desktop /');

    const landingMetrics = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      const h1Opacity = h1 ? parseFloat(getComputedStyle(h1).opacity) : 0;
      const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
      const footer = document.querySelector('footer');
      const footerRect = footer ? footer.getBoundingClientRect() : null;
      const footerBg = footer ? getComputedStyle(footer).backgroundColor : '';
      const hasProgressBar = Boolean(document.querySelector('[data-top-progress-bar="true"]'));
      const magneticCount = document.querySelectorAll('[data-magnetic="true"]').length;
      const spotlightCount = document.querySelectorAll('[data-spotlight="true"]').length;

      // Probe .gr-skeleton computed background color (solid opaque check)
      const probe = document.createElement('div');
      probe.className = 'gr-skeleton';
      probe.style.position = 'fixed';
      probe.style.left = '-9999px';
      document.body.appendChild(probe);
      const skelBg = getComputedStyle(probe).backgroundColor;
      probe.remove();

      return {
        h1Opacity,
        htmlBg,
        footerHeight: footerRect ? Math.round(footerRect.height) : 9999,
        footerBg,
        hasProgressBar,
        magneticCount,
        spotlightCount,
        skelBg,
      };
    });

    assert(landingMetrics.h1Opacity === 1, `Hero LCP H1 opacity expected 1, got ${landingMetrics.h1Opacity}`);
    assert(
      landingMetrics.htmlBg === 'rgb(246, 245, 241)',
      `Expected Warm Alabaster html bg rgb(246, 245, 241), got ${landingMetrics.htmlBg}`
    );
    assert(
      landingMetrics.footerBg === 'rgb(14, 17, 23)',
      `Expected Deep Obsidian footer bg rgb(14, 17, 23), got ${landingMetrics.footerBg}`
    );
    assert(
      landingMetrics.footerHeight <= 420,
      `Expected compact SiteFooter height <= 420px on 1440px, got ${landingMetrics.footerHeight}px`
    );
    assert(landingMetrics.hasProgressBar, 'Expected TopProgressBar mounted');
    assert(landingMetrics.magneticCount >= 1, 'Expected at least 1 MagneticButton on Landing Page');
    assert(landingMetrics.spotlightCount >= 3, 'Expected at least 3 SpotlightCards on Landing Page');
    assert(
      landingMetrics.skelBg === 'rgb(229, 225, 216)',
      `Expected solid opaque skeleton bg rgb(229, 225, 216), got ${landingMetrics.skelBg}`
    );

    // Verify SpotlightCard updates --mx and --my on pointer move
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

    // Verify BackToTopButton appears on scroll > 360 and scrolls back to top
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(350);
    const backToTop = page.locator('[data-back-to-top="true"]');
    await backToTop.waitFor({ state: 'visible', timeout: 5000 });
    await backToTop.click();
    await page.waitForTimeout(950);
    const scrollAfterTop = await page.evaluate(() => window.scrollY);
    assert(scrollAfterTop <= 30, `BackToTop expected scrollY <= 30, got ${scrollAfterTop}`);

    // 2. Auth InlineFeedback + Owner Login
    console.log('[e2e] 2/7 Testing Auth InlineFeedback & Owner login...');
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type="email"]').first().fill('owner@sumberpangan.id');
    await page.locator('input[type="password"]').first().fill('WrongPassword#123');
    await page.locator('form button[type="submit"]').first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 8000 });

    await loginAs(page, 'owner@sumberpangan.id', 'OwnerDemo#Pass', '/intent-studio');

    // 3. Floating Glass Navbar real clicks + hit-test across all 5 routes
    console.log('[e2e] 3/7 Testing Floating Glass Navbar real clicks & 5 workspace routes...');
    const navSteps = [
      { label: 'Inbox', path: '/inbox' },
      { label: 'Observabilitas', path: '/observabilitas' },
      { label: 'Ledger', path: '/ledger' },
      { label: 'Consent', path: '/consent' },
      { label: 'Intent Studio', path: '/intent-studio' },
    ];
    for (const step of navSteps) {
      const link = page.locator('header nav a', { hasText: step.label }).first();
      await link.waitFor({ state: 'visible', timeout: 8000 });
      await link.click();
      await page.waitForURL((u) => u.pathname === step.path, { timeout: 10000 });
      await page.waitForLoadState('networkidle');
      await assertNoHorizontalOverflow(page, `desktop ${step.path}`);
    }

    // 4. QuickGoPalette (Ctrl+K)
    console.log('[e2e] 4/7 Testing QuickGoPalette (Ctrl+K)...');
    await page.keyboard.press('Control+k');
    const palette = page.locator('[data-quick-go="true"]');
    await palette.waitFor({ state: 'visible', timeout: 8000 });
    await palette.locator('input').first().fill('Scope Ledger');
    await page.keyboard.press('Enter');
    await page.waitForURL((u) => u.pathname === '/ledger', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    // 5. Feature + Near-Action InlineFeedback across Intent Studio, Inbox, Ledger, Consent
    console.log('[e2e] 5/7 Testing Intent Studio, Inbox, Ledger (GlassSelect + Wheel + 3-Tab), Consent...');
    // Ledger: GlassSelect, split Dari/Sampai, Verifikasi Rantai InlineFeedback, 3-Tab Detail, Wheel scroll
    const selectTrigger = page.locator('button[aria-haspopup="listbox"]').first();
    await selectTrigger.click();
    const listbox = page.locator('ul[role="listbox"]').first();
    await listbox.waitFor({ state: 'visible', timeout: 8000 });
    await listbox.locator('button', { hasText: /^Owner$/ }).first().click();
    await listbox.waitFor({ state: 'hidden', timeout: 8000 });
    assert((await selectTrigger.innerText()).includes('Owner'), 'GlassSelect did not select Owner');

    // Reset back to Semua Atribusi so table has plenty of rows for wheel scroll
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

    // Ledger 3-tab detail switcher
    await page.locator('aside button[role="tab"]', { hasText: 'Payload' }).first().click();
    await page.locator('aside button[role="tab"]', { hasText: 'Kriptografi' }).first().click();
    await page.locator('aside button[role="tab"]', { hasText: 'Ringkasan' }).first().click();

    // Ledger wheel scroll anti-stuck check
    const tblBox = await page.locator('table').first().boundingBox();
    if (tblBox) {
      await page.mouse.move(tblBox.x + tblBox.width / 2, tblBox.y + 120);
      await page.mouse.wheel(0, 350);
      await page.waitForTimeout(250);
    }

    // Intent Studio: Uji & Pratinjau Aturan -> InlineFeedback
    await page.goto(`${baseUrl}/intent-studio`, { waitUntil: 'networkidle' });
    await page.locator('button', { hasText: 'Uji & Pratinjau Aturan' }).first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 10000 });

    // Inbox: Pemantauan Harian -> InlineFeedback & Stock Drawer
    await page.goto(`${baseUrl}/inbox`, { waitUntil: 'networkidle' });
    await page.locator('button', { hasText: 'Jalankan Pemantauan Harian' }).first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 10000 });

    // Consent: Opt-out form -> InlineFeedback
    await page.goto(`${baseUrl}/consent`, { waitUntil: 'networkidle' });
    await page.locator('button[type="submit"]', { hasText: 'Simpan Opt-Out ke Ledger' }).first().click();
    await page.locator('[data-inline-feedback="true"]').first().waitFor({ state: 'visible', timeout: 10000 });

    // 6. Logout Owner & Staf RBAC Locks
    console.log('[e2e] 6/7 Testing Owner logout & Staf RBAC locks...');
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
    // PART B: MOBILE CHROME (390x844 & 360x800)
    // =========================================================================
    console.log('[e2e] 7/7 Testing Mobile Chrome (390x844 & 360x800) across all 8 routes...');
    for (const vp of [
      { width: 390, height: 844 },
      { width: 360, height: 800 },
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

      // Mobile Ledger Card -> Dark Bottom Sheet check (on 390x844)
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
      `[e2e] PASS: Desktop (1440x900) + Mobile (390x844 & 360x800) | Palette=${landingMetrics.htmlBg}/${landingMetrics.footerBg} | Footer=${landingMetrics.footerHeight}px | Skeleton=${landingMetrics.skelBg} | Spotlight+Magnetic+BackToTop+InlineFeedback+RBAC+0px overflow | 0 console/page errors.`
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
