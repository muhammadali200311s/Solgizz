import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { createGenericFileFromBrowserFile } from '@metaplex-foundation/umi';
import type { Umi } from '@metaplex-foundation/umi';
import { irysUploader } from '@metaplex-foundation/umi-uploader-irys';
import { walletAdapterIdentity } from '@metaplex-foundation/umi-signer-wallet-adapters';
import type { WalletContextState } from '@solana/wallet-adapter-react';
import { mplTokenMetadata } from '@metaplex-foundation/mpl-token-metadata';

let cached: { umi: Umi; key: string } | null = null;

export function getUmi(rpcUrl: string, wallet: WalletContextState): Umi {
  if (!wallet.publicKey || !wallet.signTransaction) throw new Error('Connect a wallet that can sign transactions.');
  const key = `${rpcUrl}:${wallet.publicKey.toBase58()}`;
  if (!cached || cached.key !== key) {
    const umi = createUmi(rpcUrl);
    umi.use(mplTokenMetadata());
    umi.use(walletAdapterIdentity(wallet));
    umi.use(irysUploader());
    cached = { umi, key };
  }
  return cached.umi;
}

export async function uploadImageToArweave(file: File, rpcUrl: string, wallet: WalletContextState): Promise<{ url: string }> {
  const umi = getUmi(rpcUrl, wallet);
  const genericFile = await createGenericFileFromBrowserFile(file);
  const [url] = await umi.uploader.upload([genericFile]);
  if (!url) throw new Error('Irys did not return an image URL.');
  return { url };
}

export async function uploadMetadataToArweave(
  metadata: Record<string, unknown>,
  rpcUrl: string,
  wallet: WalletContextState
): Promise<{ url: string }> {
  const url = await getUmi(rpcUrl, wallet).uploader.uploadJson(metadata);
  if (!url) throw new Error('Irys did not return a metadata URL.');
  return { url };
}

export async function estimateUploadCost(file: File, rpcUrl: string, wallet: WalletContextState): Promise<number> {
  const genericFile = await createGenericFileFromBrowserFile(file);
  const amount = await getUmi(rpcUrl, wallet).uploader.getUploadPrice([genericFile]);
  return Number(amount.basisPoints);
}

export async function estimateJsonUploadCost(value: Record<string, unknown>, rpcUrl: string, wallet: WalletContextState): Promise<number> {
  const umi = getUmi(rpcUrl, wallet);
  const file = { buffer: new TextEncoder().encode(JSON.stringify(value)), fileName: 'metadata.json', displayName: 'metadata.json', uniqueName: 'metadata.json', contentType: 'application/json', extension: 'json', tags: [] };
  const amount = await umi.uploader.getUploadPrice([file]);
  return Number(amount.basisPoints);
}
