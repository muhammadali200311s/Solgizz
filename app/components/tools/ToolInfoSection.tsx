interface ToolGuideEntry {
  steps: string[];
  faq: Array<{ q: string; a: string }>;
  comparison?: Array<{ provider: string; price: string; notes: string }>;
  riskNote: string;
}

const DEFAULT_RISK_NOTE =
  'Solgizz is non-custodial browser software and does not provide financial, legal, or investment advice. Blockchain transactions are irreversible—always review the destination, token mint, amounts, network badge, and wallet prompt before signing.';

const GUIDES: Record<string, ToolGuideEntry> = {
  'token-creator': {
    steps: [
      'Connect your Solana wallet (Phantom, Solflare, or Backpack) and verify the network badge (Devnet or Mainnet).',
      'Optionally search for a 1–2 character vanity mint prefix locally in your browser (+0.02 SOL).',
      'Enter token name, symbol, decimals (0–9), initial supply, social links, and upload a PNG/JPEG/SVG logo under 1 MB.',
      'Choose whether to revoke Mint Authority or Freeze Authority (both free during creation), review the Arweave upload & transaction summary, and confirm in your wallet.',
    ],
    faq: [
      { q: 'Are mint and freeze authority revokes really free?', a: 'Yes. Revoking Mint Authority and Freeze Authority inside token creation adds no extra Solgizz fee.' },
      { q: 'What happens if the creation transaction fails?', a: 'The Solgizz fee is the final instruction in the same atomic transaction, so if mint creation fails, no Solgizz fee is taken.' },
      { q: 'Where are the logo and metadata stored?', a: 'They are uploaded permanently to Arweave via Irys directly from your browser using your wallet.' },
    ],
    comparison: [
      { provider: 'Solgizz', price: '0.05 SOL', notes: 'Mint & freeze authority revokes included free; open source; no bots' },
      { provider: 'Smithii', price: '0.50 SOL+', notes: 'Extra ~0.20 SOL per authority revoke' },
      { provider: 'Orion Tools / CoinFactory', price: '0.10 SOL+', notes: 'Extra fees per authority revoke (0.20–0.40+ SOL total)' },
    ],
    riskNote:
      'Creating a token does not give it liquidity or market value. You are solely responsible for token metadata, compliance, and avoiding trademark or well-known token impersonation.',
  },
  'token-multisender': {
    steps: [
      'Enter your SPL or Token-2022 mint address and select the matching token program.',
      'Upload or paste a wallet,amount CSV (up to 5,000 wallets per run) or import directly from Holder Snapshot.',
      'Review the validation table—invalid or duplicate rows are highlighted in red and can be removed in one click.',
      'Check the estimated new-ATA rent and Solgizz fee (0.0003 SOL/wallet), then sign batches. Interrupted runs can be resumed from local storage.',
    ],
    faq: [
      { q: 'How are Token-2022 transfer-fee tokens handled?', a: 'Solgizz detects active transfer-fee configs, previews the net amount recipients will receive, and lets you optionally gross up amounts so recipients receive the target amount.' },
      { q: 'What if my browser closes mid-airdrop?', a: 'Confirmed batches are saved in browser local storage so returning with the same mint and CSV lets you resume only remaining wallets.' },
    ],
    comparison: [
      { provider: 'Solgizz', price: '0.0003 SOL / wallet', notes: 'Up to 5,000 wallets, browser validation, resume support, CSV receipt' },
      { provider: 'Smithii', price: '0.001 SOL / wallet', notes: 'More than 3x higher per-wallet platform fee' },
    ],
    riskNote:
      'Recipients without an existing token account require refundable Solana account rent (~0.002 SOL per new ATA) paid by the sender. Verify all recipient addresses before signing.',
  },
  'token2022-creator': {
    steps: [
      'Enter token name, symbol, optional metadata URI, decimals, and optional initial supply.',
      'Select a Token-2022 extension (Metadata Pointer, Non-Transferable / Soulbound, or Interest-Bearing).',
      'Optionally enable the Launch Pack (+0.00 SOL add-on, 0.08 SOL total) to pair a browser-generated 1–2 character vanity mint address at no extra fee.',
      'Simulate, inspect the pre-sign summary, and approve in your wallet.',
    ],
    faq: [
      { q: 'What is the Launch Pack?', a: 'Pairing a vanity mint prefix with Token-2022 Creator or Tax Token Creator costs 0.08 SOL total instead of 0.10 SOL separately.' },
      { q: 'Are non-transferable tokens permanently locked to the recipient?', a: 'Yes. The Non-Transferable Token-2022 extension prevents token transfers after minting.' },
    ],
    riskNote:
      'Not all DEXs, wallets, or aggregators support every Token-2022 extension. Test on Devnet before deploying on Mainnet.',
  },
  'tax-token-creator': {
    steps: [
      'Specify decimals, initial supply, transfer fee in basis points (100 bps = 1%), and maximum fee per transfer.',
      'Optionally generate a 1–2 character vanity mint prefix using the Launch Pack (0.08 SOL total, saving 0.02 SOL).',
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
      'Enter input and output token mints (SOL must be one side of the swap) and the amount to swap.',
      'Set your slippage tolerance in basis points (e.g. 50 = 0.50%).',
      'Review the quoted output, minimum received, route, price impact, and 0.10% Solgizz fee before signing.',
    ],
    faq: [
      { q: 'Why must SOL be one side of the pair?', a: 'Solgizz charges its 0.10% integrator fee in SOL as an atomic instruction in the same transaction.' },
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
        'Review the simulated transaction summary, network fee, rent, and Solgizz fee (if applicable) before signing.',
      ],
      faq: [
        { q: 'What happens if the second transaction fails on Meteora or Orca?', a: 'Pool creation runs first and initial position seeding runs second. If seeding fails, the empty pool remains and no Solgizz fee is charged.' },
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
      { q: 'Does Solgizz store my wallet data or keys?', a: 'No. Everything runs in your browser and transactions are signed directly in your wallet.' },
    ],
    riskNote: DEFAULT_RISK_NOTE,
  };
}

export function ToolInfoSection({ slug }: { slug: string }) {
  const guide = getGuide(slug);

  return (
    <section className="mt-10 space-y-6 border-t border-gray-200 pt-8 dark:border-gray-800">
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
        <strong className="font-semibold">Risk Disclaimer:</strong> {guide.riskNote}
      </div>

      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">How to use this tool</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-gray-600 dark:text-gray-300">
          {guide.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </div>

      {guide.comparison && (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Fee comparison</h2>
          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-900 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2">Platform</th>
                  <th className="px-4 py-2">Fee</th>
                  <th className="px-4 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                {guide.comparison.map((row) => (
                  <tr key={row.provider}>
                    <td className="px-4 py-2 font-medium text-gray-900 dark:text-white">{row.provider}</td>
                    <td className="px-4 py-2 font-mono text-primary-600 dark:text-primary-400">{row.price}</td>
                    <td className="px-4 py-2 text-gray-600 dark:text-gray-300">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">FAQ</h2>
        <dl className="space-y-3 text-sm">
          {guide.faq.map((item) => (
            <div key={item.q} className="rounded-lg border border-gray-200 p-3 dark:border-gray-800">
              <dt className="font-medium text-gray-900 dark:text-white">{item.q}</dt>
              <dd className="mt-1 text-gray-600 dark:text-gray-300">{item.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
