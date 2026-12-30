'use client';

import { useEffect, useId, useRef, useState } from 'react';

export interface ConfirmDialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface PendingConfirm extends ConfirmDialogOptions {
  message: string;
  resolve: (confirmed: boolean) => void;
}

type ConfirmListener = (request: PendingConfirm) => void;

let activeListener: ConfirmListener | null = null;

/**
 * Open the app's native <dialog> confirmation modal and resolve true/false.
 * Falls back to window.confirm only when the host has not mounted yet.
 */
export function confirmAction(message: string, options: ConfirmDialogOptions = {}): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (!activeListener) {
    return Promise.resolve(window.confirm(message));
  }
  return new Promise<boolean>((resolve) => {
    activeListener?.({ message, ...options, resolve });
  });
}

export function ConfirmDialogHost() {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const descId = useId();
  const [queue, setQueue] = useState<PendingConfirm[]>([]);
  const current = queue[0] ?? null;

  useEffect(() => {
    const listener: ConfirmListener = (request) => {
      setQueue((prev) => [...prev, request]);
    };
    activeListener = listener;
    return () => {
      if (activeListener === listener) activeListener = null;
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (current && !dialog.open) {
      dialog.showModal();
    } else if (!current && dialog.open) {
      dialog.close();
    }
  }, [current]);

  const finish = (confirmed: boolean) => {
    if (!current) return;
    current.resolve(confirmed);
    setQueue((prev) => prev.slice(1));
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        finish(false);
      }}
      className="solgizz-dialog w-[min(92vw,30rem)] rounded-[24px] border border-white/10 bg-[#1D1D1F] p-6 text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
    >
      {current && (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <h2 id={titleId} className="text-lg font-semibold tracking-[-0.02em] text-white">
              {current.title ?? 'Confirm Transaction'}
            </h2>
            <p className="text-xs text-white/55">
              Review these details carefully before opening your wallet.
            </p>
          </div>

          <pre
            id={descId}
            className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-[14px] border border-white/10 bg-[#2C2C2E] p-4 font-mono text-xs leading-relaxed text-[#F2F2F7]"
          >
            {current.message}
          </pre>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => finish(false)}
              className="rounded-full border border-white/15 bg-transparent px-5 py-2.5 text-sm font-medium text-white/85 transition-colors hover:bg-white/10"
            >
              {current.cancelLabel ?? 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => finish(true)}
              className={`rounded-full px-5 py-2.5 text-sm font-medium text-white transition-colors ${
                current.destructive
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'blue-btn-shadow bg-[#007AFF] hover:bg-[#0062CC]'
              }`}
            >
              {current.confirmLabel ?? 'Continue to Wallet'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
