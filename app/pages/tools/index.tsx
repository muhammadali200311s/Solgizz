import { GetStaticProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useState } from 'react';

interface ToolsPageProps {
  network: string;
  treasuryAddress: string;
}

const ALL_TOOLS = [
  // Phase 1
  { id: 'token-creator', name: 'SPL Token Creator', category: 'Token Launch', description: 'Create SPL tokens with metadata, logo, and optional free authority revokes.', fee: '0.05 SOL', paid: true, phase: 1, href: '/tools/token-creator' },
  { id: 'vanity-address', name: 'Vanity Token Address', category: 'Token Launch', description: 'Generate token mint address with a custom prefix in your browser.', fee: '+0.02 SOL', paid: true, phase: 1, href: '/tools/vanity-address' },
  { id: 'revoke-mint', name: 'Revoke Mint Authority', category: 'Token Management', description: 'Permanently fix token supply.', fee: 'Free', paid: false, phase: 1, href: '/tools/revoke-mint' },
  { id: 'revoke-freeze', name: 'Revoke Freeze Authority', category: 'Token Management', description: 'Remove ability to freeze token accounts.', fee: 'Free', paid: false, phase: 1, href: '/tools/revoke-freeze' },
  { id: 'make-immutable', name: 'Make Immutable', category: 'Token Management', description: 'Revoke update authority — name and logo never change.', fee: 'Free', paid: false, phase: 1, href: '/tools/make-immutable' },
  { id: 'update-metadata', name: 'Update Metadata', category: 'Token Management', description: 'Change name, symbol, URI, and links while mutable.', fee: 'Free', paid: false, phase: 1, href: '/tools/update-metadata' },
  { id: 'burn-tokens', name: 'Burn Tokens', category: 'Token Management', description: 'Reduce supply by burning wallet-held tokens.', fee: 'Free', paid: false, phase: 1, href: '/tools/burn-tokens' },
  { id: 'token-multisender', name: 'Token Multisender (CSV)', category: 'Distribution', description: 'Airdrop SPL or Token-2022 tokens to up to 5,000 wallets via CSV.', fee: '0.0003 SOL/wallet', paid: true, phase: 1, href: '/tools/token-multisender' },
  { id: 'close-empty-accounts', name: 'Close Empty Accounts', category: 'Wallet Utilities', description: 'Reclaim rent from empty token accounts.', fee: 'Free', paid: false, phase: 1, href: '/tools/close-empty-accounts' },
  { id: 'wrap-unwrap-sol', name: 'Wrap / Unwrap SOL', category: 'Wallet Utilities', description: 'Convert between native SOL and wSOL.', fee: 'Free', paid: false, phase: 1, href: '/tools/wrap-unwrap-sol' },
  { id: 'security-checker', name: 'Token Security Checker', category: 'Research', description: 'Inspect mint authorities, largest accounts, and Token-2022 extensions.', fee: 'Free', paid: false, phase: 1, href: '/tools/security-checker' },
  { id: 'devnet-mode', name: 'Devnet Mode', category: 'Research', description: 'Test all supported tools on devnet for free.', fee: 'Free', paid: false, phase: 1, href: '/tools/devnet-mode' },

  // Phase 2
  { id: 'token2022-creator', name: 'Token-2022 Creator', category: 'Token Launch', description: 'On-mint metadata token with optional non-transferable, interest-bearing, or Launch Pack vanity.', fee: '0.08 SOL', paid: true, phase: 2, href: '/tools/token2022-creator' },
  { id: 'tax-token-creator', name: 'Tax Token Creator', category: 'Token Launch', description: 'Token-2022 transfer-fee mint with optional Launch Pack vanity address.', fee: '0.08 SOL', paid: true, phase: 2, href: '/tools/tax-token-creator' },
  { id: 'mint-more', name: 'Mint More Tokens', category: 'Token Management', description: 'Increase supply when the connected wallet holds mint authority.', fee: 'Free', paid: false, phase: 2, href: '/tools/mint-more' },
  { id: 'freeze-unfreeze', name: 'Freeze / Unfreeze Account', category: 'Token Management', description: 'Freeze or thaw an account when you hold freeze authority.', fee: 'Free', paid: false, phase: 2, href: '/tools/freeze-unfreeze' },
  { id: 'tax-collector', name: 'Token-2022 Tax Collector', category: 'Token Management', description: 'Withdraw withheld fees when you hold transfer-fee withdraw authority.', fee: 'Free', paid: false, phase: 2, href: '/tools/tax-collector' },
  { id: 'sol-multisender', name: 'SOL Multisender (CSV)', category: 'Distribution', description: 'Send SOL to up to 5,000 validated wallets from a CSV.', fee: '0.0003 SOL/wallet', paid: true, phase: 2, href: '/tools/sol-multisender' },
  { id: 'holder-snapshot', name: 'Holder Snapshot', category: 'Distribution', description: 'Export token holder balances and send directly to Holder Airdrop.', fee: 'Free', paid: false, phase: 2, href: '/tools/holder-snapshot' },
  { id: 'holder-airdrop', name: 'Holder Airdrop', category: 'Distribution', description: 'Distribute tokens using a wallet,amount CSV from holder data.', fee: '0.0003 SOL/wallet', paid: true, phase: 2, href: '/tools/holder-airdrop' },
  { id: 'vanity-wallet', name: 'Vanity Wallet Generator', category: 'Wallet Utilities', description: 'Not offered because creating and exporting wallet private keys breaks non-custodial rules.', fee: 'Not offered', paid: false, phase: 2, href: '/tools/vanity-wallet' },
  { id: 'bulk-balance', name: 'Bulk Balance Checker', category: 'Wallet Utilities', description: 'Check SOL balances for a CSV list of public wallet addresses.', fee: 'Free', paid: false, phase: 2, href: '/tools/bulk-balance' },
  { id: 'wallet-scope', name: 'Wallet Scope', category: 'Wallet Utilities', description: 'View SOL, token accounts, and recent signatures for any wallet.', fee: 'Free', paid: false, phase: 2, href: '/tools/wallet-scope' },
  { id: 'rent-calculator', name: 'Rent & Fee Calculator', category: 'Research', description: 'Estimate rent for common mint and token account sizes.', fee: 'Free', paid: false, phase: 2, href: '/tools/rent-calculator' },

  // Phase 3
  { id: 'raydium-lp', name: 'Create Raydium CPMM Pool', category: 'Liquidity', description: 'Create and seed an immediately-open constant-product pool.', fee: '0.05 SOL', paid: true, phase: 3, href: '/tools/raydium-lp' },
  { id: 'meteora-lp', name: 'Create Meteora DLMM Pool', category: 'Liquidity', description: 'Create and seed a Spot position in a new DLMM pool.', fee: '0.05 SOL', paid: true, phase: 3, href: '/tools/meteora-lp' },
  { id: 'orca-lp', name: 'Create Orca Whirlpool', category: 'Liquidity', description: 'Create a Whirlpool and fund a concentrated-liquidity position.', fee: '0.05 SOL', paid: true, phase: 3, href: '/tools/orca-lp' },
  { id: 'add-remove-liquidity', name: 'Add / Remove Liquidity', category: 'Liquidity', description: 'Deposit to or withdraw from a Raydium CPMM pool.', fee: 'Free', paid: false, phase: 3, href: '/tools/add-remove-liquidity' },
  { id: 'burn-lp', name: 'Burn Raydium LP Tokens', category: 'Liquidity', description: 'Permanently burn fungible CPMM LP tokens.', fee: 'Free', paid: false, phase: 3, href: '/tools/burn-lp' },
  { id: 'lp-fee-claim', name: 'LP Fee Claim', category: 'Liquidity', description: 'Claim available swap fees from Meteora and Orca positions.', fee: 'Free', paid: false, phase: 3, href: '/tools/lp-fee-claim' },
  { id: 'my-pools', name: 'My Pools', category: 'Liquidity', description: 'View Raydium pools and Meteora/Orca positions held by your wallet.', fee: 'Free', paid: false, phase: 3, href: '/tools/my-pools' },
  { id: 'swap', name: 'Swap (Jupiter)', category: 'Swap', description: 'Swap through Jupiter when SOL is one side of the pair.', fee: '0.10% SOL side', paid: true, phase: 3, href: '/tools/swap' },
  { id: 'token-lock', name: 'Token Lock / Vesting', category: 'Liquidity', description: 'Create a non-cancelable Streamflow lock or linear vesting schedule.', fee: '0.1 SOL', paid: true, phase: 3, href: '/tools/token-lock' },

  // Phase 4
  { id: 'launchpad', name: 'Launchpad Create', category: 'Token Launch', description: 'Create on Pump.fun, Raydium LaunchLab, or letsBONK.fun without bundled buys.', fee: '0.03 SOL', paid: true, phase: 4, href: '/tools/launchpad' },
  { id: 'creator-fee-claim', name: 'Creator Fee Claim', category: 'Token Launch', description: 'Claim Pump.fun or Raydium LaunchLab creator fees.', fee: 'Free', paid: false, phase: 4, href: '/tools/creator-fee-claim' },
  { id: 'nft-creator', name: 'NFT Creator', category: 'NFT', description: 'Create Metaplex NFTs with Arweave image and metadata.', fee: '0.02 SOL', paid: true, phase: 4, href: '/tools/nft-creator' },
  { id: 'nft-burn', name: 'NFT Burn', category: 'NFT', description: 'Burn a wallet-held NFT and recover token-account rent.', fee: 'Free', paid: false, phase: 4, href: '/tools/nft-burn' },
  { id: 'nft-multisender', name: 'NFT Multisender', category: 'Distribution', description: 'Send up to 100 NFTs to reviewed CSV recipients.', fee: '0.0005 SOL/NFT', paid: true, phase: 4, href: '/tools/nft-multisender' },
  { id: 'token-incinerator', name: 'Token Incinerator', category: 'Wallet Utilities', description: 'Burn your full SPL balance and reclaim account rent.', fee: 'Free', paid: false, phase: 4, href: '/tools/token-incinerator' },
  { id: 'claim-center', name: 'Claim Center', category: 'Research', description: 'Close empty accounts, withdraw Token-2022 fees, and claim creator fees.', fee: 'Free', paid: false, phase: 4, href: '/tools/claim-center' },
];

