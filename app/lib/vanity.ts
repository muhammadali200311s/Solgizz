import { Keypair } from '@solana/web3.js';

/**
 * Search locally in the browser for a mint Keypair whose base58 public key
 * starts with a 1–2 character prefix. The keypair stays only in memory.
 */
export async function findVanityMintKeypair(prefixInput: string, maxAttempts = 200_000): Promise<Keypair> {
  const prefix = prefixInput.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{1,2}$/.test(prefix)) {
    throw new Error('Use 1 or 2 base58 characters (excluding 0, O, I, and l).');
  }
  for (let i = 0; i < maxAttempts; i++) {
    const candidate = Keypair.generate();
    if (candidate.publicKey.toBase58().startsWith(prefix)) {
      return candidate;
    }
    if (i % 5_000 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  throw new Error('No match found within the search limit. Try one character or search again.');
}
