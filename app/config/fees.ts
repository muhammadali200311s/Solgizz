/**
 * Solgizz Fee Configuration
 *
 * Fees in lamports, except values explicitly labeled basis points.
 * Treasury address comes from TREASURY_ADDRESS env var (never hardcoded)
 * Referral split: 20% to referrer, 80% to treasury (opt-in via referral param)
 */

export const FEES = {
  // Phase 1 Paid Tools
  SPL_TOKEN_CREATOR: 0.05 * 1_000_000_000,        // 0.05 SOL
  VANITY_TOKEN_ADDRESS: 0.02 * 1_000_000_000,      // +0.02 SOL
  TOKEN_MULTISENDER_PER_WALLET: 0.0003 * 1_000_000_000, // 0.0003 SOL per wallet
  SOL_MULTISENDER_PER_WALLET: 0.0003 * 1_000_000_000, // 0.0003 SOL per wallet
  TAX_TOKEN_CREATOR: 0.08 * 1_000_000_000,      // 0.08 SOL
  TOKEN2022_CREATOR: 0.08 * 1_000_000_000,      // 0.08 SOL
  JUPITER_SWAP_FEE_BPS: 10,                    // 0.10% charged in SOL when SOL is one side of the swap
  RAYDIUM_LP_CREATE: 0.05 * 1_000_000_000,     // 0.05 SOL
  METEORA_LP_CREATE: 0.05 * 1_000_000_000,    // 0.05 SOL
  ORCA_LP_CREATE: 0.05 * 1_000_000_000,       // 0.05 SOL
  TOKEN_LOCK_CREATE: 0.1 * 1_000_000_000,     // 0.1 SOL
  LAUNCHPAD_CREATE: 0.03 * 1_000_000_000,    // 0.03 SOL
  NFT_CREATE: 0.02 * 1_000_000_000,          // 0.02 SOL
  NFT_MULTISENDER_PER_ITEM: 0.0005 * 1_000_000_000, // 0.0005 SOL per NFT

  // Free tools (0 fee)
  REVOKE_MINT_AUTHORITY: 0,
  REVOKE_FREEZE_AUTHORITY: 0,
  MAKE_IMMUTABLE: 0,
  UPDATE_METADATA: 0,
  BURN_TOKENS: 0,
  CLOSE_EMPTY_ACCOUNTS: 0,
  WRAP_UNWRAP_SOL: 0,
  TOKEN_SECURITY_CHECKER: 0,
  DEVNET_MODE: 0,
} as const;

export type FeeKey = keyof typeof FEES;

/**
 * Get a configured fee value in lamports, or basis points when the key says BPS.
 */
export function getFee(key: FeeKey): number {
  return FEES[key];
}

/**
 * Calculate referral split (20% to referrer, 80% to treasury)
 * Returns { treasuryAmount, referrerAmount } in lamports
 */
export function calculateReferralSplit(totalFee: number, referrerAddress?: string): { treasuryAmount: number; referrerAmount: number } {
  if (!referrerAddress || totalFee === 0) {
    return { treasuryAmount: totalFee, referrerAmount: 0 };
  }
  const referrerAmount = Math.floor(totalFee * 0.2);
  const treasuryAmount = totalFee - referrerAmount;
  return { treasuryAmount, referrerAmount };
}

/**
 * Format lamports to SOL string for display
 */
export function formatSol(lamports: number): string {
  return (lamports / 1_000_000_000).toFixed(4);
}

/**
 * Well-known token symbols/names to warn about impersonation
 */
export const WELL_KNOWN_TOKENS = [
  'USDC', 'USDT', 'SOL', 'BONK', 'JUP', 'WIF', 'RENDER', 'RAY', 'ORCA',
  'MNGO', 'SRM', 'STEP', 'COPE', 'MEDIA', 'ATLAS', 'POLIS', 'SAMO',
] as const;

/**
 * Check if token name/symbol matches a well-known token (case-insensitive)
 */
export function isWellKnownToken(name: string, symbol: string): boolean {
  const lowerName = name.toLowerCase();
  const lowerSymbol = symbol.toLowerCase();
  return WELL_KNOWN_TOKENS.some(
    t => t.toLowerCase() === lowerName || t.toLowerCase() === lowerSymbol
  );
}
