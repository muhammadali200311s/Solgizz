# Solgizz — Free, Open-Source Non-Custodial Solana Toolkit

[![CI](https://github.com/muhammadali200311s/Solgizz/actions/workflows/ci.yml/badge.svg)](https://github.com/muhammadali200311s/Solgizz/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white)](https://nextjs.org/)
[![Solana](https://img.shields.io/badge/Solana-Devnet%20%2F%20Mainnet-009963?logo=solana&logoColor=white)](https://solana.com/)

A 100% free, open-source, non-custodial Solana utility suite built with **Next.js**, **TypeScript**, and **Tailwind CSS**. Includes tools for token creation, Token-2022 extensions, authority management, CSV airdrops, DEX liquidity pools, swaps, NFTs, and wallet utilities — with **zero platform fees, zero commissions, zero ads, and zero trackers**.

> **Safety first:** Solgizz defaults to **Devnet**, never asks for private keys or seed phrases, simulates transactions before opening your wallet, and performs all signing strictly client-side.

## Engineering Highlights

- **Atomic Client-Side Transaction Pipeline:** Every action runs `build → simulate → native <dialog> review → wallet.sendTransaction (signAndSendTransaction) → confirm`, showing estimated network fees and refundable rent before opening the wallet.
- **Dynamic Code-Splitting for Heavy DEX SDKs:** `@raydium-io/raydium-sdk-v2`, `@meteora-ag/dlmm`, `@orca-so/whirlpools-sdk`, `@pump-fun/pump-sdk`, and `@streamflow/stream` are dynamically imported on demand, keeping lightweight tools fast and reducing static build overhead.
- **Resilient 5,000-Wallet CSV Multisender:** Client-side row validation with one-click invalid row cleanup, batched `getMultipleAccountsInfo` ATA lookups, wave signing (fresh blockhash per 20-tx wave), `localStorage` resume state, and exact **Token-2022 `TransferFeeConfig`** gross-up math (`createTransferCheckedWithFeeInstruction`).
- **Hardened Self-Hostable RPC & Swap Proxy (`rpc-proxy/`):** Keeps Helius and Jupiter API keys off the client with strict `Origin` allowlisting, IP rate limiting, bounded JSON-RPC batch validation (`<= 20`), fixed-destination `/jupiter/build` validation, `nosniff` headers, API-key redaction in logs, and automatic failover with primary recovery cooldown.
- **Monorepo Type Safety & Strict Headers:** Shared npm workspaces (`app` + `rpc-proxy`), pinned dependencies, CI typecheck/build verification, zero `dangerouslySetInnerHTML`/XSS sinks, and strict CSP in `app/public/_headers`.

## Architecture

```mermaid
flowchart TB
  User["User Browser (Next.js Static App)"] -->|Sign & Send| Wallet["Phantom / Solflare / Backpack"]
  Wallet -->|Signed Tx| Solana["Solana Blockchain (Devnet / Mainnet)"]
  User -->|Read RPC / Quote| Proxy["Optional RPC Proxy (Express + TS)"]
  Proxy -->|Primary| Helius["Helius RPC"]
  Proxy -->|Failover| Backup["Backup RPC"]
  Proxy -->|Swap Build| Jupiter["Jupiter Swap API v2"]
  User -->|Logo & Metadata| Arweave["Arweave via Irys (User-Paid)"]
```

## Highlights

- **100% Free Forever**: No platform fees, no treasury transfers, no referral splits, no sponsor slots, and no analytics.
- **Strictly Non-Custodial**: Your keys never leave your wallet (Phantom, Solflare, Backpack via Wallet Standard).
- **Zero Manipulation Tools**: No volume bots, bundlers, sniper scripts, or pasted-key collectors.
- **Pre-Sign Simulation**: Transactions are simulated before prompting your wallet, showing estimated network fees and refundable rent.
- **Optional RPC Proxy**: Self-hostable Node.js proxy in `rpc-proxy/` to keep Helius/Jupiter API keys server-side with IP rate limiting, origin checks, JSON-RPC batch validation, secret redaction in logs, and automatic failover.
- **Open Source**: Licensed under `GPL-3.0-only`.

## Tech Stack

- **Frontend (`app/`)**: Next.js 16 (static export), React 19, TypeScript, Tailwind CSS
- **Solana & DeFi SDKs**: `@solana/web3.js`, `@solana/spl-token`, `@solana/wallet-adapter-*`, Metaplex Umi (`mpl-token-metadata` + Irys/Arweave uploads), Raydium SDK v2, Meteora DLMM, Orca Whirlpools, Pump SDK, Streamflow
- **RPC Proxy (`rpc-proxy/`)**: Node.js, Express, TypeScript, `express-rate-limit`, CORS/origin enforcement

## Project Structure

```text
Solgizz/
├── .github/workflows/     # GitHub Actions CI (typecheck + build)
├── app/                   # Next.js static export frontend
│   ├── components/        # Layout, wallet provider, and tool UI components
│   ├── config/            # Network config & well-known token impersonation list
│   ├── lib/               # Transaction simulation/sender, RPC, CSV, Metaplex, vanity helpers
│   ├── pages/             # Landing page, tool directory, token creator, dynamic tools, settings
│   ├── public/            # Security headers (_headers with strict CSP)
│   └── styles/            # Tailwind CSS globals
├── rpc-proxy/             # Optional Node.js proxy (hides Helius & Jupiter API keys)
├── LICENSE                # GPL-3.0-only
├── SECURITY.md            # Security policy & vulnerability reporting
└── package.json           # npm workspaces monorepo
```

## Quick Start

### Prerequisites
- Node.js 20+
- npm 10+
- Optional: [Helius](https://helius.dev/) API key (for higher RPC limits via `rpc-proxy`) and [Jupiter](https://developers.jup.ag/) API key (for swaps)

### Local Development

```bash
# 1. Install dependencies across workspaces
npm run install:all

# 2. Configure frontend environment (optional — defaults to Devnet public RPC)
cp app/.env.example app/.env.local

# 3. (Optional) Start RPC proxy in a separate terminal
cd rpc-proxy
cp .env.example .env
# Edit .env with your HELIUS_RPC_URL (and optional BACKUP_RPC_URL / JUPITER_API_KEY)
npm run dev

# 4. Start the Next.js app
cd ../app
npm run dev
```

Open `http://localhost:3000`.

### Build & Typecheck

```bash
npm run build        # Builds both app (static export) and rpc-proxy
npm run build:app    # Frontend static export only
npm run build:proxy  # RPC proxy TypeScript build only
```

On Windows PowerShell where `npm.ps1` may be restricted, use `npm.cmd` instead of `npm`.

## Included Tools (40 Utilities)

All available tools are **100% free** — you only pay standard Solana network fees, refundable account rent, and any third-party protocol or permanent storage charges (e.g., Arweave/Irys, Raydium, Streamflow) directly on-chain from your wallet.

| Category | Tools |
|----------|-------|
| **Token Launch** | SPL Token Creator, Vanity Token Address, Token-2022 Creator, Tax Token Creator, Launchpad Create (Pump.fun / Raydium LaunchLab / letsBONK.fun), Creator Fee Claim |
| **Token Management** | Revoke Mint Authority, Revoke Freeze Authority, Make Immutable, Update Metadata, Burn Tokens, Mint More Tokens, Freeze / Unfreeze Account, Token-2022 Tax Collector |
| **Distribution** | Token Multisender (CSV, up to 5,000 wallets, Token-2022 transfer-fee aware, localStorage resume), SOL Multisender (CSV), Holder Snapshot, Holder Airdrop, NFT Multisender (CSV) |
| **Liquidity & Vesting** | Create Raydium CPMM Pool, Add / Remove Raydium Liquidity, Create Meteora DLMM Pool, Create Orca Whirlpool, Burn Raydium LP Tokens, LP Fee Claim, My Pools, Token Lock / Vesting (Streamflow) |
| **Swap** | Swap via Jupiter (any supported token pair, zero added integrator fee) |
| **NFT** | NFT Creator (Arweave metadata), NFT Burn |
| **Wallet Utilities** | Close Empty Accounts, Wrap / Unwrap SOL, Bulk Balance Checker, Wallet Scope, Token Incinerator, Vanity Wallet Generator *(intentionally not offered — non-custodial policy)* |
| **Research & Safety** | Token Security Checker, Rent & Fee Calculator, Claim Center, Devnet Mode |

### Notes
- **Pump.fun** and **letsBONK.fun** launches/claims require mainnet via the official SDKs.
- **Meteora DLMM** and **Orca Whirlpool** pool creation runs in two wallet approvals (pool creation, then initial liquidity seeding).
- **Raydium CPMM** LP fees accrue inside pool reserves and are realized on withdrawal.
- **Token Incinerator** burns classic SPL token balances; Token-2022 accounts are skipped by that tool.

## Environment Variables

### App (`app/.env.local`)
```env
NEXT_PUBLIC_NETWORK=devnet        # devnet | mainnet (default: devnet)
NEXT_PUBLIC_RPC_PROXY_URL=        # Optional: your self-hosted RPC proxy URL
NEXT_PUBLIC_JUPITER_PROXY_URL=    # Optional: e.g. http://localhost:3001/jupiter/build
```

If you deploy behind a custom RPC proxy domain, add that origin to `connect-src` in `app/public/_headers`.

### RPC Proxy (`rpc-proxy/.env`)
```env
HELIUS_RPC_URL=https://devnet.helius-rpc.com/?api-key=YOUR_KEY
BACKUP_RPC_URL=https://api.devnet.solana.com
JUPITER_API_KEY=YOUR_JUPITER_KEY  # Optional; never put this in app/.env.local
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
PORT=3001
```

See [rpc-proxy/README.md](rpc-proxy/README.md) for deployment details (pm2 + nginx).

## Security

- Exact dependency versions pinned with committed lockfile
- Zero analytics, ads, trackers, or database
- Strict Content-Security-Policy in `app/public/_headers`
- Secret/API-key redaction in `rpc-proxy` startup, failover, and error logs
- No private keys or seed phrases ever requested or stored
- Transactions simulated before requesting wallet signature via `signAndSendTransaction`
- See [SECURITY.md](SECURITY.md) to report vulnerabilities privately

## Disclaimer

Solgizz is open-source utility software provided "as is" without warranty under GPL-3.0-only. It does not provide financial, legal, or investment advice. Always test on Devnet and verify transaction prompts in your wallet before signing on Mainnet.

## License

[GPL-3.0-only](LICENSE)
