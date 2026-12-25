#!/usr/bin/env node
// Fill real Cloudflare D1/KV IDs into wrangler.jsonc after the user creates
// the resources in their Cloudflare account. Never touches Worker secrets.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let configPath = path.join(root, 'wrangler.jsonc');
let d1Id = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim() || '';
let kvId = process.env.CLOUDFLARE_KV_NAMESPACE_ID?.trim() || '';

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--d1-id' && args[i + 1]) d1Id = args[++i];
  else if (arg.startsWith('--d1-id=')) d1Id = arg.slice('--d1-id='.length);
  else if (arg === '--kv-id' && args[i + 1]) kvId = args[++i];
  else if (arg.startsWith('--kv-id=')) kvId = arg.slice('--kv-id='.length);
  else if (arg === '--config' && args[i + 1]) configPath = path.resolve(root, args[++i]);
  else if (arg.startsWith('--config=')) configPath = path.resolve(root, arg.slice('--config='.length));
  else if (arg === '--help' || arg === '-h') {
    console.log('Usage: npm run cf:configure -- --d1-id <database-uuid> --kv-id <32-hex-id> [--config path]');
    process.exit(0);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KV_ID_RE = /^[0-9a-f]{32}$/i;
const ZERO_UUID_RE = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;
const ZERO_KV_RE = /^0{32}$/;

if (!UUID_RE.test(d1Id) || ZERO_UUID_RE.test(d1Id)) {
  console.error('[cf:configure] --d1-id harus UUID D1 asli (bukan placeholder nol).');
  process.exit(1);
}
if (!KV_ID_RE.test(kvId) || ZERO_KV_RE.test(kvId)) {
  console.error('[cf:configure] --kv-id harus 32 karakter hex asli (bukan placeholder nol).');
  process.exit(1);
}

const config = JSON.parse(readFileSync(configPath, 'utf8'));
if (!Array.isArray(config.d1_databases) || !config.d1_databases[0]) {
  console.error('[cf:configure] d1_databases[0] tidak ditemukan di config.');
  process.exit(1);
}
if (!Array.isArray(config.kv_namespaces) || !config.kv_namespaces[0]) {
  console.error('[cf:configure] kv_namespaces[0] tidak ditemukan di config.');
  process.exit(1);
}
const d1Binding = config.d1_databases.find((item) => item?.binding === 'DB') ?? config.d1_databases[0];
d1Binding.database_id = d1Id;
// Keep only the DB binding used by the app; some dev tooling can add duplicate
// remote-flavored bindings that must not leak into production deployment.
config.d1_databases = [d1Binding];

const kvBinding = config.kv_namespaces.find((item) => item?.binding === 'KV') ?? config.kv_namespaces[0];
kvBinding.id = kvId;
config.kv_namespaces = [kvBinding];

config.vars = config.vars ?? {};
config.vars.APP_ENV = 'production';
config.vars.ALLOW_DEMO_LOGIN = 'false';
// Secrets belong in Worker Secrets, never in vars.
delete config.vars.LLM_API_KEY;

writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
console.log(`[cf:configure] Config diperbarui: ${configPath}`);
console.log('[cf:configure] APP_ENV=production, ALLOW_DEMO_LOGIN=false, ID D1/KV terpasang.');
console.log('[cf:configure] Berikutnya: buat production seed lalu set secret LEDGER_HMAC_SECRET lewat wrangler.');
