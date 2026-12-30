# Security Policy

Solgizz is a free, open-source, **non-custodial** Solana toolkit. Protecting user wallets and transaction integrity is the highest priority of this project.

## Security Model

- **Zero private key handling:** Solgizz never asks for, stores, transmits, or signs with user private keys or seed phrases. All transactions are signed directly in the user's wallet via `signAndSendTransaction` where supported.
- **No server-side signing or database:** The frontend is a static Next.js export (`output: 'export'`). No user accounts, cookies, analytics, ads, or databases exist.
- **Pre-sign simulation & review:** Every transaction is simulated before opening the wallet, and a native `<dialog>` confirmation modal summarizes the action, estimated network fee, and account rent.
- **Strict browser headers:** Content-Security-Policy, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `X-Frame-Options: DENY` are configured in `app/public/_headers`.
- **Hardened optional RPC proxy:** `rpc-proxy/` enforces an `Origin` allowlist before CORS, rate-limits per IP, validates JSON-RPC batch size (`<= 20`) and `/jupiter/build` parameters, sets `nosniff`, disables `x-powered-by`, and redacts API keys from logs.
- **Pinned dependencies:** Exact dependency versions are pinned with a committed `package-lock.json`. `@solana/web3.js` is pinned to `1.99.0`.
- **Devnet by default:** `NEXT_PUBLIC_NETWORK` defaults to `devnet`. Mainnet is never the default.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `main` (latest) | Yes |

## Reporting a Vulnerability

If you discover a security issue, **please do not open a public GitHub issue** with exploit details.

Instead, report it privately via **GitHub Security Advisories** (**Security → Report a vulnerability** on this repository) with:
- A clear description of the vulnerability and potential impact
- Steps to reproduce (or a proof of concept)
- Any affected file paths, endpoints, or dependency versions

I aim to acknowledge valid reports promptly and work on a fix before public disclosure.
