import { PublicKey } from '@solana/web3.js';

const REFERRER_STORAGE_KEY = 'solgizz-referrer-v1';

export function captureReferralFromUrl(search: string): void {
  if (typeof window === 'undefined') return;
  const value = new URLSearchParams(search).get('ref');
  if (!value) return;
  try {
    const referrer = new PublicKey(value);
    if (referrer.toBase58() === value) window.localStorage.setItem(REFERRER_STORAGE_KEY, value);
  } catch {
    window.localStorage.removeItem(REFERRER_STORAGE_KEY);
  }
}

export function getStoredReferrer(payer?: PublicKey): PublicKey | undefined {
  if (typeof window === 'undefined') return undefined;
  const value = window.localStorage.getItem(REFERRER_STORAGE_KEY);
  if (!value) return undefined;
  try {
    const referrer = new PublicKey(value);
    if (payer?.equals(referrer) || referrer.equals(new PublicKey('11111111111111111111111111111111'))) return undefined;
    return referrer;
  } catch {
    window.localStorage.removeItem(REFERRER_STORAGE_KEY);
    return undefined;
  }
}