const CATEGORIES = [
  'Token Launch',
  'Token Management',
  'Distribution',
  'Liquidity',
  'Swap',
  'Wallet Utilities',
  'NFT',
  'Research',
];

export default function ToolsIndex({ network }: ToolsPageProps) {
  const isMainnet = network === 'mainnet';
  const [selectedPhase, setSelectedPhase] = useState<number | 'all'>('all');
  const [query, setQuery] = useState('');

  const normalizedQuery = query.trim().toLowerCase();
  const filteredTools = ALL_TOOLS.filter((tool) => {
    const phaseMatch = selectedPhase === 'all' || tool.phase === selectedPhase;
    const textMatch =
      !normalizedQuery ||
      tool.name.toLowerCase().includes(normalizedQuery) ||
      tool.description.toLowerCase().includes(normalizedQuery) ||
      tool.category.toLowerCase().includes(normalizedQuery);
    return phaseMatch && textMatch;
  });

  return (
    <>
      <Head>
        <title>All Tools | Solgizz</title>
      </Head>

      <div className="space-y-10">
        {/* Catalog Header */}
        <section className="rounded-[28px] bg-[#F2F2F7] p-7 sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-[#48484A]">
                <span className="h-3.5 w-3.5 rounded-[4px] bg-gradient-sqr" aria-hidden="true" />
                <span>Utility Directory</span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs text-[#1C1C1E]">
                  {isMainnet ? 'Mainnet Beta' : 'Devnet'}
                </span>
              </div>
              <h1 className="text-4xl font-medium tracking-[-0.04em] text-[#1C1C1E] sm:text-5xl">
                All {ALL_TOOLS.length} Tools
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[#48484A] sm:text-base">
                Every utility runs non-custodially in your browser across Phases 1–4. Pump.fun and letsBONK launches require mainnet; the safe default remains devnet.
              </p>
            </div>

            <search className="w-full lg:max-w-sm">
              <label htmlFor="tool-search" className="sr-only">
                Search tools
              </label>
              <input
                id="tool-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tools, e.g. Token-2022, Swap, Burn…"
                className="w-full rounded-full border border-[#E5E5EB] bg-white px-5 py-3 text-sm text-[#1C1C1E] placeholder:text-[#8E8E93] focus:border-[#007AFF] focus:outline-none"
              />
            </search>
          </div>

          {/* Phase Filter Pills */}
          <nav aria-label="Phase filter" className="mt-7 flex flex-wrap gap-2">
            {[
              { key: 'all' as const, label: 'All Phases', count: ALL_TOOLS.length },
              { key: 1 as const, label: 'Phase 1 (MVP)', count: ALL_TOOLS.filter((t) => t.phase === 1).length },
              { key: 2 as const, label: 'Phase 2', count: ALL_TOOLS.filter((t) => t.phase === 2).length },
              { key: 3 as const, label: 'Phase 3', count: ALL_TOOLS.filter((t) => t.phase === 3).length },
              { key: 4 as const, label: 'Phase 4', count: ALL_TOOLS.filter((t) => t.phase === 4).length },
            ].map(({ key, label, count }) => (
              <button
                key={String(key)}
                type="button"
                onClick={() => setSelectedPhase(key)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
                  selectedPhase === key
                    ? 'black-btn-shadow bg-[#1C1C1E] text-white'
                    : 'bg-white text-[#48484A] border border-[#E5E5EB] hover:text-[#1C1C1E]'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-mono ${
                    selectedPhase === key ? 'bg-white/15 text-white' : 'bg-[#F2F2F7] text-[#48484A]'
                  }`}
                >
                  {count}
                </span>
              </button>
            ))}
          </nav>
        </section>

        {/* Categories */}
        {filteredTools.length === 0 ? (
          <div className="dm-bento text-center text-sm text-[#48484A]">
            No tools matched “{query}”. Try clearing your search or switching phases.
          </div>
        ) : (
          <div className="space-y-8">
            {CATEGORIES.map((category) => {
              const categoryTools = filteredTools.filter((t) => t.category === category);
              if (categoryTools.length === 0) return null;

              return (
                <section key={category} className="dm-bento space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2.5 text-xl font-medium tracking-[-0.02em] text-[#1C1C1E]">
                      <span className="h-3 w-3 rounded-[3px] bg-gradient-sqr" aria-hidden="true" />
                      <span>{category}</span>
                    </h2>
                    <span className="rounded-full bg-white px-3 py-1 font-mono text-xs text-[#48484A]">
                      {categoryTools.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {categoryTools.map((tool) => (
                      <Link
                        key={tool.id}
                        href={tool.href}
                        className="dm-card group flex flex-col justify-between hover:-translate-y-0.5 hover:border-[#007AFF] hover:shadow-[0_12px_30px_rgba(0,0,0,0.06)]"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-base font-medium text-[#1C1C1E] group-hover:text-[#007AFF] transition-colors">
                              {tool.name}
                            </h3>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                                tool.paid
                                  ? 'bg-[#1C1C1E] text-white'
                                  : tool.fee === 'Not offered'
                                    ? 'bg-[#F2F2F7] text-[#8E8E93]'
                                    : 'bg-[#009963]/10 text-[#009963]'
                              }`}
                            >
                              {tool.fee}
                            </span>
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-[#48484A]">
                            {tool.description}
                          </p>
                        </div>

                        <div className="mt-5 flex items-center justify-between border-t border-[#F2F2F7] pt-3">
                          <span className="font-mono text-[11px] text-[#8E8E93]">Phase {tool.phase}</span>
                          <span className="grid h-7 w-7 place-items-center rounded-full bg-[#F2F2F7] text-xs text-[#1C1C1E] transition-colors group-hover:bg-[#007AFF] group-hover:text-white">
                            →
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

export const getStaticProps: GetStaticProps<ToolsPageProps> = async () => {
  return {
    props: {
      network: process.env.NEXT_PUBLIC_NETWORK || 'devnet',
      treasuryAddress: process.env.NEXT_PUBLIC_TREASURY_ADDRESS || '',
    },
  };
};
