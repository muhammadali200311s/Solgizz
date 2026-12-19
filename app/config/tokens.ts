/**
 * Well-known token symbols/names used to warn creators against accidental impersonation.
 */
export const WELL_KNOWN_TOKENS = [
  'USDC', 'USDT', 'SOL', 'BONK', 'JUP', 'WIF', 'RENDER', 'RAY', 'ORCA',
  'MNGO', 'SRM', 'STEP', 'COPE', 'MEDIA', 'ATLAS', 'POLIS', 'SAMO',
] as const;

/**
 * Check if token name or symbol matches a well-known token (case-insensitive).
 */
export function isWellKnownToken(name: string, symbol: string): boolean {
  const lowerName = name.trim().toLowerCase();
  const lowerSymbol = symbol.trim().toLowerCase();
  return WELL_KNOWN_TOKENS.some(
    (token) => token.toLowerCase() === lowerName || token.toLowerCase() === lowerSymbol
  );
}
