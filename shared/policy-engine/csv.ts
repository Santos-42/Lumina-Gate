import type { LedgerEntry } from './types';

// SEC-03 fix: cegah CSV Formula Injection pada Excel / LibreOffice / Google Sheets
const FORMULA_PREFIXES = new Set(['=', '+', '-', '@', '\t', '\r', '\n']);

export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\0/g, '');
  const firstChar = raw.charAt(0);
  const firstNonSpace = raw.trimStart().charAt(0);
  const needsPrefix =
    (firstChar !== '' && FORMULA_PREFIXES.has(firstChar)) ||
    (firstNonSpace !== '' && FORMULA_PREFIXES.has(firstNonSpace));
  const neutralized = needsPrefix ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export const LEDGER_CSV_HEADERS = [
  'row_no',
  'timestamp',
  'event_type',
  'actor',
  'detail_title',
  'rule_version_id',
  'tier',
  'decision',
  'reason',
  'amount_idr',
  'model_id',
  'prompt_version',
  'prev_hash',
  'entry_hash',
  'hmac_signature',
] as const;

export function serializeLedgerCsv(entries: LedgerEntry[]): string {
  const headerLine = LEDGER_CSV_HEADERS.join(',');
  const dataLines = entries.map((entry) =>
    [
      sanitizeCsvCell(entry.rowNo),
      sanitizeCsvCell(entry.timeWib || entry.createdAtIso),
      sanitizeCsvCell(entry.eventType),
      sanitizeCsvCell(entry.attribution),
      sanitizeCsvCell(entry.detailTitle || entry.action),
      sanitizeCsvCell(entry.ruleVersionId ?? String(entry.meta?.rule_version ?? '')),
      sanitizeCsvCell(entry.tier ?? ''),
      sanitizeCsvCell(entry.decision ?? entry.verdict),
      sanitizeCsvCell(entry.reason ?? ''),
      sanitizeCsvCell(entry.amountIdr ?? ''),
      sanitizeCsvCell(entry.modelId ?? String(entry.meta?.model ?? '')),
      sanitizeCsvCell(entry.promptVersion ?? String(entry.meta?.prompt_version ?? '')),
      sanitizeCsvCell(entry.prevHash),
      sanitizeCsvCell(entry.entryHash),
      sanitizeCsvCell(entry.hmacSignature),
    ].join(',')
  );
  return [headerLine, ...dataLines].join('\n');
}
