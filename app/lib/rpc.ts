/**
 * RPC Connection Helper
 *
 * Uses our RPC proxy (which hides Helius API key, rate-limits, has backup)
 * Supports custom RPC URL setting from user
 */

import { Connection, clusterApiUrl } from '@solana/web3.js';
import { getNetwork, getClusterUrl } from '@/config/network';

let cachedConnection: Connection | null = null;
let cachedRpcUrl: string | null = null;

/**
 * Get the RPC URL to use
 * Priority: custom user RPC > env proxy URL > public cluster API
 */
export function getRpcUrl(): string {
  // Check for custom RPC URL in localStorage (user setting)
  if (typeof window !== 'undefined') {
    const customRpc = localStorage.getItem('customRpcUrl');
    if (customRpc) return customRpc;
  }

  // Use proxy URL from env
  if (process.env.NEXT_PUBLIC_RPC_PROXY_URL) {
    return process.env.NEXT_PUBLIC_RPC_PROXY_URL;
  }

  // Fallback to public cluster
  return getClusterUrl();
}

/**
 * Get a Connection instance (cached)
 * Recreates if RPC URL changes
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
 * Force refresh connection (e.g., after user changes custom RPC)
 */
export function refreshConnection(): Connection {
  cachedConnection = null;
  cachedRpcUrl = null;
  return getConnection();
}

/**
 * Set custom RPC URL (user setting)
 * Stored in localStorage, takes effect immediately
 */
export function setCustomRpcUrl(url: string): void {
  if (typeof window !== 'undefined') {
    if (url.trim()) {
      localStorage.setItem('customRpcUrl', url.trim());
    } else {
      localStorage.removeItem('customRpcUrl');
    }
  }
  refreshConnection();
}

/**
 * Get current custom RPC URL (or null if not set)
 */
export function getCustomRpcUrl(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('customRpcUrl');
  }
  return null;
}

/**
 * Clear custom RPC URL (revert to proxy/public)
 */
export function clearCustomRpcUrl(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('customRpcUrl');
  }
  refreshConnection();
}

/**
 * Check if using custom RPC
 */
export function isUsingCustomRpc(): boolean {
  return !!getCustomRpcUrl();
}

/**
 * Test RPC connection health
 */
export async function testRpcConnection(url?: string): Promise<{ healthy: boolean; latency: number; error?: string }> {
  const testUrl = url || getRpcUrl();
  const start = Date.now();

  try {
    const connection = new Connection(testUrl, 'confirmed');
    await connection.getSlot();
    const latency = Date.now() - start;
    return { healthy: true, latency };
  } catch (error) {
    return {
      healthy: false,
      latency: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}