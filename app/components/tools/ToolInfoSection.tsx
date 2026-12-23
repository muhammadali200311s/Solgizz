interface ToolGuideEntry {
  steps: string[];
  faq: Array<{ q: string; a: string }>;
  riskNote: string;
}

const DEFAULT_RISK_NOTE =
  'Solgizz is free, non-custodial open-source software and does not provide financial, legal, or investment advice. Blockchain transactions are irreversible—always review the destination, token mint, amounts, network badge, and wallet prompt before signing.';

const GUIDES: Record<string, ToolGuideEntry> = {
  'token-creator': {
    steps: [
      'Connect your Solana wallet (Phantom, Solflare, or Backpack) and verify the network badge (Devnet or Mainnet).',
      'Optionally search for a 1–2 character vanity mint prefix locally in your browser (100% free).',
      'Enter token name, symbol, decimals (0–9), initial supply, social links, and upload a PNG/JPEG/SVG logo under 1 MB.',
      'Choose whether to revoke Mint Authority or Freeze Authority, review the Arweave upload & transaction summary, and confirm in your wallet.',
    ],
    faq: [
      { q: 'Does Solgizz charge any fee to create a token?', a: 'No. Solgizz is 100% free with zero platform fees. You only pay standard Solana network fees, refundable account rent, and optional Arweave permanent storage uploads directly from your wallet.' },
      { q: 'Where are the logo and metadata stored?', a: 'They are uploaded permanently to Arweave via Irys directly from your browser using your wallet.' },
    ],
    riskNote:
      'Creating a token does not give it liquidity or market value. You are solely responsible for token metadata, compliance, and avoiding trademark or well-known token impersonation.',
  },
  'token-multisender': {
    steps: [
      'Enter your SPL or Token-2022 mint address and select the matching token program.',
      'Upload or paste a wallet,amount CSV (up to 5,000 wallets per run) or import directly from Holder Snapshot.',
      'Review the validation table—invalid or duplicate rows are highlighted in red and can be removed in one click.',
      'Check the estimated new-ATA rent and network fee, then sign batches. Interrupted runs can be resumed from local storage.',
    ],
    faq: [
      { q: 'How are Token-2022 transfer-fee tokens handled?', a: 'Solgizz detects active transfer-fee configs, previews the net amount recipients will receive, and lets you optionally gross up amounts so recipients receive the target amount.' },
      { q: 'What if my browser closes mid-airdrop?', a: 'Confirmed batches are saved in browser local storage so returning with the same mint and CSV lets you resume only remaining wallets.' },
    ],
    riskNote:
      'Recipients without an existing token account require refundable Solana account rent (~0.002 SOL per new ATA) paid by the sender. Verify all recipient addresses before signing.',
  },
  'token2022-creator': {
    steps: [
      'Enter token name, symbol, optional metadata URI, decimals, and optional initial supply.',
      'Select a Token-2022 extension (Metadata Pointer, Non-Transferable / Soulbound, or Interest-Bearing).',
      'Optionally generate a 1–2 character vanity mint prefix locally in your browser (free).',
      'Simulate, inspect the pre-sign summary, and approve in your wallet.',
    ],
    faq: [
      { q: 'Are non-transferable tokens permanently locked to the recipient?', a: 'Yes. The Non-Transferable Token-2022 extension prevents token transfers after minting.' },
    ],
    riskNote:
      'Not all DEXs, wallets, or aggregators support every Token-2022 extension. Test on Devnet before deploying on Mainnet.',
  },
  'tax-token-creator': {
    steps: [
      'Specify decimals, initial supply, transfer fee in basis points (100 bps = 1%), and maximum fee per transfer.',
      'Optionally generate a 1–2 character vanity mint prefix locally in your browser (free).',
      'Review the pre-sign summary and confirm in your wallet. Both transfer-fee config and withdraw authorities remain in your wallet.',
    ],
    faq: [
      { q: 'How do I collect accumulated transfer fees later?', a: 'Use the free Token-2022 Tax Collector or Claim Center tool with the wallet that holds the withdraw-withheld authority.' },
    ],
    riskNote:
      'Transfer-fee tokens require Token-2022-compatible DEX pools and wallets. Always test fee rates and withdrawals on Devnet first.',
  },
  swap: {
    steps: [
      'Enter any input and output token mints (use SOL for native SOL) and the amount to swap.',
      'Set your slippage tolerance in basis points (e.g. 50 = 0.50%).',
      'Review the quoted output, minimum received, route, price impact, and network fee before signing.',
    ],
    faq: [
      { q: 'Does Solgizz take a swap fee or commission?', a: 'No. Solgizz adds zero integrator or platform fees to Jupiter swaps.' },
    ],
    riskNote:
      'High price impact or wide slippage settings can lead to unfavorable execution. Verify token mint addresses carefully to avoid counterfeit tokens.',
  },
};

function getGuide(slug: string): ToolGuideEntry {
  if (GUIDES[slug]) return GUIDES[slug];
  if (['raydium-lp', 'meteora-lp', 'orca-lp', 'add-remove-liquidity', 'burn-lp'].includes(slug)) {
    return {
      steps: [
        'Connect your wallet and verify you are on the intended network (Devnet or Mainnet).',
        'Enter the verified token mint addresses or pool ID and carefully check deposit ratios, price, or slippage.',
        'Review the simulated transaction summary, network fee, and account rent before signing.',
      ],
      faq: [
        { q: 'What happens if the second transaction fails on Meteora or Orca?', a: 'Pool creation runs first and initial position seeding runs second. If seeding fails, the empty pool remains and you can add liquidity later.' },
      ],
      riskNote:
        'Providing liquidity carries impermanent loss risk, and burning LP tokens permanently locks the underlying liquidity forever. Double-check pool ratios and token mints before approving.',
    };
  }
  return {
    steps: [
      'Connect your Solana wallet and confirm the network badge matches your target cluster.',
      'Fill in the required mint, wallet, or CSV inputs and verify every address.',
      'Review the pre-sign summary and approve in your wallet—no private keys or seed phrases are ever requested.',
    ],
    faq: [
      { q: 'Does Solgizz store my wallet data or charge platform fees?', a: 'No. Everything runs locally in your browser, transactions are signed directly in your wallet, and Solgizz charges zero platform fees.' },
    ],
    riskNote: DEFAULT_RISK_NOTE,
  };
}

export function ToolInfoSection({ slug }: { slug: string }) {
  const guide = getGuide(slug);

  return (
    <section className="mt-8 space-y-5 border-t border-[#E5E5EB] pt-8">
      <div className="rounded-[18px] border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
        <strong className="font-semibold">Risk Disclaimer:</strong> {guide.riskNote}
      </div>

      <div className="rounded-[20px] bg-[#F2F2F7] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#1C1C1E]">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-gradient-sqr" aria-hidden="true" />
          How to use this tool
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[#48484A]">
          {guide.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#1C1C1E]">FAQ</h2>
        <dl className="space-y-2.5 text-sm">
          {guide.faq.map((item) => (
            <div key={item.q} className="rounded-[16px] border border-[#E5E5EB] bg-white p-4">
              <dt className="font-medium text-[#1C1C1E]">{item.q}</dt>
              <dd className="mt-1 leading-relaxed text-[#48484A]">{item.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
