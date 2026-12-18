'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useConnection } from '@solana/wallet-adapter-react';
import {
  createAssociatedTokenAccountInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createSetAuthorityInstruction,
  AuthorityType,
} from '@solana/spl-token';
import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  Keypair,
} from '@solana/web3.js';
import { createMetadataAccountV3 } from '@metaplex-foundation/mpl-token-metadata';
import { fromWeb3JsPublicKey, toWeb3JsInstruction } from '@metaplex-foundation/umi-web3js-adapters';
import { getUmi, uploadImageToArweave, uploadMetadataToArweave, estimateUploadCost, estimateJsonUploadCost } from '@/lib/metaplex';
import { isWellKnownToken, getFee, formatSol } from '@/config/fees';
import { executeToolTransaction } from '@/lib/tx';
import { findVanityMintKeypair } from '@/lib/vanity';
import { SponsorSlot } from '@/components/SponsorSlot';
import { ToolInfoSection } from '@/components/tools/ToolInfoSection';
import Link from 'next/link';
import { useRouter } from 'next/router';

// ---------- URL validation & normalization ----------
function normalizeTwitterHandle(value: string): string {
  // Accept @handle or full URL, return full URL
  const trimmed = value.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      // fall through to @handle
    }
  }
  // Strip leading @ if present
  const handle = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (!handle) return '';
  return `https://x.com/${handle}`;
}

function normalizeTelegramValue(value: string): string {
  // Accept @handle or full t.me URL, return full URL
  const trimmed = value.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      // fall through to @handle
    }
  }
  const handle = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (!handle) return '';
  return `https://t.me/${handle}`;
}

function validateAndNormalizeWebsite(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    new URL(trimmed);
    return trimmed;
  } catch {
    // Prepend https:// if missing but looks like a domain
    if (/^[a-zA-Z0-9][a-zA-Z0-9.-]+[a-zA-Z]{2,}$/.test(trimmed)) {
      return `https://${trimmed}`;
    }
    return '';
  }
}

function parseUnits(value: string, decimals: number): bigint {
  const normalized = value.trim();
  if (!/^\d+(\.\d*)?$/.test(normalized)) throw new Error('Invalid token supply.');
  const [whole, fraction = ''] = normalized.split('.');
  if (fraction.length > decimals) throw new Error('Too many decimal places.');
  return BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0');
}

// ---------- Mint keypair (one-time, never an authority) ----------
function createMintKeypair(): Keypair { return Keypair.generate(); }

function deriveAssociatedTokenAddress(mint: PublicKey, owner: PublicKey): PublicKey {
  return getAssociatedTokenAddressSync(mint, owner, false);
}

