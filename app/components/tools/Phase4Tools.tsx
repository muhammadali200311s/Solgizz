import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js';
import {
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  createInitializeMintInstruction,
  createMintToInstruction,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddress,
  getMint,
  getAccount,
  createBurnInstruction,
  createCloseAccountInstruction,
  createTransferCheckedInstruction,
  unpackAccount,
  getTransferFeeConfig,
  getTransferFeeAmount,
  createWithdrawWithheldTokensFromAccountsInstruction,
} from '@solana/spl-token';
import { createMetadataAccountV3 } from '@metaplex-foundation/mpl-token-metadata';
import { fromWeb3JsPublicKey, toWeb3JsInstruction } from '@metaplex-foundation/umi-web3js-adapters';
import { confirmAction } from '@/components/ConfirmDialog';
import {
  getUmi,
  estimateUploadCost,
  estimateJsonUploadCost,
  uploadImageToArweave,
  uploadMetadataToArweave,
} from '@/lib/metaplex';
import { getNetwork } from '@/config/network';
import { ToolInfoSection } from '@/components/tools/ToolInfoSection';
import { sendAndConfirmWalletTx } from '@/lib/tx';
import BN from 'bn.js';
import Papa from 'papaparse';
import { Buffer } from 'buffer';

const labels: Record<string, { title: string; description: string }> = {
  launchpad: {
    title: 'Launchpad Create',
    description: 'Create on Pump.fun, Raydium LaunchLab, or letsBONK.fun. No bundled buys.',
  },
  'creator-fee-claim': {
    title: 'Creator Fee Claim',
    description: 'Collect creator fees from Pump.fun or Raydium LaunchLab.',
  },
  'nft-creator': {
    title: 'NFT Creator',
    description: 'Create a Metaplex NFT with image and metadata stored on Arweave.',
  },
  'nft-burn': {
    title: 'NFT Burn',
    description: 'Burn an NFT owned by your wallet and close its token account to recover rent.',
  },
  'nft-multisender': {
    title: 'NFT Multisender',
    description: 'Send wallet-held NFTs to recipients from a CSV file.',
  },
  'token-incinerator': {
    title: 'Token Incinerator',
    description: 'Burn your full SPL token balance and close the token account to reclaim rent.',
  },
  'claim-center': {
    title: 'Claim Center',
    description: 'Scan wallet-owned accounts for empty-account rent and supported claimable fees.',
  },
};

export function isPhase4Tool(slug: string): boolean {
  return slug in labels;
}

