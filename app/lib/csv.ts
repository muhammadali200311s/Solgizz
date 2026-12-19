import { PublicKey } from '@solana/web3.js';
import Papa from 'papaparse';

export interface CsvValidationRow {
  rowNumber: number;
  wallet: string;
  amount: string;
  error: string | null;
}

export interface CsvValidationResult {
  rows: CsvValidationRow[];
  validRows: Array<{ wallet: string; amount: string }>;
  invalidCount: number;
}

const SNAPSHOT_HANDOFF_KEY = 'solgizz-snapshot-handoff';

export function validateRecipientCsv(
  csvText: string,
  options: { requireAmount: boolean; maxRows?: number; selfPublicKey?: PublicKey | null }
): CsvValidationResult {
  const { requireAmount, maxRows = 5000, selfPublicKey } = options;
  const trimmed = csvText.trim();
  if (!trimmed) {
    return { rows: [], validRows: [], invalidCount: 0 };
  }

  const parsed = Papa.parse<string[]>(trimmed, { skipEmptyLines: true });
  if (parsed.errors.length > 0) {
    return {
      rows: [{ rowNumber: (parsed.errors[0].row ?? 0) + 1, wallet: '', amount: '', error: `CSV parse error: ${parsed.errors[0].message}` }],
      validRows: [],
      invalidCount: 1,
    };
  }
  const rawRows = parsed.data.filter((row, idx) => {
    const first = (row[0] ?? '').trim().toLowerCase();
    if (idx === 0 && (first === 'wallet' || first === 'address')) return false;
    return row.some((cell) => cell.trim() !== '');
  });

  const seen = new Set<string>();
  const rows: CsvValidationRow[] = [];
  const validRows: Array<{ wallet: string; amount: string }> = [];

  for (let i = 0; i < rawRows.length; i++) {
    const walletText = (rawRows[i][0] ?? '').trim();
    const amountText = (rawRows[i][1] ?? '').trim();
    const errors: string[] = [];

    if (i >= maxRows) {
      errors.push(`Exceeds ${maxRows} row limit`);
    }

    let owner: PublicKey | null = null;
    try {
      owner = new PublicKey(walletText);
      if (!PublicKey.isOnCurve(owner.toBytes())) {
        errors.push('Not an on-curve wallet address');
      } else if (selfPublicKey && owner.equals(selfPublicKey)) {
        errors.push('Cannot send to your own connected wallet');
      }
    } catch {
      errors.push('Invalid wallet address');
    }

    if (owner) {
      const normalized = owner.toBase58();
      if (seen.has(normalized)) {
        errors.push('Duplicate wallet');
      } else {
        seen.add(normalized);
      }
    }

    if (requireAmount) {
      if (!/^\d+(\.\d+)?$/.test(amountText)) {
        errors.push('Invalid amount');
      } else if (!/[1-9]/.test(amountText)) {
        errors.push('Amount must be > 0');
      }
    }

    const error = errors.length ? errors.join('; ') : null;
    rows.push({ rowNumber: i + 1, wallet: walletText, amount: amountText, error });
    if (!error) {
      validRows.push({ wallet: owner ? owner.toBase58() : walletText, amount: amountText });
    }
  }

  return {
    rows,
    validRows,
    invalidCount: rows.length - validRows.length,
  };
}

export function formatCleanCsv(rows: Array<{ wallet: string; amount: string }>, includeAmount: boolean): string {
  if (!rows.length) return '';
  const header = includeAmount ? 'wallet,amount' : 'wallet';
  const lines = rows.map((row) => (includeAmount ? `${row.wallet},${row.amount}` : row.wallet));
  return [header, ...lines].join('\n');
}

export function getSampleCsv(includeAmount: boolean): string {
  return includeAmount
    ? 'wallet,amount\n7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU,100\n9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM,250.5'
    : 'wallet\n7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU\n9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
}

export function saveSnapshotHandoff(mint: string, csv: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SNAPSHOT_HANDOFF_KEY, JSON.stringify({ mint, csv }));
}

export function consumeSnapshotHandoff(): { mint: string; csv: string } | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(SNAPSHOT_HANDOFF_KEY);
  if (!raw) return null;
  window.localStorage.removeItem(SNAPSHOT_HANDOFF_KEY);
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.mint === 'string' && typeof parsed?.csv === 'string') {
      return { mint: parsed.mint, csv: parsed.csv };
    }
  } catch { /* ignore malformed snapshot handoff */ }
  return null;
}
