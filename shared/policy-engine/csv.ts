import type { LedgerEntry } from './types';

// SEC-03 fix: cegah CSV Formula Injection pada Excel / LibreOffice / Google Sheets
const FORMULA_PREFIXES = new Set(['=', '+', '-', '@', '\t', '\r']);

export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\0/g, '');
  const firstChar = raw.charAt(0);
  const neutralized = firstChar && FORMULA_PREFIXES.has(firstChar) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export const LEDGER_CSV_HEADERS = [
  'rowNo',
  'timeWib',
  'attribution',
  'eventType',
  'action',
  'verdict',
  'prevHash',
  'entryHash',
  'hmacSignature',
] as const;

export function serializeLedgerCsv(entries: LedgerEntry[]): string {
  const headerLine = LEDGER_CSV_HEADERS.join(',');
  const dataLines = entries.map((entry) =>
    [
      sanitizeCsvCell(entry.rowNo),
      sanitizeCsvCell(entry.timeWib),
      sanitizeCsvCell(entry.attribution),
      sanitizeCsvCell(entry.eventType),
      sanitizeCsvCell(entry.action),
      sanitizeCsvCell(entry.verdict),
      sanitizeCsvCell(entry.prevHash),
      sanitizeCsvCell(entry.entryHash),
      sanitizeCsvCell(entry.hmacSignature),
    ].join(',')
  );
  return [headerLine, ...dataLines].join('\n');
}
