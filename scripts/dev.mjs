#!/usr/bin/env node
// Single-entry dev runner: starts the Cloudflare Worker (wrangler dev on :8787)
// and the Vite UI dev server (:5173, proxy /api -> :8787) together.
// Ctrl+C stops both. Fails fast with a helpful note when deps/dist/db are missing.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontend = path.join(root, 'Frontend');
const wranglerBin = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const viteBin = path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js');
const distIndex = path.join(frontend, 'dist', 'index.html');
const d1Dir = path.join(root, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');

function fail(message) {
  console.error(`[dev] ${message}`);
  process.exit(1);
}

if (!existsSync(wranglerBin)) fail('Dependensi root belum terpasang. Jalankan: npm install --include=dev');
if (!existsSync(viteBin)) fail('Dependensi Frontend belum terpasang. Jalankan: npm --prefix Frontend install --include=dev');

// Build UI once if dist is missing so the Worker has assets to serve.
if (!existsSync(distIndex)) {
  console.log('[dev] Frontend/dist belum ada — build UI dulu…');
  const build = spawnSync(process.execPath, [viteBin, 'build'], { cwd: frontend, stdio: 'inherit' });
  if (build.status !== 0) fail('Build UI gagal. Perbaiki error di atas lalu ulangi.');
}

// Auto-init local D1 only when no database exists yet.
const d1Files = existsSync(d1Dir) ? readdirSync(d1Dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite') : [];
if (d1Files.length === 0) {
  console.log('[dev] D1 lokal belum ada — menjalankan schema.sql + seed.sql…');
  for (const file of ['./db/schema.sql', './db/seed.sql']) {
    const r = spawnSync(process.execPath, [wranglerBin, 'd1', 'execute', 'lumina-gate-db', '--local', `--file=${file}`], {
      cwd: root,
      stdio: 'ignore',
    });
    if (r.status !== 0) fail(`Inisialisasi D1 lokal gagal pada ${file}.`);
  }
}

console.log('[dev] API Worker : http://127.0.0.1:8787');
console.log('[dev] UI (Vite)  : http://127.0.0.1:5173  (proxy /api → 8787, dengan HMR)');
console.log('[dev] Login demo : owner@sumberpangan.id / OwnerDemo#Pass ; staf@sumberpangan.id / StafDemo#Pass');
console.log('[dev] Ctrl+C untuk menghentikan keduanya.\n');

const api = spawn(process.execPath, [wranglerBin, 'dev', '--port', '8787'], {
  cwd: root,
  stdio: 'inherit',
});

const ui = spawn(process.execPath, [viteBin, '--port', '5173', '--host', '127.0.0.1'], {
  cwd: frontend,
  stdio: 'inherit',
});

const children = [api, ui];
let stopping = false;

function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null && !child.killed) {
      try {
        child.kill('SIGTERM');
      } catch {}
    }
  }
  setTimeout(() => process.exit(code), 400).unref();
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

api.on('exit', (code) => {
  if (!stopping) {
    console.error(`[dev] Worker berhenti (exit ${code ?? 'signal'}); menghentikan UI.`);
    stopAll(code ?? 1);
  }
});
ui.on('exit', (code) => {
  if (!stopping) {
    console.error(`[dev] UI berhenti (exit ${code ?? 'signal'}); menghentikan Worker.`);
    stopAll(code ?? 1);
  }
});
