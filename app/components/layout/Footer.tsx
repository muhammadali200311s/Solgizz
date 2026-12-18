'use client';

import Link from 'next/link';
import { getExplorerAccountUrl, getNetworkDisplayName } from '@/config/network';

export function Footer() {
  const treasuryAddress = process.env.NEXT_PUBLIC_TREASURY_ADDRESS || '';
  const shortTreasury = treasuryAddress ? `${treasuryAddress.slice(0, 6)}...${treasuryAddress.slice(-4)}` : 'Not configured';
  const explorerUrl = treasuryAddress ? getExplorerAccountUrl(treasuryAddress) : '#';
  const currentYear = new Date().getFullYear();

  return (
    <footer className="mt-16 rounded-t-[28px] md:rounded-t-[36px] bg-[#1D1D1F] text-white">
      <div className="mx-auto max-w-7xl px-6 pt-12 pb-28 sm:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Brand Thesis */}
          <div className="space-y-4 md:col-span-5">
            <div className="flex items-center gap-2.5">
              <span className="h-3.5 w-3.5 rounded-[4px] bg-gradient-sqr" aria-hidden="true" />
              <span className="text-xl font-semibold tracking-[-0.03em]">Solgizz</span>
              <span className="rounded-full bg-[#2C2C2E] px-2.5 py-0.5 text-[11px] font-medium text-white/80">
                {getNetworkDisplayName()}
              </span>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-white/70">
              Non-custodial Solana toolkit. Your keys, your coins, your transactions. Open source, transparent fees, zero bots.
            </p>
          </div>

          {/* Treasury Transparency Card */}
          <div className="rounded-[20px] border border-white/10 bg-[#2C2C2E] p-5 md:col-span-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-white">Treasury Transparency</h3>
              <span className="rounded-full bg-[#009963]/20 px-2 py-0.5 text-[11px] font-medium text-[#4ADE80]">
                Public On-Chain
              </span>
            </div>
            <p className="text-xs text-white/65">
              Every Solgizz fee is appended as the final instruction in your transaction. Verify all activity directly on Solscan.
            </p>
            <div className="flex items-center justify-between gap-2 rounded-[12px] bg-[#1D1D1F] px-3 py-2">
              <code className="text-xs font-mono text-white/90 break-all">{shortTreasury}</code>
              {treasuryAddress && (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-xs font-medium text-[#60A5FA] hover:text-white transition-colors"
                >
                  Solscan →
                </a>
              )}
            </div>
          </div>

          {/* Navigation Links */}
          <div className="space-y-3 md:col-span-3 md:pl-4">
            <h3 className="text-sm font-medium text-white">Resources</h3>
            <nav aria-label="Footer" className="grid grid-cols-2 gap-2 md:grid-cols-1 text-sm text-white/70">
              <Link href="/tools" className="hover:text-white transition-colors">All 40 Tools</Link>
              <Link href="/tools/token-creator" className="hover:text-white transition-colors">SPL Token Creator</Link>
              <Link href="/settings" className="hover:text-white transition-colors">RPC Settings</Link>
              <Link href="/advertise" className="hover:text-white transition-colors">Advertise / Sponsor</Link>
              <Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link>
              <Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link>
            </nav>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center">
          <p>© {currentYear} Solgizz. Open source under GPL-3.0-only license.</p>
          <p>Non-custodial utility software. Not financial advice.</p>
        </div>
      </div>
    </footer>
  );
}
