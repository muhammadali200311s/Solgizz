/**
 * Network Configuration
 *
 * NETWORK env var controls devnet/mainnet (default: devnet)
 * Mainnet must never be the default
 */

export type Network = 'devnet' | 'mainnet';

/**
 * Get current network from env (defaults to devnet)
 */
export function getNetwork(): Network {
  const envNetwork = process.env.NEXT_PUBLIC_NETWORK?.toLowerCase();
  if (envNetwork === 'mainnet') return 'mainnet';
  return 'devnet'; // Default to devnet for safety
}

/**
 * Get Solana cluster API URL for the current network
 * In production, this goes through our RPC proxy
 * In development, can use direct RPC or custom user RPC
 */
export function getClusterUrl(): string {
  const network = getNetwork();

  // Custom RPC URL from user settings (stored in localStorage)
  if (typeof window !== 'undefined') {
    const customRpc = localStorage.getItem('customRpcUrl');
    if (customRpc) {
      try {
        const parsed = new URL(customRpc);
        const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
        if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocal)) {
          return customRpc;
        }
        localStorage.removeItem('customRpcUrl');
      } catch {
        localStorage.removeItem('customRpcUrl');
      }
    }
  }

  // Use our RPC proxy in production
  if (process.env.NEXT_PUBLIC_RPC_PROXY_URL) {
    return process.env.NEXT_PUBLIC_RPC_PROXY_URL;
  }

  // Fallback to public RPC endpoints
  switch (network) {
    case 'mainnet':
      return 'https://api.mainnet-beta.solana.com';
    case 'devnet':
    default:
      return 'https://api.devnet.solana.com';
  }
}

/**
 * Get network display name
 */
export function getNetworkDisplayName(): string {
  const network = getNetwork();
  return network === 'mainnet' ? 'Mainnet Beta' : 'Devnet';
}

/**
 * Get network badge variant for UI
 */
export function getNetworkBadgeVariant(): 'default' | 'destructive' {
  return getNetwork() === 'mainnet' ? 'destructive' : 'default';
}

/**
 * Check if we're on mainnet
 */
export function isMainnet(): boolean {
  return getNetwork() === 'mainnet';
}

/**
 * Get explorer base URL for transaction/account links
 */
export function getExplorerBaseUrl(): string {
  return 'https://solscan.io';
}

/**
 * Get explorer URL for a transaction signature
 */
export function getExplorerTxUrl(signature: string): string {
  const base = getExplorerBaseUrl();
  const cluster = getNetwork() === 'mainnet' ? '' : '?cluster=devnet';
  return `${base}/tx/${signature}${cluster}`;
}

/**
 * Get explorer URL for an account address
 */
export function getExplorerAccountUrl(address: string): string {
  const base = getExplorerBaseUrl();
  const cluster = getNetwork() === 'mainnet' ? '' : '?cluster=devnet';
  return `${base}/account/${address}${cluster}`;
}