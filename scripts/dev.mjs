#!/usr/bin/env node
// Single-entry dev runner: satu Vite dev server (5173) yang menjalankan React UI
// + Worker Hono + binding D1 lokal lewat @cloudflare/vite-plugin.
// Ctrl+C menghentikan server. Fails fast with a helpful note when deps/db are missing.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontend = path.join(root, 'Frontend');
const wranglerBin = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const viteBin = path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js');

function fail(message) {
  console.error(`[dev] ${message}`);
  process.exit(1);
}

if (!existsSync(wranglerBin)) fail('Dependensi root belum terpasang. Jalankan: npm install --include=dev');
if (!existsSync(viteBin)) fail('Dependensi Frontend belum terpasang. Jalankan: npm --prefix Frontend install --include=dev');

// Auto-init local D1 (binding DB) whenever table users does not exist yet.
const probe = spawnSync(
  process.execPath,
  [wranglerBin, 'd1', 'execute', 'DB', '--local', '--command', 'SELECT 1 FROM users LIMIT 1;'],
  { cwd: root, stdio: 'ignore' }
);
if (probe.status !== 0) {
  console.log('[dev] D1 lokal belum siap, menjalankan schema.sql + seed.sql pada binding DB...');
  for (const file of ['./db/schema.sql', './db/seed.sql']) {
    const r = spawnSync(process.execPath, [wranglerBin, 'd1', 'execute', 'DB', '--local', `--file=${file}`], {
      cwd: root,
      stdio: 'ignore',
    });
    if (r.status !== 0) fail(`Inisialisasi D1 lokal gagal pada ${file}.`);
  }
}

if (!existsSync(path.join(root, '.dev.vars'))) {
  console.warn('[dev] Peringatan: .dev.vars belum ditemukan. Salin dari .env.example agar LEDGER_HMAC_SECRET lokal aktif.');
}

console.log('[dev] Lumina Gate : http://127.0.0.1:5173  (UI + API + D1 dalam satu server Vite)');
console.log('[dev] Login demo  : owner@sumberpangan.id / OwnerDemo#Pass ; staf@sumberpangan.id / StafDemo#Pass');
console.log('[dev] Ctrl+C untuk menghentikan.\n');

const vite = spawn(process.execPath, [viteBin, '--port', '5173', '--host', '127.0.0.1'], {
  cwd: frontend,
  stdio: 'inherit',
});

let stopping = false;

function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  if (vite.exitCode === null && !vite.killed) {
    try {
      vite.kill('SIGTERM');
    } catch {}
  }
  setTimeout(() => process.exit(code), 400).unref();
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

vite.on('exit', (code) => {
  if (!stopping) {
    console.error(`[dev] Vite berhenti (exit ${code ?? 'signal'}).`);
    stopAll(code ?? 1);
  }
});
