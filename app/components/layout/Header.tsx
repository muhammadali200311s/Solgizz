'use client';

import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { getNetworkDisplayName, isMainnet } from '@/config/network';

const NAV_LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/tools', label: 'All Tools' },
  { href: '/tools/token-creator', label: 'Creator' },
  { href: '/tools/swap', label: 'Swap' },
  { href: '/tools/claim-center', label: 'Claims' },
  { href: '/settings', label: 'RPC' },
];

export function Header() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const networkName = getNetworkDisplayName();
  const mainnet = isMainnet();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [router.asPath]);

  const isActive = (href: string) => {
    if (href === '/') return router.pathname === '/';
    if (href === '/tools') return router.pathname === '/tools';
    return router.asPath.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#E5E5EB] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
        {/* Brand + Live Cluster Pill */}
        <div className="flex items-center gap-2.5">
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

        {/* Single Primary Navigation */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-1 rounded-full border border-[#E5E5EB] bg-[#F2F2F7] p-1">
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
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

        {/* Right Controls: Wallet + Mobile Menu Button */}
        <div className="flex items-center gap-2">
          {!mounted ? (
            <button
              type="button"
              disabled
              className="wallet-adapter-button wallet-adapter-button-trigger"
            >
              Select Wallet
            </button>
          ) : (
            <WalletMultiButton />
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
            className="grid h-10 w-10 place-items-center rounded-full border border-[#E5E5EB] bg-[#F2F2F7] text-[#1C1C1E] md:hidden"
          >
            {mobileOpen ? (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            ) : (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileOpen && (
        <nav aria-label="Mobile" className="border-t border-[#E5E5EB] bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#1C1C1E] text-white'
                      : 'text-[#48484A] hover:bg-[#F2F2F7] hover:text-[#1C1C1E]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
