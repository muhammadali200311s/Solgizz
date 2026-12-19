export default function Privacy() {
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="text-sm text-gray-500">Last updated: December 19, 2026</p>
      <p>
        Solgizz is free, open-source software. It does not require an account, operate an application database, include analytics or advertising trackers, display sponsored placements, or track referral links. Tool form data is handled in your browser to prepare transactions.
      </p>
      <h2 className="text-xl font-semibold">Wallet and network requests</h2>
      <p>
        Your wallet address and transaction requests are public blockchain data. Requests sent through an RPC proxy or provider may also expose standard connection information, including your IP address, to that provider. Wallet approval and signing happen strictly in your wallet.
      </p>
      <h2 className="text-xl font-semibold">Uploads and local storage</h2>
      <p>
        Token creator and NFT creator logo/metadata uploads are sent to Irys for permanent Arweave storage and can be publicly accessible. Multisender progress and snapshot handoffs are stored locally in your browser so an interrupted run can be resumed. Custom RPC preferences, if set, are stored in browser local storage.
      </p>
      <h2 className="text-xl font-semibold">Third parties and changes</h2>
      <p>
        Wallet, RPC, blockchain, DEX, and storage providers handle data under their own policies. Solgizz does not control their retention or availability. This notice may be updated as the software changes.
      </p>
    </article>
  );
}
