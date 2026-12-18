'use client';

import Link from 'next/link';
import { useRouter } from 'next/router';
import { useWallet } from '@solana/wallet-adapter-react';
import { useEffect, useState } from 'react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { getNetworkDisplayName, isMainnet } from '@/config/network';

const TOP_LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/tools', label: 'All Tools' },
  { href: '/tools/token-creator', label: 'Token Creator' },
  { href: '/settings', label: 'RPC Settings' },
  { href: '/advertise', label: 'Sponsors' },
];

export function Header() {
  const router = useRouter();
  const { publicKey } = useWallet();
  const [mounted, setMounted] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);
  const networkName = getNetworkDisplayName();
  const mainnet = isMainnet();

  useEffect(() => {
    setMounted(true);
  }, []);

  const shortAddress = publicKey
    ? `${publicKey.toBase58().slice(0, 4)}...${publicKey.toBase58().slice(-4)}`
    : null;

  const isActive = (href: string) => {
    if (href === '/') return router.pathname === '/';
    if (href === '/tools') return router.pathname === '/tools' || router.pathname === '/tools/[slug]';
    return router.asPath.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E5E5EB] bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        {/* Brand + Live Cluster Pill */}
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2.5 text-[#1C1C1E]">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1C1C1E] text-white transition-transform duration-200 group-hover:scale-105">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 7.5H16.5L19 5H7.5L5 7.5Z" fill="currentColor" />
                <path d="M5 13.5H16.5L19 11H7.5L5 13.5Z" fill="#6F77DC" />
                <path d="M5 19.5H16.5L19 17H7.5L5 19.5Z" fill="#2C64FC" />
              </svg>
            </span>
            <span className="text-lg font-semibold tracking-[-0.03em]">Solgizz</span>
          </Link>

          <Link
            href="/tools/devnet-mode"
            className={`hidden sm:inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium text-white ${
              mainnet ? 'bg-[#D9381E]' : 'bg-[#009963]'
            }`}
          >
            <span className="studio-live-indicator" aria-hidden="true">
              <span className="studio-live-ring" />
              <span className="studio-live-dot" />
            </span>
            <span>{networkName}</span>
          </Link>
        </div>

        {/* Inline Primary Nav */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1 rounded-full bg-[#F2F2F7] p-1">
          {TOP_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-white text-[#1C1C1E] shadow-sm'
                    : 'text-[#48484A] hover:text-[#1C1C1E]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls: Referral + Wallet */}
        <div className="flex items-center gap-2.5">
          {!mounted ? (
            <button
              type="button"
              disabled
              className="wallet-adapter-button wallet-adapter-button-trigger"
            >
              Select Wallet
            </button>
          ) : publicKey ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${window.location.origin}/tools/?ref=${publicKey.toBase58()}`);
                    setReferralCopied(true);
                    window.setTimeout(() => setReferralCopied(false), 2200);
                  } catch {
                    setReferralCopied(false);
                  }
                }}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EB] bg-[#F2F2F7] px-3 py-1.5 text-xs font-medium text-[#1C1C1E] transition-colors hover:bg-[#E5E5EB]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#007AFF]" aria-hidden="true" />
                <span>{referralCopied ? 'Referral Copied' : `Ref · ${shortAddress}`}</span>
              </button>
              <WalletMultiButton />
            </>
          ) : (
            <WalletMultiButton />
          )}
        </div>
      </div>
    </header>
  );
}
