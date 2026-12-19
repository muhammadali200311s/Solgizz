export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl font-bold">Terms of Service</h1>
      <p className="text-sm text-gray-500">Last updated: December 19, 2026</p>
      <p>
        Solgizz provides free, open-source, browser-based software for interacting with public Solana programs. It does not provide investment, financial, tax, or legal advice, and it does not guarantee that a token, transaction, or program is safe or suitable for any purpose.
      </p>
      <h2 className="text-xl font-semibold">Your wallet and transactions</h2>
      <p>
        You control your wallet and approve every transaction. Review the destination, token, amount, network, and wallet prompt before signing. Blockchain transactions may be irreversible. Solgizz never asks for or receives your seed phrase or wallet private key.
      </p>
      <h2 className="text-xl font-semibold">No platform fees; third-party costs</h2>
      <p>
        Solgizz charges zero platform fees and takes no commissions. Standard Solana network transaction fees, refundable account rent, permanent storage uploads (Arweave/Irys), and any third-party protocol fees (such as Raydium, Meteora, Orca, or Streamflow) are paid directly on-chain from your wallet to those respective networks or protocols.
      </p>
      <h2 className="text-xl font-semibold">Your responsibility</h2>
      <p>
        You are responsible for the assets and instructions you submit, complying with laws that apply to you, and checking all generated metadata and transaction details. Use devnet to learn how a tool behaves before considering mainnet.
      </p>
      <p>
        Use of the software is at your own risk. The software is provided without warranties under the GPL-3.0-only license, to the extent permitted by applicable law. These terms do not remove rights that cannot legally be waived.
      </p>
    </article>
  );
}
