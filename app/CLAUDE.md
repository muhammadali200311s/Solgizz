# Solgizz — Project Rules & Conventions

This file governs sessions working on this codebase.

## Non-Negotiable Rules

1. **100% Free & Open Source** — zero platform fees, zero commissions, zero treasury transfers, zero referral splits, zero sponsored placements/ads.
2. **Never handle private keys or seed phrases** — no server-side signing, ever.
3. **Use wallet's `signAndSendTransaction`** where supported. Never modify a transaction after the user signs it.
4. **Network from env**: `NEXT_PUBLIC_NETWORK=devnet | mainnet`. Default = `devnet`. Mainnet must never be the default.
5. **Pre-sign simulation & summary** — simulate before prompting the wallet and show plain English: action, estimated network fee, and rent (or rent recovery).
6. **Pin exact package versions**, commit lockfile, no auto-updates.
7. **No analytics/ad/tracker scripts**. Strict Content-Security-Policy header (`app/public/_headers`).
8. **UI language: English**. No sign-up, no accounts, no database. Wallet connect = only login.
9. **Never build**: volume/maker/bump bots, bundlers, holder boosters, sniper bots, token cloners, auto-freeze, batch wallet generators, batch collectors, or any tool asking users to paste private keys.

## Tech Stack

- **Framework**: Next.js 16 (static export: `output: 'export'`), React 19, TypeScript, Tailwind CSS
- **Wallets**: `@solana/wallet-adapter` (Phantom, Solflare, Backpack)
- **Solana**: `@solana/web3.js`, `@solana/spl-token`
- **Metadata**: Metaplex Umi + `mpl-token-metadata` + `umi-uploader-irys`
- **DeFi SDKs**: Raydium SDK v2, Meteora DLMM, Orca Whirlpools, Pump SDK, Streamflow
- **RPC Proxy**: Optional Node.js Express server (`./rpc-proxy`) hiding Helius and Jupiter API keys, origin-restricted, IP rate-limited, batch-validated, with secret redaction and failover.

## Shared Modules

- `config/network.ts` — network config (devnet/mainnet, RPC URLs, explorer URLs)
- `config/tokens.ts` — well-known token impersonation warning list
- `lib/tx.ts` — simulate → summary → send → confirm helpers
- `lib/rpc.ts` — connection wrapper + custom RPC URL preference
- `lib/csv.ts` — CSV validation, formatting, and snapshot handoff
- `lib/metaplex.ts` — cached Umi + Arweave/Irys upload helpers
- `lib/vanity.ts` — local in-browser vanity mint prefix generator
