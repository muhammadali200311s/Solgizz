import { useEffect, useState } from 'react';
import { getCustomRpcUrl, setCustomRpcUrl, testRpcConnection } from '@/lib/rpc';

export default function Settings() {
  const [rpc, setRpc] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRpc(getCustomRpcUrl() || '');
  }, []);

  async function check() {
    if (!rpc.trim()) {
      setStatus('Enter a custom RPC URL first.');
      return;
    }
    let url: URL;
    try {
      url = new URL(rpc.trim());
    } catch {
      setStatus('Enter a valid URL.');
      return;
    }
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      (url.protocol === 'http:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')
    ) {
      setStatus('Use HTTPS for remote RPC servers. HTTP is allowed only for localhost.');
      return;
    }
    setBusy(true);
    setStatus('Checking connection…');
    const result = await testRpcConnection(rpc.trim());
    setStatus(result.healthy ? `Connected in ${result.latency} ms.` : `Connection failed: ${result.error || 'RPC unavailable'}`);
    setBusy(false);
  }

  function save(value: string) {
    setCustomRpcUrl(value);
    setRpc(value);
    setStatus(
      value
        ? 'Saved. Reload the page to reconnect the wallet to this endpoint.'
        : 'Custom RPC cleared. Reload the page to use the default endpoint.'
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-3xl font-bold">RPC Settings</h1>
      <p className="text-gray-600">
        Choose an RPC endpoint for this browser. The selected URL can connect to a different Solana cluster than the network badge shows, so verify its network before signing.
      </p>
      <label className="block text-sm font-medium">
        Custom RPC URL
        <input
          value={rpc}
          onChange={(e) => setRpc(e.target.value)}
          className="mt-1 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-base"
          placeholder="https://your-rpc.example"
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} onClick={check} className="rounded border px-4 py-2 disabled:opacity-50">
          Test connection
        </button>
        <button onClick={() => save(rpc.trim())} className="rounded bg-primary-600 px-4 py-2 text-white">
          Save RPC
        </button>
        <button onClick={() => save('')} className="rounded border px-4 py-2">
          Use default
        </button>
      </div>
      {status && (
        <p role="status" className="rounded border p-3 text-sm">
          {status}
        </p>
      )}
    </div>
  );
}
