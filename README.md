# Solgizz — Non-Custodial Solana Toolkit

A decentralized Solana toolkit with tools for token creation, liquidity, launchpads, NFTs, and wallet utilities. Built with Next.js, TypeScript, and Tailwind CSS.

## Architecture

```
solgizz/
├── app/              # Next.js static export (frontend)
│   ├── config/       # fees.ts, network.ts
│   ├── lib/          # fee.ts, tx.ts, rpc.ts
│   ├── components/   # React components
│   ├── pages/        # Pages (tools + layout)
│   └── styles/       # Tailwind/globals
├── rpc-proxy/        # Node.js RPC proxy (hides Helius API key)
└── package.json      # Monorepo workspace
```

## Quick Start

### Prerequisites
- Node.js 20+
- npm 10+
- Helius API key (free tier: 1M credits/month)

### Local Development

```bash
# 1. Install all dependencies
npm run install:all

# 2. Configure environment
cp app/.env.example app/.env.local
# Edit app/.env.local with your values

# 3. Start RPC proxy (separate terminal)
cd rpc-proxy
cp .env.example .env
# Edit .env with your Helius API key
npm run dev

# 4. Start Next.js app
cd ../app
npm run dev
```

Visit `http://localhost:3000`

### Production Deployment

See `rpc-proxy/README.md` for VPS deployment with pm2 + nginx.

## Key Principles

- **Non-custodial**: Your keys, your coins. No private keys ever leave your wallet.
- **Transparent fees**: Fee = last instruction in YOUR transaction. Treasury address public.
- **No bots/manipulation**: No volume bots, bundlers, sniper bots, or tools requiring other wallets' keys.
- **Devnet first**: Every tool tested on devnet before mainnet.
- **Open source**: GPL-3.0-only. Verify everything yourself.

## Phase 1 Tools (MVP)

| Tool | Fee | Status |
|------|-----|--------|
| SPL Token Creator | 0.05 SOL | ✅ |
| Vanity Token Address | +0.02 SOL | ✅ |
| Revoke Mint Authority | Free | ✅ |
| Revoke Freeze Authority | Free | ✅ |
| Make Immutable | Free | ✅ |
| Update Metadata | Free | ✅ |
| Burn Tokens | Free | ✅ |
| Token Multisender (CSV) | 0.0003 SOL/wallet | ✅ |
| Close Empty Accounts | Free | ✅ |
| Wrap/Unwrap SOL | Free | ✅ |
| Token Security Checker | Free | ✅ |
| Devnet Mode | Free | ✅ |

## Phase 3 Liquidity and Token Schedule Tools

| Tool | Support | Status |
|------|---------|--------|
| Create Raydium CPMM pool | Create pool and seed initial liquidity | ✅ |
| Add / remove Raydium CPMM liquidity | Deposit or withdraw through a pool ID | ✅ |
| Create Meteora DLMM pool | Create pool, then seed its first position | ✅ |
| Create Orca Whirlpool | Create pool, then open its first position | ✅ |
| Burn Raydium CPMM LP tokens | Permanently burn wallet-held LP tokens | ✅ |
| Claim liquidity fees | Meteora DLMM and Orca Whirlpool positions | ✅ |
| My Pools | Raydium LP-token matches, Meteora positions, Orca positions | ✅ |
| Token lock / vesting | Streamflow schedule with cancellation and transfer disabled | ✅ |

Pool creation on Meteora and Orca uses two wallet approvals: one to create the pool and one to add the initial position. If the second transaction fails, the empty pool remains. Raydium CPMM fees accrue to pool reserves and are realized when liquidity is withdrawn, so there is no separate Raydium fee-claim transaction.

Referral links are captured from `?ref=<wallet>` and split 20% of each eligible app fee to the referrer; the treasury receives the remaining 80% in the same transaction. The wallet cannot refer itself. Homepage, tool, and success sponsor placements are configured in `app/config/sponsors.json`; the slots remain empty until configured with an approved HTTPS sponsor entry.

## Phase 4 Launchpad and Creator Tools

| Tool | Support | Status |
|------|---------|--------|
| Token launchpad | Pump.fun, Raydium LaunchLab, and letsBONK.fun; no bundled buys | ✅ |
| Creator fee claim | Pump.fun and Raydium LaunchLab | ✅ |
| NFT creator | Create a one-of-one SPL NFT with permanent Arweave metadata | ✅ |
| NFT burn | Burn a wallet-held NFT and close its token account | ✅ |
| NFT multisender | CSV transfers, up to 100 NFTs, batched for review | ✅ |
| Token incinerator | Burn the connected wallet's full classic SPL-token balance | ✅ |
| Claim Center | Close empty accounts, withdraw authorized Token-2022 withheld fees, and claim entered Pump.fun creator mints | ✅ |

Pump.fun launch and creator-fee actions require mainnet with the official Pump SDK. Token incinerator currently handles classic SPL tokens; Token-2022 balances are not burned by that tool. Claim Center handles the listed account and fee sources; use LP Fee Claim for Meteora and Orca positions. Sponsor slots are empty by default and are managed in the local configuration.

## Environment Variables

### App (`app/.env.local`)
```env
NEXT_PUBLIC_NETWORK=devnet          # devnet | mainnet (default: devnet)
NEXT_PUBLIC_TREASURY_ADDRESS=...    # Treasury public key
NEXT_PUBLIC_RPC_PROXY_URL=          # Your RPC proxy URL (optional for dev)
NEXT_PUBLIC_JUPITER_PROXY_URL=      # Usually https://rpc.solgizz.com/jupiter/build
```

### RPC Proxy (`rpc-proxy/.env`)
```env
HELIUS_RPC_URL=https://...          # Required: Helius RPC with API key
BACKUP_RPC_URL=https://...          # Optional: Fallback RPC
JUPITER_API_KEY=...                 # Optional: server-side Swap API key; never place in app/.env.local
ALLOWED_ORIGINS=https://solgizz.com # CORS origins
PORT=3001                           # Server port
```

## Security

- Pin exact package versions, commit lockfile
- No analytics/tracking scripts
- Strict Content-Security-Policy
- `signAndSendTransaction` used for all txs
- Phantom review before mainnet launch

## License

GPL-3.0-only — see LICENSE file
