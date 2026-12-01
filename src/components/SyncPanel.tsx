import { useEffect, useState } from 'react';
import { Camera, Check, Cloud, CloudOff, Copy, Link2, LogOut, QrCode as QrIcon, RefreshCw, Smartphone } from 'lucide-react';
import type { SyncController } from '../hooks/useSync';
import { formatCode, isValidCode, normalizeCode } from '../utils/sync';
import { relativeTime } from '../utils/format';
import { useNow } from '../hooks/useNow';
import { Card, PrimaryButton, inputClass } from './ui';
import { QrCode } from './QrCode';
import { QrScanner } from './QrScanner';

const joinLink = (code: string) => `${window.location.origin}/#sync=${code}`;

export function SyncStatusLine({ sync }: { sync: SyncController }) {
  const now = useNow(15_000);
  const text =
    sync.status === 'syncing'
      ? 'Syncing…'
      : sync.status === 'offline'
        ? 'Offline — will sync when you reconnect'
        : sync.status === 'error'
          ? (sync.error ?? 'Sync problem')
          : sync.lastSyncedAt
            ? `Synced ${relativeTime(sync.lastSyncedAt, now)}`
            : 'Waiting to sync';
  const tone =
    sync.status === 'error' ? 'text-rose-300' : sync.status === 'offline' ? 'text-amber-300' : 'text-emerald-300';
  return <span className={`text-xs ${tone}`}>{text}</span>;
}

export function SyncPanel({ sync, pendingCode, onPendingHandled }: {
  sync: SyncController;
  /** Code from a scanned QR / opened link, waiting for the user to confirm. */
  pendingCode: string | null;
  onPendingHandled: () => void;
}) {
  const [mode, setMode] = useState<'none' | 'join'>('none');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [showQr, setShowQr] = useState(true);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    if (pendingCode && !sync.enabled) {
      setMode('join');
      setInput(formatCode(pendingCode));
    }
  }, [pendingCode, sync.enabled]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);

  const run = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
      setMessage({ tone: 'ok', text: success });
      setMode('none');
      setInput('');
      onPendingHandled();
    } catch (err) {
      setMessage({ tone: 'err', text: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, what: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setMessage({ tone: 'err', text: 'Couldn’t copy — select the code and copy it manually.' });
    }
  };

  const normalized = normalizeCode(input);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3 p-4">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            sync.enabled ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-300'
          }`}
        >
          {sync.enabled ? <Cloud size={18} /> : <CloudOff size={18} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-200">
            {sync.enabled ? 'Sync is on for this device' : 'Sync your phone and tablet'}
          </p>
          {sync.enabled ? (
            <SyncStatusLine sync={sync} />
          ) : (
            <p className="text-xs text-slate-400">
              Keep the vault, budget and expenses the same on every device. No account needed — just a private code.
            </p>
          )}
        </div>
        {sync.enabled && (
          <button
            onClick={() => void sync.syncNow()}
            disabled={sync.status === 'syncing'}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 disabled:opacity-50"
            aria-label="Sync now"
          >
            <RefreshCw size={17} className={sync.status === 'syncing' ? 'animate-spin' : ''} />
          </button>
        )}
      </div>

      {message && (
        <p
          role="status"
          className={`mx-4 mb-3 rounded-lg px-3 py-2 text-sm ${
            message.tone === 'ok' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-rose-500/10 text-rose-200'
          }`}
        >
          {message.text}
        </p>
      )}

      {sync.enabled && sync.code ? (
        <div className="border-t border-slate-800 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Add another device</p>
          {showQr && (
            <div className="mb-3 flex flex-col items-center gap-2">
              <QrCode value={joinLink(sync.code)} label="QR code to join sync" />
              <p className="text-center text-xs text-slate-400">
                On the other device, tap <strong className="text-slate-200">Scan QR code</strong> in Settings, or use its camera app.
              </p>
            </div>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5">
            <code className="tabular flex-1 select-all break-all font-mono text-sm tracking-wider text-slate-100">
              {formatCode(sync.code)}
            </code>
            <button
              onClick={() => void copy(sync.code!, 'code')}
              className="flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-slate-300 hover:bg-slate-800"
            >
              {copied === 'code' ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />} Code
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              onClick={() => void copy(joinLink(sync.code!), 'link')}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-800 text-xs text-slate-300 hover:bg-slate-800"
            >
              {copied === 'link' ? <Check size={14} className="text-emerald-400" /> : <Link2 size={14} />} Copy link
            </button>
            <button
              onClick={() => setShowQr((v) => !v)}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-800 text-xs text-slate-300 hover:bg-slate-800"
            >
              <QrIcon size={14} /> {showQr ? 'Hide QR' : 'Show QR'}
            </button>
          </div>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-400">
            <Smartphone size={13} className="mt-0.5 shrink-0" />
            Installed DeckCheck to your home screen? Open it there and choose “Join with a code” — the home-screen app
            keeps its own data separate from the browser.
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Treat this code like a password: anyone who has it can see and change your DeckCheck data.
          </p>
          <button
            onClick={() => {
              if (window.confirm('Stop syncing on this device? Your data stays here and on your other devices.')) {
                sync.leaveSync();
                setMessage({ tone: 'ok', text: 'Sync turned off on this device.' });
              }
            }}
            className="mt-4 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg text-sm text-slate-400 hover:bg-slate-800 hover:text-rose-300"
          >
            <LogOut size={15} /> Turn off sync on this device
          </button>
        </div>
      ) : mode === 'join' ? (
        <div className="border-t border-slate-800 p-4">
          <button
            type="button"
            onClick={() => setScanning(true)}
            className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/15"
          >
            <Camera size={17} /> Scan QR code
          </button>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-300">Or type the sync code from your other device</span>
            <input
              className={`${inputClass} font-mono uppercase tracking-wider`}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              autoFocus
            />
          </label>
          <p className="mt-2 text-xs text-slate-400">
            Anything you’ve logged on this device is kept and merged in. Demo items are left out.
          </p>
          <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
            <PrimaryButton
              disabled={busy || !isValidCode(normalized)}
              onClick={() => void run(() => sync.joinSync(normalized), 'Joined! This device is now in sync.')}
            >
              {busy ? <RefreshCw size={16} className="animate-spin" /> : <Cloud size={16} />} Join sync
            </PrimaryButton>
            <button
              onClick={() => {
                setMode('none');
                onPendingHandled();
              }}
              className="min-h-12 rounded-xl border border-slate-700 px-4 text-sm text-slate-300"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 border-t border-slate-800 p-4">
          <PrimaryButton
            disabled={busy}
            onClick={() => void run(() => sync.createSync(), 'Sync is on. Now join from your other device.')}
          >
            {busy ? <RefreshCw size={16} className="animate-spin" /> : <Cloud size={16} />} Turn on sync
          </PrimaryButton>
          <PrimaryButton tone="slate" onClick={() => setMode('join')}>
            Join with a code
          </PrimaryButton>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setScanning(true);
            }}
            className="col-span-2 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/15"
          >
            <Camera size={17} /> Scan a QR code to join
          </button>
          <p className="col-span-2 text-xs text-slate-400">
            Turn on sync on the device that has your real data first, then join from the other one.
          </p>
        </div>
      )}
      {scanning && (
        <QrScanner
          onClose={() => setScanning(false)}
          onCode={(code) => {
            setScanning(false);
            setMode('join');
            setInput(formatCode(code));
            setMessage({ tone: 'ok', text: 'Code scanned. Tap “Join sync” to finish.' });
          }}
        />
      )}
    </Card>
  );
}
