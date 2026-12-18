# Solgizz — Project Rules & Conventions

This file governs every session working on this codebase. Read it first.

---

## Non-Negotiable Rules

1. **Never handle private keys or seed phrases** — not the user's, not the treasury's. No server-side signing, ever.
2. **Fee = last instruction in same transaction** — `SystemProgram.transfer(user → TREASURY_ADDRESS, fee)`. If the tool's action fails, the whole transaction fails and no fee is taken.
3. **Use wallet's `signAndSendTransaction`** where supported. Never modify a transaction after the user signs it.
4. **Network from env**: `NETWORK=devnet | mainnet`. Default = `devnet`. Mainnet must never be the default.
5. **Fees in one file**: `config/fees.ts`. Treasury address from `TREASURY_ADDRESS` env var — never hardcoded.
6. **Pre-sign summary** — show plain English: what will happen, Solgizz fee, estimated network fee, and rent.
7. **Pin exact package versions**, commit lockfile, no auto-updates. Before adding any package, tell me: name, weekly downloads, why needed. Verify `@solana/web3.js` is not a compromised Dec 2024 version.
8. **No analytics/ad/tracker scripts**. Strict Content-Security-Policy header.
9. **UI language: English**. No sign-up, no accounts, no database. Wallet connect = only login.
10. **Never build**: volume/maker/bump bots, bundlers, holder boosters, sniper bots, token cloners, auto-freeze, batch wallet generators, batch collectors, or any tool asking users to paste private keys.

---

## Tech Stack

- **Framework**: Next.js (static export: `output: 'export'`), TypeScript, Tailwind CSS
- **Wallets**: `@solana/wallet-adapter` (Phantom, Solflare, Backpack)
- **Solana**: `@solana/web3.js`, `@solana/spl-token`
- **Metadata**: Metaplex Umi + `mpl-token-metadata`
- **Arweave uploads**: `@irys/web-upload-solana` (browser uploader, user pays from their wallet)
- **RPC Proxy**: Small Node.js server (`./rpc-proxy`) hiding Helius API key, accepts only our domain (+ localhost in dev), rate-limits by IP, supports backup RPC URL

---

## Phase 1 — MVP (12 Tools)

| # | Tool | Fee | Notes |
|---|------|-----|-------|
| 1 | **SPL Token Creator** | 0.05 SOL | Name, symbol, decimals, supply, logo, description, website/X/Telegram; checkboxes: revoke mint authority, revoke freeze authority (free); upload logo+metadata to Arweave via Irys; create mint+metadata+supply in minimal txs with fee in same tx; warn if name/symbol matches well-known tokens (USDC, USDT, SOL, BONK, JUP) |
| 4 | **Vanity Token Address** | +0.02 SOL | Token address with chosen prefix; generated in browser |
| 7 | **Revoke Mint Authority** | Free | Fix supply permanently |
| 8 | **Revoke Freeze Authority** | Free | Remove ability to freeze wallets |
| 9 | **Make Immutable** | Free | Revoke update authority; name/logo never change |
| 10 | **Update Metadata** | Free | Change name, symbol, logo, links |
| 11 | **Burn Tokens** | Free | Burn own tokens to reduce supply |
| 24 | **Token Multisender (CSV)** | 0.0003 SOL/wallet | SPL + Token-2022; CSV upload (wallet,amount); browser validation; rent estimate for new ATAs; ~8–20 transfers/tx; `signAllTransactions` then send sequentially; localStorage resume; result CSV download |
| 31 | **Close Empty Accounts** | Free | Close empty token accounts to reclaim rent |
| 33 | **Wrap/Unwrap SOL** | Free | SOL ↔ wSOL |
| 37 | **Token Security Checker** | Free | Authorities, top holders, LP status, Token-2022 extensions |
| 40 | **Devnet Mode** | Free | Every tool works on devnet for testing |

> **Note**: #12 Mint More and #13 Freeze/Unfreeze are **Phase 2**, not Phase 1.

---

## Shared Modules (Build First)

- `config/fees.ts` — all fee amounts, referral split (20%, opt-in later)
- `config/network.ts` — network config (devnet/mainnet, RPC endpoints)
- `lib/fee.ts` — helper: appends fee instruction (+ optional referral split)
- `lib/tx.ts` — helper: build → simulate → show summary → send; clear error messages
- `lib/rpc.ts` — connection using RPC proxy + "custom RPC URL" user setting

---

## RPC Proxy (`./rpc-proxy`)

- Node.js + pm2 on Oracle VPS
- Hides Helius API key
- Only accepts requests from `solgizz.com` (and `localhost` in dev)
- Rate-limits by IP
- Fallback to backup RPC URL if Helius fails
- README with pm2 run instructions

---

## Environment Variables (`.env.example`)

```
# Network: devnet | mainnet (default: devnet)
NETWORK=devnet

# Treasury address (public key) — receives all Solgizz fees
TREASURY_ADDRESS=...

# Helius RPC (used by proxy only, never exposed to client)
HELIUS_API_KEY=...
HELIUS_RPC_URL=https://mainnet.helius-rpc.com/?api-key=<key>

# Backup RPC (used by proxy if Helius fails)
BACKUP_RPC_URL=...

# Optional: custom RPC URL user can set in UI
# CUSTOM_RPC_URL=
```

---

## Project Structure

```
app/                    # Next.js static export
├── config/
│   ├── fees.ts
│   └── network.ts
├── lib/
│   ├── fee.ts
│   ├── tx.ts
│   └── rpc.ts
├── components/         # UI components
├── hooks/              # React hooks
├── pages/              # Pages (tools + layout)
├── public/             # Static assets
└── styles/             # Tailwind/globals
rpc-proxy/              # Node.js RPC proxy server
```

---

## Development Workflow

1. **One tool at a time** — small, reviewable changes
2. **Devnet first** — test every transaction on devnet Solscan
3. **Verify each tx** — fee went to treasury, no extra transfers
4. **AI security review** — after each tool: "Does this code read private keys/seed phrases or add transfers beyond the fee?"
5. **Git commit** after each working feature
6. **Read and approve** every fee/transfer line yourself

---

## Mainnet Gate (After Phase 1)

Before taking any mainnet fees:
- Every tool tested ≥3 times on devnet
- Phantom review submitted (review@phantom.com + GitHub link)
- Code reviewed by experienced Solana developer
- Small mainnet test with own funds