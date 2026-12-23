import Head from 'next/head';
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
    <div className="mx-auto max-w-3xl space-y-6">
      <Head><title>RPC Settings | Solgizz</title></Head>
      <section className="rounded-[24px] bg-[#F2F2F7] p-6 sm:p-8 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#48484A]">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-gradient-sqr" aria-hidden="true" />
          <span>Connection Settings</span>
        </div>
        <h1 className="text-3xl font-medium tracking-[-0.03em] text-[#1C1C1E] sm:text-4xl">RPC Settings</h1>
        <p className="text-sm leading-relaxed text-[#48484A]">
          Choose a custom RPC endpoint for this browser. The selected URL can connect to a different Solana cluster than the network badge shows, so verify its network before signing.
        </p>
      </section>

      <section className="dm-card space-y-5 rounded-[24px] p-6 sm:p-8">
        <label className="block text-sm font-medium text-[#1C1C1E]">
          Custom RPC URL
          <input
            value={rpc}
            onChange={(e) => setRpc(e.target.value)}
            className="dm-input font-mono"
            placeholder="https://your-rpc.example"
          />
        </label>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => save(rpc.trim())}
            className="black-btn-shadow rounded-full bg-[#1C1C1E] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2C2C2E]"
          >
            Save RPC
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={check}
            className="white-btn-shadow rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#1C1C1E] hover:bg-[#F2F2F7] disabled:opacity-50"
          >
            {busy ? 'Testing…' : 'Test connection'}
          </button>
          <button
            type="button"
            onClick={() => save('')}
            className="rounded-full border border-[#E5E5EB] bg-[#F2F2F7] px-5 py-2.5 text-sm font-medium text-[#48484A] hover:text-[#1C1C1E]"
          >
            Use default
          </button>
        </div>
        {status && (
          <p role="status" className="rounded-[14px] bg-[#1D1D1F] p-4 font-mono text-xs text-[#F2F2F7]">
            {status}
          </p>
        )}
      </section>
    </div>
  );
}
