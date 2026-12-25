import type { LedgerDiff, LedgerEntry, LedgerVerifyResult } from './types';
import { formatJakartaDateTime } from './router';

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] ?? 0;
    hex += b.toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(new ArrayBuffer(len));
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// SEC-02 & BUG-09 fix: murni Web Crypto API + TextEncoder
export async function sha256Hex(input: string): Promise<string> {
  const data = encoder.encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const keyData = encoder.encode(secret);
  const key = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export function canonicalizeLedgerPayload(entry: {
  rowNo: number;
  timeWib: string;
  attribution: string;
  eventType: string;
  action: string;
  detailTitle?: string | null;
  verdict: string;
  decision?: string | null;
  reason?: string | null;
  amountIdr?: number | null;
  prevHash: string;
  diff: LedgerDiff;
  meta: Record<string, string | number | boolean>;
}): string {
  const sortedMetaKeys = Object.keys(entry.meta).sort();
  const canonicalMeta: Record<string, string | number | boolean> = {};
  for (const k of sortedMetaKeys) {
    const val = entry.meta[k];
    if (val !== undefined) {
      canonicalMeta[k] = val;
    }
  }
  return [
    entry.rowNo,
    entry.timeWib,
    entry.attribution,
    entry.eventType,
    entry.action,
    entry.detailTitle ?? '',
    entry.verdict,
    entry.decision ?? '',
    entry.reason ?? '',
    entry.amountIdr !== undefined && entry.amountIdr !== null ? String(entry.amountIdr) : '',
    entry.prevHash,
    JSON.stringify({ removed: entry.diff.removed, added: entry.diff.added }),
    JSON.stringify(canonicalMeta),
  ].join('|');
}

export async function computeEntryHash(entry: {
  rowNo: number;
  timeWib: string;
  attribution: string;
  eventType: string;
  action: string;
  detailTitle?: string | null;
  verdict: string;
  decision?: string | null;
  reason?: string | null;
  amountIdr?: number | null;
  prevHash: string;
  diff: LedgerDiff;
  meta: Record<string, string | number | boolean>;
}): Promise<string> {
  return sha256Hex(canonicalizeLedgerPayload(entry));
}

export async function computeEntryHmac(entryHash: string, secret: string): Promise<string> {
  return hmacSha256Hex(entryHash, secret);
}

export async function verifyLedgerChain(
  entries: LedgerEntry[],
  hmacSecret?: string
): Promise<LedgerVerifyResult> {
  const ordered = [...entries].sort((a, b) => a.rowNo - b.rowNo);
  if (ordered.length === 0) {
    return {
      valid: false,
      code: 'EMPTY_CHAIN',
      count: 0,
      chainHead: GENESIS_HASH,
      hmacVerified: false,
      brokenAt: null,
      reason: 'EMPTY_CHAIN: Scope Ledger kosong dan tidak memiliki entri rantai untuk diverifikasi.',
      verifiedAtLabel: formatJakartaDateTime(),
    };
  }
  let hmacVerified = Boolean(hmacSecret);

  for (let i = 0; i < ordered.length; i++) {
    const entry = ordered[i];
    if (!entry) continue;
    const expectedPrev = i === 0 ? GENESIS_HASH : (ordered[i - 1]?.entryHash ?? GENESIS_HASH);
    if (!timingSafeEqualHex(entry.prevHash, expectedPrev)) {
      return {
        valid: false,
        code: 'BROKEN_PREV_HASH',
        count: ordered.length,
        chainHead: ordered[ordered.length - 1]?.entryHash ?? GENESIS_HASH,
        hmacVerified: false,
        brokenAt: entry.rowNo,
        reason: `Rantai prev_hash terputus pada baris #${entry.rowNo}.`,
        verifiedAtLabel: formatJakartaDateTime(),
      };
    }

    const recomputedHash = await computeEntryHash(entry);
    if (!timingSafeEqualHex(entry.entryHash, recomputedHash)) {
      return {
        valid: false,
        code: 'HASH_MISMATCH',
        count: ordered.length,
        chainHead: ordered[ordered.length - 1]?.entryHash ?? GENESIS_HASH,
        hmacVerified: false,
        brokenAt: entry.rowNo,
        reason: `Hash SHA-256 tidak cocok pada baris #${entry.rowNo}.`,
        verifiedAtLabel: formatJakartaDateTime(),
      };
    }

    if (hmacSecret) {
      const expectedHmac = await computeEntryHmac(entry.entryHash, hmacSecret);
      if (!timingSafeEqualHex(entry.hmacSignature, expectedHmac)) {
        hmacVerified = false;
        return {
          valid: false,
          code: 'HMAC_INVALID',
          count: ordered.length,
          chainHead: ordered[ordered.length - 1]?.entryHash ?? GENESIS_HASH,
          hmacVerified: false,
          brokenAt: entry.rowNo,
          reason: `Tanda tangan HMAC-SHA256 tidak valid pada baris #${entry.rowNo}.`,
          verifiedAtLabel: formatJakartaDateTime(),
        };
      }
    }
  }

  return {
    valid: true,
    code: null,
    count: ordered.length,
    chainHead: ordered[ordered.length - 1]?.entryHash ?? GENESIS_HASH,
    hmacVerified,
    brokenAt: null,
    reason: null,
    verifiedAtLabel: formatJakartaDateTime(),
  };
}

export function generateRandomTokenHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

const PBKDF2_ITERATIONS = 100000;

export async function hashPassword(
  password: string,
  saltHex?: string
): Promise<{ saltHex: string; hashHex: string }> {
  const usedSaltHex = saltHex ?? generateRandomTokenHex(16);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(usedSaltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    saltHex: usedSaltHex,
    hashHex: bytesToHex(new Uint8Array(bits)),
  };
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> {
  const { hashHex } = await hashPassword(password, saltHex);
  return timingSafeEqualHex(hashHex, expectedHashHex);
}
