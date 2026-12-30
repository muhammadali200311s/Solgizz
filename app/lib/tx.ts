/**
 * Transaction Helper
 *
 * Builds, simulates, shows a plain-English cost summary, and sends transactions
 * using the connected wallet's signAndSendTransaction path where supported.
 * Never modifies a transaction after the user signs it.
 */

import {
  Connection,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
  PublicKey,
  LAMPORTS_PER_SOL,
  Signer,
} from '@solana/web3.js';
import type { WalletAdapter } from '@solana/wallet-adapter-base';
import type { WalletContextState } from '@solana/wallet-adapter-react';
import { getRpcUrl } from '@/lib/rpc';
import { confirmAction } from '@/components/ConfirmDialog';

export interface TxSummary {
  /** Human-readable description of what the transaction does */
  description: string;
  /** Estimated network fee in SOL */
  estimatedNetworkFee: string;
  /** Estimated rent in SOL (for new accounts, negative for rent recovery) */
  estimatedRent: string;
  /** Total estimated cost in SOL */
  totalEstimated: string;
  /** Warning messages (e.g., well-known token match) */
  warnings: string[];
}

export interface SendTxOptions {
  /** Wallet adapter instance */
  wallet: WalletAdapter;
  /** Transaction instructions */
  instructions: TransactionInstruction[];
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
 * Estimate network fee for a transaction message.
 */
export async function estimateNetworkFee(
  connection: Connection,
  transaction: Transaction,
  payer: PublicKey
): Promise<number> {
  try {
    transaction.feePayer = payer;
    if (!transaction.recentBlockhash) {
      transaction.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
    }

    const fee = await connection.getFeeForMessage(transaction.compileMessage(), 'confirmed');
    if (fee.value === null) throw new Error('Network fee estimate unavailable.');
    return fee.value;
  } catch {
    return 5000; // Fallback estimate
  }
}

/**
 * Build a plain-English transaction summary (network fee + rent only — zero platform fees).
 */
export async function buildTxSummary(
  connection: Connection,
  instructions: TransactionInstruction[],
  description: string,
  additionalRentLamports = 0,
  warnings: string[] = [],
  payer?: PublicKey
): Promise<TxSummary> {
  const tempTx = new Transaction().add(...instructions);
  const estimatedNetworkFee = await estimateNetworkFee(
    connection,
    tempTx,
    payer ?? PublicKey.default
  );
  const totalLamports = estimatedNetworkFee + additionalRentLamports;

  return {
    description,
    estimatedNetworkFee: (estimatedNetworkFee / LAMPORTS_PER_SOL).toFixed(6),
    estimatedRent: (additionalRentLamports / LAMPORTS_PER_SOL).toFixed(6),
    totalEstimated: (totalLamports / LAMPORTS_PER_SOL).toFixed(6),
    warnings,
  };
}

/**
 * Complete flow: build → simulate → show summary → send → confirm.
 */
export async function executeToolTransaction(options: SendTxOptions): Promise<string> {
  const {
    wallet,
    instructions,
    description,
    additionalRentLamports = 0,
    warnings = [],
    signers = [],
    onSent,
    onConfirmed,
    onError,
  } = options;

  if (!wallet.publicKey) {
    throw new Error('Wallet not connected');
  }

  const connection = new Connection(getRpcUrl(), 'confirmed');
  const latest = await connection.getLatestBlockhash('confirmed');
  const transaction = new Transaction().add(...instructions);
  transaction.feePayer = wallet.publicKey;
  transaction.recentBlockhash = latest.blockhash;

  const estimatedNetworkFee = await estimateNetworkFee(connection, transaction, wallet.publicKey);
  const simulation = await connection.simulateTransaction(transaction);
  if (simulation.value.err) {
    const tail = simulation.value.logs?.length ? `\n${simulation.value.logs.slice(-5).join('\n')}` : '';
    throw new Error(`Transaction simulation failed: ${JSON.stringify(simulation.value.err)}${tail}`);
  }

  const rentLabel =
    additionalRentLamports < 0
      ? `Estimated rent recovery: ${(-additionalRentLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`
      : `Estimated rent: ${(additionalRentLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`;
  const totalLamports = estimatedNetworkFee + additionalRentLamports;

  if (typeof window !== 'undefined') {
    const lines = [
      description,
      `Platform fee: Free (0 SOL)`,
      `Estimated network fee: ${(estimatedNetworkFee / LAMPORTS_PER_SOL).toFixed(6)} SOL`,
      rentLabel,
      `Estimated total: ${(totalLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`,
      ...warnings,
    ];
    if (!(await confirmAction(lines.join('\n')))) {
      throw new Error('Transaction cancelled.');
    }
  }

  try {
    if (signers.length) {
      transaction.partialSign(...signers);
    }

    const signature = await wallet.sendTransaction(transaction, connection, {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 3,
    });

    onSent?.(signature);

    const confirmation = await connection.confirmTransaction(
      {
        signature,
        blockhash: latest.blockhash,
        lastValidBlockHeight: latest.lastValidBlockHeight,
      },
      'confirmed'
    );
    if (confirmation.value.err) {
      throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
    }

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
