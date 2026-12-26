#!/usr/bin/env node
// Automated E2E smoke test for Lumina Gate:
// Verifies Owner & Staf login, 5 workspace pages, Cmd/Ctrl+K QuickGoPalette,
// GlassSelect interaction, Staf RBAC UI locks, and 0 console/page errors.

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

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1366, height: 840 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err instanceof Error ? err.message : String(err));
    });

    // 1. Owner flow: login & navigate all 5 workspace pages
    console.log('[e2e] 1/5 Testing Owner login & 5 workspace pages...');
    await loginAs(page, 'owner@sumberpangan.id', 'OwnerDemo#Pass', '/intent-studio');

    const workspaceRoutes = [
      '/intent-studio',
      '/inbox',
      '/observabilitas',
      '/ledger',
      '/consent',
    ];
    for (const route of workspaceRoutes) {
      await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
      const currentPath = new URL(page.url()).pathname;
      assert(currentPath === route, `Expected route ${route}, got ${currentPath}`);
      const mainText = (await page.locator('main').innerText()).trim();
      assert(mainText.length > 40, `Main content on ${route} appears empty.`);
    }

    // 2. QuickGoPalette (Ctrl+K / Cmd+K)
    console.log('[e2e] 2/5 Testing QuickGoPalette (Ctrl+K)...');
    await page.goto(`${baseUrl}/intent-studio`, { waitUntil: 'networkidle' });
    await page.keyboard.press('Control+k');
    const palette = page.locator('[data-quick-go="true"]');
    await palette.waitFor({ state: 'visible', timeout: 8000 });
    const searchInput = palette.locator('input').first();
    await searchInput.fill('Scope Ledger');
    await page.keyboard.press('Enter');
    await page.waitForURL((u) => u.pathname === '/ledger', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    // 3. GlassSelect interaction on /ledger
    console.log('[e2e] 3/5 Testing GlassSelect on /ledger...');
    const selectTrigger = page.locator('button[aria-haspopup="listbox"]').first();
    await selectTrigger.waitFor({ state: 'visible', timeout: 10000 });
    await selectTrigger.click();
    const listbox = page.locator('ul[role="listbox"]').first();
    await listbox.waitFor({ state: 'visible', timeout: 8000 });
    const ownerOption = listbox.locator('button', { hasText: /^Owner$/ }).first();
    await ownerOption.click();
    await listbox.waitFor({ state: 'hidden', timeout: 8000 });
    const triggerLabel = (await selectTrigger.innerText()).trim();
    assert(triggerLabel.includes('Owner'), `Expected GlassSelect to show Owner, got "${triggerLabel}"`);

    // 4. Logout Owner (same-origin POST) & verify redirect on protected route
    console.log('[e2e] 4/5 Logging out Owner & testing Staf login...');
    const logoutStatus = await page.evaluate(async () => {
      const res = await fetch('/api/v1/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
      return res.status;
    });
    assert(logoutStatus === 200, `Expected logout HTTP 200, got ${logoutStatus}`);

    // 5. Staf login & RBAC UI lock checks
    console.log('[e2e] 5/5 Testing Staf RBAC UI locks across workspace pages...');
    await loginAs(page, 'staf@sumberpangan.id', 'StafDemo#Pass', '/inbox');

    // Inbox: Tier 3 Owner button disabled
    const lockedTier3Btn = page.locator('button[disabled]', { hasText: 'Khusus Owner' }).first();
    await lockedTier3Btn.waitFor({ state: 'visible', timeout: 10000 });

    // Intent Studio: Mode Baca (Staf) + disabled textarea
    await page.goto(`${baseUrl}/intent-studio`, { waitUntil: 'networkidle' });
    const intentBody = await page.locator('main').innerText();
    assert(
      intentBody.includes('Mode Baca (Staf)'),
      'Expected "Mode Baca (Staf)" notice on /intent-studio for Staf.'
    );
    const ruleTextarea = page.locator('textarea').first();
    assert(await ruleTextarea.isDisabled(), 'Expected rule textarea to be disabled for Staf.');

    // Ledger: Ekspor JSON & CSV disabled
    await page.goto(`${baseUrl}/ledger`, { waitUntil: 'networkidle' });
    const exportJsonBtn = page.locator('button', { hasText: 'Ekspor JSON' }).first();
    const exportCsvBtn = page.locator('button', { hasText: /^CSV$/ }).first();
    assert(await exportJsonBtn.isDisabled(), 'Expected Ekspor JSON button to be disabled for Staf.');
    assert(await exportCsvBtn.isDisabled(), 'Expected CSV button to be disabled for Staf.');

    // Consent: Reset Demo / Khusus Owner disabled and Redaksi UU PDP absent
    await page.goto(`${baseUrl}/consent`, { waitUntil: 'networkidle' });
    const lockedConsentBtn = page.locator('button[disabled]', { hasText: 'Khusus Owner' }).first();
    await lockedConsentBtn.waitFor({ state: 'visible', timeout: 10000 });
    const redactCount = await page.locator('button', { hasText: 'Redaksi UU PDP' }).count();
    assert(redactCount === 0, `Expected 0 "Redaksi UU PDP" buttons for Staf, got ${redactCount}.`);

    // Assert zero console errors & zero uncaught page errors
    assert(
      consoleErrors.length === 0,
      `Detected ${consoleErrors.length} console error(s): ${consoleErrors.join(' | ')}`
    );
    assert(
      pageErrors.length === 0,
      `Detected ${pageErrors.length} uncaught page error(s): ${pageErrors.join(' | ')}`
    );

    console.log('[e2e] PASS: Owner & Staf login, 5 pages, Ctrl+K QuickGoPalette, GlassSelect, Staf RBAC locks, 0 console errors, 0 page errors.');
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
