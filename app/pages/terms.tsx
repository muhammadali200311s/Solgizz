export default function Terms() {
  return <article className="mx-auto max-w-3xl space-y-5">
    <h1 className="text-3xl font-bold">Terms of Service</h1>
    <p className="text-sm text-gray-500">Last updated: December 15, 2026</p>
    <p>Solgizz provides browser-based software for interacting with public Solana programs. It does not provide investment, financial, tax, or legal advice, and it does not guarantee that a token, transaction, or program is safe or suitable for any purpose.</p>
    <h2 className="text-xl font-semibold">Your wallet and transactions</h2>
    <p>You control your wallet and approve every transaction. Review the destination, token, amount, fee, network, and wallet prompt before signing. Blockchain transactions may be irreversible. Solgizz never asks for or receives your seed phrase or wallet private key.</p>
    <h2 className="text-xl font-semibold">Fees and third parties</h2>
    <p>Where shown, Solgizz fees are included in the transaction sent for your approval. Network fees, account rent, and permanent storage charges may also apply. Solana, wallet, RPC, and storage services are operated by third parties and may be unavailable or change their terms.</p>
    <h2 className="text-xl font-semibold">Your responsibility</h2>
    <p>You are responsible for the assets and instructions you submit, complying with laws that apply to you, and checking all generated metadata and transaction details. Use devnet to learn how a tool behaves before considering mainnet.</p>
    <p>Use of the software is at your own risk. The software is provided without warranties to the extent permitted by applicable law. These terms do not remove rights that cannot legally be waived.</p>
  </article>;
}
