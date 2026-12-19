/**
 * RPC Connection Helper
 *
 * Uses the configured RPC proxy (which hides any Helius API key, rate-limits, and supports failover)
 * and honors an optional custom RPC URL saved in the user's browser.
 */

import { Connection } from '@solana/web3.js';
import { getClusterUrl } from '@/config/network';

let cachedConnection: Connection | null = null;
let cachedRpcUrl: string | null = null;

/**
 * Get the RPC URL to use.
 * Priority: custom user RPC > env proxy URL > public cluster API.
 */
export function getRpcUrl(): string {
  return getClusterUrl();
}

/**
 * Get a cached Connection instance; recreates automatically if the RPC URL changes.
 */
export function getConnection(): Connection {
  const rpcUrl = getRpcUrl();

  if (cachedConnection && cachedRpcUrl === rpcUrl) {
    return cachedConnection;
  }

  cachedRpcUrl = rpcUrl;
  cachedConnection = new Connection(rpcUrl, {
    commitment: 'confirmed',
    disableRetryOnRateLimit: false,
  });

  return cachedConnection;
}

/**
 * Force refresh the cached connection (e.g., after the user updates custom RPC settings).
 */
export function refreshConnection(): Connection {
  cachedConnection = null;
  cachedRpcUrl = null;
  return getConnection();
}

/**
 * Save or clear the custom RPC URL in browser localStorage.
 */
export function setCustomRpcUrl(url: string): void {
  if (typeof window !== 'undefined') {
    const trimmed = url.trim();
    if (trimmed) {
      localStorage.setItem('customRpcUrl', trimmed);
    } else {
      localStorage.removeItem('customRpcUrl');
    }
  }
  refreshConnection();
}

/**
 * Get the current custom RPC URL (or null if unset).
 */
export function getCustomRpcUrl(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('customRpcUrl');
  }
  return null;
}

/**
 * Clear the custom RPC URL and revert to the default endpoint.
 */
export function clearCustomRpcUrl(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('customRpcUrl');
  }
  refreshConnection();
}

/**
 * Check whether a custom RPC URL is active.
 */
export function isUsingCustomRpc(): boolean {
  return Boolean(getCustomRpcUrl());
}

/**
 * Test RPC connection health and measure round-trip latency.
 */
export async function testRpcConnection(
  url?: string
): Promise<{ healthy: boolean; latency: number; error?: string }> {
  const testUrl = url || getRpcUrl();
  const start = Date.now();

  try {
    const parsed = new URL(testUrl);
    if (
      !['https:', 'http:'].includes(parsed.protocol) ||
      (parsed.protocol === 'http:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1')
    ) {
      throw new Error('Use HTTPS for remote RPC endpoints (HTTP is allowed only for localhost).');
    }

    const connection = new Connection(testUrl, 'confirmed');
    await connection.getSlot();
    return { healthy: true, latency: Date.now() - start };
  } catch (error) {
    return {
      healthy: false,
      latency: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
