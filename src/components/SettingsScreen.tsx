import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Download, HelpCircle, Eraser, FlaskConical, HardDrive, RotateCcw, Smartphone, Upload } from 'lucide-react';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import type { SyncController } from '../hooks/useSync';
import { SyncPanel } from './SyncPanel';
import { THEMES, loadTheme, saveTheme, type ThemeId } from '../utils/theme';
import { STORAGE_KEY } from '../utils/constants';
import { todayISO } from '../utils/format';
import { buildBackup, parseState } from '../utils/storage';
import { Card, SectionTitle } from './ui';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function Row({
  icon,
  title,
  sub,
  onClick,
  danger,
  disabled,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-800/50 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          danger ? 'bg-rose-500/10 text-rose-400' : 'bg-slate-800 text-slate-300'
        }`}
      >
        {icon}
      </span>
      <span>
        <span className={`block text-sm font-medium ${danger ? 'text-rose-300' : 'text-slate-200'}`}>{title}</span>
        <span className="block text-xs text-slate-400">{sub}</span>
      </span>
    </button>
  );
}

export function SettingsScreen({
  store,
  sync,
  pendingCode,
  onPendingHandled,
  onReplayTour,
}: {
  store: DeckCheckStore;
  sync: SyncController;
  pendingCode: string | null;
  onPendingHandled: () => void;
  onReplayTour: () => void;
}) {
  const { state, clearSampleData, loadSampleData, resetAll, replaceState } = store;
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [theme, setTheme] = useState<ThemeId>(loadTheme);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    setStandalone(window.matchMedia('(display-mode: standalone)').matches);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), 4000);
    return () => window.clearTimeout(id);
  }, [message]);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(buildBackup(state), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deckcheck-backup-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMessage({ tone: 'ok', text: 'Backup downloaded.' });
  };

  const importData = async (file: File) => {
    try {
      const parsed = parseState(JSON.parse(await file.text()));
      if (
        !window.confirm(
          `Replace current data with this backup? (${parsed.vault.length} vault items, ${parsed.expenses.length} expenses)` +
            (sync.enabled ? '\n\nSync is on, so this also replaces the data on your other devices.' : ''),
        )
      ) {
        return;
      }
      replaceState(parsed);
      setMessage({ tone: 'ok', text: 'Backup restored.' });
    } catch (err) {
      setMessage({ tone: 'err', text: err instanceof Error ? err.message : 'Could not read that file.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const install = async () => {
    if (!installEvt) return;
    await installEvt.prompt();
    await installEvt.userChoice;
    setInstallEvt(null);
  };

  const hasSample = state.sampleIds.length > 0;

  return (
    <div>
      <h1 className="text-2xl font-bold">Settings</h1>

      {message && (
        <p
          role="status"
          className={`animate-pop mt-4 rounded-xl border px-4 py-3 text-sm ${
            message.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {message.text}
        </p>
      )}

      <SectionTitle>Help</SectionTitle>
      <Card className="overflow-hidden">
        <Row
          icon={<HelpCircle size={18} />}
          title="Welcome tour & guide"
          sub="A quick walk through what DeckCheck does and how to use it."
          onClick={onReplayTour}
        />
      </Card>

      <SectionTitle>Appearance</SectionTitle>
      <Card className="p-3">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Color theme">
          {THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setTheme(t.id);
                  saveTheme(t.id);
                }}
                className={`rounded-xl border p-2.5 text-left transition ${
                  active ? 'border-emerald-400 bg-slate-800' : 'border-slate-700 bg-slate-950 hover:border-slate-600'
                }`}
              >
                <span
                  className="mb-2 flex h-12 items-end justify-between rounded-lg p-1.5"
                  style={{ background: t.bg, border: '1px solid rgba(128,128,160,0.35)' }}
                >
                  <span className="h-6 w-9 rounded" style={{ background: t.card }} />
                  <span className="h-2 w-10 rounded-full" style={{ background: t.foil }} />
                </span>
                <span className="flex items-center justify-between text-sm font-medium text-slate-100">
                  {t.name}
                  {active && <Check size={14} className="text-emerald-400" />}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-400">{t.blurb}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <SectionTitle>Device sync</SectionTitle>
      <SyncPanel sync={sync} pendingCode={pendingCode} onPendingHandled={onPendingHandled} />

      <SectionTitle>Sample data</SectionTitle>
      <Card className="divide-y divide-slate-800 overflow-hidden">
        {hasSample ? (
          <Row
            icon={<Eraser size={18} />}
            title="Clear Sample Data"
            sub={`Removes the ${state.sampleIds.length} demo items. Your own entries stay.`}
            onClick={() => {
              clearSampleData();
              setMessage({ tone: 'ok', text: 'Sample data cleared — it’s all yours now.' });
            }}
          />
        ) : (
          <Row
            icon={<FlaskConical size={18} />}
            title="Load sample data"
            sub="Adds a demo cooldown card and a resisted FOMO box."
            onClick={() => {
              loadSampleData();
              setMessage({ tone: 'ok', text: 'Sample items added to the vault.' });
            }}
          />
        )}
      </Card>

      <SectionTitle>Export / Import Backup (.json)</SectionTitle>
      <Card className="divide-y divide-slate-800 overflow-hidden">
        <Row
          icon={<Download size={18} />}
          title="Export JSON backup"
          sub="Download vault, expenses, budget and credit history."
          onClick={exportData}
        />
        <Row
          icon={<Upload size={18} />}
          title="Import JSON backup"
          sub="Restore from a DeckCheck backup file."
          onClick={() => fileRef.current?.click()}
        />
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importData(f);
          }}
        />
      </Card>

      <SectionTitle>App</SectionTitle>
      <Card className="divide-y divide-slate-800 overflow-hidden">
        <Row
          icon={<Smartphone size={18} />}
          title={standalone ? 'Installed' : 'Install to home screen'}
          sub={
            standalone
              ? 'Running as an app — works offline at the LGS.'
              : installEvt
                ? 'Add DeckCheck to your phone for offline use.'
                : 'iOS: Share → Add to Home Screen. Android: browser menu → Install app.'
          }
          onClick={install}
          disabled={standalone || !installEvt}
        />
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300">
            <HardDrive size={18} />
          </span>
          <span className="text-xs text-slate-400">
            Data is saved on this device in <code className="text-slate-400">localStorage</code> under{' '}
            <code className="text-slate-400">{STORAGE_KEY}</code>.{' '}
            {sync.enabled
              ? 'With sync on, a copy is also stored on the DeckCheck server under your private code.'
              : 'Nothing leaves this device unless you turn on sync.'}
          </span>
        </div>
      </Card>

      <SectionTitle>Danger zone</SectionTitle>
      <Card className="overflow-hidden">
        <Row
          icon={<RotateCcw size={18} />}
          title="Reset everything"
          sub="Erase all vault items, expenses, credit and limits."
          danger
          onClick={() => {
            if (
              window.confirm(
                sync.enabled
                  ? 'Erase all DeckCheck data? Sync is on, so this erases it on your other devices too. Export a backup first if unsure.'
                  : 'Erase all DeckCheck data on this device? Export a backup first if unsure.',
              )
            ) {
              resetAll();
              setMessage({ tone: 'ok', text: 'All data reset.' });
            }
          }}
        />
      </Card>

      <p className="mt-8 text-center text-xs text-slate-500">DeckCheck v1.0 · Play more, regret less.</p>
    </div>
  );
}
