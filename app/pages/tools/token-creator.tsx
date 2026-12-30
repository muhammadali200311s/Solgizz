'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import {
  createAssociatedTokenAccountInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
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
import {
  getUmi,
  uploadImageToArweave,
  uploadMetadataToArweave,
  estimateUploadCost,
  estimateJsonUploadCost,
} from '@/lib/metaplex';
import { isWellKnownToken } from '@/config/tokens';
import { executeToolTransaction } from '@/lib/tx';
import { findVanityMintKeypair } from '@/lib/vanity';
import { ToolInfoSection } from '@/components/tools/ToolInfoSection';
import { confirmAction } from '@/components/ConfirmDialog';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

// ---------- URL validation & normalization ----------
function normalizeTwitterHandle(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      return '';
    }
  }
  const handle = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) return '';
  return `https://x.com/${handle}`;
}

function normalizeTelegramValue(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      return '';
    }
  }
  const handle = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (!/^[A-Za-z0-9_]{3,64}$/.test(handle)) return '';
  return `https://t.me/${handle}`;
}

function validateAndNormalizeWebsite(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.toString() : '';
  } catch {
    if (/^[a-zA-Z0-9][a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(trimmed)) {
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

export default function TokenCreator() {
  const router = useRouter();
  const wallet = useWallet();
  const { publicKey: walletPublicKey } = wallet;
  const { connection } = useConnection();
  const [form, setForm] = useState({
    name: '',
    symbol: '',
    decimals: 9,
    supply: '',
    description: '',
    website: '',
    twitter: '',
    telegram: '',
    logoFile: null as File | null,
    revokeMintAuthority: false,
    revokeFreezeAuthority: false,
  });
  const [status, setStatus] = useState<'idle' | 'uploading' | 'creating' | 'completed' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [wellKnownWarning, setWellKnownWarning] = useState<string | null>(null);
  const [irysPrice, setIrysPrice] = useState<string | null>(null);
  const [vanityPrefix, setVanityPrefix] = useState('');
  const [vanityKeypair, setVanityKeypair] = useState<Keypair | null>(null);
  const [vanitySearching, setVanitySearching] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (router.isReady && typeof router.query.vanityPrefix === 'string') {
      setVanityPrefix(router.query.vanityPrefix);
    }
  }, [router.isReady, router.query.vanityPrefix]);

  const findVanityMint = useCallback(async () => {
    setVanitySearching(true);
    setVanityKeypair(null);
    setStatus('idle');
    setMessage('Searching locally in this browser. The mint key stays in memory and is used only for this token creation.');
    try {
      const candidate = await findVanityMintKeypair(vanityPrefix);
      setVanityKeypair(candidate);
      setMessage(`Vanity mint found: ${candidate.publicKey.toBase58()}`);
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Vanity search failed.');
    } finally {
      setVanitySearching(false);
    }
  }, [vanityPrefix]);

  useEffect(() => {
    const matches = form.name.trim() && form.symbol.trim() && isWellKnownToken(form.name, form.symbol);
    setWellKnownWarning(
      matches
        ? 'This name or symbol matches a well-known token (USDC, USDT, SOL, BONK, JUP, etc.). Verify this is not impersonation.'
        : null
    );
  }, [form.name, form.symbol]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const { name, value } = e.target;
      setForm((prev) => {
        if (name === 'decimals') {
          const parsed = value === '' ? 0 : parseInt(value, 10);
          return { ...prev, decimals: Number.isNaN(parsed) ? 0 : parsed };
        }
        return { ...prev, [name]: value };
      });
    },
    []
  );

  const canUploadLogo = useCallback((file: File): boolean => file.size <= 1_000_000, []);

  const calculateIrysPrice = useCallback(
    async (file: File) => {
      const amount = await estimateUploadCost(file, connection.rpcEndpoint, wallet);
      setIrysPrice((amount / 1_000_000_000).toFixed(6));
      return amount;
    },
    [connection.rpcEndpoint, wallet]
  );

  const handleLogoChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!canUploadLogo(file)) {
        setForm((prev) => ({ ...prev, logoFile: null }));
        setIrysPrice(null);
        setStatus('error');
        setMessage('Logo must be under 1 MB.');
        if (logoRef.current) logoRef.current.value = '';
        return;
      }
      setForm((prev) => ({ ...prev, logoFile: file }));
      setIrysPrice(null);
      if (wallet.publicKey && wallet.signTransaction) {
        void calculateIrysPrice(file).catch(() => setIrysPrice(null));
      }
    },
    [wallet.publicKey, wallet.signTransaction, canUploadLogo, calculateIrysPrice]
  );

  const validateForm = useCallback((): boolean => {
    const trimmedName = form.name.trim();
    const trimmedSymbol = form.symbol.trim();
    if (!form.logoFile) {
      setMessage('Please upload a logo image.');
      return false;
    }
    if (!canUploadLogo(form.logoFile)) {
      setMessage('Logo must be under 1 MB.');
      return false;
    }
    if (!trimmedName || !trimmedSymbol) {
      setMessage('Please enter both token name and symbol.');
      return false;
    }
    if (trimmedName.length > 32 || trimmedSymbol.length > 10) {
      setMessage('Name must be 32 characters or fewer and symbol 10 characters or fewer.');
      return false;
    }
    if (!Number.isInteger(form.decimals) || form.decimals < 0 || form.decimals > 9) {
      setMessage('Decimals must be an integer between 0 and 9.');
      return false;
    }
    try {
      const rawSupply = parseUnits(form.supply, form.decimals);
      if (rawSupply <= 0n) throw new Error();
      if (rawSupply > 18_446_744_073_709_551_615n) {
        setMessage('Supply exceeds the SPL token uint64 limit.');
        return false;
      }
    } catch {
      setMessage('Enter a positive supply with no more decimal places than the selected decimals.');
      return false;
    }
    if (form.website && validateAndNormalizeWebsite(form.website) === '') {
      setMessage('Please enter a valid HTTPS/HTTP website URL.');
      return false;
    }
    if (form.twitter && normalizeTwitterHandle(form.twitter) === '') {
      setMessage('Please enter a valid X handle or URL.');
      return false;
    }
    if (form.telegram && normalizeTelegramValue(form.telegram) === '') {
      setMessage('Please enter a valid Telegram handle or URL.');
      return false;
    }
    return true;
  }, [form, canUploadLogo]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      if (!walletPublicKey) {
        setMessage('Please connect your wallet first.');
        setStatus('error');
        return;
      }

      if (!validateForm()) {
        setStatus('error');
        return;
      }
      if (vanityPrefix.trim() && !vanityKeypair) {
        setStatus('error');
        setMessage('Find the requested vanity mint address first, or clear the prefix.');
        return;
      }

      const trimmedName = form.name.trim();
      const trimmedSymbol = form.symbol.trim();
      const trimmedDescription = form.description.trim() || `${trimmedName} is an SPL token`;
      const websiteUrl = validateAndNormalizeWebsite(form.website);
      const twitterUrl = normalizeTwitterHandle(form.twitter);
      const telegramUrl = normalizeTelegramValue(form.telegram);

      setStatus('uploading');
      setMessage('Estimating permanent Arweave upload cost via Irys…');

      try {
        const logoPrice = await calculateIrysPrice(form.logoFile!);
        const metadataDraft = {
          name: trimmedName,
          symbol: trimmedSymbol,
          description: trimmedDescription,
          image: `https://arweave.net/${'x'.repeat(43)}`,
          extensions: {
            website: websiteUrl || null,
            twitter: twitterUrl || null,
            telegram: telegramUrl || null,
          },
        };
        const metadataPrice = await estimateJsonUploadCost(metadataDraft, connection.rpcEndpoint, wallet);
        const warningLine = wellKnownWarning ? `${wellKnownWarning}\n` : '';
        if (
          !(await confirmAction(
            `${warningLine}Create ${trimmedName} (${trimmedSymbol}) with initial supply ${form.supply}.\nPlatform fee: Free (0 SOL)\nEstimated logo upload (Irys/Arweave): ${(logoPrice / 1e9).toFixed(6)} SOL\nEstimated metadata upload (Irys/Arweave): ${(metadataPrice / 1e9).toFixed(6)} SOL\nNetwork fees and rent are additional. Uploads are permanent and may remain on Arweave if token creation is later cancelled.`,
            { title: 'Confirm Arweave Upload', confirmLabel: 'Upload & Continue' }
          ))
        ) {
          setStatus('idle');
          setMessage('Cancelled before upload.');
          return;
        }

        const logoUpload = await uploadImageToArweave(form.logoFile!, connection.rpcEndpoint, wallet);

        const metadata = {
          name: trimmedName,
          symbol: trimmedSymbol,
          description: trimmedDescription,
          image: logoUpload.url,
          seller_fee_basis_points: 0,
          extensions: {
            website: websiteUrl || null,
            twitter: twitterUrl || null,
            telegram: telegramUrl || null,
          },
          attributes: [
            { trait_type: 'decimals', value: form.decimals },
            { trait_type: 'supply', value: form.supply.trim() },
          ],
          properties: {
            files: [
              {
                type: form.logoFile!.type || 'image/png',
                uri: logoUpload.url,
              },
            ],
            category: 'image',
          },
        };

        const metadataUpload = await uploadMetadataToArweave(metadata, connection.rpcEndpoint, wallet);
        const mintKeypair = vanityKeypair || Keypair.generate();
        const mintPubkey = mintKeypair.publicKey;
        const tokenAccount = getAssociatedTokenAddressSync(mintPubkey, walletPublicKey, false);
        const totalSupply = parseUnits(form.supply, form.decimals);
        const instructions: TransactionInstruction[] = [];

        const [mintRent, ataRent, metadataRent] = await Promise.all([
          connection.getMinimumBalanceForRentExemption(82),
          connection.getMinimumBalanceForRentExemption(165),
          connection.getMinimumBalanceForRentExemption(679),
        ]);

        // 1. Create mint account
        instructions.push(
          SystemProgram.createAccount({
            fromPubkey: walletPublicKey,
            newAccountPubkey: mintPubkey,
            lamports: mintRent,
            space: 82,
            programId: TOKEN_PROGRAM_ID,
          })
        );

        // 2. Initialize mint
        instructions.push(
          createInitializeMintInstruction(mintPubkey, form.decimals, walletPublicKey, walletPublicKey)
        );

        // 3. Create associated token account
        instructions.push(
          createAssociatedTokenAccountInstruction(walletPublicKey, tokenAccount, walletPublicKey, mintPubkey)
        );

        // 4. Mint initial supply
        instructions.push(createMintToInstruction(mintPubkey, tokenAccount, walletPublicKey, totalSupply));

        // 5. Create on-chain Metaplex Token Metadata
        const umi = getUmi(connection.rpcEndpoint, wallet);
        const metadataProgram = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
        const metadataPda = PublicKey.findProgramAddressSync(
          [new TextEncoder().encode('metadata'), metadataProgram.toBuffer(), mintPubkey.toBuffer()],
          metadataProgram
        )[0];
        const metadataBuilder = createMetadataAccountV3(umi, {
          metadata: fromWeb3JsPublicKey(metadataPda),
          mint: fromWeb3JsPublicKey(mintPubkey),
          mintAuthority: umi.identity,
          updateAuthority: umi.identity,
          payer: umi.payer,
          data: {
            name: trimmedName,
            symbol: trimmedSymbol,
            uri: metadataUpload.url,
            sellerFeeBasisPoints: 0,
            creators: null,
            collection: null,
            uses: null,
          },
          isMutable: true,
          collectionDetails: null,
        });
        instructions.push(toWeb3JsInstruction(metadataBuilder.getInstructions()[0]));

        // 6. Optional authority revokes (atomic inside same transaction)
        if (form.revokeMintAuthority) {
          instructions.push(
            createSetAuthorityInstruction(mintPubkey, walletPublicKey, AuthorityType.MintTokens, null)
          );
        }
        if (form.revokeFreezeAuthority) {
          instructions.push(
            createSetAuthorityInstruction(mintPubkey, walletPublicKey, AuthorityType.FreezeAccount, null)
          );
        }

        setStatus('creating');
        setMessage('Simulating and sending atomic token creation transaction…');

        const signature = await executeToolTransaction({
          wallet: wallet as any,
          instructions,
          description: `Create SPL token "${trimmedName}" (${trimmedSymbol}) with ${form.supply.trim()} supply${vanityKeypair ? ` and vanity mint ${mintPubkey.toBase58()}` : ''}`,
          warnings: wellKnownWarning ? [wellKnownWarning] : [],
          additionalRentLamports: mintRent + ataRent + metadataRent,
          signers: [mintKeypair],
        });

        setStatus('completed');
        setVanityKeypair(null);
        setMessage(
          `Token created!\nSignature: ${signature}\nMint: ${mintPubkey.toBase58()}\nAssociated Token Account: ${tokenAccount.toBase58()}\nMetadata: ${metadataUpload.url}`
        );
      } catch (error) {
        console.error('Token creation error:', error);
        setMessage(error instanceof Error ? error.message : String(error));
        setStatus('error');
      }
    },
    [form, vanityPrefix, vanityKeypair, wallet, walletPublicKey, connection, wellKnownWarning, validateForm, calculateIrysPrice]
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Head><title>SPL Token Creator | Solgizz</title></Head>
      <section className="rounded-[24px] bg-[#F2F2F7] p-6 sm:p-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[#48484A]">
            <Link href="/tools" className="hover:text-[#007AFF]">← All Tools</Link> <span className="mx-1 text-[#8E8E93]">/</span> SPL Token Creator
          </p>
          <span className="rounded-full bg-[#009963]/10 px-3 py-1 text-xs font-medium text-[#009963]">
            100% Free · 0 SOL Fee
          </span>
        </div>
        <h1 className="text-3xl font-medium tracking-[-0.03em] text-[#1C1C1E] sm:text-4xl">SPL Token Creator</h1>
        <p className="text-sm leading-relaxed text-[#48484A]">
          Create an SPL token with Arweave metadata, logo, and optional free authority revokes. Only Solana network fees, refundable rent, and Arweave storage cost apply.
        </p>
      </section>

      <section className="dm-card space-y-3 rounded-[20px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1C1C1E]">Optional vanity mint prefix</h2>
          <span className="rounded-full bg-[#009963]/10 px-2.5 py-0.5 text-xs font-medium text-[#009963]">Free</span>
        </div>
        <p className="text-xs leading-relaxed text-[#48484A]">
          Search runs locally in your browser (1–2 base58 characters). The generated mint key stays in memory only for this creation transaction.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={vanityPrefix}
            onChange={(e) => {
              setVanityPrefix(e.target.value);
              setVanityKeypair(null);
            }}
            maxLength={2}
            className="dm-input !mt-0 min-w-0 flex-1"
            placeholder="e.g. So"
          />
          <button
            type="button"
            disabled={vanitySearching || !vanityPrefix.trim()}
            onClick={findVanityMint}
            className="white-btn-shadow shrink-0 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#1C1C1E] hover:bg-[#F2F2F7] disabled:opacity-50"
          >
            {vanitySearching ? 'Searching…' : vanityKeypair ? 'Search again' : 'Find address'}
          </button>
        </div>
        {vanityKeypair && (
          <p className="rounded-[10px] bg-[#009963]/10 px-3 py-2 font-mono text-xs text-[#009963] break-all">
            Selected mint: {vanityKeypair.publicKey.toBase58()}
          </p>
        )}
      </section>

      <form onSubmit={handleSubmit} className="dm-card space-y-5 rounded-[24px] p-6 sm:p-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">Token Name</label>
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              maxLength={32}
              className="dm-input"
              placeholder="e.g. MyToken"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">Symbol</label>
            <input
              type="text"
              name="symbol"
              value={form.symbol}
              onChange={handleChange}
              maxLength={10}
              className="dm-input"
              placeholder="e.g. MYTKN"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">
              Decimals <span className="text-xs font-normal text-[#8E8E93]">(0–9)</span>
            </label>
            <input
              type="number"
              name="decimals"
              onChange={handleChange}
              className="dm-input"
              min="0"
              max="9"
              value={form.decimals}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">Initial Supply</label>
            <input
              type="text"
              inputMode="decimal"
              name="supply"
              value={form.supply}
              onChange={handleChange}
              className="dm-input"
              placeholder="e.g. 1000000"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">
            Description <span className="text-xs font-normal text-[#8E8E93]">(optional)</span>
          </label>
          <textarea
            name="description"
            value={form.description}
            onChange={handleChange}
            className="dm-textarea h-24 resize-none"
            placeholder="Describe your token..."
            rows={3}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">Website</label>
            <input
              type="text"
              name="website"
              value={form.website}
              onChange={handleChange}
              className="dm-input"
              placeholder="https://example.com"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">X (Twitter)</label>
            <input
              type="text"
              name="twitter"
              value={form.twitter}
              onChange={handleChange}
              className="dm-input"
              placeholder="@handle"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">Telegram</label>
            <input
              type="text"
              name="telegram"
              value={form.telegram}
              onChange={handleChange}
              className="dm-input"
              placeholder="@handle"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-[#1C1C1E]">
            Logo (PNG/JPEG/SVG, max 1 MB){' '}
            <span className="text-xs font-normal text-[#8E8E93]">
              Uploaded to Arweave via Irys
            </span>
            {irysPrice !== null && (
              <span className="ml-1 text-xs font-medium text-[#009963]">Est. {irysPrice} SOL</span>
            )}
          </label>
          <input
            ref={logoRef}
            type="file"
            accept="image/png,image/jpeg,image/svg+xml"
            onChange={handleLogoChange}
            className="mt-1.5 w-full rounded-[12px] border border-[#E5E5EB] bg-[#F2F2F7] px-3 py-2.5 text-sm text-[#1C1C1E] file:mr-3 file:rounded-full file:border-0 file:bg-[#1C1C1E] file:px-4 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-[#2C2C2E]"
          />
          {form.logoFile && (
            <div className="mt-2 text-sm text-[#009963]">
              Selected: {form.logoFile.name} ({(form.logoFile.size / 1024).toFixed(1)} KB)
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#1C1C1E]">
            <input
              type="checkbox"
              checked={form.revokeMintAuthority}
              onChange={(e) => setForm((prev) => ({ ...prev, revokeMintAuthority: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300"
            />
            Revoke Mint Authority (fix supply permanently)
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#1C1C1E]">
            <input
              type="checkbox"
              checked={form.revokeFreezeAuthority}
              onChange={(e) => setForm((prev) => ({ ...prev, revokeFreezeAuthority: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300"
            />
            Revoke Freeze Authority (cannot freeze wallets)
          </label>
        </div>

        {wellKnownWarning && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {wellKnownWarning}
          </div>
        )}

        <div className="rounded-lg border border-[#E5E5EB] bg-[#F2F2F7] p-3 text-sm text-[#1C1C1E]">
          <strong>Platform fee:</strong> <span className="font-semibold text-[#009963]">Free (0 SOL)</span>
          <span className="ml-2 text-[#48484A]">
            (only Solana network fee, refundable account rent, and Arweave storage apply)
          </span>
        </div>

        <button
          type="submit"
          disabled={status === 'uploading' || status === 'creating'}
          className={`w-full rounded-full px-6 py-3 text-base font-medium transition-colors ${
            status === 'uploading' || status === 'creating'
              ? 'cursor-not-allowed bg-gray-400 text-white'
              : 'black-btn-shadow bg-[#1C1C1E] text-white hover:bg-[#2C2C2E]'
          }`}
        >
          {status === 'uploading'
            ? 'Uploading…'
            : status === 'creating'
              ? 'Creating…'
              : status === 'completed'
                ? 'Create another token'
                : 'Create Token'}
        </button>

        {status === 'completed' && (
          <pre role="status" className="mt-4 whitespace-pre-wrap break-all rounded-[16px] bg-[#1D1D1F] p-5 font-mono text-xs text-[#4ADE80]">
            {message}
          </pre>
        )}

        {status === 'error' && (
          <div role="alert" className="mt-4 rounded-[14px] border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {message}
          </div>
        )}
      </form>

      <ToolInfoSection slug="token-creator" />
    </div>
  );
}
