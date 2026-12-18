import { useEffect, useMemo, useState } from 'react';
import type { GetStaticPaths, GetStaticProps } from 'next';
import { useRouter } from 'next/router';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { AddressLookupTableAccount, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, TransactionMessage, VersionedTransaction, LAMPORTS_PER_SOL } from '@solana/web3.js';
import Papa from 'papaparse';
import {
  AuthorityType, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, NATIVE_MINT,
  createAssociatedTokenAccountIdempotentInstruction, createSyncNativeInstruction,
  getAssociatedTokenAddress, getMint, getAccount, createCloseAccountInstruction,
  createSetAuthorityInstruction, createBurnInstruction, createTransferCheckedInstruction,
  createMintToCheckedInstruction, createFreezeAccountInstruction, createThawAccountInstruction,
  getExtensionTypes, getAccountLenForMint, ExtensionType, getTransferFeeConfig,
  getTransferFeeAmount, unpackAccount, createWithdrawWithheldTokensFromAccountsInstruction,
  createInitializeTransferFeeConfigInstruction, createInitializeMintInstruction,
  createMintToInstruction, getMintLen, getAccountLen,
  createInitializeMetadataPointerInstruction, createInitializeNonTransferableMintInstruction,
  createInitializeInterestBearingMintInstruction, createInitializeInstruction,
  createTransferCheckedWithFeeInstruction, calculateFee, getEpochFee,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import { fromWeb3JsPublicKey, toWeb3JsInstruction } from '@metaplex-foundation/umi-web3js-adapters';
import { fetchMetadataFromSeeds, findMetadataPda, updateV1 } from '@metaplex-foundation/mpl-token-metadata';
import { getUmi } from '@/lib/metaplex';
import { getFee } from '@/config/fees';
import bs58 from 'bs58';
import { Buffer } from 'buffer';
import BN from 'bn.js';
import { Raydium, TxVersion, DEVNET_PROGRAM_ID, CREATE_CPMM_POOL_PROGRAM, CREATE_CPMM_POOL_FEE_ACC } from '@raydium-io/raydium-sdk-v2';
import { Percent } from '@raydium-io/raydium-sdk-v2';
import { getNetwork } from '@/config/network';
import { SponsorSlot } from '@/components/SponsorSlot';
import { buildFeeInstructions } from '@/lib/fee';
import { sendAndConfirmWalletTx } from '@/lib/tx';
import { findVanityMintKeypair } from '@/lib/vanity';
import { validateRecipientCsv, formatCleanCsv, getSampleCsv, saveSnapshotHandoff, consumeSnapshotHandoff } from '@/lib/csv';
import { isPhase4Tool, Phase4Tools } from '@/components/tools/Phase4Tools';
import { ToolInfoSection } from '@/components/tools/ToolInfoSection';

type Tool = { slug: string; name: string; description: string; fee: string };
const tools: Tool[] = [
  { slug: 'vanity-address', name: 'Vanity Token Address', description: 'Find a mint address with a chosen prefix in this browser.', fee: '+0.02 SOL when creating a token' },
  { slug: 'revoke-mint', name: 'Revoke Mint Authority', description: 'Permanently remove the ability to mint more tokens.', fee: 'Free' },
  { slug: 'revoke-freeze', name: 'Revoke Freeze Authority', description: 'Permanently remove the ability to freeze token accounts.', fee: 'Free' },
  { slug: 'make-immutable', name: 'Make Immutable', description: 'Permanently remove the metadata update authority.', fee: 'Free' },
  { slug: 'update-metadata', name: 'Update Metadata', description: 'Update a token name, symbol, image URI, or description.', fee: 'Free' },
  { slug: 'burn-tokens', name: 'Burn Tokens', description: 'Burn tokens held by your connected wallet.', fee: 'Free' },
  { slug: 'token-multisender', name: 'Token Multisender (CSV)', description: 'Validate recipients and distribute SPL or Token-2022 tokens from a CSV.', fee: '0.0003 SOL/wallet' },
  { slug: 'close-empty-accounts', name: 'Close Empty Accounts', description: 'Close empty token accounts owned by your wallet to recover rent.', fee: 'Free' },
  { slug: 'wrap-unwrap-sol', name: 'Wrap / Unwrap SOL', description: 'Convert SOL to wrapped SOL or unwrap your wSOL.', fee: 'Free' },
  { slug: 'security-checker', name: 'Token Security Checker', description: 'Inspect mint authorities and largest token accounts using the selected RPC.', fee: 'Free' },
  { slug: 'devnet-mode', name: 'Devnet Mode', description: 'Use the configured devnet cluster to try supported tools before mainnet.', fee: 'Free' },
  { slug: 'mint-more', name: 'Mint More Tokens', description: 'Mint additional tokens when your wallet still holds the mint authority.', fee: 'Free' },
  { slug: 'freeze-unfreeze', name: 'Freeze / Unfreeze Account', description: 'Freeze or thaw a token account when you hold the mint freeze authority.', fee: 'Free' },
  { slug: 'rent-calculator', name: 'Rent & Fee Calculator', description: 'Estimate common Solana account rent and transaction fees from the active RPC.', fee: 'Free' },
  { slug: 'bulk-balance', name: 'Bulk Balance Checker', description: 'Check SOL balances for a CSV list of public wallet addresses.', fee: 'Free' },
  { slug: 'wallet-scope', name: 'Wallet Scope', description: 'View SOL balance, token accounts and recent signatures for a public address.', fee: 'Free' },
  { slug: 'holder-snapshot', name: 'Holder Snapshot', description: 'Export token account balances and aggregate them by wallet owner.', fee: 'Free' },
  { slug: 'sol-multisender', name: 'SOL Multisender (CSV)', description: 'Send SOL to wallet addresses from a validated CSV.', fee: '0.0003 SOL/wallet' },
  { slug: 'holder-airdrop', name: 'Holder Airdrop', description: 'Send tokens using a wallet,amount CSV exported from holder data.', fee: '0.0003 SOL/wallet' },
  { slug: 'tax-collector', name: 'Token-2022 Tax Collector', description: 'Withdraw withheld Token-2022 transfer fees when you hold the withdraw authority.', fee: 'Free' },
  { slug: 'tax-token-creator', name: 'Tax Token Creator', description: 'Create a Token-2022 transfer-fee mint with user-controlled authorities.', fee: '0.08 SOL' },
  { slug: 'token2022-creator', name: 'Token-2022 Creator', description: 'Create a Token-2022 mint with on-mint metadata and an optional extension.', fee: '0.08 SOL' },
  { slug: 'vanity-wallet', name: 'Vanity Wallet Generator (not offered)', description: 'This app does not generate wallet private keys.', fee: 'Not offered' },
  { slug: 'swap', name: 'Swap (Jupiter)', description: 'Swap tokens through Jupiter when SOL is one side of the pair.', fee: '0.10% of SOL side' },
  { slug: 'raydium-lp', name: 'Create Raydium CPMM Pool', description: 'Create and seed an immediately-open Raydium constant-product pool.', fee: '0.05 SOL' },
  { slug: 'add-remove-liquidity', name: 'Add / Remove Raydium Liquidity', description: 'Add tokens to, or withdraw liquidity from, a Raydium CPMM pool.', fee: 'Free' },
  { slug: 'meteora-lp', name: 'Create Meteora DLMM Pool', description: 'Create a Meteora DLMM pool and seed its first liquidity position.', fee: '0.05 SOL' },
  { slug: 'orca-lp', name: 'Create Orca Whirlpool', description: 'Create an Orca concentrated-liquidity pool and open an initial position.', fee: '0.05 SOL' },
  { slug: 'burn-lp', name: 'Burn Raydium CPMM LP Tokens', description: 'Permanently burn LP tokens to remove them from circulation.', fee: 'Free' },
  { slug: 'lp-fee-claim', name: 'Claim LP Fees', description: 'Claim available swap fees from Meteora DLMM and Orca Whirlpool positions.', fee: 'Free' },
  { slug: 'my-pools', name: 'My Pools', description: 'View Raydium, Meteora, and Orca liquidity positions held by your wallet.', fee: 'Free' },
  { slug: 'token-lock', name: 'Token Lock / Vesting', description: 'Create a wallet-controlled Streamflow token lock or vesting schedule.', fee: '0.1 SOL' },
  { slug: 'launchpad', name: 'Launchpad Create', description: 'Create on Pump.fun, Raydium LaunchLab, or letsBONK.fun without bundled buys.', fee: '0.03 SOL' },
  { slug: 'creator-fee-claim', name: 'Creator Fee Claim', description: 'Claim Pump.fun or LaunchLab creator fees.', fee: 'Free' },
  { slug: 'nft-creator', name: 'NFT Creator', description: 'Create a Metaplex NFT with Arweave image and metadata.', fee: '0.02 SOL' },
  { slug: 'nft-burn', name: 'NFT Burn', description: 'Permanently burn an NFT you own and recover account rent.', fee: 'Free' },
  { slug: 'nft-multisender', name: 'NFT Multisender', description: 'Send NFTs to CSV recipients in reviewed wallet-signed batches.', fee: '0.0005 SOL/NFT' },
  { slug: 'token-incinerator', name: 'Token Incinerator', description: 'Burn your full SPL balance and close its token account.', fee: 'Free' },
  { slug: 'claim-center', name: 'Claim Center', description: 'Scan wallet accounts for supported rent and fee claims.', fee: 'Free' },
];

export default function ToolPage({ slug }: { slug: string }) {
  return isPhase4Tool(slug) ? <Phase4Tools slug={slug} /> : <ExistingToolPage slug={slug} />;
}

function ExistingToolPage({ slug }: { slug: string }) {
  const router = useRouter();
  const tool = useMemo(() => tools.find((item) => item.slug === slug)!, [slug]);
  const { connection } = useConnection();
  const wallet = useWallet();
  const [mintText, setMintText] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<'wrap' | 'unwrap'>('wrap');
  const [csv, setCsv] = useState('');
  const [tokenProgram, setTokenProgram] = useState<'spl'|'token-2022'>('spl');
  const [grossUpTransferFee, setGrossUpTransferFee] = useState(false);
  const [snapshotAirdropCsv, setSnapshotAirdropCsv] = useState('');
  const [metadataName, setMetadataName] = useState('');
  const [metadataSymbol, setMetadataSymbol] = useState('');
  const [metadataUri, setMetadataUri] = useState('');
  const [resultsCsv, setResultsCsv] = useState('');
  const [vanityPrefix, setVanityPrefix] = useState('');
  const [launchPackPrefix, setLaunchPackPrefix] = useState('');
  const [launchPackKeypair, setLaunchPackKeypair] = useState<Keypair | null>(null);
  const [launchPackSearching, setLaunchPackSearching] = useState(false);
  const [accountText, setAccountText] = useState('');
  const [actionMode, setActionMode] = useState<'freeze' | 'thaw'>('freeze');
  const [decimals, setDecimals] = useState('9');
  const [taxBps, setTaxBps] = useState('100');
  const [maxTransferFee, setMaxTransferFee] = useState('1');
  const [extensionMode, setExtensionMode] = useState<'basic' | 'non-transferable' | 'interest-bearing'>('basic');
  const [interestRate, setInterestRate] = useState('0');
  const [outputMintText, setOutputMintText] = useState('');
  const [slippageBps, setSlippageBps] = useState('50');
  const [mintBText, setMintBText] = useState('');
  const [amountB, setAmountB] = useState('');
  const [poolIdText, setPoolIdText] = useState('');
  const [liquidityAction, setLiquidityAction] = useState<'add' | 'remove'>('add');
  const [initialPrice, setInitialPrice] = useState('1');
  const [binStep, setBinStep] = useState('25');
  const [poolFeeBps, setPoolFeeBps] = useState('25');
  const [tickSpacing, setTickSpacing] = useState('64');
  const [positionWidth, setPositionWidth] = useState('10');
  const [recipientText, setRecipientText] = useState('');
  const [lockStart, setLockStart] = useState('');
  const [lockEnd, setLockEnd] = useState('');
  const [releasePeriod, setReleasePeriod] = useState('86400');
  const [lockMode, setLockMode] = useState<'lock' | 'vesting'>('lock');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSnapshotAirdropCsv('');
    setResultsCsv('');
    setStatus('');
    if (slug === 'holder-airdrop' || slug === 'token-multisender') {
      const handoff = consumeSnapshotHandoff();
      if (handoff) {
        setMintText(handoff.mint);
        setCsv(handoff.csv);
        setStatus('Loaded holder snapshot list. Review rows below before sending.');
      }
    }
  }, [slug]);

  const isCsvTool = ['token-multisender', 'sol-multisender', 'holder-airdrop', 'bulk-balance'].includes(slug);
  const csvPreview = useMemo(() => {
    if (!isCsvTool || !csv.trim()) return null;
    return validateRecipientCsv(csv, {
      requireAmount: slug !== 'bulk-balance',
      maxRows: slug === 'bulk-balance' ? 500 : 5000,
      selfPublicKey: slug === 'sol-multisender' ? wallet.publicKey : null,
    });
  }, [isCsvTool, csv, slug, wallet.publicKey]);

  async function findLaunchPackMint() {
    setLaunchPackSearching(true);
    setLaunchPackKeypair(null);
    setStatus('Searching locally in this browser for your Launch Pack vanity mint…');
    try {
      const candidate = await findVanityMintKeypair(launchPackPrefix);
      setLaunchPackKeypair(candidate);
      setStatus(`Launch Pack vanity mint found: ${candidate.publicKey.toBase58()} (included in 0.08 SOL Launch Pack).`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Vanity search failed.');
    } finally {
      setLaunchPackSearching(false);
    }
  }

  async function run() {
    if (slug === 'devnet-mode') {
      setStatus('Network is set by NEXT_PUBLIC_NETWORK. The safe default is devnet; restart the app after changing it.');
      return;
    }
    if (slug === 'vanity-wallet') {
      setStatus('This tool is not offered. Generating a vanity wallet requires creating and exporting a private key, which this application never handles. Use a wallet provider to create wallets instead.');
      return;
    }
    if (slug === 'vanity-address') {
      const prefix = vanityPrefix.trim();
      if (!/^[1-9A-HJ-NP-Za-km-z]{1,2}$/.test(prefix)) { setStatus('Enter a 1 or 2 character base58 prefix.'); return; }
      window.location.href = `/tools/token-creator/?vanityPrefix=${encodeURIComponent(prefix)}`;
      return;
    }
    if (slug === 'security-checker') {
      try {
        const mint = new PublicKey(mintText.trim());
        const mintAccount = await connection.getAccountInfo(mint);
        if (!mintAccount || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(mintAccount.owner.toBase58())) throw new Error('Address is not an SPL or Token-2022 mint.');
        const info = await getMint(connection, mint, 'confirmed', mintAccount.owner);
        const largest = await connection.getTokenLargestAccounts(mint);
        const top = largest.value.slice(0, 10).map((x, i) => `${i + 1}. ${x.address.toBase58()} — ${x.uiAmountString}`).join('\n');
        const extensions = getExtensionTypes(info.tlvData).map((extension) => ExtensionType[extension]);
        setStatus(`Mint: ${mint.toBase58()}\nProgram: ${mintAccount.owner.toBase58() === TOKEN_2022_PROGRAM_ID.toBase58() ? 'Token-2022' : 'SPL Token'}\nDecimals: ${info.decimals}\nSupply: ${info.supply.toString()}\nMint authority: ${info.mintAuthority?.toBase58() ?? 'Revoked'}\nFreeze authority: ${info.freezeAuthority?.toBase58() ?? 'Revoked'}\nMint extensions: ${extensions.length ? extensions.join(', ') : 'None'}\nLargest token accounts (not necessarily distinct holders):\n${top}\nLP status is not checked.`);
      } catch (e) { setStatus(e instanceof Error ? e.message : 'Token check failed.'); }
      return;
    }
    if (slug === 'rent-calculator') {
      try {
        const [mintRent, tokenAccountRent, ataRent] = await Promise.all([
          connection.getMinimumBalanceForRentExemption(82),
          connection.getMinimumBalanceForRentExemption(165),
          connection.getMinimumBalanceForRentExemption(165),
        ]);
        setStatus(`Current RPC rent estimates\nLegacy mint account (82 bytes): ${(mintRent / LAMPORTS_PER_SOL).toFixed(6)} SOL\nSPL token account (165 bytes): ${(tokenAccountRent / LAMPORTS_PER_SOL).toFixed(6)} SOL\nAssociated token account (165 bytes): ${(ataRent / LAMPORTS_PER_SOL).toFixed(6)} SOL\n\nToken-2022 extensions can change account sizes and rent. Network fees vary by transaction; use the wallet prompt for the final estimate.`);
      } catch (e) { setStatus(e instanceof Error ? e.message : 'Could not estimate rent.'); }
      return;
    }
    if (slug === 'bulk-balance') {
      try {
        const parsed = Papa.parse<string[]>(csv.trim(), { skipEmptyLines: true });
        const rows = parsed.data.map((row) => row[0]?.trim()).filter((value) => !!value && value.toLowerCase() !== 'wallet');
        if (parsed.errors.length || !rows.length || rows.length > 500) throw new Error('Paste a CSV with up to 500 wallet addresses, one per row.');
        const owners = rows.map((address, i) => { try { const key = new PublicKey(address); if (!PublicKey.isOnCurve(key.toBytes())) throw new Error(); return key; } catch { throw new Error(`Invalid wallet address on row ${i + 1}.`); } });
        const unique = [...new Map(owners.map((key) => [key.toBase58(), key])).values()];
        const results: string[] = ['wallet,sol_balance'];
        for (let i = 0; i < unique.length; i += 100) {
          const batch = unique.slice(i, i + 100);
          const infos = await connection.getMultipleAccountsInfo(batch, 'confirmed');
          infos.forEach((info, j) => results.push(`${batch[j].toBase58()},${((info?.lamports || 0) / LAMPORTS_PER_SOL).toFixed(9)}`));
        }
        setResultsCsv(results.join('\n'));
        setStatus(`Checked ${unique.length} unique wallet address(es).`);
      } catch (e) { setStatus(e instanceof Error ? e.message : 'Balance lookup failed.'); }
      return;
    }
    if (slug === 'wallet-scope') {
      try {
        const owner = new PublicKey(mintText.trim());
        const [lamports, spl, token2022, signatures] = await Promise.all([
          connection.getBalance(owner, 'confirmed'),
          connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }, 'confirmed'),
          connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }, 'confirmed'),
          connection.getSignaturesForAddress(owner, { limit: 20 }, 'confirmed'),
        ]);
        const tokenLines = [...spl.value, ...token2022.value].slice(0, 100).map(({ pubkey, account }) => {
          const data = account.data as any; const info = data.parsed?.info;
          return `${info?.mint ?? 'unknown'} — ${info?.tokenAmount?.uiAmountString ?? '0'} (${pubkey.toBase58()})`;
        });
        setStatus(`Wallet: ${owner.toBase58()}\nSOL: ${(lamports / LAMPORTS_PER_SOL).toFixed(9)}\nToken accounts: ${spl.value.length + token2022.value.length}${spl.value.length + token2022.value.length > 100 ? ' (first 100 shown)' : ''}\n${tokenLines.join('\n') || 'No token accounts'}\n\nRecent signatures: ${signatures.length}\n${signatures.map((item) => `${item.signature} — ${item.err ? 'failed' : item.confirmationStatus ?? 'submitted'}`).join('\n')}`);
      } catch (e) { setStatus(e instanceof Error ? e.message : 'Wallet lookup failed.'); }
      return;
    }
    if (slug === 'holder-snapshot') {
      try {
        const mint = new PublicKey(mintText.trim());
        const mintAccount = await connection.getAccountInfo(mint, 'confirmed');
        if (!mintAccount || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(mintAccount.owner.toBase58())) throw new Error('Address is not a supported token mint.');
        const info = await getMint(connection, mint, 'confirmed', mintAccount.owner);
        const accounts = await connection.getParsedProgramAccounts(mintAccount.owner, { filters: [{ memcmp: { offset: 0, bytes: mint.toBase58() } }] });
        const holdings = new Map<string, bigint>();
        for (const { account } of accounts) {
          const parsed = (account.data as any)?.parsed?.info;
          if (!parsed?.owner || !parsed?.tokenAmount?.amount) continue;
          const owner = String(parsed.owner);
          holdings.set(owner, (holdings.get(owner) ?? 0n) + BigInt(parsed.tokenAmount.amount));
        }
        const ranked = [...holdings.entries()].sort((a, b) => a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0);
        setResultsCsv(['wallet,amount,share_percent', ...ranked.map(([owner, amount]) => `${owner},${formatUnits(amount.toString(), info.decimals)},${info.supply === 0n ? '0' : (Number(amount * 1_000_000n / info.supply) / 10_000).toFixed(4)}`)].join('\n'));
        const positiveHolders = ranked.filter(([, amt]) => amt > 0n);
        setSnapshotAirdropCsv(['wallet,amount', ...positiveHolders.map(([owner, amt]) => `${owner},${formatUnits(amt.toString(), info.decimals)}`)].join('\n'));
        setStatus(`Snapshot contains ${ranked.length} unique wallet owners (${positiveHolders.length} non-zero) from ${accounts.length} token accounts. Amounts are formatted in token units. RPC providers may limit large account scans; this result is only as complete as the selected RPC response.`);
      } catch (e) { setStatus(e instanceof Error ? e.message : 'Holder snapshot failed.'); }
      return;
    }
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) { setStatus('Connect a transaction signing wallet first.'); return; }
    setBusy(true); setStatus('');
    try {
      const mint = ['wrap-unwrap-sol', 'tax-token-creator', 'token2022-creator', 'swap'].includes(slug) ? NATIVE_MINT : new PublicKey(mintText.trim());
      let signature = '';
      if (slug === 'revoke-mint' || slug === 'revoke-freeze') {
        const program = (await connection.getAccountInfo(mint))?.owner;
        if (!program || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(program.toBase58())) throw new Error('Address is not a supported token mint.');
        const mintInfo = await getMint(connection, mint, 'confirmed', program);
        const authority = slug === 'revoke-mint' ? mintInfo.mintAuthority : mintInfo.freezeAuthority;
        if (!authority) throw new Error('This authority has already been revoked.');
        if (!authority.equals(wallet.publicKey)) throw new Error('The connected wallet is not the current authority.');
        const ix = createSetAuthorityInstruction(mint, wallet.publicKey, slug === 'revoke-mint' ? AuthorityType.MintTokens : AuthorityType.FreezeAccount, null, [], program);
        signature = await submit([ix], slug === 'revoke-mint' ? 'Revoke mint authority' : 'Revoke freeze authority');
      } else if (slug === 'mint-more') {
        const program = (await connection.getAccountInfo(mint))?.owner;
        if (!program || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(program.toBase58())) throw new Error('Address is not a supported token mint.');
        const mintInfo = await getMint(connection, mint, 'confirmed', program);
        if (!mintInfo.mintAuthority?.equals(wallet.publicKey)) throw new Error('Connected wallet is not the current mint authority.');
        const raw = parseUnits(amount, mintInfo.decimals);
        if (raw <= 0n) throw new Error('Enter an amount greater than zero.');
        const destination = await getAssociatedTokenAddress(mint, wallet.publicKey, false, program);
        const instructions = [createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, destination, wallet.publicKey, mint, program), createMintToCheckedInstruction(mint, destination, wallet.publicKey, raw, mintInfo.decimals, [], program)];
        signature = await submit(instructions, `Mint ${amount} tokens to your connected wallet`);
      } else if (slug === 'freeze-unfreeze') {
        const tokenAccount = new PublicKey(accountText.trim());
        const program = (await connection.getAccountInfo(tokenAccount))?.owner;
        if (!program || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(program.toBase58())) throw new Error('Address is not a supported token account.');
        const account = await getAccount(connection, tokenAccount, 'confirmed', program);
        const mintInfo = await getMint(connection, account.mint, 'confirmed', program);
        if (!mintInfo.freezeAuthority?.equals(wallet.publicKey)) throw new Error('Connected wallet is not this mint’s freeze authority.');
        if (actionMode === 'freeze' && account.isFrozen) throw new Error('This token account is already frozen.');
        if (actionMode === 'thaw' && !account.isFrozen) throw new Error('This token account is not frozen.');
        const ix = actionMode === 'freeze' ? createFreezeAccountInstruction(tokenAccount, account.mint, wallet.publicKey, [], program) : createThawAccountInstruction(tokenAccount, account.mint, wallet.publicKey, [], program);
        signature = await submit([ix], `${actionMode === 'freeze' ? 'Freeze' : 'Unfreeze'} token account ${tokenAccount.toBase58()}`);
      } else if (slug === 'burn-tokens') {
        const program = (await connection.getAccountInfo(mint))?.owner;
        if (!program || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(program.toBase58())) throw new Error('Address is not a supported token mint.');
        const mintInfo = await getMint(connection, mint, 'confirmed', program);
        const ata = await getAssociatedTokenAddress(mint, wallet.publicKey, false, program);
        const account = await getAccount(connection, ata, 'confirmed', program);
        const raw = parseUnits(amount, mintInfo.decimals);
        if (raw <= 0n || raw > account.amount) throw new Error('Enter an amount available in your token account.');
        signature = await submit([createBurnInstruction(ata, mint, wallet.publicKey, raw, [], program)], 'Burn tokens');
      } else if (slug === 'wrap-unwrap-sol') {
        const ata = await getAssociatedTokenAddress(NATIVE_MINT, wallet.publicKey);
        if (mode === 'wrap') {
          const lamports = Math.round(Number(amount) * 1e9);
          if (!Number.isSafeInteger(lamports) || lamports <= 0) throw new Error('Enter a positive SOL amount.');
          const ix = [createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, ata, wallet.publicKey, NATIVE_MINT), SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: ata, lamports }), createSyncNativeInstruction(ata)];
          signature = await submit(ix, 'Wrap SOL');
        } else {
          const account = await getAccount(connection, ata).catch(() => null);
          if (!account || account.amount === 0n) throw new Error('No wrapped SOL is available to unwrap.');
          signature = await submit([createCloseAccountInstruction(ata, wallet.publicKey, wallet.publicKey)], 'Unwrap all wSOL');
        }
      } else if (slug === 'close-empty-accounts') {
        const program = (mintText.trim().toLowerCase() === 'token-2022') ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
        const accounts = await connection.getTokenAccountsByOwner(wallet.publicKey, { programId: program });
        const empty: PublicKey[] = [];
        for (const item of accounts.value) {
          const acc = await getAccount(connection, item.pubkey, 'confirmed', program);
          if (acc.amount === 0n && !acc.isNative) empty.push(item.pubkey);
        }
        if (!empty.length) throw new Error('No empty token accounts were found.');
        for (let i = 0; i < empty.length; i += 8) {
          const batch = empty.slice(i, i + 8).map((address) => createCloseAccountInstruction(address, wallet.publicKey!, wallet.publicKey!, [], program));
          signature = await submit(batch, `Close ${batch.length} empty token account(s)`);
        }
      } else if (slug === 'make-immutable' || slug === 'update-metadata') {
        const umi = getUmi(connection.rpcEndpoint, wallet);
        const umiMint = fromWeb3JsPublicKey(mint);
        const metadataAddress = findMetadataPda(umi, { mint: umiMint });
        const metadata = await fetchMetadataFromSeeds(umi, { mint: umiMint });
        if (metadata.updateAuthority !== umi.identity.publicKey) throw new Error('Connected wallet is not the metadata update authority.');
        if (!metadata.isMutable) throw new Error('This token metadata is already immutable.');
        const builder = updateV1(umi, {
          mint: umiMint,
          metadata: metadataAddress,
          authority: umi.identity,
          payer: umi.payer,
          ...(slug === 'make-immutable' ? { isMutable: false } : {
            data: {
              name: metadataName.trim() || metadata.name.trim(),
              symbol: metadataSymbol.trim() || metadata.symbol.trim(),
              uri: metadataUri.trim() || metadata.uri.trim(),
              sellerFeeBasisPoints: metadata.sellerFeeBasisPoints,
              creators: metadata.creators,
            },
          }),
        });
        signature = await submit([toWeb3JsInstruction(builder.getInstructions()[0])], slug === 'make-immutable' ? 'Permanently make token metadata immutable' : 'Update token metadata');
      } else if (slug === 'token-multisender') {
        await sendCsv();
        return;
      } else if (slug === 'sol-multisender') {
        await sendSolCsv();
        return;
      } else if (slug === 'holder-airdrop') {
        await sendCsv();
        return;
      } else if (slug === 'swap') {
        await executeSwap();
        return;
      } else if (slug === 'raydium-lp') {
        await createRaydiumPool();
        return;
      } else if (slug === 'add-remove-liquidity') {
        await manageRaydiumLiquidity();
        return;
      } else if (slug === 'meteora-lp') {
        await createMeteoraPool();
        return;
      } else if (slug === 'orca-lp') {
        await createOrcaPool();
        return;
      } else if (slug === 'burn-lp') {
        await burnRaydiumLp();
        return;
      } else if (slug === 'lp-fee-claim') {
        await claimLiquidityFees();
        return;
      } else if (slug === 'my-pools') {
        await loadMyPools();
        return;
      } else if (slug === 'token-lock') {
        await createTokenLock();
        return;
      } else if (slug === 'tax-collector') {
        const program = TOKEN_2022_PROGRAM_ID;
        const mintInfo = await getMint(connection, mint, 'confirmed', program);
        const feeConfig = getTransferFeeConfig(mintInfo);
        if (!feeConfig) throw new Error('This mint has no Token-2022 transfer fee configuration.');
        if (!feeConfig.withdrawWithheldAuthority.equals(wallet.publicKey)) throw new Error('Connected wallet is not the transfer-fee withdraw authority.');
        const destination = await getAssociatedTokenAddress(mint, wallet.publicKey, false, program);
        const destinationInfo = await connection.getAccountInfo(destination, 'confirmed');
        const ataIx = destinationInfo ? [] : [createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, destination, wallet.publicKey, mint, program)];
        const accountInfos = await connection.getProgramAccounts(program, { filters: [{ memcmp: { offset: 0, bytes: mint.toBase58() } }] });
        const sources = accountInfos.flatMap(({ pubkey, account }) => {
          try {
            const parsed = unpackAccount(pubkey, account, program);
            const withheld = getTransferFeeAmount(parsed)?.withheldAmount ?? 0n;
            return withheld > 0n ? [pubkey] : [];
          } catch { return []; }
        });
        if (!sources.length) throw new Error('No token accounts with withheld transfer fees were found for this mint.');
        let lastSignature = '';
        for (let i = 0; i < sources.length; i += 8) {
          const batch = sources.slice(i, i + 8);
          const instructions = [...(i === 0 ? ataIx : []), createWithdrawWithheldTokensFromAccountsInstruction(mint, destination, wallet.publicKey, [], batch, program)];
          lastSignature = await submit(instructions, `Withdraw withheld transfer fees from ${batch.length} token account(s)`, { rentLamports: i === 0 && !destinationInfo ? await connection.getMinimumBalanceForRentExemption(getAccountLenForMint(mintInfo)) : 0 });
        }
        signature = lastSignature;
      } else if (slug === 'tax-token-creator') {
        const decimalCount = Number(decimals);
        const basisPoints = Number(taxBps);
        if (!Number.isInteger(decimalCount) || decimalCount < 0 || decimalCount > 9) throw new Error('Decimals must be an integer from 0 to 9.');
        if (!Number.isInteger(basisPoints) || basisPoints < 1 || basisPoints > 10000) throw new Error('Transfer fee must be between 0.01% and 100%.');
        const initialSupply = parseUnits(amount, decimalCount);
        if (initialSupply <= 0n) throw new Error('Enter an initial supply greater than zero.');
        const maxFeeRaw = parseUnits(maxTransferFee, decimalCount);
        if (maxFeeRaw <= 0n) throw new Error('Maximum transfer fee must be greater than zero.');
        if (launchPackPrefix.trim() && !launchPackKeypair) throw new Error('Find your Launch Pack vanity mint address first, or clear the prefix.');
        const newMint = launchPackKeypair || Keypair.generate();
        const mintSpace = getMintLen([ExtensionType.TransferFeeConfig]);
        const accountSpace = getAccountLen([ExtensionType.TransferFeeAmount, ExtensionType.ImmutableOwner]);
        const [mintRent, accountRent] = await Promise.all([
          connection.getMinimumBalanceForRentExemption(mintSpace),
          connection.getMinimumBalanceForRentExemption(accountSpace),
        ]);
        const destination = await getAssociatedTokenAddress(newMint.publicKey, wallet.publicKey, false, TOKEN_2022_PROGRAM_ID);
        const ix = [
          SystemProgram.createAccount({ fromPubkey: wallet.publicKey, newAccountPubkey: newMint.publicKey, lamports: mintRent, space: mintSpace, programId: TOKEN_2022_PROGRAM_ID }),
          createInitializeTransferFeeConfigInstruction(newMint.publicKey, wallet.publicKey, wallet.publicKey, basisPoints, maxFeeRaw, TOKEN_2022_PROGRAM_ID),
          createInitializeMintInstruction(newMint.publicKey, decimalCount, wallet.publicKey, null, TOKEN_2022_PROGRAM_ID),
          createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, destination, wallet.publicKey, newMint.publicKey, TOKEN_2022_PROGRAM_ID),
          createMintToInstruction(newMint.publicKey, destination, wallet.publicKey, initialSupply, [], TOKEN_2022_PROGRAM_ID),
        ];
        signature = await submit(ix, `Create Token-2022 transfer-fee mint ${newMint.publicKey.toBase58()} and mint ${amount} tokens to your wallet${launchPackKeypair ? ' (Launch Pack: vanity included)' : ''}`, { feeLamports: getFee('TAX_TOKEN_CREATOR'), rentLamports: mintRent + accountRent, partialSigners: [newMint] });
        setLaunchPackKeypair(null);
      } else if (slug === 'token2022-creator') {
        const decimalCount = Number(decimals);
        if (!Number.isInteger(decimalCount) || decimalCount < 0 || decimalCount > 9) throw new Error('Decimals must be an integer from 0 to 9.');
        if (!metadataName.trim() || !metadataSymbol.trim()) throw new Error('Enter a token name and symbol.');
        if (new TextEncoder().encode(metadataName.trim()).length > 32 || new TextEncoder().encode(metadataSymbol.trim()).length > 10 || new TextEncoder().encode(metadataUri.trim()).length > 150) throw new Error('Name must be at most 32 bytes, symbol 10 bytes, and URI 150 bytes.');
        const initialSupply = amount.trim() ? parseUnits(amount, decimalCount) : 0n;
        if (initialSupply < 0n) throw new Error('Initial supply cannot be negative.');
        const rate = Number(interestRate);
        if (extensionMode === 'interest-bearing' && (!Number.isInteger(rate) || rate < -10000 || rate > 10000)) throw new Error('Interest rate must be an integer from -10000 to 10000 basis points.');
        if (launchPackPrefix.trim() && !launchPackKeypair) throw new Error('Find your Launch Pack vanity mint address first, or clear the prefix.');
        const newMint = launchPackKeypair || Keypair.generate();
        const extensions = [ExtensionType.MetadataPointer, ExtensionType.TokenMetadata];
        if (extensionMode === 'non-transferable') extensions.push(ExtensionType.NonTransferable);
        if (extensionMode === 'interest-bearing') extensions.push(ExtensionType.InterestBearingConfig);
        const metadataBytes = 32 + 32 + 4 + new TextEncoder().encode(metadataName.trim()).length + 4 + new TextEncoder().encode(metadataSymbol.trim()).length + 4 + new TextEncoder().encode(metadataUri.trim()).length + 4;
        const mintSpace = getMintLen(extensions, { [ExtensionType.TokenMetadata]: metadataBytes });
        const mintRent = await connection.getMinimumBalanceForRentExemption(mintSpace);
        const ataSpace = getAccountLen(extensionMode === 'non-transferable' ? [ExtensionType.NonTransferableAccount, ExtensionType.ImmutableOwner] : [ExtensionType.ImmutableOwner]);
        const accountRent = await connection.getMinimumBalanceForRentExemption(ataSpace);
        const destination = await getAssociatedTokenAddress(newMint.publicKey, wallet.publicKey, false, TOKEN_2022_PROGRAM_ID);
        const ix = [
          SystemProgram.createAccount({ fromPubkey: wallet.publicKey, newAccountPubkey: newMint.publicKey, lamports: mintRent, space: mintSpace, programId: TOKEN_2022_PROGRAM_ID }),
          createInitializeMetadataPointerInstruction(newMint.publicKey, wallet.publicKey, newMint.publicKey, TOKEN_2022_PROGRAM_ID),
          ...(extensionMode === 'non-transferable' ? [createInitializeNonTransferableMintInstruction(newMint.publicKey, TOKEN_2022_PROGRAM_ID)] : []),
          ...(extensionMode === 'interest-bearing' ? [createInitializeInterestBearingMintInstruction(newMint.publicKey, wallet.publicKey, rate, TOKEN_2022_PROGRAM_ID)] : []),
          createInitializeMintInstruction(newMint.publicKey, decimalCount, wallet.publicKey, null, TOKEN_2022_PROGRAM_ID),
          createInitializeInstruction({ programId: TOKEN_2022_PROGRAM_ID, metadata: newMint.publicKey, updateAuthority: wallet.publicKey, mint: newMint.publicKey, mintAuthority: wallet.publicKey, name: metadataName.trim(), symbol: metadataSymbol.trim(), uri: metadataUri.trim() }),
          createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, destination, wallet.publicKey, newMint.publicKey, TOKEN_2022_PROGRAM_ID),
          ...(initialSupply > 0n ? [createMintToInstruction(newMint.publicKey, destination, wallet.publicKey, initialSupply, [], TOKEN_2022_PROGRAM_ID)] : []),
        ];
        const feature = extensionMode === 'basic' ? 'metadata pointer' : extensionMode;
        signature = await submit(ix, `Create Token-2022 ${feature} mint ${newMint.publicKey.toBase58()}${initialSupply > 0n ? ` and mint ${amount} tokens to your wallet` : ''}${launchPackKeypair ? ' (Launch Pack: vanity included)' : ''}`, { feeLamports: getFee('TOKEN2022_CREATOR'), rentLamports: mintRent + (initialSupply > 0n ? accountRent : 0), partialSigners: [newMint] });
        setLaunchPackKeypair(null);
      }
      setStatus(`Confirmed: ${signature}`);
    } catch (e) { setStatus(e instanceof Error ? e.message : 'The action failed.'); }
    finally { setBusy(false); }
  }

  async function sendCsv() {
    if (!wallet.publicKey || !wallet.signAllTransactions) throw new Error('This wallet does not support signing transaction batches.');
    const validation = validateRecipientCsv(csv, { requireAmount: true, maxRows: 5000 });
    if (!validation.rows.length) throw new Error('Upload a CSV with wallet,amount columns and at least one recipient.');
    if (validation.invalidCount > 0) throw new Error(`Fix or remove ${validation.invalidCount} invalid CSV row(s) shown in red before sending.`);
    const recipients = validation.validRows.map((row) => ({ owner: new PublicKey(row.wallet), value: row.amount }));
    if (recipients.length > 5000) throw new Error('Maximum 5,000 recipients per run.');
    const mint = new PublicKey(mintText.trim());
    const mintAccountInfo = await connection.getAccountInfo(mint, 'confirmed');
    const detectedOwner = mintAccountInfo?.owner.toBase58();
    const programId = detectedOwner === TOKEN_2022_PROGRAM_ID.toBase58()
      ? TOKEN_2022_PROGRAM_ID
      : detectedOwner === TOKEN_PROGRAM_ID.toBase58()
        ? TOKEN_PROGRAM_ID
        : (tokenProgram === 'spl' ? TOKEN_PROGRAM_ID : TOKEN_2022_PROGRAM_ID);
    const mintInfo = await getMint(connection, mint, 'confirmed', programId);
    const mintExtensions = getExtensionTypes(mintInfo.tlvData);
    const unsupported = [ExtensionType.TransferHook, ExtensionType.NonTransferable, ExtensionType.ConfidentialTransferMint].filter((extension) => mintExtensions.includes(extension));
    if (unsupported.length) throw new Error(`This mint uses extensions that cannot be batch-airdropped here: ${unsupported.map((extension) => ExtensionType[extension]).join(', ')}. No transactions were sent.`);
    const transferFeeConfig = programId.equals(TOKEN_2022_PROGRAM_ID) ? getTransferFeeConfig(mintInfo) : null;
    const activeTransferFee = transferFeeConfig ? getEpochFee(transferFeeConfig, BigInt((await connection.getEpochInfo('confirmed')).epoch)) : null;
    const source = await getAssociatedTokenAddress(mint, wallet.publicKey, false, programId);
    const sourceAccount = await getAccount(connection, source, 'confirmed', programId);

    const computeGrossAmount = (targetNet: bigint): { sent: bigint; fee: bigint; net: bigint } => {
      if (!activeTransferFee || activeTransferFee.transferFeeBasisPoints === 0 || activeTransferFee.maximumFee === 0n) {
        return { sent: targetNet, fee: 0n, net: targetNet };
      }
      if (!grossUpTransferFee) {
        const fee = calculateFee(activeTransferFee, targetNet);
        return { sent: targetNet, fee, net: targetNet - fee };
      }
      const bps = BigInt(activeTransferFee.transferFeeBasisPoints);
      if (bps >= 10_000n) throw new Error('Cannot gross up a 100% transfer-fee mint.');
      const cappedCandidate = targetNet + activeTransferFee.maximumFee;
      const cappedFee = calculateFee(activeTransferFee, cappedCandidate);
      let sent = cappedCandidate - cappedFee >= targetNet
        ? cappedCandidate
        : (targetNet * 10_000n + (10_000n - bps - 1n)) / (10_000n - bps);
      while (sent - calculateFee(activeTransferFee, sent) < targetNet) sent += 1n;
      while (sent > targetNet && (sent - 1n) - calculateFee(activeTransferFee, sent - 1n) >= targetNet) sent -= 1n;
      const fee = calculateFee(activeTransferFee, sent);
      return { sent, fee, net: sent - fee };
    };

    const transferPlan = recipients.map(({ value }, i) => {
      const target = parseUnits(value, mintInfo.decimals);
      if (target <= 0n) throw new Error(`Amount on CSV row ${i + 1} must be greater than zero.`);
      return computeGrossAmount(target);
    });

    const progressKey = 'solgizz-multisender-progress';
    let initialCompleted = 0;
    let signatures: string[] = [];
    try {
      const saved = JSON.parse(localStorage.getItem(progressKey) || 'null');
      if (saved?.mint === mint.toBase58() && saved?.csv === csv.trim()) {
        initialCompleted = Math.min(Number(saved.completed) || 0, recipients.length);
        signatures = Array.isArray(saved.signatures) ? saved.signatures : [];
      }
    } catch { localStorage.removeItem(progressKey); }

    const remainingCount = recipients.length - initialCompleted;
    if (remainingCount <= 0) throw new Error('All recipients in this CSV are already marked complete.');
    const totalToSend = transferPlan.slice(initialCompleted).reduce((sum, item) => sum + item.sent, 0n);
    const totalTaxFee = transferPlan.slice(initialCompleted).reduce((sum, item) => sum + item.fee, 0n);
    const totalNetDelivered = transferPlan.slice(initialCompleted).reduce((sum, item) => sum + item.net, 0n);
    if (totalToSend > sourceAccount.amount) throw new Error(`Your token balance is insufficient. Need ${formatUnits(totalToSend.toString(), mintInfo.decimals)} tokens (including transfer fees if grossed up).`);

    const treasury = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    if (!treasury) throw new Error('Treasury address is not configured.');
    const treasuryKey = new PublicKey(treasury);
    const BATCH_SIZE = 8;
    const WAVE_TX_LIMIT = 20;

    setStatus('Checking existing recipient token accounts…');
    const destinations = await Promise.all(
      recipients.slice(initialCompleted).map((r) => getAssociatedTokenAddress(mint, r.owner, false, programId))
    );
    let newAccounts = 0;
    for (let i = 0; i < destinations.length; i += 100) {
      const infos = await connection.getMultipleAccountsInfo(destinations.slice(i, i + 100), 'confirmed');
      newAccounts += infos.filter((info) => !info).length;
    }

    const totalBatches = Math.ceil(remainingCount / BATCH_SIZE);
    const rentPerAta = await connection.getMinimumBalanceForRentExemption(getAccountLenForMint(mintInfo));
    const rent = (newAccounts * rentPerAta) / LAMPORTS_PER_SOL;
    const appFee = remainingCount * 0.0003;
    const networkFee = totalBatches * 0.000005;
    const taxNote = activeTransferFee
      ? `\nToken-2022 transfer fee (${(activeTransferFee.transferFeeBasisPoints / 100).toFixed(2)}%): ${formatUnits(totalTaxFee.toString(), mintInfo.decimals)} withheld; recipients receive ~${formatUnits(totalNetDelivered.toString(), mintInfo.decimals)} total (${grossUpTransferFee ? 'gross-up enabled' : 'deducted from sent amount'})`
      : '';
    const summary = `Send ${remainingCount} remaining token transfers in ${totalBatches} transaction(s)${initialCompleted ? ` (resuming after ${initialCompleted} confirmed recipients)` : ''}.${taxNote}\nSolgizz fee: ${appFee.toFixed(4)} SOL\nEstimated network fee: ~${networkFee.toFixed(6)} SOL\nEstimated rent for ${newAccounts} new token accounts: ~${rent.toFixed(4)} SOL\nBatches are signed in waves of up to ${WAVE_TX_LIMIT} transactions to prevent blockhash expiry.`;
    if (!window.confirm(summary)) throw new Error('Transaction cancelled.');

    let completed = initialCompleted;
    for (let waveStart = initialCompleted; waveStart < recipients.length; waveStart += BATCH_SIZE * WAVE_TX_LIMIT) {
      const waveEnd = Math.min(recipients.length, waveStart + BATCH_SIZE * WAVE_TX_LIMIT);
      const waveTxs: Transaction[] = [];
      const waveCounts: number[] = [];
      const latest = await connection.getLatestBlockhash('confirmed');

      for (let start = waveStart; start < waveEnd; start += BATCH_SIZE) {
        const end = Math.min(waveEnd, start + BATCH_SIZE);
        const tx = new Transaction();
        for (let idx = start; idx < end; idx++) {
          const destination = destinations[idx - initialCompleted];
          tx.add(createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, destination, recipients[idx].owner, mint, programId));
          const plan = transferPlan[idx];
          if (activeTransferFee) {
            tx.add(createTransferCheckedWithFeeInstruction(source, mint, destination, wallet.publicKey, plan.sent, mintInfo.decimals, plan.fee, [], programId));
          } else {
            tx.add(createTransferCheckedInstruction(source, mint, destination, wallet.publicKey, plan.sent, mintInfo.decimals, [], programId));
          }
        }
        tx.add(...buildFeeInstructions(wallet.publicKey, treasuryKey, (end - start) * getFee('TOKEN_MULTISENDER_PER_WALLET')));
        tx.feePayer = wallet.publicKey;
        tx.recentBlockhash = latest.blockhash;
        waveTxs.push(tx);
        waveCounts.push(end - start);
      }

      const signed = await wallet.signAllTransactions(waveTxs);
      for (let i = 0; i < signed.length; i++) {
        const signature = await connection.sendRawTransaction(signed[i].serialize(), { skipPreflight: false });
        const confirmation = await connection.confirmTransaction({ signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }, 'confirmed');
        if (confirmation.value.err) throw new Error(`Batch failed: ${signature}`);
        signatures.push(signature);
        completed += waveCounts[i];
        localStorage.setItem(progressKey, JSON.stringify({ mint: mint.toBase58(), csv: csv.trim(), completed, signatures }));
        setStatus(`Confirmed ${completed}/${recipients.length} recipients. ${signature}`);
      }
    }

    localStorage.removeItem(progressKey);
    setResultsCsv(['wallet,amount,status,signature', ...recipients.map((recipient, i) => `${recipient.owner.toBase58()},${recipient.value},confirmed,${signatures[Math.floor(i / BATCH_SIZE)] || ''}`)].join('\n'));
    setStatus(`All ${recipients.length} transfers confirmed. Signatures:\n${signatures.join('\n')}`);
  }

  async function executeSwap() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a signing wallet first.');
    const proxyUrl = process.env.NEXT_PUBLIC_JUPITER_PROXY_URL;
    if (!proxyUrl) throw new Error('Jupiter routing proxy is not configured. Set NEXT_PUBLIC_JUPITER_PROXY_URL and JUPITER_API_KEY as described in the environment examples.');
    const parseMintField = (value: string) => value.trim().toUpperCase() === 'SOL' ? NATIVE_MINT : new PublicKey(value.trim());
    const inputMint = parseMintField(mintText);
    const outputMint = parseMintField(outputMintText);
    if (inputMint.equals(outputMint)) throw new Error('Choose two different token mints.');
    if (!inputMint.equals(NATIVE_MINT) && !outputMint.equals(NATIVE_MINT)) throw new Error('The current Solgizz swap fee is charged in SOL. SOL must be one side of the swap.');
    const slip = Number(slippageBps);
    if (!Number.isInteger(slip) || slip < 1 || slip > 3000) throw new Error('Slippage must be 1–3000 basis points.');
    const fetchMint = async (mintAddress: PublicKey) => {
      if (mintAddress.equals(NATIVE_MINT)) return { decimals: 9, accountLen: 0 };
      const info = await connection.getAccountInfo(mintAddress, 'confirmed');
      if (!info || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(info.owner.toBase58())) throw new Error(`Address is not a supported token mint: ${mintAddress.toBase58()}`);
      const parsed = await getMint(connection, mintAddress, 'confirmed', info.owner);
      return { decimals: parsed.decimals, accountLen: getAccountLenForMint(parsed) };
    };
    const [inputInfo, outputInfo] = await Promise.all([fetchMint(inputMint), fetchMint(outputMint)]);
    const inAmount = parseUnits(amount, inputInfo.decimals);
    if (inAmount <= 0n) throw new Error('Enter an amount greater than zero.');
    const params = new URLSearchParams({ inputMint: inputMint.toBase58(), outputMint: outputMint.toBase58(), amount: inAmount.toString(), taker: wallet.publicKey.toBase58(), slippageBps: String(slip) });
    setStatus('Getting a Jupiter route…');
    const response = await fetch(`${proxyUrl.replace(/\/$/, '')}?${params.toString()}`);
    const raw = await response.json();
    if (!response.ok) throw new Error(typeof raw.error === 'string' ? raw.error : `Jupiter route request failed (${response.status}).`);
    const build = raw as any;
    if (!build.swapInstruction || !build.blockhashWithMetadata?.blockhash || !build.outAmount) throw new Error('Jupiter returned an incomplete swap route.');
    const toInstruction = (ix: any) => new TransactionInstruction({
      programId: new PublicKey(ix.programId),
      keys: (ix.accounts || []).map((account: any) => ({ pubkey: new PublicKey(account.pubkey), isSigner: account.isSigner, isWritable: account.isWritable })),
      data: Buffer.from(ix.data, 'base64'),
    });
    const lookupTables = Object.entries(build.addressesByLookupTableAddress || {}).map(([key, addresses]) => new AddressLookupTableAccount({
      key: new PublicKey(key),
      state: { deactivationSlot: BigInt('18446744073709551615'), lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0, authority: undefined, addresses: (addresses as string[]).map((address) => new PublicKey(address)) },
    }));
    const instructions = [
      ...(build.computeBudgetInstructions || []).map(toInstruction),
      ...(build.setupInstructions || []).map(toInstruction),
      toInstruction(build.swapInstruction),
      ...(build.cleanupInstruction ? [toInstruction(build.cleanupInstruction)] : []),
      ...(build.otherInstructions || []).map(toInstruction),
    ];
    const outputRaw = BigInt(build.outAmount);
    const solSideAmount = inputMint.equals(NATIVE_MINT) ? inAmount : outputRaw;
    const solgizzFee = (solSideAmount * BigInt(getFee('JUPITER_SWAP_FEE_BPS')) + 9999n) / 10000n;
    if (solgizzFee <= 0n || solgizzFee > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Swap fee is outside the supported range.');
    const treasuryAddress = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    if (!treasuryAddress) throw new Error('Treasury address is not configured. No transaction was sent.');
    instructions.push(...buildFeeInstructions(wallet.publicKey, new PublicKey(treasuryAddress), Number(solgizzFee)));

    let estimatedRent = 0;
    for (const setup of build.setupInstructions || []) {
      if (setup.programId !== ASSOCIATED_TOKEN_PROGRAM_ID.toBase58() || !setup.accounts?.[1]?.pubkey || !setup.accounts?.[3]?.pubkey) continue;
      const ata = new PublicKey(setup.accounts[1].pubkey);
      if (await connection.getAccountInfo(ata, 'confirmed')) continue;
      const requiredMint = new PublicKey(setup.accounts[3].pubkey);
      const { accountLen } = await fetchMint(requiredMint);
      if (!accountLen) continue;
      estimatedRent += await connection.getMinimumBalanceForRentExemption(accountLen);
    }

    const blockhash = bs58.encode(Uint8Array.from(build.blockhashWithMetadata.blockhash));
    const lastValidBlockHeight = Number(build.blockhashWithMetadata.lastValidBlockHeight);
    const message = new TransactionMessage({ payerKey: wallet.publicKey, recentBlockhash: blockhash, instructions }).compileToV0Message(lookupTables);
    const networkFee = await connection.getFeeForMessage(message, 'confirmed');
    const minimumOut = BigInt(build.otherAmountThreshold || build.outAmount);
    const formatAmount = (rawAmount: bigint, tokenDecimals: number) => {
      const factor = 10n ** BigInt(tokenDecimals);
      const whole = rawAmount / factor;
      const fraction = (rawAmount % factor).toString().padStart(tokenDecimals, '0').replace(/0+$/, '');
      return fraction ? `${whole.toString()}.${fraction}` : whole.toString();
    };
    const outputText = `${formatAmount(outputRaw, outputInfo.decimals)} (minimum ${formatAmount(minimumOut, outputInfo.decimals)})`;
    const route = (build.routePlan || []).map((hop: any) => hop.swapInfo?.label).filter(Boolean).join(' → ') || 'Jupiter route';
    const impact = Number(build.priceImpactPct || 0) * 100;
    const summary = `Swap ${amount} ${inputMint.equals(NATIVE_MINT) ? 'SOL' : inputMint.toBase58()} for about ${outputText} ${outputMint.equals(NATIVE_MINT) ? 'SOL' : outputMint.toBase58()}\nRoute: ${route}\nPrice impact: ${impact.toFixed(3)}%\nSlippage limit: ${(Number(build.slippageBps ?? slip) / 100).toFixed(2)}%\nSolgizz fee: ${(Number(solgizzFee) / LAMPORTS_PER_SOL).toFixed(9)} SOL (0.10% of SOL side)\nEstimated network fee: ${((networkFee.value ?? 5000) / LAMPORTS_PER_SOL).toFixed(6)} SOL\nEstimated account rent: ${(estimatedRent / LAMPORTS_PER_SOL).toFixed(6)} SOL\nJupiter route: Metis on-chain router`;
    if (!window.confirm(summary)) throw new Error('Swap cancelled.');
    const transaction = new VersionedTransaction(message);
    const signature = await sendAndConfirmWalletTx(wallet, connection, transaction, { blockhash, lastValidBlockHeight });
    setStatus(`Swap confirmed: ${signature}\nEstimated output: ${outputText}\nRoute: ${route}`);
  }

  async function createRaydiumPool() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a signing wallet first.');
    const mintAAddress = new PublicKey(mintText.trim());
    const mintBAddress = new PublicKey(mintBText.trim());
    if (mintAAddress.equals(mintBAddress)) throw new Error('Choose two different token mints.');
    const [mintAccountA, mintAccountB] = await Promise.all([
      connection.getAccountInfo(mintAAddress, 'confirmed'),
      connection.getAccountInfo(mintBAddress, 'confirmed'),
    ]);
    if (!mintAccountA || !mintAccountB) throw new Error('One or both token mint accounts could not be found.');
    const acceptedPrograms = [TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()];
    if (!acceptedPrograms.includes(mintAccountA.owner.toBase58()) || !acceptedPrograms.includes(mintAccountB.owner.toBase58())) throw new Error('Both addresses must be SPL Token or Token-2022 mints.');
    const [mintInfoA, mintInfoB] = await Promise.all([
      getMint(connection, mintAAddress, 'confirmed', mintAccountA.owner),
      getMint(connection, mintBAddress, 'confirmed', mintAccountB.owner),
    ]);
    const supportedExtensions = [ExtensionType.TransferFeeConfig, ExtensionType.MetadataPointer, ExtensionType.TokenMetadata, ExtensionType.InterestBearingConfig];
    for (const [label, info] of [['A', mintInfoA], ['B', mintInfoB]] as const) {
      const extensions = getExtensionTypes(info.tlvData);
      const unsupported = extensions.filter((extension) => !supportedExtensions.includes(extension));
      if (unsupported.length) throw new Error(`Mint ${label} uses CPMM-unsupported Token-2022 extensions: ${unsupported.map((x) => ExtensionType[x]).join(', ')}.`);
    }
    const rawA = parseUnits(amount, mintInfoA.decimals);
    const rawB = parseUnits(amountB, mintInfoB.decimals);
    if (rawA <= 0n || rawB <= 0n) throw new Error('Both initial liquidity amounts must be greater than zero.');
    const network = getNetwork();
    setStatus('Loading Raydium pool configuration…');
    const raydium = await Raydium.load({
      connection,
      owner: wallet.publicKey,
      cluster: network,
      disableFeatureCheck: true,
      disableLoadToken: true,
      blockhashCommitment: 'confirmed',
      signAllTransactions: wallet.signAllTransactions ? ((txs: any[]) => wallet.signAllTransactions!(txs)) as any : undefined,
    });
    const feeConfigs = await raydium.api.getCpmmConfigs();
    const feeConfig = feeConfigs.find((config: any) => config.index === 0) || feeConfigs[0];
    if (!feeConfig) throw new Error('Raydium did not return a CPMM fee configuration.');
    const mintA = { address: mintAAddress.toBase58(), decimals: mintInfoA.decimals, programId: mintAccountA.owner.toBase58() };
    const mintB = { address: mintBAddress.toBase58(), decimals: mintInfoB.decimals, programId: mintAccountB.owner.toBase58() };
    const programId = network === 'devnet' ? DEVNET_PROGRAM_ID.CREATE_CPMM_POOL_PROGRAM : CREATE_CPMM_POOL_PROGRAM;
    const poolFeeAccount = network === 'devnet' ? DEVNET_PROGRAM_ID.CREATE_CPMM_POOL_FEE_ACC : CREATE_CPMM_POOL_FEE_ACC;
    const treasuryText = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    if (!treasuryText) throw new Error('Treasury address is not configured. No transaction was sent.');
    const solgizzFee = getFee('RAYDIUM_LP_CREATE');
    const feeInstructions = buildFeeInstructions(wallet.publicKey, new PublicKey(treasuryText), solgizzFee);
    setStatus('Building CPMM pool transaction…');
    const pool = await raydium.cpmm.createPool({
      programId,
      poolFeeAccount,
      mintA,
      mintB,
      mintAAmount: new BN(rawA.toString()),
      mintBAmount: new BN(rawB.toString()),
      startTime: new BN(0),
      feeConfig,
      associatedOnly: false,
      ownerInfo: { useSOLBalance: true },
      txVersion: TxVersion.V0,
      computeBudgetConfig: { units: 600_000, microLamports: 100_000 },
      addSupportMintExt: true,
    });
    pool.builder.addInstruction({ instructions: [], endInstructions: feeInstructions, signers: [], instructionTypes: [], endInstructionTypes: feeInstructions.map(() => 'SolgizzFee') });
    const lastEndInstruction = pool.builder.AllTxData.endInstructions.slice(-1)[0];
    if (!lastEndInstruction || !lastEndInstruction.programId.equals(SystemProgram.programId) || !lastEndInstruction.keys[1]?.pubkey.equals(new PublicKey(treasuryText))) throw new Error('Could not verify the treasury fee as the final transaction instruction. No transaction was sent.');
    const latest = await connection.getLatestBlockhash('confirmed');
    const finalBuild = await pool.builder.buildV0({ extInfo: pool.extInfo, lookupTableAddress: pool.buildProps?.lookupTableAddress, recentBlockhash: latest.blockhash });
    const tx = finalBuild.transaction;
    const networkFee = await connection.getFeeForMessage(tx.message, 'confirmed');
    let extraAtaRent = 0;
    for (const [mintAddress, mintInfo, tokenProgram] of [[mintAAddress, mintInfoA, mintAccountA.owner], [mintBAddress, mintInfoB, mintAccountB.owner]] as const) {
      const ata = await getAssociatedTokenAddress(mintAddress, wallet.publicKey, false, tokenProgram);
      if (!(await connection.getAccountInfo(ata, 'confirmed'))) extraAtaRent += await connection.getMinimumBalanceForRentExemption(getAccountLenForMint(mintInfo));
    }
    const lpAtaRent = await connection.getMinimumBalanceForRentExemption(165);
    const poolRentEstimate = Math.round(0.04 * LAMPORTS_PER_SOL) + extraAtaRent + lpAtaRent;
    const raydiumCreateFee = BigInt(feeConfig.createPoolFee || '0');
    const feeRatePercent = (Number(feeConfig.tradeFeeRate) / 10000).toFixed(2);
    const summary = `Create a Raydium CPMM pool and deposit ${amount} tokens from mint A plus ${amountB} tokens from mint B. The pool opens immediately.\nInitial price is set by the deposit ratio.\nRaydium pool fee tier: ${feeRatePercent}%\nRaydium one-time pool creation fee: ${(Number(raydiumCreateFee) / LAMPORTS_PER_SOL).toFixed(4)} SOL\nSolgizz fee: ${(solgizzFee / LAMPORTS_PER_SOL).toFixed(4)} SOL\nEstimated network fee: ${((networkFee.value ?? 5000) / LAMPORTS_PER_SOL).toFixed(6)} SOL\nEstimated pool and token-account rent: ${(poolRentEstimate / LAMPORTS_PER_SOL).toFixed(6)} SOL (pool-account portion is approximate)\nCluster: ${network}`;
    setStatus('Simulating pool creation…');
    const simulation = await connection.simulateTransaction(tx);
    if (simulation.value.err) throw new Error(`Raydium simulation failed: ${JSON.stringify(simulation.value.err)}${simulation.value.logs?.length ? `\n${simulation.value.logs.slice(-4).join('\n')}` : ''}`);
    if (!window.confirm(summary)) throw new Error('Pool creation cancelled.');
    const signature = await sendAndConfirmWalletTx(wallet, connection, tx, latest);
    setStatus(`Raydium CPMM pool created.\nPool ID: ${pool.extInfo.address.poolId.toBase58()}\nLP mint: ${pool.extInfo.address.lpMint.toBase58()}\nTransaction: ${signature}`);
  }

  async function manageRaydiumLiquidity() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a signing wallet first.');
    const poolId = new PublicKey(poolIdText.trim());
    if (!amount.trim()) throw new Error('Enter an amount greater than zero.');
    const slippage = Number(slippageBps);
    if (!Number.isInteger(slippage) || slippage < 0 || slippage > 5000) throw new Error('Slippage must be from 0 to 5000 basis points.');
    const network = getNetwork();
    const raydium = await Raydium.load({
      connection,
      owner: wallet.publicKey,
      cluster: network,
      disableFeatureCheck: true,
      disableLoadToken: true,
      blockhashCommitment: 'confirmed',
      signAllTransactions: wallet.signAllTransactions ? ((txs: any[]) => wallet.signAllTransactions!(txs)) as any : undefined,
    });
    setStatus('Loading Raydium CPMM pool…');
    const { poolInfo, poolKeys, rpcData } = await raydium.cpmm.getPoolInfoFromRpc(poolId.toBase58());
    const expectedProgram = network === 'devnet' ? DEVNET_PROGRAM_ID.CREATE_CPMM_POOL_PROGRAM : CREATE_CPMM_POOL_PROGRAM;
    if (!rpcData.programId.equals(expectedProgram)) throw new Error(`This pool is not a Raydium CPMM pool on ${network}.`);
    const lpMint = new PublicKey(poolInfo.lpMint.address);
    const lpMintInfo = await getMint(connection, lpMint, 'confirmed', new PublicKey(poolInfo.lpMint.programId));
    let estimatedRent = 0;
    const mintA = new PublicKey(poolInfo.mintA.address);
    const mintB = new PublicKey(poolInfo.mintB.address);
    const lpAta = await getAssociatedTokenAddress(lpMint, wallet.publicKey, false, new PublicKey(poolInfo.lpMint.programId));
    if (liquidityAction === 'add') {
      const inputAmount = parseUnits(amount, poolInfo.mintA.decimals);
      if (inputAmount <= 0n) throw new Error('Enter an amount greater than zero.');
      const [mintAAccount, mintBAccount] = await Promise.all([
        connection.getAccountInfo(mintA, 'confirmed'), connection.getAccountInfo(mintB, 'confirmed'),
      ]);
      if (!mintAAccount || !mintBAccount) throw new Error('Pool token mint data is unavailable.');
      const [mintAInfo, mintBInfo] = await Promise.all([
        getMint(connection, mintA, 'confirmed', mintAAccount.owner), getMint(connection, mintB, 'confirmed', mintBAccount.owner),
      ]);
      const supportedExtensions = [ExtensionType.TransferFeeConfig, ExtensionType.MetadataPointer, ExtensionType.TokenMetadata, ExtensionType.InterestBearingConfig];
      for (const [label, info] of [['A', mintAInfo], ['B', mintBInfo]] as const) {
        const unsupported = getExtensionTypes(info.tlvData).filter((extension) => !supportedExtensions.includes(extension));
        if (unsupported.length) throw new Error(`Pool mint ${label} uses unsupported Token-2022 extensions: ${unsupported.map((x) => ExtensionType[x]).join(', ')}.`);
      }
      const built = await raydium.cpmm.addLiquidity({
        poolInfo, poolKeys, payer: wallet.publicKey, inputAmount: new BN(inputAmount.toString()), baseIn: true,
        slippage: new Percent(slippage, 10_000), txVersion: TxVersion.V0,
        computeBudgetConfig: { units: 600_000, microLamports: 100_000 },
      });
      for (const [mint, mintInfo, tokenProgram] of [[mintA, mintAInfo, mintAAccount.owner], [mintB, mintBInfo, mintBAccount.owner]] as const) {
        const ata = await getAssociatedTokenAddress(mint, wallet.publicKey, false, tokenProgram);
        if (!(await connection.getAccountInfo(ata, 'confirmed'))) estimatedRent += await connection.getMinimumBalanceForRentExemption(getAccountLenForMint(mintInfo));
      }
      if (!(await connection.getAccountInfo(lpAta, 'confirmed'))) estimatedRent += await connection.getMinimumBalanceForRentExemption(getAccountLenForMint(lpMintInfo));
      const estimatedTokenB = new BN(inputAmount.toString()).mul(rpcData.quoteReserve).div(rpcData.baseReserve);
      const latest = await connection.getLatestBlockhash('confirmed');
      const tx = (await built.builder.buildV0({ recentBlockhash: latest.blockhash })).transaction;
      const addSummary = `Add ${amount} ${poolInfo.mintA.symbol || 'Token A'} to Raydium CPMM pool ${poolId.toBase58()}\nEstimated matching deposit: about ${formatUnits(estimatedTokenB.toString(), poolInfo.mintB.decimals)} ${poolInfo.mintB.symbol || 'Token B'} (Raydium calculates the final amount from the live pool ratio).`;
      await sendRaydiumLiquidityTx(tx, latest, addSummary, estimatedRent, `Liquidity added to pool ${poolId.toBase58()}`);
      return;
    }

    const lpAmount = parseUnits(amount, lpMintInfo.decimals);
    if (lpAmount <= 0n) throw new Error('Enter an LP token amount greater than zero.');
    const [lpAccount, mintAAccount, mintBAccount] = await Promise.all([
      connection.getAccountInfo(lpAta, 'confirmed'), connection.getAccountInfo(mintA, 'confirmed'), connection.getAccountInfo(mintB, 'confirmed'),
    ]);
    if (!lpAccount) throw new Error('You do not have a Raydium LP token account for this pool.');
    if (!mintAAccount || !mintBAccount) throw new Error('Pool token mint data is unavailable.');
    const userLpBalance = await getAccount(connection, lpAta, 'confirmed', new PublicKey(poolInfo.lpMint.programId));
    if (lpAmount > userLpBalance.amount) throw new Error('The requested LP amount exceeds your wallet balance.');
    const [mintAInfo, mintBInfo] = await Promise.all([
      getMint(connection, mintA, 'confirmed', mintAAccount.owner), getMint(connection, mintB, 'confirmed', mintBAccount.owner),
    ]);
    const built = await raydium.cpmm.withdrawLiquidity({
      poolInfo, poolKeys, payer: wallet.publicKey, lpAmount: new BN(lpAmount.toString()),
      slippage: new Percent(slippage, 10_000), txVersion: TxVersion.V0,
      computeBudgetConfig: { units: 600_000, microLamports: 100_000 }, closeWsol: true,
    });
    for (const [mint, mintAccount] of [[mintA, mintAAccount], [mintB, mintBAccount]] as const) {
      const ata = await getAssociatedTokenAddress(mint, wallet.publicKey, false, mintAccount.owner);
      if (!(await connection.getAccountInfo(ata, 'confirmed'))) {
        const mintInfo = mint.equals(mintA) ? mintAInfo : mintBInfo;
        estimatedRent += await connection.getMinimumBalanceForRentExemption(getAccountLenForMint(mintInfo));
      }
    }
    const latest = await connection.getLatestBlockhash('confirmed');
    const tx = (await built.builder.buildV0({ recentBlockhash: latest.blockhash })).transaction;
    const expectedA = new BN(lpAmount.toString()).mul(rpcData.baseReserve).div(rpcData.lpAmount);
    const expectedB = new BN(lpAmount.toString()).mul(rpcData.quoteReserve).div(rpcData.lpAmount);
    const minimumFactor = new Percent(10_000 - slippage, 10_000);
    const minimumA = minimumFactor.mul(expectedA).quotient;
    const minimumB = minimumFactor.mul(expectedB).quotient;
    const withdrawalSummary = `Withdraw ${amount} LP tokens from pool ${poolId.toBase58()}\nEstimated minimum output: ${formatUnits(minimumA.toString(), poolInfo.mintA.decimals)} ${poolInfo.mintA.symbol || 'Token A'} and ${formatUnits(minimumB.toString(), poolInfo.mintB.decimals)} ${poolInfo.mintB.symbol || 'Token B'}\nAmounts shown are estimates after the ${(slippage / 100).toFixed(2)}% slippage limit.`;
    await sendRaydiumLiquidityTx(tx, latest, withdrawalSummary, estimatedRent, `Liquidity withdrawn from pool ${poolId.toBase58()}`);
  }

  async function sendRaydiumLiquidityTx(tx: VersionedTransaction, latest: { blockhash: string; lastValidBlockHeight: number }, summary: string, rentLamports: number, resultLabel: string) {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a signing wallet first.');
    const networkFee = await connection.getFeeForMessage(tx.message, 'confirmed');
    const fullSummary = `${summary}\nSolgizz fee: 0 SOL (free tool)\nEstimated network fee: ${((networkFee.value ?? 5000) / LAMPORTS_PER_SOL).toFixed(6)} SOL\nEstimated rent for missing token accounts: ${(rentLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL\nCluster: ${getNetwork()}`;
    setStatus('Simulating Raydium liquidity transaction…');
    const simulation = tx instanceof VersionedTransaction
      ? await connection.simulateTransaction(tx, { sigVerify: false, commitment: 'confirmed' })
      : await connection.simulateTransaction(tx);
    if (simulation.value.err) throw new Error(`Raydium simulation failed: ${JSON.stringify(simulation.value.err)}${simulation.value.logs?.length ? `\n${simulation.value.logs.slice(-4).join('\n')}` : ''}`);
    if (!window.confirm(fullSummary)) throw new Error('Transaction cancelled.');
    const signature = await sendAndConfirmWalletTx(wallet, connection, tx, latest);
    setStatus(`${resultLabel}.\nTransaction: ${signature}`);
  }

  async function burnRaydiumLp() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a transaction signing wallet first.');
    const poolId = new PublicKey(poolIdText.trim());
    const { Raydium, DEVNET_PROGRAM_ID, CREATE_CPMM_POOL_PROGRAM } = await import('@raydium-io/raydium-sdk-v2');
    const network = getNetwork();
    const raydium = await Raydium.load({ connection, owner: wallet.publicKey, cluster: network, disableFeatureCheck: true, disableLoadToken: true });
    const pool = await raydium.cpmm.getPoolInfoFromRpc(poolId.toBase58());
    const expectedProgram = network === 'devnet' ? DEVNET_PROGRAM_ID.CREATE_CPMM_POOL_PROGRAM : CREATE_CPMM_POOL_PROGRAM;
    if (!pool.rpcData.programId.equals(expectedProgram)) throw new Error(`This pool is not a Raydium CPMM pool on ${network}.`);
    const lpMint = new PublicKey(pool.poolInfo.lpMint.address);
    const mintAccount = await connection.getAccountInfo(lpMint, 'confirmed');
    if (!mintAccount) throw new Error('The pool LP mint could not be loaded.');
    const mintInfo = await getMint(connection, lpMint, 'confirmed', mintAccount.owner);
    const raw = parseUnits(amount, mintInfo.decimals);
    if (raw <= 0n) throw new Error('Enter an LP amount greater than zero.');
    const source = await getAssociatedTokenAddress(lpMint, wallet.publicKey, false, mintAccount.owner);
    const sourceInfo = await getAccount(connection, source, 'confirmed', mintAccount.owner);
    if (raw > sourceInfo.amount) throw new Error('The amount exceeds your LP token balance.');
    const instruction = createBurnInstruction(source, lpMint, wallet.publicKey, raw, [], mintAccount.owner);
    const tx = new Transaction().add(instruction);
    tx.feePayer = wallet.publicKey;
    const latest = await connection.getLatestBlockhash('confirmed');
    tx.recentBlockhash = latest.blockhash;
    const signature = await simulateAndSendLegacy(tx, [], `PERMANENTLY BURN ${amount} LP tokens for Raydium pool ${poolId.toBase58()}. This makes the underlying liquidity permanently inaccessible and cannot be undone.`, 0, latest);
    setStatus(`LP tokens permanently burned.\nPool: ${poolId.toBase58()}\nLP mint: ${lpMint.toBase58()}\nTransaction: ${signature}`);
  }

  async function createMeteoraPool() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a transaction signing wallet first.');
    const tokenA = new PublicKey(mintText.trim());
    const tokenB = new PublicKey(mintBText.trim());
    if (tokenA.equals(tokenB)) throw new Error('Choose two different token mints.');
    const step = Number(binStep);
    const feeBps = Number(poolFeeBps);
    const humanPrice = Number(initialPrice);
    if (!Number.isInteger(step) || step < 1 || step > 1000) throw new Error('Bin step must be an integer from 1 to 1000.');
    if (!Number.isInteger(feeBps) || feeBps < 1 || feeBps > 100) throw new Error('Swap fee must be from 1 to 100 basis points.');
    if (!Number.isFinite(humanPrice) || humanPrice <= 0) throw new Error('Enter a positive initial price (Token B per Token A).');
    const accountA = await connection.getAccountInfo(tokenA, 'confirmed');
    const accountB = await connection.getAccountInfo(tokenB, 'confirmed');
    if (!accountA || !accountB || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(accountA.owner.toBase58()) || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(accountB.owner.toBase58())) throw new Error('Both addresses must be existing SPL Token or Token-2022 mints.');
    const [mintInfoA, mintInfoB] = await Promise.all([getMint(connection, tokenA, 'confirmed', accountA.owner), getMint(connection, tokenB, 'confirmed', accountB.owner)]);
    const rawA = parseUnits(amount, mintInfoA.decimals);
    const rawB = parseUnits(amountB, mintInfoB.decimals);
    if (rawA <= 0n || rawB <= 0n) throw new Error('Enter positive initial amounts for both tokens.');
    const { default: DLMM, ActivationType, StrategyType, LBCLMM_PROGRAM_IDS, deriveCustomizablePermissionlessLbPair } = await import('@meteora-ag/dlmm');
    const network = getNetwork();
    const cluster = network === 'mainnet' ? 'mainnet-beta' : 'devnet';
    const xIsA = Buffer.compare(tokenA.toBuffer(), tokenB.toBuffer()) < 0;
    const mintX = xIsA ? tokenA : tokenB;
    const mintY = xIsA ? tokenB : tokenA;
    const decimalsX = xIsA ? mintInfoA.decimals : mintInfoB.decimals;
    const decimalsY = xIsA ? mintInfoB.decimals : mintInfoA.decimals;
    const priceYX = xIsA ? humanPrice : 1 / humanPrice;
    const pricePerLamport = DLMM.getPricePerLamport(decimalsX, decimalsY, priceYX);
    const activeId = DLMM.getBinIdFromPrice(pricePerLamport, step, true);
    const minBinId = activeId - 10;
    const maxBinId = activeId + 10;
    const strategy = { minBinId, maxBinId, strategyType: StrategyType.Spot };
    const createTx = await DLMM.createCustomizablePermissionlessLbPair(
      connection, new BN(step), mintX, mintY, new BN(activeId), new BN(feeBps),
      ActivationType.Timestamp, false, wallet.publicKey, new BN(0), false, undefined, undefined, { cluster },
    );
    const pairProgram = new PublicKey(LBCLMM_PROGRAM_IDS[cluster as keyof typeof LBCLMM_PROGRAM_IDS]);
    const [pairAddress] = deriveCustomizablePermissionlessLbPair(mintX, mintY, pairProgram);
    const latestCreate = await connection.getLatestBlockhash('confirmed');
    createTx.feePayer = wallet.publicKey;
    createTx.recentBlockhash = latestCreate.blockhash;
    const [createFee, createRent] = await Promise.all([
      connection.getFeeForMessage(createTx.compileMessage(), 'confirmed'),
      connection.getMinimumBalanceForRentExemption(8_192),
    ]);
    const fee = getFee('METEORA_LP_CREATE');
    const treasury = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    if (!treasury) throw new Error('Treasury address is not configured. No transaction was sent.');
    if (!window.confirm(`Create a Meteora DLMM pool and then seed an initial position.\nPool address: ${pairAddress.toBase58()}\nInitial price: ${humanPrice} Token B per Token A\nBin step: ${step} bps · swap fee: ${feeBps} bps\nInitial deposits: ${amount} Token A and ${amountB} Token B\nSolgizz fee: ${(fee / LAMPORTS_PER_SOL).toFixed(4)} SOL, added to the final seed transaction\nEstimated first-step network fee: ${((createFee.value ?? 5000) / LAMPORTS_PER_SOL).toFixed(6)} SOL\nEstimated pool account rent: ${(createRent / LAMPORTS_PER_SOL).toFixed(6)} SOL (approximate)\nCluster: ${network}. The pool transaction happens first; if seeding then fails, the new empty pool remains and no Solgizz fee is charged.`)) throw new Error('Pool creation cancelled.');
    await simulateAndSendLegacy(createTx, [], `Create Meteora DLMM pool ${pairAddress.toBase58()}`, 0, latestCreate);
    setStatus('Pool created. Preparing the initial liquidity position…');
    const dlmm = await DLMM.create(connection, pairAddress, { cluster });
    const seedKeypair = Keypair.generate();
    const seedTx = await dlmm.initializePositionAndAddLiquidityByStrategy({
      positionPubKey: seedKeypair.publicKey,
      totalXAmount: new BN((xIsA ? rawA : rawB).toString()),
      totalYAmount: new BN((xIsA ? rawB : rawA).toString()),
      strategy,
      user: wallet.publicKey,
      slippage: 0.5,
    });
    const rentEstimate = await connection.getMinimumBalanceForRentExemption(8_112);
    const feeInstructions = buildFeeInstructions(wallet.publicKey, new PublicKey(treasury), fee);
    seedTx.add(...feeInstructions);
    const lastIx = seedTx.instructions[seedTx.instructions.length - 1];
    if (!lastIx.programId.equals(SystemProgram.programId) || !lastIx.keys[0]?.pubkey.equals(wallet.publicKey) || !lastIx.keys[1]?.pubkey.equals(new PublicKey(treasury))) throw new Error('Could not verify the treasury fee as the final seed instruction. No seed transaction was sent.');
    const latestSeed = await connection.getLatestBlockhash('confirmed');
    seedTx.feePayer = wallet.publicKey;
    seedTx.recentBlockhash = latestSeed.blockhash;
    await simulateAndSendLegacy(seedTx, [seedKeypair], `Seed pool ${pairAddress.toBase58()} with initial liquidity. Solgizz fee: ${(fee / LAMPORTS_PER_SOL).toFixed(4)} SOL.`, rentEstimate, latestSeed);
    setStatus(`Meteora DLMM pool created and seeded.\nPool: ${pairAddress.toBase58()}\nInitial price: ${humanPrice} Token B per Token A\nPosition: ${seedKeypair.publicKey.toBase58()}\nCheck your wallet for both transaction signatures.`);
  }

  async function simulateAndSendLegacy(tx: Transaction, signers: Keypair[], description: string, rentLamports: number, latest: { blockhash: string; lastValidBlockHeight: number }) {
    return simulateAndSendAny(tx, signers, description, rentLamports, latest);
  }

  async function simulateAndSendAny(tx: Transaction | VersionedTransaction, signers: Keypair[], description: string, rentLamports: number, latest: { blockhash: string; lastValidBlockHeight: number }) {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a transaction signing wallet first.');
    const message = tx instanceof VersionedTransaction ? tx.message : tx.compileMessage();
    const networkFee = await connection.getFeeForMessage(message, 'confirmed');
    const simulation = tx instanceof VersionedTransaction
      ? await connection.simulateTransaction(tx, { sigVerify: false, commitment: 'confirmed' })
      : await connection.simulateTransaction(tx);
    if (simulation.value.err) throw new Error(`Transaction simulation failed: ${JSON.stringify(simulation.value.err)}${simulation.value.logs?.length ? `\n${simulation.value.logs.slice(-5).join('\n')}` : ''}`);
    if (!window.confirm(`${description}\nEstimated network fee: ${((networkFee.value ?? 5000) / LAMPORTS_PER_SOL).toFixed(6)} SOL\nEstimated rent: ${(rentLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`)) throw new Error('Transaction cancelled.');
    const signature = await sendAndConfirmWalletTx(wallet, connection, tx, latest, signers);
    setStatus(`Confirmed: ${signature}`);
    return signature;
  }

  async function createOrcaPool() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a transaction signing wallet first.');
    const tokenA = new PublicKey(mintText.trim());
    const tokenB = new PublicKey(mintBText.trim());
    if (tokenA.equals(tokenB)) throw new Error('Choose two different token mints.');
    const userPrice = Number(initialPrice);
    const spacing = Number(tickSpacing);
    const width = Number(positionWidth);
    if (!Number.isFinite(userPrice) || userPrice <= 0) throw new Error('Enter a positive initial price (Token B per Token A).');
    if (!Number.isInteger(spacing) || !Number.isInteger(width) || width < 1 || width > 100) throw new Error('Choose a supported tick spacing and a position width from 1 to 100 spacings.');
    const [accountA, accountB] = await Promise.all([connection.getAccountInfo(tokenA, 'confirmed'), connection.getAccountInfo(tokenB, 'confirmed')]);
    if (!accountA || !accountB || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(accountA.owner.toBase58()) || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(accountB.owner.toBase58())) throw new Error('Both addresses must be existing SPL Token or Token-2022 mints.');
    const [mintInfoA, mintInfoB] = await Promise.all([getMint(connection, tokenA, 'confirmed', accountA.owner), getMint(connection, tokenB, 'confirmed', accountB.owner)]);
    const rawA = parseUnits(amount, mintInfoA.decimals);
    const rawB = parseUnits(amountB, mintInfoB.decimals);
    if (rawA <= 0n || rawB <= 0n) throw new Error('Enter positive initial deposits for both tokens.');
    const {
      WhirlpoolContext, buildWhirlpoolClient, PriceMath, ORCA_WHIRLPOOL_PROGRAM_ID,
      ORCA_WHIRLPOOLS_CONFIG, ORCA_SUPPORTED_TICK_SPACINGS,
    } = await import('@orca-so/whirlpools-sdk');
    if (!ORCA_SUPPORTED_TICK_SPACINGS.includes(spacing)) throw new Error('This tick spacing is not supported by Orca.');
    const aIsX = Buffer.compare(tokenA.toBuffer(), tokenB.toBuffer()) < 0;
    const mintX = aIsX ? tokenA : tokenB;
    const mintY = aIsX ? tokenB : tokenA;
    const decimalsX = aIsX ? mintInfoA.decimals : mintInfoB.decimals;
    const decimalsY = aIsX ? mintInfoB.decimals : mintInfoA.decimals;
    const priceYX = aIsX ? userPrice : 1 / userPrice;
    const tick = Math.floor(Math.log(priceYX * (10 ** (decimalsY - decimalsX))) / Math.log(1.0001));
    const initialTick = Math.floor(tick / spacing) * spacing;
    const tickLower = initialTick - (width * spacing);
    const tickUpper = initialTick + (width * spacing);
    if (tickLower < -443_636 || tickUpper > 443_636) throw new Error('The chosen price and position range exceed Orca tick limits.');
    const context = WhirlpoolContext.from(connection, wallet as any, undefined, undefined, undefined, ORCA_WHIRLPOOL_PROGRAM_ID);
    const client = buildWhirlpoolClient(context);
    const create = await client.createPool(ORCA_WHIRLPOOLS_CONFIG, mintX, mintY, spacing, initialTick, wallet.publicKey);
    const latestCreate = await connection.getLatestBlockhash('confirmed');
    const createPayload = await create.tx.build({ maxSupportedTransactionVersion: 0, latestBlockhash: latestCreate, blockhashCommitment: 'confirmed', computeBudgetOption: { type: 'auto' } });
    await simulateAndSendAny(createPayload.transaction, createPayload.signers as Keypair[], `Create Orca Whirlpool ${create.poolKey.toBase58()} at tick ${initialTick}. The pool is created first; the initial position will be funded in a second transaction.`, await connection.getMinimumBalanceForRentExemption(2_000), latestCreate);
    setStatus('Whirlpool created. Preparing its initial concentrated-liquidity position…');
    const pool = await client.getPool(create.poolKey);
    const positionMint = Keypair.generate();
    const position = await pool.openPosition(
      tickLower,
      tickUpper,
      {
        tokenMaxA: new BN((aIsX ? rawA : rawB).toString()),
        tokenMaxB: new BN((aIsX ? rawB : rawA).toString()),
        minSqrtPrice: PriceMath.tickIndexToSqrtPriceX64(tickLower),
        maxSqrtPrice: PriceMath.tickIndexToSqrtPriceX64(tickUpper),
      },
      wallet.publicKey,
      wallet.publicKey,
      positionMint.publicKey,
      TOKEN_PROGRAM_ID,
    );
    const solgizzFee = getFee('ORCA_LP_CREATE');
    const treasury = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    if (!treasury) throw new Error('Treasury address is not configured. No seed transaction was sent.');
    const feeInstructions = buildFeeInstructions(wallet.publicKey, new PublicKey(treasury), solgizzFee);
    position.tx.addInstruction({ instructions: feeInstructions, cleanupInstructions: [], signers: [] });
    const latestSeed = await connection.getLatestBlockhash('confirmed');
    const seedPayload = await position.tx.build({ maxSupportedTransactionVersion: 0, latestBlockhash: latestSeed, blockhashCommitment: 'confirmed', computeBudgetOption: { type: 'auto' } });
    const seedTx = seedPayload.transaction;
    const lookupTables = seedTx instanceof VersionedTransaction
      ? (await Promise.all(seedTx.message.addressTableLookups.map(async ({ accountKey }) => (await connection.getAddressLookupTable(accountKey)).value))).filter((value): value is AddressLookupTableAccount => Boolean(value))
      : [];
    const instructions = seedTx instanceof VersionedTransaction
      ? TransactionMessage.decompile(seedTx.message, { addressLookupTableAccounts: lookupTables }).instructions
      : seedTx.instructions;
    const lastSeedInstruction = instructions[instructions.length - 1];
    if (!lastSeedInstruction?.programId.equals(SystemProgram.programId) || !lastSeedInstruction.keys[0]?.pubkey.equals(wallet.publicKey) || !lastSeedInstruction.keys[1]?.pubkey.equals(new PublicKey(treasury))) throw new Error('Could not verify the treasury fee as the final Orca seed instruction. No seed transaction was sent.');
    const minimumRent = await connection.getMinimumBalanceForRentExemption(1_000);
    await simulateAndSendAny(seedTx, [...seedPayload.signers, positionMint] as Keypair[], `Seed the new Orca position with up to ${amount} Token A and ${amountB} Token B. Range: ticks ${tickLower} to ${tickUpper}. Solgizz fee: ${(solgizzFee / LAMPORTS_PER_SOL).toFixed(4)} SOL.`, minimumRent, latestSeed);
    setStatus(`Orca Whirlpool created and seeded.\nPool: ${create.poolKey.toBase58()}\nPosition NFT mint: ${positionMint.publicKey.toBase58()}\nRange: ticks ${tickLower} to ${tickUpper}\nYour wallet signed both transactions.`);
  }

  async function loadMyPools() {
    if (!wallet.publicKey) throw new Error('Connect your wallet to view its liquidity positions.');
    const results: string[] = [];
    setStatus('Scanning your wallet and liquidity positions…');
    const raydium = await Raydium.load({ connection, owner: wallet.publicKey, cluster: getNetwork(), disableFeatureCheck: true, disableLoadToken: true });
    const lpMints = new Set<string>();
    for (const program of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
      const accounts = await connection.getTokenAccountsByOwner(wallet.publicKey, { programId: program }, 'confirmed');
      for (const item of accounts.value) {
        try {
          const parsed = unpackAccount(item.pubkey, item.account, program);
          if (parsed.amount > 0n) lpMints.add(parsed.mint.toBase58());
        } catch { /* Ignore malformed or unrelated token accounts. */ }
      }
    }
    const lpMintList = [...lpMints].slice(0, 150);
    for (let i = 0; i < lpMintList.length; i += 30) {
      const poolItems = await raydium.api.fetchPoolByLpMints({ ids: lpMintList.slice(i, i + 30).join(',') });
      for (const item of poolItems) results.push(`Raydium ${item.type || 'pool'} · ${item.id}${'lpMint' in item ? `\nLP mint: ${item.lpMint.address}` : '\nConcentrated-liquidity position'}`);
    }
    const { default: DLMM } = await import('@meteora-ag/dlmm');
    const cluster = getNetwork() === 'mainnet' ? 'mainnet-beta' : 'devnet';
    const meteoraPositions = await DLMM.getAllLbPairPositionsByUser(connection, wallet.publicKey, { cluster });
    for (const [pair, info] of meteoraPositions) {
      for (const position of info.lbPairPositionsData) results.push(`Meteora DLMM · ${pair}\nPosition: ${position.publicKey.toBase58()}\nBins: ${position.positionData.lowerBinId}–${position.positionData.upperBinId}`);
    }
    const { WhirlpoolContext, buildWhirlpoolClient, getAllPositionAccountsByOwner, ORCA_WHIRLPOOL_PROGRAM_ID } = await import('@orca-so/whirlpools-sdk');
    const context = WhirlpoolContext.from(connection, wallet as any, undefined, undefined, undefined, ORCA_WHIRLPOOL_PROGRAM_ID);
    const owned = await getAllPositionAccountsByOwner({ ctx: context, owner: wallet.publicKey, includesPositions: true, includesPositionsWithTokenExtensions: true });
    const orcaPositions = new Map([...owned.positions, ...owned.positionsWithTokenExtensions]);
    for (const [address, positionData] of [...orcaPositions].slice(0, 100)) {
      results.push(`Orca Whirlpool · ${positionData.whirlpool.toBase58()}\nPosition: ${address}\nTicks: ${positionData.tickLowerIndex}–${positionData.tickUpperIndex}`);
    }
    const limited = results.slice(0, 100);
    setStatus(limited.length ? `Found ${results.length} liquidity position(s):\n\n${limited.join('\n\n')}${results.length > limited.length ? `\n\nShowing the first ${limited.length} positions.` : ''}\n\nRaydium pools are matched through the Raydium pool index; Meteora and Orca positions are read from wallet-owned on-chain accounts.` : 'No Raydium LP tokens, Meteora positions, or Orca Whirlpool positions were found for this wallet.');
  }

  async function claimLiquidityFees() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a transaction signing wallet first.');
    setStatus('Finding claimable Meteora and Orca position fees…');
    const transactions: Array<{ tx: Transaction | VersionedTransaction; signers: Keypair[]; label: string; latest?: { blockhash: string; lastValidBlockHeight: number } }> = [];
    const { default: DLMM } = await import('@meteora-ag/dlmm');
    const cluster = getNetwork() === 'mainnet' ? 'mainnet-beta' : 'devnet';
    const meteoraPositions = await DLMM.getAllLbPairPositionsByUser(connection, wallet.publicKey, { cluster });
    for (const [pair, info] of meteoraPositions) {
      const dlmm = await DLMM.create(connection, new PublicKey(pair), { cluster });
      const txs = await dlmm.claimAllSwapFee({ owner: wallet.publicKey, positions: info.lbPairPositionsData });
      txs.forEach((tx: Transaction, index: number) => transactions.push({ tx, signers: [], label: `Meteora fee claim ${index + 1} for ${pair}` }));
    }
    const { WhirlpoolContext, buildWhirlpoolClient, getAllPositionAccountsByOwner, ORCA_WHIRLPOOL_PROGRAM_ID } = await import('@orca-so/whirlpools-sdk');
    const context = WhirlpoolContext.from(connection, wallet as any, undefined, undefined, undefined, ORCA_WHIRLPOOL_PROGRAM_ID);
    const owned = await getAllPositionAccountsByOwner({ ctx: context, owner: wallet.publicKey, includesPositions: true, includesPositionsWithTokenExtensions: true });
    const orcaPositions = new Map([...owned.positions, ...owned.positionsWithTokenExtensions]);
    const client = buildWhirlpoolClient(context);
    for (const [address] of orcaPositions) {
      const position = await client.getPosition(new PublicKey(address));
      const builder = await position.collectFees(true, undefined, wallet.publicKey, wallet.publicKey, wallet.publicKey);
      const latest = await connection.getLatestBlockhash('confirmed');
      const payload = await builder.build({ maxSupportedTransactionVersion: 0, latestBlockhash: latest, blockhashCommitment: 'confirmed', computeBudgetOption: { type: 'auto' } });
      transactions.push({ tx: payload.transaction, signers: payload.signers as Keypair[], label: `Orca fee claim for position ${address}`, latest });
    }
    if (!transactions.length) throw new Error('No Meteora or Orca positions were found. Raydium CPMM LP fees accrue to pool reserves and are realized when liquidity is withdrawn; Raydium has no separate LP-fee claim.');
    const signatures: string[] = [];
    for (const item of transactions) {
      const latest = item.latest ?? await connection.getLatestBlockhash('confirmed');
      if (item.tx instanceof Transaction) { item.tx.feePayer = wallet.publicKey; item.tx.recentBlockhash = latest.blockhash; }
      const signature = await simulateAndSendAny(item.tx, item.signers, `${item.label}. No Solgizz fee.`, 0, latest);
      signatures.push(signature);
    }
    setStatus(`Fee collection transactions confirmed: ${signatures.length}\n${signatures.join('\n')}\n\nRaydium CPMM LP fees are automatically reflected in pool reserves and are realized when LP tokens are redeemed.`);
  }

  async function createTokenLock() {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a transaction signing wallet first.');
    const recipient = new PublicKey(recipientText.trim());
    const mint = new PublicKey(mintText.trim());
    const mintAccount = await connection.getAccountInfo(mint, 'confirmed');
    if (!mintAccount || ![TOKEN_PROGRAM_ID.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58()].includes(mintAccount.owner.toBase58())) throw new Error('Enter an existing SPL Token or Token-2022 mint.');
    const mintInfo = await getMint(connection, mint, 'confirmed', mintAccount.owner);
    if (getExtensionTypes(mintInfo.tlvData).some((extension) => ![ExtensionType.TransferFeeConfig, ExtensionType.MetadataPointer, ExtensionType.TokenMetadata].includes(extension))) throw new Error('This Token-2022 mint has extensions unsupported by the selected audited vesting program.');
    const raw = parseUnits(amount, mintInfo.decimals);
    if (raw <= 0n) throw new Error('Enter a token amount greater than zero.');
    const now = Math.floor(Date.now() / 1000);
    const start = Number(lockStart);
    const end = Number(lockEnd);
    const period = Number(releasePeriod);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < now - 60 || end <= start) throw new Error('Enter valid Unix timestamps in seconds: start must be now or later, and end must be after start.');
    if (!Number.isInteger(period) || period < 60 || (end - start) % period !== 0) throw new Error('Release period must be at least 60 seconds and divide the start-to-end duration evenly.');
    const periods = (end - start) / period;
    const amountPerPeriod = lockMode === 'lock' ? 0n : raw / BigInt(periods);
    if (lockMode === 'vesting' && raw % BigInt(periods) !== 0n) throw new Error('For this vesting interval, the smallest-unit amount must divide evenly across release periods. Adjust the amount or interval.');
    const cliffAmount = lockMode === 'lock' ? raw : 0n;
    const cliff = lockMode === 'lock' ? end : start + period;
    const { SolanaStreamClient, ICluster } = await import('@streamflow/stream');
    const cluster = getNetwork() === 'mainnet' ? ICluster.Mainnet : ICluster.Devnet;
    const client = new SolanaStreamClient(connection.rpcEndpoint, cluster, 'confirmed');
    const [fees, tokenAccountRent, streamflowFee] = await Promise.all([
      client.getDefaultFees(), connection.getMinimumBalanceForRentExemption(getAccountLenForMint(mintInfo)), client.getTotalFee({ address: wallet.publicKey.toBase58() }),
    ]);
    const streamData = {
      recipient: recipient.toBase58(), tokenId: mint.toBase58(), amount: new BN(raw.toString()),
      name: lockMode === 'lock' ? 'Solgizz token lock' : 'Solgizz vesting schedule',
      start, cliff, period,
      cliffAmount: new BN(cliffAmount.toString()),
      amountPerPeriod: new BN(amountPerPeriod.toString()),
      cancelableBySender: false, cancelableByRecipient: false,
      transferableBySender: false, transferableByRecipient: false,
      canTopup: false, tokenProgramId: mintAccount.owner,
    };
    const prepared = await client.buildCreateTransactionInstructions(streamData, {
      sender: { publicKey: wallet.publicKey }, isNative: false, feePayer: wallet.publicKey,
      computeLimit: 600_000, computePrice: 0,
    });
    const treasury = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    if (!treasury) throw new Error('Treasury address is not configured. No lock transaction was sent.');
    const solgizzFee = getFee('TOKEN_LOCK_CREATE');
    const feeIx = SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: new PublicKey(treasury), lamports: solgizzFee });
    const latest = await connection.getLatestBlockhash('confirmed');
    const instructions = [...prepared.ixs, feeIx];
    const tx = new VersionedTransaction(new TransactionMessage({ payerKey: wallet.publicKey, recentBlockhash: latest.blockhash, instructions }).compileToV0Message());
    const rentEstimate = (await connection.getMinimumBalanceForRentExemption(1_104)) + (2 * tokenAccountRent);
    const metadataSigner = prepared.metadata ? Keypair.fromSecretKey(prepared.metadata.secretKey) : undefined;
    await simulateAndSendAny(tx, metadataSigner ? [metadataSigner] : [], `Create a Streamflow ${lockMode === 'lock' ? 'time lock' : 'vesting schedule'} for ${amount} tokens to ${recipient.toBase58()}.\nStreamflow creation fee: ${fees.creationFeeSol ?? 0} SOL; Streamflow fee: ${streamflowFee.toFixed(3)}%\nSolgizz fee: ${(solgizzFee / LAMPORTS_PER_SOL).toFixed(4)} SOL (final instruction)\nAll cancel and transfer permissions are disabled.`, rentEstimate, latest);
    setStatus(`Streamflow ${lockMode === 'lock' ? 'token lock' : 'vesting schedule'} created.\nStream: ${prepared.metadataId}\nMint: ${mint.toBase58()}\nRecipient: ${recipient.toBase58()}\nTransaction confirmed.`);
  }

  async function sendSolCsv() {
    if (!wallet.publicKey || !wallet.signAllTransactions) throw new Error('This wallet does not support signing transaction batches.');
    const validation = validateRecipientCsv(csv, { requireAmount: true, maxRows: 5000, selfPublicKey: wallet.publicKey });
    if (!validation.rows.length) throw new Error('Upload a CSV with wallet,amount columns and at least one recipient.');
    if (validation.invalidCount > 0) throw new Error(`Fix or remove ${validation.invalidCount} invalid CSV row(s) shown in red before sending.`);
    const recipients = validation.validRows.map((row) => {
      if (!/^\d+(\.\d{1,9})?$/.test(row.amount)) throw new Error(`SOL amount for ${row.wallet} must have at most 9 decimal places.`);
      const lamports = Math.round(Number(row.amount) * LAMPORTS_PER_SOL);
      if (!Number.isSafeInteger(lamports) || lamports <= 0) throw new Error(`Invalid SOL amount for ${row.wallet}.`);
      return { owner: new PublicKey(row.wallet), lamports };
    });
    const treasuryText = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    if (!treasuryText) throw new Error('Treasury address is not configured. No transaction was sent.');
    const treasury = new PublicKey(treasuryText);
    const BATCH_SIZE = 15;
    const WAVE_TX_LIMIT = 20;
    const totalBatches = Math.ceil(recipients.length / BATCH_SIZE);
    const recipientTotal = recipients.reduce((total, row) => total + row.lamports, 0);
    const feeTotal = recipients.length * getFee('SOL_MULTISENDER_PER_WALLET');
    const summary = `Send SOL to ${recipients.length} wallets in ${totalBatches} transaction(s)\nRecipient total: ${(recipientTotal / LAMPORTS_PER_SOL).toFixed(9)} SOL\nSolgizz fee: ${(feeTotal / LAMPORTS_PER_SOL).toFixed(4)} SOL\nEstimated network fee: ~${(totalBatches * 0.000005).toFixed(6)} SOL\nEstimated rent: 0 SOL`;
    if (!window.confirm(summary)) throw new Error('Transaction cancelled.');
    const signatures: string[] = [];
    for (let waveStart = 0; waveStart < recipients.length; waveStart += BATCH_SIZE * WAVE_TX_LIMIT) {
      const waveEnd = Math.min(recipients.length, waveStart + BATCH_SIZE * WAVE_TX_LIMIT);
      const waveTxs: Transaction[] = [];
      const latest = await connection.getLatestBlockhash('confirmed');
      for (let i = waveStart; i < waveEnd; i += BATCH_SIZE) {
        const batch = recipients.slice(i, Math.min(waveEnd, i + BATCH_SIZE));
        const tx = new Transaction();
        for (const item of batch) tx.add(SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: item.owner, lamports: item.lamports }));
        tx.add(...buildFeeInstructions(wallet.publicKey, treasury, batch.length * getFee('SOL_MULTISENDER_PER_WALLET')));
        tx.feePayer = wallet.publicKey;
        tx.recentBlockhash = latest.blockhash;
        waveTxs.push(tx);
      }
      const signed = await wallet.signAllTransactions(waveTxs);
      for (let i = 0; i < signed.length; i++) {
        const signature = await connection.sendRawTransaction(signed[i].serialize(), { skipPreflight: false });
        const confirmation = await connection.confirmTransaction({ signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }, 'confirmed');
        if (confirmation.value.err) throw new Error(`Batch failed: ${signature}`);
        signatures.push(signature);
        setStatus(`Confirmed batch ${signatures.length}/${totalBatches}: ${signature}`);
      }
    }
    setResultsCsv(['wallet,amount_sol,status,signature', ...recipients.map((row, i) => `${row.owner.toBase58()},${row.lamports / LAMPORTS_PER_SOL},confirmed,${signatures[Math.floor(i / BATCH_SIZE)]}`)].join('\n'));
    setStatus(`All ${recipients.length} SOL transfers confirmed.\n${signatures.join('\n')}`);
  }

  async function submit(instructions: any[], description: string, options: { feeLamports?: number; rentLamports?: number; partialSigners?: Keypair[] } = {}) {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) throw new Error('Connect a signing wallet.');
    const tx = new Transaction().add(...instructions);
    if ((options.feeLamports ?? 0) > 0) {
      const treasuryAddress = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
      if (!treasuryAddress) throw new Error('Treasury address is not configured. No transaction was sent.');
      tx.add(...buildFeeInstructions(wallet.publicKey, new PublicKey(treasuryAddress), options.feeLamports!));
    }
    tx.feePayer = wallet.publicKey;
    const latest = await connection.getLatestBlockhash('confirmed');
    tx.recentBlockhash = latest.blockhash;
    const networkFee = await connection.getFeeForMessage(tx.compileMessage(), 'confirmed');
    const estimate = (networkFee.value ?? 5000) / 1e9;
    if (!window.confirm(`${description}\nSolgizz fee: ${((options.feeLamports ?? 0) / LAMPORTS_PER_SOL).toFixed(4)} SOL\nEstimated network fee: ${estimate.toFixed(6)} SOL\nEstimated rent: ${((options.rentLamports ?? 0) / LAMPORTS_PER_SOL).toFixed(6)} SOL`)) throw new Error('Transaction cancelled.');
    return sendAndConfirmWalletTx(wallet, connection, tx, latest, options.partialSigners || []);
  }

  return <main className="mx-auto max-w-2xl space-y-6 px-5 py-10">
    <p className="text-sm text-gray-500"><a href="/tools/">Tools</a> / {tool.name}</p>
    <div><h1 className="text-3xl font-bold">{tool.name}</h1><p className="mt-2 text-gray-600 dark:text-gray-300">{tool.description}</p><p className="mt-2 text-sm font-medium">Fee: {tool.fee}</p></div>
    {slug === 'devnet-mode' ? <div className="rounded-lg border p-4">For your safety, mainnet is never selected by default. Change <code>NEXT_PUBLIC_NETWORK</code> in the app environment to switch clusters. Always confirm the wallet network before signing.</div> : null}
    {slug === 'vanity-wallet' ? <div className="rounded-lg border p-4">This tool would need to generate and expose a wallet private key. Solgizz does not create or handle private keys, so this feature is not available.</div> : null}
    {slug === 'vanity-address' ? <Field label="Mint address prefix (1–2 base58 characters)" value={vanityPrefix} onChange={setVanityPrefix} /> : null}
    {slug === 'wrap-unwrap-sol' ? <><label className="block">Action<select value={mode} onChange={(e) => setMode(e.target.value as 'wrap'|'unwrap')} className="mt-1 w-full rounded border bg-transparent p-2"><option value="wrap">Wrap SOL</option><option value="unwrap">Unwrap all wSOL</option></select></label>{mode === 'wrap' && <Field label="Amount (SOL)" value={amount} onChange={setAmount} />}</> : null}
    {['revoke-mint','revoke-freeze','make-immutable','update-metadata','burn-tokens','security-checker','token-multisender','mint-more','holder-snapshot','holder-airdrop','tax-collector'].includes(slug) ? <Field label="Token mint address" value={mintText} onChange={setMintText} /> : null}
    {slug === 'swap' ? <><Field label="Input mint (SOL or token address)" value={mintText} onChange={setMintText} /><Field label="Output mint (SOL or token address)" value={outputMintText} onChange={setOutputMintText} /><Field label="Amount to swap" value={amount} onChange={setAmount} /><Field label="Slippage limit (basis points; 50 = 0.5%)" value={slippageBps} onChange={setSlippageBps} /></> : null}
    {['raydium-lp','meteora-lp','orca-lp'].includes(slug) ? <><Field label="Token A mint address" value={mintText} onChange={setMintText} /><Field label="Token A initial deposit" value={amount} onChange={setAmount} /><Field label="Token B mint address" value={mintBText} onChange={setMintBText} /><Field label="Token B initial deposit" value={amountB} onChange={setAmountB} />{slug !== 'raydium-lp' ? <Field label="Initial price (Token B per Token A)" value={initialPrice} onChange={setInitialPrice} /> : null}{slug === 'meteora-lp' ? <><Field label="Bin step (basis points)" value={binStep} onChange={setBinStep} /><Field label="Swap fee (basis points)" value={poolFeeBps} onChange={setPoolFeeBps} /><p className="text-xs text-gray-500">Creates the pool first, then seeds a Spot position. If seeding fails after creation, the empty pool remains and the Solgizz fee is not charged.</p></> : null}{slug === 'orca-lp' ? <><label className="block text-sm font-medium">Tick spacing<select value={tickSpacing} onChange={(e) => setTickSpacing(e.target.value)} className="mt-1 w-full rounded-lg border bg-transparent px-3 py-2"><option value="8">8 (narrow)</option><option value="64">64 (standard)</option><option value="128">128 (wide)</option><option value="256">256 (very wide)</option></select></label><Field label="Position width (multiples of tick spacing)" value={positionWidth} onChange={setPositionWidth} /><p className="text-xs text-gray-500">Creates the Whirlpool first, then opens and funds a position around the initial price. The Solgizz fee is in the final seed transaction.</p></> : null}{slug === 'raydium-lp' ? <p className="text-xs text-gray-500">Uses Raydium CPMM. Initial price is set by deposit amounts. Pool opens immediately.</p> : null}</> : null}
    {slug === 'add-remove-liquidity' ? <><Field label="Raydium CPMM pool ID" value={poolIdText} onChange={setPoolIdText} /><label className="block text-sm font-medium">Action<select value={liquidityAction} onChange={(e) => setLiquidityAction(e.target.value as 'add' | 'remove')} className="mt-1 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-base"><option value="add">Add liquidity</option><option value="remove">Remove liquidity</option></select></label><Field label={liquidityAction === 'add' ? 'Token A amount to deposit' : 'LP token amount to withdraw'} value={amount} onChange={setAmount} /><Field label="Slippage limit (basis points; 50 = 0.5%)" value={slippageBps} onChange={setSlippageBps} /><p className="text-xs text-gray-500">Supports Raydium CPMM pools on the selected network. Adding uses pool Token A as the input; Raydium calculates Token B from the current pool ratio. Removing returns both pool tokens, subject to the slippage limit. This tool does not charge a Solgizz fee.</p></> : null}
    {slug === 'burn-lp' ? <><Field label="Raydium CPMM pool ID" value={poolIdText} onChange={setPoolIdText} /><Field label="LP tokens to burn" value={amount} onChange={setAmount} /><p className="text-xs text-red-600">Burning LP tokens is permanent. The corresponding liquidity becomes inaccessible and cannot be recovered.</p></> : null}
    {slug === 'token-lock' ? <><label className="block text-sm font-medium">Schedule type<select value={lockMode} onChange={(e) => setLockMode(e.target.value as 'lock' | 'vesting')} className="mt-1 w-full rounded-lg border bg-transparent px-3 py-2"><option value="lock">Time lock (all unlock at end)</option><option value="vesting">Linear vesting</option></select></label><Field label="Token mint address" value={mintText} onChange={setMintText} /><Field label="Amount to lock" value={amount} onChange={setAmount} /><Field label="Recipient wallet address" value={recipientText} onChange={setRecipientText} /><Field label="Start Unix timestamp (seconds)" value={lockStart} onChange={setLockStart} /><Field label="Unlock / end Unix timestamp (seconds)" value={lockEnd} onChange={setLockEnd} /><Field label="Release interval (seconds; 86400 = daily)" value={releasePeriod} onChange={setReleasePeriod} /><p className="text-xs text-gray-500">Vesting amounts must divide evenly across release periods. The Streamflow schedule cannot be canceled or transferred; verify the recipient and dates carefully.</p></> : null}
    {slug === 'mint-more' ? <Field label="Amount to mint" value={amount} onChange={setAmount} /> : null}
    {slug === 'tax-token-creator' ? <><Field label="Initial supply" value={amount} onChange={setAmount} /><Field label="Decimals (0–9)" value={decimals} onChange={setDecimals} /><Field label="Transfer fee (basis points; 100 = 1%)" value={taxBps} onChange={setTaxBps} /><Field label="Maximum fee per transfer (tokens)" value={maxTransferFee} onChange={setMaxTransferFee} /><div className="rounded-lg border border-gray-200 p-3 dark:border-gray-800"><p className="text-sm font-medium">Optional Launch Pack: Vanity Mint Prefix (0.08 SOL total — saves 0.02 SOL)</p><div className="mt-2 flex gap-2"><input value={launchPackPrefix} onChange={(e) => { setLaunchPackPrefix(e.target.value); setLaunchPackKeypair(null); }} maxLength={2} placeholder="1–2 chars (e.g. So)" className="min-w-0 flex-1 rounded border border-gray-300 bg-transparent px-3 py-1.5 text-sm" /><button type="button" disabled={launchPackSearching || !launchPackPrefix.trim()} onClick={findLaunchPackMint} className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50">{launchPackSearching ? 'Searching…' : launchPackKeypair ? 'Search again' : 'Find vanity mint'}</button></div>{launchPackKeypair && <p className="mt-1 text-xs font-mono text-green-600">Selected mint: {launchPackKeypair.publicKey.toBase58()}</p>}</div><p className="text-xs text-gray-500">Both transfer-fee authorities are assigned to your connected wallet. This creates a Token-2022 mint without on-chain metadata; mint and fee authorities remain active.</p></> : null}
    {slug === 'token2022-creator' ? <><Field label="Token name" value={metadataName} onChange={setMetadataName} /><Field label="Token symbol" value={metadataSymbol} onChange={setMetadataSymbol} /><Field label="Metadata URI (optional)" value={metadataUri} onChange={setMetadataUri} /><Field label="Initial supply (optional; zero leaves mint empty)" value={amount} onChange={setAmount} /><Field label="Decimals (0–9)" value={decimals} onChange={setDecimals} /><label className="block">Extension<select value={extensionMode} onChange={(e) => setExtensionMode(e.target.value as typeof extensionMode)} className="mt-1 w-full rounded border bg-transparent p-2"><option value="basic">Metadata pointer</option><option value="non-transferable">Non-transferable</option><option value="interest-bearing">Interest-bearing</option></select></label>{extensionMode === 'interest-bearing' ? <Field label="Interest rate (basis points; 100 = 1%)" value={interestRate} onChange={setInterestRate} /> : null}<div className="rounded-lg border border-gray-200 p-3 dark:border-gray-800"><p className="text-sm font-medium">Optional Launch Pack: Vanity Mint Prefix (0.08 SOL total — saves 0.02 SOL)</p><div className="mt-2 flex gap-2"><input value={launchPackPrefix} onChange={(e) => { setLaunchPackPrefix(e.target.value); setLaunchPackKeypair(null); }} maxLength={2} placeholder="1–2 chars (e.g. So)" className="min-w-0 flex-1 rounded border border-gray-300 bg-transparent px-3 py-1.5 text-sm" /><button type="button" disabled={launchPackSearching || !launchPackPrefix.trim()} onClick={findLaunchPackMint} className="rounded bg-gray-800 px-3 py-1.5 text-sm text-white disabled:opacity-50">{launchPackSearching ? 'Searching…' : launchPackKeypair ? 'Search again' : 'Find vanity mint'}</button></div>{launchPackKeypair && <p className="mt-1 text-xs font-mono text-green-600">Selected mint: {launchPackKeypair.publicKey.toBase58()}</p>}</div><p className="text-xs text-gray-500">Metadata and extension authority remain with your connected wallet. Interest-bearing rates affect displayed balances, not token supply. Non-transferable tokens cannot be transferred.</p></> : null}
    {slug === 'freeze-unfreeze' ? <><Field label="Token account address" value={accountText} onChange={setAccountText} /><label className="block">Action<select value={actionMode} onChange={(e) => setActionMode(e.target.value as 'freeze'|'thaw')} className="mt-1 w-full rounded border bg-transparent p-2"><option value="freeze">Freeze account</option><option value="thaw">Unfreeze account</option></select></label></> : null}
    {slug === 'wallet-scope' ? <Field label="Wallet public address" value={mintText} onChange={setMintText} /> : null}
    {slug === 'bulk-balance' ? <><div className="flex flex-wrap items-center justify-between gap-2"><label className="block text-sm font-medium">CSV file (one wallet per row)<input type="file" accept=".csv,text/csv" onChange={(e) => { const file = e.target.files?.[0]; if (file) void file.text().then(setCsv); }} className="mt-1 block w-full" /></label><a className="rounded border px-3 py-1.5 text-xs" download="solgizz-sample-wallets.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(getSampleCsv(false))}`}>Download sample CSV</a></div><textarea value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="wallet\nWalletAddressHere" rows={6} className="w-full rounded border bg-transparent p-3 font-mono text-sm" /></> : null}
    {slug === 'update-metadata' ? <><Field label="New name (leave blank to keep current)" value={metadataName} onChange={setMetadataName} /><Field label="New symbol (leave blank to keep current)" value={metadataSymbol} onChange={setMetadataSymbol} /><Field label="New metadata URI (leave blank to keep current)" value={metadataUri} onChange={setMetadataUri} /><p className="text-xs text-gray-500">Upload the replacement JSON and logo to permanent storage first, then paste its metadata URI.</p></> : null}
    {['token-multisender','sol-multisender','holder-airdrop'].includes(slug) ? <>{slug === 'token-multisender' && <label className="block">Token program<select value={tokenProgram} onChange={(e) => setTokenProgram(e.target.value as 'spl'|'token-2022')} className="mt-1 w-full rounded border bg-transparent p-2"><option value="spl">SPL Token</option><option value="token-2022">Token-2022</option></select></label>}<div className="flex flex-wrap items-center justify-between gap-2"><label className="block text-sm font-medium">CSV file (wallet,amount — up to 5,000)<input type="file" accept=".csv,text/csv" onChange={(e) => { const file = e.target.files?.[0]; if (file) void file.text().then(setCsv); }} className="mt-1 block w-full" /></label><a className="rounded border px-3 py-1.5 text-xs" download="solgizz-sample-airdrop.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(getSampleCsv(true))}`}>Download sample CSV</a></div><textarea value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="wallet,amount\nWalletAddressHere,1.5" rows={6} className="w-full rounded border bg-transparent p-3 font-mono text-sm" />{['token-multisender','holder-airdrop'].includes(slug) && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={grossUpTransferFee} onChange={(e) => setGrossUpTransferFee(e.target.checked)} className="h-4 w-4" />For Token-2022 transfer-fee mints, increase sent amount so recipients receive the full listed amount</label>}<p className="text-xs text-gray-500">Review all wallet prompts. Batches are signed in waves and sent sequentially with localStorage resume support.</p></> : null}
    {csvPreview && csvPreview.rows.length > 0 && (
      <div className="space-y-2 rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>CSV validation: <strong>{csvPreview.validRows.length}</strong> valid · <strong className={csvPreview.invalidCount ? 'text-red-600' : 'text-green-600'}>{csvPreview.invalidCount}</strong> invalid</span>
          {csvPreview.invalidCount > 0 && (
            <button type="button" onClick={() => setCsv(formatCleanCsv(csvPreview.validRows, slug !== 'bulk-balance'))} className="rounded bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700">
              Remove invalid rows ({csvPreview.invalidCount})
            </button>
          )}
        </div>
        <div className="max-h-48 overflow-y-auto rounded border border-gray-200 dark:border-gray-800">
          <table className="w-full text-left font-mono text-xs">
            <thead className="bg-gray-50 dark:bg-gray-900">
              <tr><th className="px-2 py-1">#</th><th className="px-2 py-1">Wallet</th>{slug !== 'bulk-balance' && <th className="px-2 py-1">Amount</th>}<th className="px-2 py-1">Status</th></tr>
            </thead>
            <tbody>
              {csvPreview.rows.slice(0, 100).map((row) => (
                <tr key={row.rowNumber} className={row.error ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' : ''}>
                  <td className="px-2 py-1">{row.rowNumber}</td>
                  <td className="px-2 py-1 break-all">{row.wallet || '—'}</td>
                  {slug !== 'bulk-balance' && <td className="px-2 py-1">{row.amount || '—'}</td>}
                  <td className="px-2 py-1 font-sans">{row.error ?? 'Valid'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {csvPreview.rows.length > 100 && <p className="p-2 text-xs text-gray-500">Showing first 100 of {csvPreview.rows.length} rows.</p>}
        </div>
      </div>
    )}
    {slug === 'burn-tokens' ? <Field label="Amount to burn" value={amount} onChange={setAmount} /> : null}
    {slug === 'close-empty-accounts' ? <label className="block">Token program<select value={mintText || 'spl'} onChange={(e) => setMintText(e.target.value)} className="mt-1 w-full rounded border bg-transparent p-2"><option value="spl">SPL Token</option><option value="token-2022">Token-2022</option></select></label> : null}
    {slug !== 'devnet-mode' ? <button disabled={busy} onClick={run} className="rounded-lg bg-primary-600 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Working…' : slug === 'vanity-wallet' ? 'Why unavailable' : slug === 'swap' ? 'Get quote and swap' : ['raydium-lp','meteora-lp','orca-lp'].includes(slug) ? 'Review and create pool' : slug === 'add-remove-liquidity' ? 'Review liquidity transaction' : slug === 'burn-lp' ? 'Review permanent burn' : slug === 'lp-fee-claim' ? 'Find and claim fees' : slug === 'my-pools' ? 'Load my pools' : slug === 'token-lock' ? 'Review lock schedule' : ['security-checker','bulk-balance','wallet-scope','holder-snapshot','rent-calculator'].includes(slug) ? 'Check / estimate' : slug === 'vanity-address' ? 'Continue to token creator (+0.02 SOL)' : 'Continue'}</button> : <button onClick={run} className="rounded-lg border px-5 py-3">Show network guidance</button>}
    <SponsorSlot placement="tool" />
    {status && <pre role="status" className="whitespace-pre-wrap rounded-lg border p-4 text-sm">{status}</pre>}
    {status && /confirmed|created and seeded|tokens permanently burned/i.test(status) && <SponsorSlot placement="success" />}
    <div className="flex flex-wrap gap-3">
      {resultsCsv && <a className="inline-block rounded border px-4 py-2 text-sm" download={`solgizz-${slug}-results.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(resultsCsv)}`}>Download results CSV</a>}
      {slug === 'holder-snapshot' && snapshotAirdropCsv && (
        <button type="button" onClick={() => { saveSnapshotHandoff(mintText.trim(), snapshotAirdropCsv); void router.push('/tools/holder-airdrop/'); }} className="inline-block rounded bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700">
          Use this list in Holder Airdrop →
        </button>
      )}
    </div>
    <p className="text-xs text-gray-500">Review every wallet prompt before approving it. The security checker reports mint authorities and extension data but does not determine liquidity-pool status or whether a token is safe.</p>
    <ToolInfoSection slug={slug} />
  </main>;
}
function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block text-sm font-medium">{label}<input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-base" /></label>;
}
function parseUnits(value: string, decimals: number): bigint {
  if (!/^\d+(\.\d*)?$/.test(value.trim())) throw new Error('Enter a valid token amount.');
  const [whole, fraction = ''] = value.trim().split('.');
  if (fraction.length > decimals) throw new Error(`This token supports at most ${decimals} decimal places.`);
  return BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0');
}
function formatUnits(value: string, decimals: number): string {
  const raw = BigInt(value);
  const factor = 10n ** BigInt(decimals);
  const whole = raw / factor;
  const fraction = (raw % factor).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? `${whole.toString()}.${fraction}` : whole.toString();
}
export const getStaticPaths: GetStaticPaths = async () => ({ paths: tools.map((x) => ({ params: { slug: x.slug } })), fallback: false });
export const getStaticProps: GetStaticProps = async ({ params }) => ({ props: { slug: String(params?.slug) } });
