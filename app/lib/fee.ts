/**
 * Fee Helper
 *
 * Appends Solgizz fee instruction (and optional referral split) to a transaction
 * Fee is ALWAYS the last instruction in the transaction
 */

import { Transaction, TransactionInstruction, SystemProgram, PublicKey } from '@solana/web3.js';
import { getFee, calculateReferralSplit, FeeKey } from '@/config/fees';
import { getStoredReferrer } from '@/lib/referral';

export interface FeeOptions {
  /** Tool identifier for fee lookup */
  tool: FeeKey;
  /** User's public key (fee payer) */
  userPublicKey: PublicKey;
  /** Treasury public key (from env) */
  treasuryPublicKey: PublicKey;
  /** Optional referrer public key for 20% split */
  referrerPublicKey?: PublicKey;
  /** Optional MVP fee add-on, for example a vanity mint prefix. */
  additionalFeeLamports?: number;
}

/**
 * Append fee instruction(s) to a transaction
 * Fee instruction is ALWAYS added last
 * If referrer provided, splits 20% to referrer, 80% to treasury
 */
export function appendFeeInstruction(
  transaction: Transaction,
  options: FeeOptions
): Transaction {
  const { tool, userPublicKey, treasuryPublicKey } = options;
  const proposedReferrer = options.referrerPublicKey ?? getStoredReferrer(userPublicKey);
  const referrerPublicKey = proposedReferrer && !proposedReferrer.equals(userPublicKey) && !proposedReferrer.equals(treasuryPublicKey) ? proposedReferrer : undefined;

  const totalFee = getFee(tool) + Math.max(0, Math.floor(options.additionalFeeLamports || 0));
  if (totalFee === 0) return transaction; // Free tool, no fee instruction

  const { treasuryAmount, referrerAmount } = calculateReferralSplit(totalFee, referrerPublicKey?.toBase58());
  if (referrerAmount > 0 && referrerPublicKey) transaction.add(SystemProgram.transfer({ fromPubkey: userPublicKey, toPubkey: referrerPublicKey, lamports: referrerAmount }));
  // Treasury payment remains the final instruction even when a referral is active.
  transaction.add(SystemProgram.transfer({ fromPubkey: userPublicKey, toPubkey: treasuryPublicKey, lamports: treasuryAmount }));

  return transaction;
}

export function buildFeeInstructions(userPublicKey: PublicKey, treasuryPublicKey: PublicKey, totalFeeLamports: number): TransactionInstruction[] {
  if (!Number.isSafeInteger(totalFeeLamports) || totalFeeLamports < 0) throw new Error('Fee must be a non-negative whole number of lamports.');
  if (totalFeeLamports === 0) return [];
  const proposedReferrer = getStoredReferrer(userPublicKey);
  const referrer = proposedReferrer && !proposedReferrer.equals(treasuryPublicKey) ? proposedReferrer : undefined;
  const { treasuryAmount, referrerAmount } = calculateReferralSplit(totalFeeLamports, referrer?.toBase58());
  const instructions: TransactionInstruction[] = [];
  if (referrer && referrerAmount > 0) instructions.push(SystemProgram.transfer({ fromPubkey: userPublicKey, toPubkey: referrer, lamports: referrerAmount }));
  instructions.push(SystemProgram.transfer({ fromPubkey: userPublicKey, toPubkey: treasuryPublicKey, lamports: treasuryAmount }));
  return instructions;
}

/**
 * Get fee amount in lamports for display
 */
export function getFeeLamports(tool: FeeKey): number {
  return getFee(tool);
}

/**
 * Get fee amount in SOL for display
 */
export function getFeeSol(tool: FeeKey): string {
  const lamports = getFee(tool);
  return (lamports / 1_000_000_000).toFixed(4);
}
