/**
 * Transaction Helper
 *
 * Builds, simulates, shows summary, and sends transactions
 * Uses wallet's signAndSendTransaction where supported
 * Never modifies transaction after user signs
 */

import { Connection, Transaction, TransactionInstruction, VersionedTransaction, PublicKey, LAMPORTS_PER_SOL, Signer } from '@solana/web3.js';
import { WalletAdapter } from '@solana/wallet-adapter-base';
import type { WalletContextState } from '@solana/wallet-adapter-react';
import { getClusterUrl } from '@/config/network';
import { appendFeeInstruction } from '@/lib/fee';
import { getStoredReferrer } from '@/lib/referral';
import type { FeeKey } from '@/config/fees';

export interface TxSummary {
  /** Human-readable description of what the transaction does */
  description: string;
  /** Solgizz fee in SOL */
  solgizzFee: string;
  referralReward: string;
  /** Estimated network fee in SOL */
  estimatedNetworkFee: string;
  /** Estimated rent in SOL (for new accounts) */
  estimatedRent: string;
  /** Total estimated cost in SOL */
  totalEstimated: string;
  /** Warning messages (e.g., well-known token match) */
  warnings: string[];
}

export interface SendTxOptions {
  /** Wallet adapter instance */
  wallet: WalletAdapter;
  /** Transaction instructions (without fee) */
  instructions: TransactionInstruction[];
  /** Fee options */
  feeOptions: {
    tool: FeeKey;
    referrerPublicKey?: PublicKey;
    additionalFeeLamports?: number;
  };
  /** Human-readable description for summary */
  description: string;
  /** Additional rent estimate in lamports (for new ATAs, etc.) */
  additionalRentLamports?: number;
  /** Warning messages to show in summary */
  warnings?: string[];
  /** Local account signers required by instructions (for example, a new mint). */
  signers?: Signer[];
  /** Callback when transaction is sent */
  onSent?: (signature: string) => void;
  /** Callback when transaction is confirmed */
  onConfirmed?: (signature: string) => void;
  /** Callback on error */
  onError?: (error: Error) => void;
}

/**
 * Estimate network fee by simulating transaction
 */
export async function estimateNetworkFee(
  connection: Connection,
  transaction: Transaction,
  payer: PublicKey
): Promise<number> {
  try {
    transaction.feePayer = payer;
    transaction.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

    const fee = await connection.getFeeForMessage(transaction.compileMessage(), 'confirmed');
    if (fee.value === null) throw new Error('Network fee estimate unavailable.');
    return fee.value;
  } catch {
    return 5000; // Fallback estimate
  }
}

/**
 * Build transaction summary for user display
 */
export async function buildTxSummary(
  connection: Connection,
  instructions: TransactionInstruction[],
  feeOptions: { tool: FeeKey; referrerPublicKey?: PublicKey; additionalFeeLamports?: number },
  description: string,
  additionalRentLamports = 0,
  warnings: string[] = [],
  payer?: PublicKey
): Promise<TxSummary> {
  const tempTx = new Transaction().add(...instructions);

  // Get fee info
  const proposedReferrer = feeOptions.referrerPublicKey ?? getStoredReferrer(payer);
  const effectiveReferrer = proposedReferrer && !proposedReferrer.equals(payer ?? PublicKey.default) ? proposedReferrer : undefined;
  const { treasuryAmount, referrerAmount } = await import('@/config/fees').then(m =>
    m.calculateReferralSplit(m.getFee(feeOptions.tool) + (feeOptions.additionalFeeLamports || 0), effectiveReferrer?.toBase58())
  );
  const totalFeeLamports = treasuryAmount + referrerAmount;

  // Estimate network fee
  const estimatedNetworkFee = await estimateNetworkFee(connection, tempTx, payer ?? new PublicKey('11111111111111111111111111111111'));

  const totalLamports = totalFeeLamports + estimatedNetworkFee + additionalRentLamports;

  return {
    description,
    solgizzFee: (totalFeeLamports / LAMPORTS_PER_SOL).toFixed(4),
    referralReward: (referrerAmount / LAMPORTS_PER_SOL).toFixed(4),
    estimatedNetworkFee: (estimatedNetworkFee / LAMPORTS_PER_SOL).toFixed(4),
    estimatedRent: (additionalRentLamports / LAMPORTS_PER_SOL).toFixed(4),
    totalEstimated: (totalLamports / LAMPORTS_PER_SOL).toFixed(4),
    warnings,
  };
}

/**
 * Send transaction using wallet's signAndSendTransaction
 * Never modifies transaction after signing
 */