export function Phase4Tools({ slug }: { slug: string }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [mintText, setMintText] = useState('');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [csv, setCsv] = useState('');
  const [platform, setPlatform] = useState<'pump' | 'launchlab' | 'letsbonk'>(() =>
    getNetwork() === 'mainnet' ? 'pump' : 'launchlab'
  );
  const [status, setStatus] = useState('');
  const [resultsCsv, setResultsCsv] = useState('');
  const [busy, setBusy] = useState(false);
  const tool = labels[slug];

  useEffect(() => {
    setMintText('');
    setName('');
    setSymbol('');
    setDescription('');
    setImage(null);
    setCsv('');
    setStatus('');
    setResultsCsv('');
  }, [slug]);

  async function submit(
    instructions: TransactionInstruction[],
    descriptionText: string,
    rentLamports = 0,
    signers: Keypair[] = []
  ) {
    if (!wallet.publicKey || (!wallet.sendTransaction && !wallet.signTransaction)) {
      throw new Error('Connect a transaction signing wallet first.');
    }
    const tx = new Transaction().add(...instructions);
    const latest = await connection.getLatestBlockhash('confirmed');
    tx.feePayer = wallet.publicKey;
    tx.recentBlockhash = latest.blockhash;
    const fee = await connection.getFeeForMessage(tx.compileMessage(), 'confirmed');
    const simulation = await connection.simulateTransaction(tx);
    if (simulation.value.err) {
      throw new Error(
        `Transaction simulation failed: ${JSON.stringify(simulation.value.err)}${
          simulation.value.logs?.length ? `\n${simulation.value.logs.slice(-5).join('\n')}` : ''
        }`
      );
    }
    const rentText =
      rentLamports < 0
        ? `Estimated rent recovery: ${(-rentLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`
        : `Estimated rent: ${(rentLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`;
    const summary = `${descriptionText}\nPlatform fee: Free (0 SOL)\nEstimated network fee: ${(
      (fee.value ?? 5000) / LAMPORTS_PER_SOL
    ).toFixed(6)} SOL\n${rentText}`;
    if (!(await confirmAction(summary))) throw new Error('Transaction cancelled.');
    return sendAndConfirmWalletTx(wallet, connection, tx, latest, signers);
  }

  async function uploadMetadata() {
    if (!image) throw new Error('Select an image first.');
    if (image.size > 5_000_000) throw new Error('Image must be 5 MB or smaller.');
    const imageCost = await estimateUploadCost(image, connection.rpcEndpoint, wallet);
    const jsonCost = await estimateJsonUploadCost(
      { name, symbol, description, image: 'https://arweave.net/placeholder' },
      connection.rpcEndpoint,
      wallet
    );
    if (
      !(await confirmAction(
        `Upload the image and metadata to permanent Arweave storage.\nPlatform fee: Free (0 SOL)\nEstimated image upload: ${(
          imageCost / LAMPORTS_PER_SOL
        ).toFixed(6)} SOL\nEstimated metadata upload: ${(jsonCost / LAMPORTS_PER_SOL).toFixed(
          6
        )} SOL\nUpload fees are paid by your wallet to Arweave/Irys and are not refunded if you cancel the on-chain transaction.`,
        { title: 'Confirm Arweave Upload', confirmLabel: 'Upload & Continue' }
      ))
    ) {
      throw new Error('Upload cancelled.');
    }
    const imageUri = (await uploadImageToArweave(image, connection.rpcEndpoint, wallet)).url;
    const metadataUri = (
      await uploadMetadataToArweave(
        {
          name: name.trim(),
          symbol: symbol.trim(),
          description: description.trim(),
          image: imageUri,
          seller_fee_basis_points: 0,
          attributes: [],
          properties: { category: 'image', files: [{ uri: imageUri, type: image.type || 'image/png' }] },
        },
        connection.rpcEndpoint,
        wallet
      )
    ).url;
    return metadataUri;
  }

  async function createNft() {
    if (!wallet.publicKey) throw new Error('Connect your wallet and choose an NFT image.');
    if (!name.trim() || !symbol.trim() || name.trim().length > 32 || symbol.trim().length > 10) {
      throw new Error('Enter an NFT name (up to 32 characters) and symbol (up to 10 characters).');
    }
    const metadataUri = await uploadMetadata();
    const mint = Keypair.generate();
    const metadataProgram = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
    const metadata = PublicKey.findProgramAddressSync(
      [Buffer.from('metadata'), metadataProgram.toBuffer(), mint.publicKey.toBuffer()],
      metadataProgram
    )[0];
    const umi = getUmi(connection.rpcEndpoint, wallet);
    const builder = createMetadataAccountV3(umi, {
      metadata: fromWeb3JsPublicKey(metadata),
      mint: fromWeb3JsPublicKey(mint.publicKey),
      mintAuthority: umi.identity,
      updateAuthority: umi.identity,
      payer: umi.payer,
      data: {
        name: name.trim(),
        symbol: symbol.trim(),
        uri: metadataUri,
        sellerFeeBasisPoints: 0,
        creators: null,
        collection: null,
        uses: null,
      },
      isMutable: true,
      collectionDetails: null,
    });
    const ata = await getAssociatedTokenAddress(mint.publicKey, wallet.publicKey);
    const [mintRent, ataRent] = await Promise.all([
      connection.getMinimumBalanceForRentExemption(82),
      connection.getMinimumBalanceForRentExemption(165),
    ]);
    const signature = await submit(
      [
        SystemProgram.createAccount({
          fromPubkey: wallet.publicKey,
          newAccountPubkey: mint.publicKey,
          lamports: mintRent,
          space: 82,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMintInstruction(mint.publicKey, 0, wallet.publicKey, wallet.publicKey),
        createAssociatedTokenAccountIdempotentInstruction(
          wallet.publicKey,
          ata,
          wallet.publicKey,
          mint.publicKey
        ),
        createMintToInstruction(mint.publicKey, ata, wallet.publicKey, 1n),
        toWeb3JsInstruction(builder.getInstructions()[0]),
      ],
      `Create NFT ${name.trim()} (${symbol.trim()}) with Arweave metadata.`,
      mintRent + ataRent,
      [mint]
    );
    setStatus(`NFT created.\nMint: ${mint.publicKey.toBase58()}\nMetadata: ${metadataUri}\nTransaction: ${signature}`);
  }

  async function createLaunch() {
    if (!wallet.publicKey || !image) throw new Error('Connect your wallet and select a token image.');
    if (!name.trim() || !symbol.trim() || name.trim().length > 32 || symbol.trim().length > 10) {
      throw new Error('Enter a token name (up to 32 characters) and symbol (up to 10 characters).');
    }
    if (platform === 'pump' && getNetwork() !== 'mainnet') {
      throw new Error('The official Pump.fun SDK is mainnet-only. Switch to Raydium LaunchLab for devnet, or mainnet when ready.');
    }
    if (platform === 'letsbonk' && getNetwork() !== 'mainnet') {
      throw new Error('letsBONK.fun is mainnet-only. Switch to Raydium LaunchLab for devnet, or mainnet when ready.');
    }
    const metadataUri = await uploadMetadata();
    const mint = Keypair.generate();
    if (platform === 'pump') {
      const { PUMP_SDK } = await import('@pump-fun/pump-sdk');
      const instruction = await PUMP_SDK.createV2Instruction({
        mint: mint.publicKey,
        name: name.trim(),
        symbol: symbol.trim(),
        uri: metadataUri,
        creator: wallet.publicKey,
        user: wallet.publicKey,
        mayhemMode: false,
        cashback: false,
      });
      const signature = await submit(
        [instruction],
        `Create Pump.fun token ${name.trim()} (${symbol.trim()}) without an initial purchase or bundled buy.`,
        await connection.getMinimumBalanceForRentExemption(82),
        [mint]
      );
      setStatus(`Launch created.\nPlatform: Pump.fun\nMint: ${mint.publicKey.toBase58()}\nMetadata: ${metadataUri}\nTransaction: ${signature}`);
      return;
    }
    const {
      Raydium,
      TxVersion,
      LAUNCHPAD_PROGRAM,
      LAUNCHPAD_AUTH,
      LAUNCHPAD_PLATFORM,
      DEV_LAUNCHPAD_PROGRAM,
      DEV_LAUNCHPAD_AUTH,
    } = await import('@raydium-io/raydium-sdk-v2');
    const network = getNetwork();
    const raydium = await Raydium.load({
      connection,
      owner: wallet.publicKey,
      cluster: network,
      disableFeatureCheck: true,
      disableLoadToken: true,
    });
    const configs = await raydium.api.fetchLaunchConfigs();
    const config =
      configs.find((item: any) => item.key.mintB === 'So11111111111111111111111111111111111111112') ||
      configs[0];
    if (!config) throw new Error('Raydium returned no active LaunchLab configuration for this network.');
    const result = await raydium.launchpad.createLaunchpad({
      programId: network === 'devnet' ? DEV_LAUNCHPAD_PROGRAM : LAUNCHPAD_PROGRAM,
      authProgramId: network === 'devnet' ? DEV_LAUNCHPAD_AUTH : LAUNCHPAD_AUTH,
      platformId:
        platform === 'letsbonk'
          ? new PublicKey('8pCtbn9iatQ8493mDQax4xfEUjhoVBpUWYVQoRU18333')
          : LAUNCHPAD_PLATFORM,
      mintA: mint.publicKey,
      name: name.trim(),
      symbol: symbol.trim(),
      uri: metadataUri,
      decimals: 6,
      buyAmount: new BN(0),
      minMintAAmount: new BN(0),
      createOnly: true,
      configId: new PublicKey(config.key.pubKey),
      configInfo: config as any,
      migrateType: 'cpmm',
      txVersion: TxVersion.LEGACY,
      feePayer: wallet.publicKey,
      extraSigners: [mint],
    });
    if (result.transactions.length !== 1) {
      throw new Error('This LaunchLab setup requires multiple transactions. Choose another configuration.');
    }
    const launchSigners = [mint, ...(result.signers[0] as Keypair[])].filter(
      (signer, index, list) => list.findIndex((other) => other.publicKey.equals(signer.publicKey)) === index
    );
    const signature = await submit(
      result.transactions[0].instructions,
      `Create ${platform === 'letsbonk' ? 'letsBONK.fun' : 'Raydium LaunchLab'} token ${name.trim()} (${symbol.trim()}), without an initial purchase.`,
      await connection.getMinimumBalanceForRentExemption(82),
      launchSigners
    );
    setStatus(
      `Launch created.\nPlatform: ${platform === 'letsbonk' ? 'letsBONK.fun' : 'Raydium LaunchLab'}\nMint: ${mint.publicKey.toBase58()}\nMetadata: ${metadataUri}\nTransaction: ${signature}`
    );
  }

  async function burnToken(nftOnly: boolean) {
    if (!wallet.publicKey) throw new Error('Connect your wallet first.');
    const mint = new PublicKey(mintText.trim());
    const info = await getMint(connection, mint, 'confirmed', TOKEN_PROGRAM_ID);
    if (nftOnly && (info.decimals !== 0 || info.supply !== 1n)) {
      throw new Error('This mint is not a one-of-one NFT.');
    }
    const ata = await getAssociatedTokenAddress(mint, wallet.publicKey);
    const account = await getAccount(connection, ata, 'confirmed', TOKEN_PROGRAM_ID);
    if (!account.amount || (nftOnly && account.amount !== 1n)) {
      throw new Error(
        nftOnly ? 'The connected wallet does not own this NFT.' : 'No SPL tokens are available to incinerate.'
      );
    }
    const rent = await connection.getMinimumBalanceForRentExemption(165);
    const signature = await submit(
      [
        createBurnInstruction(ata, mint, wallet.publicKey, account.amount),
        createCloseAccountInstruction(ata, wallet.publicKey, wallet.publicKey),
      ],
      `${
        nftOnly ? 'Permanently burn this NFT' : 'Burn your entire SPL token balance'
      } and close its token account. This cannot be undone.`,
      -rent
    );
    setStatus(
      `${nftOnly ? 'NFT' : 'Token'} burned; token account closed. Rent recovered: ~${(
        rent / LAMPORTS_PER_SOL
      ).toFixed(6)} SOL.\nTransaction: ${signature}`
    );
  }

  async function sendNftCsv() {
    if (!wallet.publicKey || !wallet.signAllTransactions) {
      throw new Error('Connect a wallet that supports batch signing.');
    }
    const parsed = Papa.parse<string[]>(csv.trim(), { skipEmptyLines: true });
    const rows = parsed.data.filter(
      (row) => row.length >= 2 && row[0].trim().toLowerCase() !== 'wallet'
    );
    if (parsed.errors.length || !rows.length || rows.length > 100) {
      throw new Error('Upload wallet,mint rows for 1 to 100 NFTs.');
    }
    const transfers = rows.map(([walletText, mintTextRow], i) => {
      try {
        const owner = new PublicKey(walletText.trim());
        const mint = new PublicKey(mintTextRow.trim());
        if (!PublicKey.isOnCurve(owner.toBytes()) || owner.equals(wallet.publicKey!)) throw new Error();
        return { owner, mint, row: i };
      } catch {
        throw new Error(`Invalid or self recipient on row ${i + 1}.`);
      }
    });
    if (
      new Set(transfers.map((x) => `${x.owner.toBase58()}:${x.mint.toBase58()}`)).size !==
      transfers.length
    ) {
      throw new Error('The CSV has duplicate wallet and mint rows.');
    }
    const batches: Transaction[] = [];
    const heights: number[] = [];
    for (let start = 0; start < transfers.length; start += 5) {
      const batch = transfers.slice(start, start + 5);
      const tx = new Transaction();
      for (const item of batch) {
        const mintInfo = await getMint(connection, item.mint, 'confirmed', TOKEN_PROGRAM_ID);
        if (mintInfo.decimals !== 0 || mintInfo.supply !== 1n) {
          throw new Error(`${item.mint.toBase58()} is not a one-of-one NFT.`);
        }
        const source = await getAssociatedTokenAddress(item.mint, wallet.publicKey);
        const sourceInfo = await getAccount(connection, source, 'confirmed', TOKEN_PROGRAM_ID);
        if (sourceInfo.amount !== 1n) {
          throw new Error(`Your wallet does not hold NFT ${item.mint.toBase58()}.`);
        }
        const destination = await getAssociatedTokenAddress(item.mint, item.owner);
        tx.add(
          createAssociatedTokenAccountIdempotentInstruction(
            wallet.publicKey,
            destination,
            item.owner,
            item.mint,
            TOKEN_PROGRAM_ID
          )
        );
        tx.add(
          createTransferCheckedInstruction(
            source,
            item.mint,
            destination,
            wallet.publicKey,
            1n,
            0,
            [],
            TOKEN_PROGRAM_ID
          )
        );
      }
      const latest = await connection.getLatestBlockhash('confirmed');
      tx.feePayer = wallet.publicKey;
      tx.recentBlockhash = latest.blockhash;
      batches.push(tx);
      heights.push(latest.lastValidBlockHeight);
    }
    const rent = await connection.getMinimumBalanceForRentExemption(165);
    const newAtas = await Promise.all(
      transfers.map(
        async ({ owner, mint }) =>
          !(await connection.getAccountInfo(await getAssociatedTokenAddress(mint, owner), 'confirmed'))
      )
    );
    const fees = await Promise.all(
      batches.map((tx) => connection.getFeeForMessage(tx.compileMessage(), 'confirmed'))
    );
    const networkFee = fees.reduce((sum, item) => sum + (item.value ?? 5000), 0);
    if (
      !(await confirmAction(
        `Send ${transfers.length} NFTs in ${batches.length} transaction(s).\nPlatform fee: Free (0 SOL)\nEstimated network fee: ${(
          networkFee / LAMPORTS_PER_SOL
        ).toFixed(6)} SOL\nEstimated new ATA rent: ${(
          (newAtas.filter(Boolean).length * rent) /
          LAMPORTS_PER_SOL
        ).toFixed(6)} SOL`,
        { title: 'Confirm NFT Distribution' }
      ))
    ) {
      throw new Error('NFT distribution cancelled.');
    }
    const signed = await wallet.signAllTransactions(batches);
    const signatures: string[] = [];
    for (let i = 0; i < signed.length; i++) {
      const signature = await connection.sendRawTransaction(signed[i].serialize(), {
        skipPreflight: false,
      });
      const result = await connection.confirmTransaction(
        { signature, blockhash: signed[i].recentBlockhash!, lastValidBlockHeight: heights[i] },
        'confirmed'
      );
      if (result.value.err) throw new Error(`NFT transfer batch failed: ${signature}`);
      signatures.push(signature);
    }
    setResultsCsv(
      [
        'wallet,mint,status,signature',
        ...transfers.map(
          (item, i) =>
            `${item.owner.toBase58()},${item.mint.toBase58()},confirmed,${signatures[Math.floor(i / 5)]}`
        ),
      ].join('\n')
    );
    setStatus(`Sent ${transfers.length} NFTs.\n${signatures.join('\n')}`);
  }

  async function claimCreatorFee() {
    if (!wallet.publicKey || !wallet.signTransaction) {
      throw new Error('Connect a transaction signing wallet first.');
    }
    const mint = new PublicKey(mintText.trim());
    if (platform === 'pump') {
      if (getNetwork() !== 'mainnet') {
        throw new Error('Pump.fun creator fee collection is supported on mainnet only by the official SDK.');
      }
      const { OnlinePumpSdk } = await import('@pump-fun/pump-sdk');
      const result = await new OnlinePumpSdk(connection).buildDistributeCreatorFeesInstructions(mint, {
        payer: wallet.publicKey,
      });
      if (!result.instructions.length) {
        throw new Error('No distributable creator fees were found for this Pump.fun mint.');
      }
      const signature = await submit(
        result.instructions,
        `Collect Pump.fun creator fees for ${mint.toBase58()}.`
      );
      setStatus(`Pump.fun creator fees claimed.\nTransaction: ${signature}`);
      return;
    }
    const { Raydium, TxVersion, LAUNCHPAD_PROGRAM, DEV_LAUNCHPAD_PROGRAM } = await import(
      '@raydium-io/raydium-sdk-v2'
    );
    const network = getNetwork();
    const raydium = await Raydium.load({
      connection,
      owner: wallet.publicKey,
      cluster: network,
      disableFeatureCheck: true,
      disableLoadToken: true,
    });
    const payload = await raydium.launchpad.claimCreatorFee({
      programId: network === 'devnet' ? DEV_LAUNCHPAD_PROGRAM : LAUNCHPAD_PROGRAM,
      mintB: mint,
      txVersion: TxVersion.LEGACY,
      feePayer: wallet.publicKey,
    });
    const signature = await submit(
      payload.transaction.instructions,
      `Claim Raydium LaunchLab creator fees for quote mint ${mint.toBase58()}.`,
      0,
      payload.signers as Keypair[]
    );
    setStatus(`LaunchLab creator fees claimed.\nTransaction: ${signature}`);
  }

  async function scanClaimCenter() {
    if (!wallet.publicKey) throw new Error('Connect your wallet to scan for claims.');
    const empty: Array<{ address: PublicKey; program: PublicKey }> = [];
    const withheldByMint = new Map<string, PublicKey[]>();
    const tokenMints = new Set<string>();
    for (const program of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
      const accounts = await connection.getTokenAccountsByOwner(
        wallet.publicKey,
        { programId: program },
        'confirmed'
      );
      for (const item of accounts.value) {
        try {
          const parsed = unpackAccount(item.pubkey, item.account, program);
          if (parsed.amount === 0n && !parsed.isNative) {
            empty.push({ address: item.pubkey, program });
          }
          if (program.equals(TOKEN_2022_PROGRAM_ID)) {
            const mint = parsed.mint.toBase58();
            tokenMints.add(mint);
            if ((getTransferFeeAmount(parsed)?.withheldAmount ?? 0n) > 0n) {
              const list = withheldByMint.get(mint) ?? [];
              list.push(item.pubkey);
              withheldByMint.set(mint, list);
            }
          }
        } catch {
          /* skip malformed token accounts */
        }
      }
    }
    const accountRent = await connection.getMinimumBalanceForRentExemption(165);
    const availableWithdrawals: Array<{ mint: PublicKey; sources: PublicKey[] }> = [];
    for (const [withheldMint, sources] of withheldByMint) {
      const mint = new PublicKey(withheldMint);
      const mintInfo = await getMint(connection, mint, 'confirmed', TOKEN_2022_PROGRAM_ID);
      const transferFee = getTransferFeeConfig(mintInfo);
      if (transferFee?.withdrawWithheldAuthority?.equals(wallet.publicKey)) {
        availableWithdrawals.push({ mint, sources });
      }
    }
    const pumpMints = [
      ...new Set(
        mintText
          .split(/[\s,;]+/)
          .map((value) => value.trim())
          .filter(Boolean)
      ),
    ].map((value) => {
      try {
        return new PublicKey(value);
      } catch {
        throw new Error(`Invalid Pump.fun mint address: ${value}`);
      }
    });
    const operations: Array<{
      label: string;
      instructions: TransactionInstruction[];
      rent?: number;
    }> = [];
    for (let i = 0; i < empty.length; i += 8) {
      const slice = empty.slice(i, i + 8);
      operations.push({
        label: `Close ${slice.length} empty token accounts and recover their rent`,
        instructions: slice.map(({ address, program }) =>
          createCloseAccountInstruction(address, wallet.publicKey!, wallet.publicKey!, [], program)
        ),
        rent: -(slice.length * accountRent),
      });
    }
    for (const item of availableWithdrawals) {
      const destination = await getAssociatedTokenAddress(
        item.mint,
        wallet.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );
      const setup = (await connection.getAccountInfo(destination, 'confirmed'))
        ? []
        : [
            createAssociatedTokenAccountIdempotentInstruction(
              wallet.publicKey,
              destination,
              wallet.publicKey,
              item.mint,
              TOKEN_2022_PROGRAM_ID
            ),
          ];
      const withdraw = createWithdrawWithheldTokensFromAccountsInstruction(
        item.mint,
        destination,
        wallet.publicKey,
        [],
        item.sources,
        TOKEN_2022_PROGRAM_ID
      );
      operations.push({
        label: `Withdraw withheld Token-2022 fees for mint ${item.mint.toBase58()}`,
        instructions: [...setup, withdraw],
        rent: setup.length ? accountRent : 0,
      });
    }
    if (pumpMints.length) {
      if (getNetwork() !== 'mainnet') {
        throw new Error(
          'Pump.fun creator fee claims in Claim Center require mainnet. Leave that field blank on devnet.'
        );
      }
      const { OnlinePumpSdk } = await import('@pump-fun/pump-sdk');
      const sdk = new OnlinePumpSdk(connection);
      for (const mint of pumpMints) {
        const result = await sdk.buildDistributeCreatorFeesInstructions(mint, {
          payer: wallet.publicKey,
        });
        if (result.instructions.length) {
          operations.push({
            label: `Claim Pump.fun creator fees for ${mint.toBase58()}`,
            instructions: result.instructions,
          });
        }
      }
    }
    if (!operations.length) {
      setStatus(
        `Scan complete.\nToken-2022 mints checked: ${tokenMints.size}\nNo empty token-account rent or authorized withheld fees were found. Add Pump.fun mint addresses above to include creator-fee claims. Meteora and Orca LP fee claims are available in the LP Fee Claim tool.`
      );
      return;
    }
    const signatures: string[] = [];
    for (const operation of operations) {
      signatures.push(await submit(operation.instructions, operation.label, operation.rent ?? 0));
    }
    setStatus(
      `Claim Center actions completed: ${signatures.length}\nEmpty accounts closed: ${empty.length}\nAuthorized Token-2022 fee mints: ${availableWithdrawals.length}\nCreator mints entered: ${pumpMints.length}\nTransactions:\n${signatures.join(
        '\n'
      )}\n\nUse LP Fee Claim for Meteora and Orca position fees.`
    );
  }

  async function run() {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      if (slug === 'launchpad') await createLaunch();
      else if (slug === 'nft-creator') await createNft();
      else if (slug === 'nft-burn') await burnToken(true);
      else if (slug === 'token-incinerator') await burnToken(false);
      else if (slug === 'nft-multisender') await sendNftCsv();
      else if (slug === 'creator-fee-claim') await claimCreatorFee();
      else if (slug === 'claim-center') await scanClaimCenter();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : 'The requested operation could not be completed.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-[24px] bg-[#F2F2F7] p-6 sm:p-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[#48484A]">
            <Link href="/tools" className="hover:text-[#007AFF]">← All Tools</Link>{' '}
            <span className="mx-1 text-[#8E8E93]">/</span> {tool.title}
          </p>
          <span className="rounded-full bg-[#009963]/10 px-3 py-1 text-xs font-medium text-[#009963]">
            100% Free · 0 SOL Fee
          </span>
        </div>
        <h1 className="text-3xl font-medium tracking-[-0.03em] text-[#1C1C1E] sm:text-4xl">{tool.title}</h1>
        <p className="text-sm leading-relaxed text-[#48484A]">{tool.description}</p>
      </section>

      <section className="dm-card space-y-5 rounded-[24px] p-6 sm:p-8">

      {slug === 'launchpad' ? (
        <>
          <label className="block text-sm font-medium text-[#1C1C1E]">
            Launch platform
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as typeof platform)}
              className="dm-select"
            >
              <option value="pump">Pump.fun (mainnet)</option>
              <option value="launchlab">Raydium LaunchLab</option>
              <option value="letsbonk">letsBONK.fun (mainnet)</option>
            </select>
          </label>
          <Field label="Token name" value={name} onChange={setName} />
          <Field label="Token symbol" value={symbol} onChange={setSymbol} />
          <Field label="Description" value={description} onChange={setDescription} />
          <ImageField image={image} onChange={setImage} />
          <p className="text-xs text-[#48484A]">
            No first buy, bundle, or other wallet is included. Pump.fun and letsBONK require mainnet and real SOL.
          </p>
        </>
      ) : null}

      {slug === 'nft-creator' ? (
        <>
          <Field label="NFT name" value={name} onChange={setName} />
          <Field label="Symbol" value={symbol} onChange={setSymbol} />
          <Field label="Description" value={description} onChange={setDescription} />
          <ImageField image={image} onChange={setImage} />
        </>
      ) : null}

      {['nft-burn', 'token-incinerator', 'creator-fee-claim'].includes(slug) ? (
        <Field
          label={slug === 'creator-fee-claim' ? 'Creator token mint' : 'SPL token mint address'}
          value={mintText}
          onChange={setMintText}
        />
      ) : null}

      {slug === 'creator-fee-claim' ? (
        <label className="block text-sm font-medium text-[#1C1C1E]">
          Launchpad
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as typeof platform)}
            className="dm-select"
          >
            <option value="pump">Pump.fun (mainnet)</option>
            <option value="launchlab">Raydium LaunchLab</option>
          </select>
        </label>
      ) : null}

      {slug === 'nft-multisender' ? (
        <>
          <label className="block text-sm font-medium text-[#1C1C1E]">
            CSV file (wallet,mint)
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void file.text().then(setCsv);
              }}
              className="mt-1.5 block w-full rounded-[12px] border border-[#E5E5EB] bg-[#F2F2F7] px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#1C1C1E] file:px-4 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-[#2C2C2E]"
            />
          </label>
          <textarea
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            placeholder={'wallet,mint\nWalletAddressHere,NftMintAddressHere'}
            rows={7}
            className="dm-textarea font-mono"
          />
          <p className="text-xs text-[#48484A]">
            Up to 100 NFTs; the connected wallet must own each one.
          </p>
        </>
      ) : null}

      {slug === 'claim-center' ? (
        <>
          <Field
            label="Optional Pump.fun creator mint addresses (comma-separated)"
            value={mintText}
            onChange={setMintText}
          />
          <p className="rounded-[14px] border border-[#E5E5EB] bg-[#F2F2F7] p-4 text-sm text-[#48484A]">
            Finds empty SPL token accounts, authorized Token-2022 withheld fees, and Pump.fun creator fees for mint addresses you enter. Every action shows a wallet transaction review before signing. Use the LP Fee Claim tool for Meteora or Orca position fees.
          </p>
        </>
      ) : null}

      <button
        disabled={busy}
        onClick={run}
        className="black-btn-shadow w-full rounded-full bg-[#1C1C1E] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#2C2C2E] disabled:opacity-50 sm:w-auto"
      >
        {busy
          ? 'Working…'
          : slug === 'launchpad'
            ? 'Review launch'
            : slug === 'nft-creator'
              ? 'Create NFT'
              : slug === 'nft-burn'
                ? 'Review permanent burn'
                : slug === 'token-incinerator'
                  ? 'Burn full balance and reclaim rent'
                  : slug === 'nft-multisender'
                    ? 'Review NFT transfers'
                    : slug === 'creator-fee-claim'
                      ? 'Claim creator fees'
                      : 'Find and claim'}
      </button>

      {status && (
        <pre role="status" className="whitespace-pre-wrap break-all rounded-[16px] bg-[#1D1D1F] p-5 font-mono text-xs text-[#F2F2F7]">
          {status}
        </pre>
      )}
      {resultsCsv && (
        <a
          className="white-btn-shadow inline-block rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#1C1C1E] hover:bg-[#F2F2F7]"
          download={`solgizz-${slug}-results.csv`}
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(resultsCsv)}`}
        >
          Download results CSV
        </a>
      )}
      </section>
      <ToolInfoSection slug={slug} />
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm font-medium text-[#1C1C1E]">
      {label}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="dm-input"
      />
    </label>
  );
}

function ImageField({
  image,
  onChange,
}: {
  image: File | null;
  onChange: (file: File | null) => void;
}) {
  return (
    <label className="block text-sm font-medium text-[#1C1C1E]">
      Image file
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        className="mt-1.5 block w-full rounded-[12px] border border-[#E5E5EB] bg-[#F2F2F7] px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#1C1C1E] file:px-4 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-[#2C2C2E]"
      />
      {image && (
        <span className="mt-1 block text-xs text-[#48484A]">
          {image.name} · {(image.size / 1024).toFixed(1)} KB
        </span>
      )}
    </label>
  );
}
