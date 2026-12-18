export default function Privacy() {
  return <article className="mx-auto max-w-3xl space-y-5">
    <h1 className="text-3xl font-bold">Privacy Policy</h1>
    <p className="text-sm text-gray-500">Last updated: December 15, 2026</p>
    <p>Solgizz does not require an account and does not operate an app database or add analytics or advertising trackers. Tool form data is handled in your browser to prepare transactions.</p>
    <h2 className="text-xl font-semibold">Wallet and network requests</h2>
    <p>Your wallet address and transaction requests are public blockchain data. Requests sent through an RPC proxy or provider may also expose standard connection information, including your IP address, to that provider. Wallet approval and signing happen in your wallet.</p>
    <h2 className="text-xl font-semibold">Uploads and local storage</h2>
    <p>Token creator logo and metadata uploads are sent to Irys for permanent Arweave storage and can be publicly accessible. Multisender progress is stored in this browser so an interrupted run can be resumed. Custom RPC preferences, if set, are stored in browser local storage.</p>
    <h2 className="text-xl font-semibold">Third parties and changes</h2>
    <p>Wallet, RPC, blockchain, and storage providers handle data under their own policies. Solgizz does not control their retention or availability. This notice may be updated as the service changes.</p>
  </article>;
}