export async function sendTransaction(
  wallet: WalletAdapter,
  connection: Connection,
  instructions: TransactionInstruction[],
  feeOptions: { tool: FeeKey; referrerPublicKey?: PublicKey; additionalFeeLamports?: number },
  treasuryPublicKey: PublicKey,
  userPublicKey: PublicKey,
  signers: Signer[] = []
): Promise<string> {
  // Build transaction with fee as LAST instruction
  const transaction = new Transaction().add(...instructions);

  // Append fee instruction (always last)
  appendFeeInstruction(transaction, {
    tool: feeOptions.tool,
    userPublicKey,
    treasuryPublicKey,
    referrerPublicKey: feeOptions.referrerPublicKey,
    additionalFeeLamports: feeOptions.additionalFeeLamports,
  });

  // Set fee payer and recent blockhash
  transaction.feePayer = userPublicKey;
  transaction.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  if (signers.length) transaction.partialSign(...signers);

  return wallet.sendTransaction(transaction, connection, { skipPreflight: false, preflightCommitment: 'confirmed' });
}

/**
 * Wait for transaction confirmation
 */
export async function confirmTransaction(
  connection: Connection,
  signature: string,
  commitment: 'confirmed' | 'finalized' = 'confirmed'
): Promise<void> {
  const result = await connection.confirmTransaction(signature, commitment);
  if (result.value.err) {
    throw new Error('Transaction failed: ' + JSON.stringify(result.value.err));
  }
}

/**
 * Complete flow: build summary → show to user → send → confirm
 * This is the main entry point for tools
 */
export async function executeToolTransaction(options: SendTxOptions): Promise<string> {
  const { wallet, instructions, feeOptions, description, additionalRentLamports = 0, warnings = [], signers = [], onSent, onConfirmed, onError } = options;

  if (!wallet.publicKey) {
    throw new Error('Wallet not connected');
  }

  // Create connection
  const connection = new Connection(getClusterUrl(), 'confirmed');

  // Get treasury address from env
  const treasuryAddress = process.env.NEXT_PUBLIC_TREASURY_ADDRESS;
  if (!treasuryAddress) {
    throw new Error('Treasury address not configured');
  }
  const treasuryPublicKey = new PublicKey(treasuryAddress);

  // Build summary for user confirmation
  const summary = await buildTxSummary(
    connection,
    instructions,
    feeOptions,
    description,
    additionalRentLamports,
    warnings,
    wallet.publicKey,
  );

  // Never open the wallet until the user has seen the complete transaction cost.
  if (typeof window !== 'undefined') {
    const lines = [
      summary.description,
      `Solgizz fee: ${summary.solgizzFee} SOL`,
      ...(Number(summary.referralReward) > 0 ? [`Referral reward (20%): ${summary.referralReward} SOL`] : []),
      `Estimated network fee: ${summary.estimatedNetworkFee} SOL`,
      `Estimated rent: ${summary.estimatedRent} SOL`,
      `Estimated total: ${summary.totalEstimated} SOL`,
      ...summary.warnings,
    ];
    if (!window.confirm(lines.join('\n'))) throw new Error('Transaction cancelled.');
  }

  try {
    // Send transaction
    const signature = await sendTransaction(
      wallet,
      connection,
      instructions,
      feeOptions,
      treasuryPublicKey,
      wallet.publicKey,
      signers
    );

    onSent?.(signature);

    // Confirm
    await confirmTransaction(connection, signature);

    onConfirmed?.(signature);

    return signature;
  } catch (error) {
    onError?.(error as Error);
    throw error;
  }
}

/**
 * Send and confirm a prepared Transaction or VersionedTransaction using the wallet's
 * signAndSendTransaction path (sendTransaction) when available, without mutating after signing.
 */
export async function sendAndConfirmWalletTx(
  wallet: Pick<WalletContextState, 'sendTransaction' | 'signTransaction'>,
  connection: Connection,
  tx: Transaction | VersionedTransaction,
  latest: { blockhash: string; lastValidBlockHeight: number },
  signers: Signer[] = []
): Promise<string> {
  if (signers.length) {
    if (tx instanceof VersionedTransaction) {
      tx.sign(signers);
    } else {
      tx.partialSign(...signers);
    }
  }

  let signature: string;
  if (wallet.sendTransaction) {
    signature = await wallet.sendTransaction(tx, connection, {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 3,
    });
  } else if (wallet.signTransaction) {
    const signed = await wallet.signTransaction(tx);
    signature = await connection.sendRawTransaction(signed.serialize(), {
      skipPreflight: false,
      maxRetries: 3,
    });
  } else {
    throw new Error('Connected wallet cannot send transactions.');
  }

  const confirmation = await connection.confirmTransaction(
    { signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
    'confirmed'
  );
  if (confirmation.value.err) {
    throw new Error(`Transaction failed: ${signature}`);
  }
  return signature;
}
