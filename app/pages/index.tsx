import { GetStaticProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';

interface HomePageProps {
  network: string;
}

const CORE_TOOLS = [
  { id: 'token-creator', name: 'SPL Token Creator', description: 'Create SPL tokens with permanent Arweave metadata, logo, and optional authority revokes.', tag: 'Launch', href: '/tools/token-creator' },
  { id: 'vanity-address', name: 'Vanity Token Address', description: 'Search a custom 1–2 character mint prefix locally in your browser.', tag: 'Launch', href: '/tools/vanity-address' },
  { id: 'token-multisender', name: 'Token Multisender (CSV)', description: 'Validate and distribute SPL or Token-2022 tokens to up to 5,000 wallets.', tag: 'Distribution', href: '/tools/token-multisender' },
  { id: 'revoke-mint', name: 'Revoke Mint Authority', description: 'Permanently fix token supply so no more tokens can ever be minted.', tag: 'Security', href: '/tools/revoke-mint' },
  { id: 'revoke-freeze', name: 'Revoke Freeze Authority', description: 'Remove the ability to freeze holder token accounts.', tag: 'Security', href: '/tools/revoke-freeze' },
  { id: 'make-immutable', name: 'Make Immutable', description: 'Revoke metadata update authority so name and logo never change.', tag: 'Security', href: '/tools/make-immutable' },
  { id: 'update-metadata', name: 'Update Metadata', description: 'Update token name, symbol, URI, and links while mutable.', tag: 'Management', href: '/tools/update-metadata' },
  { id: 'burn-tokens', name: 'Burn Tokens', description: 'Permanently burn tokens held by your connected wallet.', tag: 'Management', href: '/tools/burn-tokens' },
  { id: 'close-empty-accounts', name: 'Close Empty Accounts', description: 'Close unused token accounts and reclaim locked SOL rent.', tag: 'Wallet', href: '/tools/close-empty-accounts' },
  { id: 'wrap-unwrap-sol', name: 'Wrap / Unwrap SOL', description: 'Convert seamlessly between native SOL and wrapped wSOL.', tag: 'Wallet', href: '/tools/wrap-unwrap-sol' },
  { id: 'security-checker', name: 'Token Security Checker', description: 'Inspect mint authorities, largest accounts, and Token-2022 extensions.', tag: 'Research', href: '/tools/security-checker' },
  { id: 'devnet-mode', name: 'Devnet Mode', description: 'Test every supported tool on Solana Devnet before touching real SOL.', tag: 'Research', href: '/tools/devnet-mode' },
];

export default function Home({ network }: HomePageProps) {
  const isMainnet = network === 'mainnet';

  return (
    <>
      <Head>
        <title>Solgizz | Free, Open-Source Solana Toolkit</title>
        <meta
          name="description"
          content="100% free, open-source, non-custodial Solana toolkit with 40 utilities across token creation, Token-2022, liquidity pools, swaps, and CSV airdrops. Zero platform fees, zero ads, zero private keys."
        />
      </Head>

      <div className="space-y-14 md:space-y-20">
        {/* Hero Split Section */}
        <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-[28px] bg-[#F2F2F7] p-7 sm:p-10 lg:col-span-7">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-[#1C1C1E] shadow-sm">
                <span className="h-2 w-2 rounded-full bg-[#009963]" aria-hidden="true" />
                <span>100% Free · Open Source · Non-Custodial</span>
              </div>

              <h1 className="text-4xl font-medium tracking-[-0.04em] leading-[1.04] text-[#1C1C1E] sm:text-5xl lg:text-[4rem]">
                Solana tools, built without custody or fees.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#48484A] sm:text-lg">
                Launch SPL &amp; Token-2022 tokens, manage authorities, create DEX liquidity, swap via Jupiter, and run 5,000-wallet airdrops directly from your wallet. Zero commissions, zero ads, zero trackers.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/tools/token-creator"
                className="black-btn-shadow group inline-flex items-center gap-4 rounded-full bg-[#111113] py-2 pr-2 pl-6 text-sm font-medium text-white transition-transform hover:-translate-y-0.5 sm:text-base"
              >
                <span>Create Token</span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#1C1C1E] transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </Link>

              <Link
                href="/tools"
                className="white-btn-shadow inline-flex items-center justify-center rounded-full bg-white px-6 py-3 text-sm font-medium text-[#1C1C1E] transition-transform hover:-translate-y-0.5 sm:text-base"
              >
                Explore All 40 Tools
              </Link>
            </div>
          </div>

          {/* Cobalt Mesh Proof Card */}
          <div className="dm-gradient-mesh flex flex-col justify-between rounded-[28px] p-7 text-white sm:p-9 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-md">
                <span className="studio-live-indicator" aria-hidden="true">
                  <span className="studio-live-ring" />
                  <span className="studio-live-dot" />
                </span>
                {isMainnet ? 'Mainnet Beta' : 'Devnet Active'}
              </span>
              <span className="font-mono text-xs text-white/80">
                GPL-3.0-only
              </span>
            </div>

            <div className="my-8 grid grid-cols-2 gap-3">
              <div className="rounded-[18px] border border-white/20 bg-white/15 p-4 backdrop-blur-md">
                <div className="font-mono text-2xl font-semibold tracking-tight">0 SOL</div>
                <div className="mt-1 text-xs text-white/80">Platform Fee on Every Tool</div>
              </div>
              <div className="rounded-[18px] border border-white/20 bg-white/15 p-4 backdrop-blur-md">
                <div className="font-mono text-2xl font-semibold tracking-tight">40 Tools</div>
                <div className="mt-1 text-xs text-white/80">100% Free &amp; Open Source</div>
              </div>
              <div className="rounded-[18px] border border-white/20 bg-white/15 p-4 backdrop-blur-md">
                <div className="font-mono text-2xl font-semibold tracking-tight">0 Ads</div>
                <div className="mt-1 text-xs text-white/80">No Sponsors or Trackers</div>
              </div>
              <div className="rounded-[18px] border border-white/20 bg-white/15 p-4 backdrop-blur-md">
                <div className="font-mono text-2xl font-semibold tracking-tight">0 Keys</div>
                <div className="mt-1 text-xs text-white/80">Client-Side Signing Only</div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/20 pt-4 text-xs text-white/85">
              <span>Only standard Solana network fees apply</span>
              <Link href="/tools/token-multisender" className="font-medium underline underline-offset-4 hover:text-white">
                Try Multisender →
              </Link>
            </div>
          </div>
        </section>

        {/* Dark Architecture Section */}
        <section className="rounded-[28px] md:rounded-[32px] bg-[#1D1D1F] p-7 text-white sm:p-10 md:p-12">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-white/80">
                <span className="h-3.5 w-3.5 rounded-[4px] bg-gradient-sqr" aria-hidden="true" />
                <span>DeFi-Grade Security Model</span>
              </div>
              <h2 className="text-3xl font-medium tracking-[-0.03em] sm:text-4xl">
                Built like DeFi. Zero black boxes.
              </h2>
            </div>
            <p className="max-w-md text-sm text-white/65">
              No accounts, no database, no private key imports, and no hidden fees. Every transaction simulates first and shows exact network costs before opening your wallet.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-[20px] border border-white/10 bg-[#2C2C2E] p-6">
              <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs text-white/80">01 · Custody</span>
              <h3 className="mt-4 text-lg font-medium">Wallet-Native Signing</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                Every transaction is built in your browser and approved directly in Phantom, Solflare, or Backpack via <code className="text-white/90">signAndSendTransaction</code>.
              </p>
            </div>

            <div className="rounded-[20px] border border-white/10 bg-[#2C2C2E] p-6">
              <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs text-white/80">02 · Transparency</span>
              <h3 className="mt-4 text-lg font-medium">Zero Hidden Transfers</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                No treasury transfers, no referral splits, and no ads. Every instruction maps directly to the on-chain action you requested.
              </p>
            </div>

            <div className="rounded-[20px] border border-white/10 bg-[#2C2C2E] p-6">
              <span className="inline-block rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs text-white/80">03 · Integrity</span>
              <h3 className="mt-4 text-lg font-medium">Zero Manipulation Tools</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                No volume bots, bundlers, sniper scripts, or pasted-key collectors. Pure developer and creator utilities only.
              </p>
            </div>
          </div>
        </section>

        {/* Core Suite Bento Grid */}
        <section className="dm-bento space-y-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-[#48484A]">
                <span className="h-3.5 w-3.5 rounded-[4px] bg-gradient-sqr" aria-hidden="true" />
                <span>Core Launch Suite</span>
              </div>
              <h2 className="text-3xl font-medium tracking-[-0.03em] text-[#1C1C1E] sm:text-4xl">
                Popular Free Tools
              </h2>
            </div>

            <Link
              href="/tools"
              className="white-btn-shadow inline-flex items-center gap-2 self-start rounded-full bg-white px-5 py-2 text-xs font-medium text-[#1C1C1E] hover:bg-[#F2F2F7] transition-colors sm:self-auto"
            >
              <span>View all 40 tools</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_TOOLS.map((tool) => (
              <Link
                key={tool.id}
                href={tool.href}
                className="dm-card group flex flex-col justify-between hover:-translate-y-0.5 hover:border-[#007AFF] hover:shadow-[0_12px_30px_rgba(0,0,0,0.06)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-medium tracking-[-0.01em] text-[#1C1C1E] group-hover:text-[#007AFF] transition-colors">
                      {tool.name}
                    </h3>
                    <span className="shrink-0 rounded-full bg-[#009963]/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#009963]">
                      Free
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#48484A]">
                    {tool.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between pt-3 border-t border-[#F2F2F7]">
                  <span className="text-xs font-medium text-[#8E8E93]">{tool.tag}</span>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[#F2F2F7] text-xs text-[#1C1C1E] transition-colors group-hover:bg-[#007AFF] group-hover:text-white">
                    →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Bottom Cobalt Mesh CTA */}
        <section className="dm-gradient-mesh rounded-[28px] md:rounded-[32px] p-8 text-center text-white sm:p-12">
          <div className="mx-auto max-w-2xl space-y-5">
            <h2 className="text-3xl font-medium tracking-[-0.03em] sm:text-4xl">
              Test on Devnet. Launch on Mainnet.
            </h2>
            <p className="text-sm leading-relaxed text-white/85 sm:text-base">
              Connect Phantom, Solflare, or Backpack and launch SPL tokens, Token-2022 tax tokens, pools, and CSV airdrops — completely free and open source.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/tools/token-creator"
                className="white-btn-shadow inline-flex items-center gap-3 rounded-full bg-white px-7 py-3 text-sm font-medium text-[#1C1C1E] transition-transform hover:-translate-y-0.5 sm:text-base"
              >
                <span>Start Creating</span>
                <span aria-hidden="true">→</span>
              </Link>
              <a
                href="https://github.com/muhammadali200311s/Solgizz"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20 sm:text-base"
              >
                <span>View Source on GitHub</span>
              </a>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

export const getStaticProps: GetStaticProps<HomePageProps> = async () => {
  return {
    props: {
      network: process.env.NEXT_PUBLIC_NETWORK || 'devnet',
    },
  };
};