export default function TokenCreator() {
  const router = useRouter();
  const wallet = useWallet();
  const { publicKey: walletPublicKey } = wallet;
  const { connection } = useConnection();
  const [form, setForm] = useState({
    name: '',
    symbol: '',
    decimals: 0,
    supply: '0',
    description: '',
    website: '',
    twitter: '',
    telegram: '',
    logoFile: null as File | null,
    revokeMintAuthority: false,
    revokeFreezeAuthority: false,
    referrer: null as string | null,
  });
  const [status, setStatus] = useState<'idle' | 'uploading' | 'creating' | 'completed' | 'error'>('idle');
  const [message, setMessage] = useState<string>('');
  const [wellKnownWarning, setWellKnownWarning] = useState<string | null>(null);
  const [metadataUrl, setMetadataUrl] = useState<string | null>(null);
  const [irysPrice, setIrysPrice] = useState<string | null>(null);
  const [vanityPrefix, setVanityPrefix] = useState('');
  const [vanityKeypair, setVanityKeypair] = useState<Keypair | null>(null);
  const [vanitySearching, setVanitySearching] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (router.isReady && typeof router.query.vanityPrefix === 'string') setVanityPrefix(router.query.vanityPrefix);
  }, [router.isReady, router.query.vanityPrefix]);

  const findVanityMint = useCallback(async () => {
    setVanitySearching(true);
    setVanityKeypair(null);
    setMessage('Searching locally in this browser. The mint key stays in memory and is used only for this token creation.');
    try {
      const candidate = await findVanityMintKeypair(vanityPrefix);
      setVanityKeypair(candidate);
      setMessage(`Vanity mint found: ${candidate.publicKey.toBase58()}. The mint fee add-on is 0.02 SOL.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Vanity search failed.');
    } finally { setVanitySearching(false); }
  }, [vanityPrefix]);

  useEffect(() => {
    const matches = form.name.trim() && form.symbol.trim() && isWellKnownToken(form.name, form.symbol);
    setWellKnownWarning(matches ? 'This name or symbol matches a well-known token (USDC, USDT, SOL, BONK, JUP, etc.). Verify this is not impersonation.' : null);
  }, [form.name, form.symbol]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm(prev => {
      if (name === 'decimals') return { ...prev, decimals: value ? parseInt(value, 10) : 0 };
      if (name === 'name') return { ...prev, name: value };
      if (name === 'symbol') return { ...prev, symbol: value };
      if (name === 'supply') return { ...prev, supply: value };
      if (name === 'description') return { ...prev, description: value };
      if (name === 'website') return { ...prev, website: value };
      if (name === 'twitter') return { ...prev, twitter: value };
      if (name === 'telegram') return { ...prev, telegram: value };
      return prev;
    });
  }, []);

  const canUploadLogo = useCallback((file: File): boolean => file.size <= 1_000_000, []);

  const calculateIrysPrice = useCallback(async (file: File) => {
    const amount = await estimateUploadCost(file, connection.rpcEndpoint, wallet);
    setIrysPrice((amount / 1_000_000_000).toFixed(6));
    return amount;
  }, [connection.rpcEndpoint, wallet]);

  const handleLogoChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setForm(prev => ({ ...prev, logoFile: file }));
      setIrysPrice(null);
      if (wallet.publicKey && wallet.signTransaction && canUploadLogo(file)) {
        void calculateIrysPrice(file).catch(() => setIrysPrice(null));
      }
    }
  }, [wallet.publicKey, wallet.signTransaction, canUploadLogo, calculateIrysPrice]);

  // Validate form inputs before submit
  const validateForm = useCallback((): boolean => {
    if (!form.logoFile) {
      setMessage('❌ Please upload a logo');
      return false;
    }
    if (!canUploadLogo(form.logoFile!)) {
      setMessage('❌ Logo must be under 1MB');
      return false;
    }
    if (!form.name || !form.symbol) {
      setMessage('❌ Please enter name and symbol');
      return false;
    }
    if (form.name.length > 32 || form.symbol.length > 10) {
      setMessage('❌ Name must be 32 characters or fewer and symbol 10 characters or fewer.');
      return false;
    }
    if (!Number.isInteger(form.decimals) || form.decimals < 0 || form.decimals > 9) {
      setMessage('❌ Decimals must be between 0 and 9.');
      return false;
    }
    try {
      if (parseUnits(form.supply, form.decimals) <= 0n) throw new Error();
    } catch {
      setMessage('❌ Enter a positive supply with no more decimal places than the selected decimals.');
      return false;
    }
    // Validate website
    if (form.website && validateAndNormalizeWebsite(form.website) === '') {
      setMessage('❌ Please enter a valid website URL');
      return false;
    }
    // Validate Twitter
    if (form.twitter && normalizeTwitterHandle(form.twitter) === '') {
      setMessage('❌ Please enter a valid X handle or URL');
      return false;
    }
    // Validate Telegram
    if (form.telegram && normalizeTelegramValue(form.telegram) === '') {
      setMessage('❌ Please enter a valid Telegram handle or URL');
      return false;
    }
    return true;
  }, [form, canUploadLogo]);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    if (!walletPublicKey) {
      setMessage('❌ Please connect your wallet first');
      setStatus('error');
      return;
    }

    if (!validateForm()) {
      setStatus('error');
      return;
    }
    const configuredTreasury = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
    try {
      if (!configuredTreasury) throw new Error();
      new PublicKey(configuredTreasury);
    } catch {
      setStatus('error');
      setMessage('Configure a valid public treasury address before using token creation.');
      return;
    }
    if (vanityPrefix && !vanityKeypair) {
      setStatus('error');
      setMessage('Find the requested vanity mint address before creating this token.');
      return;
    }

    // Show warning if well-known token
    if (wellKnownWarning) setMessage(`⚠️ ${wellKnownWarning}`);

    setStatus('uploading');
    setMessage('Uploading logo + metadata to Arweave via Irys...');

    try {
      // 1. Normalize social URLs
      const websiteUrl = validateAndNormalizeWebsite(form.website);
      const twitterUrl = normalizeTwitterHandle(form.twitter);
      const telegramUrl = normalizeTelegramValue(form.telegram);

      // Quote both permanent uploads before requesting any wallet approval.
      const logoPrice = await calculateIrysPrice(form.logoFile!);
      const metadataDraft = {
        name: form.name,
        symbol: form.symbol,
        description: form.description || `${form.name} is an SPL token`,
        image: `https://arweave.net/${'x'.repeat(43)}`,
        extensions: { website: validateAndNormalizeWebsite(form.website) || null, twitter: normalizeTwitterHandle(form.twitter) || null, telegram: normalizeTelegramValue(form.telegram) || null },
      };
      const metadataPrice = await estimateJsonUploadCost(metadataDraft, connection.rpcEndpoint, wallet);
      const vanityFeeLamports = vanityPrefix ? getFee('VANITY_TOKEN_ADDRESS') : 0;
      const totalFeeLamports = getFee('SPL_TOKEN_CREATOR') + vanityFeeLamports;
      if (!window.confirm(`${wellKnownWarning ? `${wellKnownWarning}\n` : ''}Create ${form.name} (${form.symbol}) with initial supply ${form.supply}.\nSolgizz fee: ${formatSol(totalFeeLamports)} SOL\nEstimated logo upload: ${(logoPrice / 1e9).toFixed(6)} SOL\nEstimated metadata upload: ${(metadataPrice / 1e9).toFixed(6)} SOL\nNetwork fees and rent are additional. Uploads are permanent and may remain on Arweave if token creation is later cancelled. Continue?`)) {
        setStatus('idle'); setMessage('Cancelled before upload.'); return;
      }

      // 3. Upload logo to Arweave via Irys
      const logoUpload = await uploadImageToArweave(form.logoFile!, connection.rpcEndpoint, wallet);

      // 4. Build metadata JSON with FULL URLs and extensions
      const metadata = {
        name: form.name,
        symbol: form.symbol,
        description: form.description || `${form.name} is an SPL token`,
        image: logoUpload.url,
        extensions: {
          website: websiteUrl || null,
          twitter: twitterUrl || null,
          telegram: telegramUrl || null,
        } as const,
        attributes: [
          { trait_type: 'decimals', value: form.decimals },
          { trait_type: 'supply', value: form.supply },
        ],
        creators: null,
        sellerFee_basis_points: 0,
        properties: {
          files: [
            {
              type: 'image',
              uri: logoUpload.url,
              permanence: 'ar',
            },
          ],
          category: 'image',
          creators: null,
        },
      } as const;

      // 5. Upload metadata to Arweave via Irys
      const metadataUpload = await uploadMetadataToArweave(metadata, connection.rpcEndpoint, wallet);

      setMetadataUrl(metadataUpload.url);
      setMessage(`Logo: ${logoUpload.url}\nMetadata: ${metadataUpload.url}`);

      // 6. Derive mint and ATA addresses
      const mintKeypair = vanityKeypair || createMintKeypair();
      const mintPubkey = mintKeypair.publicKey;
      const tokenAccount = deriveAssociatedTokenAddress(mintPubkey, walletPublicKey);

      // 7. Calculate fee

      // 8. Build transaction instructions in EXACT atomic order
      // Order is critical: fee MUST be last instruction
      const totalSupply = parseUnits(form.supply, form.decimals);
      if (totalSupply > 18_446_744_073_709_551_615n) throw new Error('Supply exceeds the SPL token amount limit.');
      const instructions: TransactionInstruction[] = [];

      // Instruction 1: Create mint account (SystemProgram.createAccount)
      // The one-time mint keypair ONLY signs this; it is NEVER an authority
      const rentExemption = await connection.getMinimumBalanceForRentExemption(82);
      instructions.push(
        SystemProgram.createAccount({
          fromPubkey: walletPublicKey,
          newAccountPubkey: mintPubkey,
          lamports: rentExemption,
          space: 82,
          programId: TOKEN_PROGRAM_ID,
        })
      );

      // Instruction 2: Initialize mint - user's wallet is mint & freeze authority
      instructions.push(
        createInitializeMintInstruction(
          mintPubkey,
          form.decimals,
          walletPublicKey, // mint authority = user's wallet
          walletPublicKey, // freeze authority = user's wallet
        )
      );

      // Instruction 3: Create associated token account
      instructions.push(
        createAssociatedTokenAccountInstruction(walletPublicKey, tokenAccount, walletPublicKey, mintPubkey)
      );

      // Instruction 4: Mint to (create initial supply)
      instructions.push(
        createMintToInstruction(mintPubkey, tokenAccount, walletPublicKey, totalSupply)
      );

      // Instruction 5: Create on-chain Token Metadata via Metaplex Umi → convert to web3.js instruction
      // The user's wallet is the update authority; mint authority = user's wallet
      try {
        const umi = getUmi(connection.rpcEndpoint, wallet);
        const metadataProgram = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
        const metadataPda = PublicKey.findProgramAddressSync(
          [new TextEncoder().encode('metadata'), metadataProgram.toBuffer(), mintPubkey.toBuffer()], metadataProgram
        )[0];
        const metadataBuilder = createMetadataAccountV3(umi, {
          metadata: fromWeb3JsPublicKey(metadataPda),
          mint: fromWeb3JsPublicKey(mintPubkey),
          mintAuthority: umi.identity,
          updateAuthority: umi.identity,
          payer: umi.payer,
          data: { name: form.name, symbol: form.symbol, uri: metadataUpload.url, sellerFeeBasisPoints: 0, creators: null, collection: null, uses: null },
          isMutable: true,
          collectionDetails: null,
        });
        const web3JsIns = toWeb3JsInstruction(metadataBuilder.getInstructions()[0]);
        instructions.push(web3JsIns);
      } catch (metaError: any) {
        console.error('Metadata account creation failed:', metaError);
        // If metadata fails, the whole tx must fail - no partial success
        throw new Error(`Metadata creation failed: ${metaError.message}`);
      }

      // Instruction 6: Revoke Mint Authority (if checked) - user's wallet removes authority
      if (form.revokeMintAuthority) {
        instructions.push(
          createSetAuthorityInstruction(
            mintPubkey,
            walletPublicKey,
            AuthorityType.MintTokens,
            null // remove mint authority
          )
        );
      }

      // Instruction 7: Revoke Freeze Authority (if checked) - user's wallet removes authority
      if (form.revokeFreezeAuthority) {
        instructions.push(
          createSetAuthorityInstruction(
            mintPubkey,
            walletPublicKey,
            AuthorityType.FreezeAccount,
            null // remove freeze authority
          )
        );
      }

      // Note: Solgizz fee transfer (SOL to treasury) will be appended LAST
      // by executeToolTransaction via appendFeeInstruction - we do NOT add it here

      setStatus('creating');
      setMessage('Building atomic transaction with metadata and fee...');

      // 9. Execute transaction - fee appended LAST by executeToolTransaction
      const treasuryAddress = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
      if (!treasuryAddress) {
        throw new Error('Treasury address not configured');
      }

      const result = await executeToolTransaction({
        wallet: wallet as any,
        instructions,
        feeOptions: {
          tool: 'SPL_TOKEN_CREATOR' as const,
          referrerPublicKey: form.referrer ? new PublicKey(form.referrer) : undefined,
          additionalFeeLamports: vanityFeeLamports,
        },
        description: `Create SPL token "${form.name}" (${form.symbol}) with ${form.supply} supply${vanityPrefix ? ` and mint prefix ${vanityPrefix}` : ''}`,
        warnings: wellKnownWarning ? [wellKnownWarning] : [],
        additionalRentLamports: rentExemption + await connection.getMinimumBalanceForRentExemption(165) + await connection.getMinimumBalanceForRentExemption(679),
        signers: [mintKeypair],
      });

      setStatus('completed');
      setVanityKeypair(null);
      setMessage(`✅ Token created! Signature: ${result}\nMint: ${mintPubkey.toBase58()}\nAssociated Token Account: ${tokenAccount.toBase58()}\nMetadata: ${metadataUpload.url}\nOn-chain metadata created via Metaplex`);

    } catch (error: any) {
      console.error('Token creation error:', error);
      setMessage(`❌ Error: ${error.message || error}`);
      setStatus('error');
    }
  }, [form, vanityPrefix, vanityKeypair, wallet, walletPublicKey, connection, wellKnownWarning, validateForm, calculateIrysPrice]);

  return (
    <div className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">SPL Token Creator</h1>

      <section className="mb-6 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
        <h2 className="font-semibold">Optional vanity mint prefix <span className="text-sm font-normal text-gray-500">(+0.02 SOL)</span></h2>
        <p className="my-2 text-sm text-gray-600 dark:text-gray-400">Search runs locally in your browser. Only prefixes of one or two base58 characters are supported so the search stays practical. The generated mint key remains in memory and is used only in this creation transaction.</p>
        <div className="flex gap-2">
          <input value={vanityPrefix} onChange={(e) => { setVanityPrefix(e.target.value); setVanityKeypair(null); }} maxLength={2} className="min-w-0 flex-1 rounded border border-gray-300 bg-transparent px-3 py-2" placeholder="e.g. So" />
          <button type="button" disabled={vanitySearching || !vanityPrefix} onClick={findVanityMint} className="rounded bg-gray-800 px-4 py-2 text-white disabled:opacity-50">{vanitySearching ? 'Searching…' : vanityKeypair ? 'Search again' : 'Find address'}</button>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Name & Symbol */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Token Name
            </label>
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400"
              placeholder="e.g. MyToken"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Symbol
            </label>
            <input
              type="text"
              name="symbol"
              value={form.symbol}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400"
              placeholder="e.g. MYTKN"
              required
            />
          </div>
        </div>

        {/* Decimals & Supply */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Decimals
              <span className="text-xs text-gray-500 dark:text-gray-400">0-9</span>
            </label>
            <input
              type="number"
              name="decimals"
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400"
              min="0"
              max="9"
              value={form.decimals}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Initial Supply
            </label>
            <input
              type="number"
              name="supply"
              value={form.supply}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400"
              placeholder="0"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Description
            <span className="text-xs text-gray-500 dark:text-gray-400">(optional)</span>
          </label>
          <textarea
            name="description"
            value={form.description}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg h-24 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400 resize-none"
            placeholder="Describe your token..."
            rows={3}
          ></textarea>
        </div>

        {/* Website & Twitter & Telegram */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Website
            </label>
            <input
              type="url"
              name="website"
              value={form.website}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400"
              placeholder="https://example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              X (Twitter)
            </label>
            <input
              type="text"
              name="twitter"
              value={form.twitter}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400"
              placeholder="@yourhandle or https://x.com/handle"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Telegram
            </label>
            <input
              type="text"
              name="telegram"
              value={form.telegram}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 dark:focus:ring-primary-400"
              placeholder="e.g. username or https://t.me/handle"
            />
          </div>
        </div>

        {/* Logo Upload */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Logo (PNG, max 1MB)
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Uploaded to Arweave via Irys (user pays ~0.01-0.03 SOL from their wallet)
            </span>
            {irysPrice !== null && <> Irys est.: <span className="text-green-600 ml-1">{irysPrice} SOL</span></>}
          </label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/svg+xml"
            onChange={handleLogoChange}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm"
          />
          {form.logoFile && (
            <div className="mt-2 text-sm text-green-600 dark:text-green-400">
              Logo: {form.logoFile.name} ({(form.logoFile.size / 1024 / 1024).toFixed(1)} MB)
            </div>
          )}
        </div>

        {/* Authority Revoke Checkboxes */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                checked={form.revokeMintAuthority}
                onChange={(e) => setForm(prev => ({ ...prev, revokeMintAuthority: e.target.checked }))}
                className="rounded border-gray-300 dark:border-gray-600 w-4 h-4 focus:ring-primary-500"
              />
              Revoke Mint Authority (freeze supply permanently, free)
            </label>
          </div>
          <div>
            <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                checked={form.revokeFreezeAuthority}
                onChange={(e) => setForm(prev => ({ ...prev, revokeFreezeAuthority: e.target.checked }))}
                className="rounded border-gray-300 dark:border-gray-600 w-4 h-4 focus:ring-primary-500"
              />
              Revoke Freeze Authority (remove freeze ability, free)
            </label>
          </div>
        </div>

        {/* Well-known token warning */}
        {wellKnownWarning && (
          <div className="p-4 bg-red-100 dark:bg-red-900/30 rounded-lg mb-4 text-red-800 dark:text-red-400">
            {wellKnownWarning}
          </div>
        )}

        {/* Fee display */}
        <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-sm mb-4">
          <strong>Solgizz fee:</strong> {formatSol(getFee('SPL_TOKEN_CREATOR') + (vanityPrefix ? getFee('VANITY_TOKEN_ADDRESS') : 0))} SOL
          <span className="text-gray-500 dark:text-gray-400 ml-2">(network fee + rent + permanent storage are separate wallet costs)</span>
        </div>

        <button
          type="submit"
          disabled={status === 'uploading' || status === 'creating'}
          className={`w-full rounded-lg px-6 py-3 text-lg font-medium transition-colors ${status === 'uploading' || status === 'creating' ? 'cursor-not-allowed bg-gray-400 text-white' : 'bg-primary-600 text-white hover:bg-primary-700'}`}
        >
          {status === 'uploading' ? 'Uploading…' : status === 'creating' ? 'Creating…' : status === 'completed' ? 'Create another token' : 'Create Token'}
        </button>

        {status === 'completed' && (
          <>
            <div className="mt-4 p-4 bg-green-100 dark:bg-green-900/30 rounded-lg text-green-800 dark:text-green-400">
              ✅ {message}
            </div>
            <SponsorSlot placement="success" />
          </>
        )}

        {status === 'error' && (
          <div className="mt-4 p-4 bg-red-100 dark:bg-red-900/30 rounded-lg text-red-800 dark:text-red-400">
            ❌ {message}
          </div>
        )}
      </form>
      <SponsorSlot placement="tool" />
      <ToolInfoSection slug="token-creator" />
    </div>
  );
}
