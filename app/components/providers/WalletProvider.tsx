'use client';

import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';
import { getClusterUrl } from '@/config/network';
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import type { WalletError } from '@solana/wallet-adapter-base';

interface WalletProvidersProps {
  children: ReactNode;
}

export function WalletProviders({ children }: WalletProvidersProps) {
  const [endpoint, setEndpoint] = useState<string>(() =>
    process.env.NEXT_PUBLIC_RPC_PROXY_URL ||
    (process.env.NEXT_PUBLIC_NETWORK?.toLowerCase() === 'mainnet'
      ? 'https://api.mainnet-beta.solana.com'
      : 'https://api.devnet.solana.com')
  );

  useEffect(() => {
    setEndpoint(getClusterUrl());
  }, []);

  const wallets = useMemo(
    () => [
      // Phantom and Backpack register automatically via Wallet Standard.
      new SolflareWalletAdapter(),
    ],
    []
  );

  const onError = useCallback((error: WalletError) => {
    if (error.name === 'WalletConnectionError') {
      console.warn('Wallet connection dismissed or unavailable:', error.message);
      return;
    }
    console.error(error);
  }, []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect onError={onError}>
        <WalletModalProvider>
          {children}
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
