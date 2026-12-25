#!/usr/bin/env node
// Local preflight before running `npm run deploy`. No network calls.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let configPath = path.join(root, 'wrangler.jsonc');
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--config' && args[i + 1]) configPath = path.resolve(root, args[++i]);
  else if (args[i].startsWith('--config=')) configPath = path.resolve(root, args[i].slice('--config='.length));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ZERO_UUID_RE = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;
const KV_ID_RE = /^[0-9a-f]{32}$/i;
const ZERO_KV_RE = /^0{32}$/;

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail });
}

let config = null;
try {
  config = JSON.parse(readFileSync(configPath, 'utf8'));
  check('wrangler.jsonc bisa dibaca', true, configPath);
} catch (err) {
  check('wrangler.jsonc bisa dibaca', false, err instanceof Error ? err.message : String(err));
}

const d1Id = config?.d1_databases?.[0]?.database_id ?? '';
const kvId = config?.kv_namespaces?.[0]?.id ?? '';
check(
  'D1 database_id asli',
  UUID_RE.test(d1Id) && !ZERO_UUID_RE.test(d1Id),
  ZERO_UUID_RE.test(d1Id) ? 'masih placeholder 0000...; jalankan npm run cf:configure' : d1Id || 'tidak ada'
);
check(
  'KV namespace id asli',
  KV_ID_RE.test(kvId) && !ZERO_KV_RE.test(kvId),
  ZERO_KV_RE.test(kvId) ? 'masih placeholder 0000...; jalankan npm run cf:configure' : kvId || 'tidak ada'
);
check('APP_ENV production', config?.vars?.APP_ENV === 'production', String(config?.vars?.APP_ENV ?? '-'));
check(
  'ALLOW_DEMO_LOGIN false',
  config?.vars?.ALLOW_DEMO_LOGIN === 'false',
  String(config?.vars?.ALLOW_DEMO_LOGIN ?? '-')
);
check(
  'LLM_API_KEY tidak ditulis di vars',
  !('LLM_API_KEY' in (config?.vars ?? {})),
  'secret LLM ditunda; gunakan Worker Secret bila nanti diaktifkan'
);

const schemaPath = path.join(root, 'db', 'schema.sql');
check('db/schema.sql tersedia', existsSync(schemaPath), schemaPath);
const productionSeedPath = path.join(root, 'db', 'seed.production.sql');
if (existsSync(productionSeedPath)) {
  const mode = statSync(productionSeedPath).mode & 0o777;
  check('db/seed.production.sql tersedia', true, productionSeedPath);
  check(
    'db/seed.production.sql bukan world-readable',
    (mode & 0o077) === 0,
    `mode ${mode.toString(8)}; sebaiknya 600`
  );
} else {
  check(
    'db/seed.production.sql tersedia',
    false,
    'jalankan npm run cf:seed:prod dengan PROD_* dan LEDGER_HMAC_SECRET terlebih dahulu'
  );
}

let failed = 0;
console.log('[cf:preflight] Pemeriksaan lokal persiapan Cloudflare (tanpa koneksi jaringan):');
for (const item of checks) {
  console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name} — ${item.detail}`);
  if (!item.ok) failed += 1;
}
console.log('');
console.log('[cf:preflight] Yang harus disediakan user/Cloudflare setelah preflight ini:');
console.log('  - login Cloudflare (wrangler login) atau CLOUDFLARE_API_TOKEN');
console.log('  - resource D1 dan KV yang sudah dibuat di akun Cloudflare (ID di atas)');
console.log('  - Worker Secret LEDGER_HMAC_SECRET (>=32 byte acak; jangan pakai key demo)');
console.log('  - persetujuan untuk menjalankan migrasi D1 --remote dan npm run deploy');
console.log('  - LLM_API_KEY tidak diperlukan pada tahap ini');
if (failed > 0) {
  console.error(`[cf:preflight] ${failed} pemeriksaan gagal. Jangan deploy sebelum semua PASS.`);
  process.exit(1);
}
console.log('[cf:preflight] Semua pemeriksaan lokal PASS. Lanjutkan setup remote sesuai docs/DEPLOY_CLOUDFLARE.md.');
