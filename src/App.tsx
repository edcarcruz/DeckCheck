import { useEffect, useState } from 'react';
import { Cloud, CloudOff, Moon, RefreshCw, ShieldCheck, Sun, WifiOff } from 'lucide-react';
import type { TabId } from './types/deckcheck';
import { useDeckCheckStore } from './hooks/useDeckCheckStore';
import { useSync } from './hooks/useSync';
import { isValidCode, normalizeCode } from './utils/sync';
import { isFirstVisit, markWelcomeSeen } from './utils/onboarding';
import { Welcome } from './components/Welcome';
import { useTheme } from './utils/theme';
import { BottomNav } from './components/BottomNav';
import { BudgetScreen } from './components/BudgetScreen';
import { InsightsScreen } from './components/InsightsScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { VaultScreen } from './components/VaultScreen';

const TAB_KEY = 'deckcheck_v1_tab';
const isTab = (v: string | null): v is TabId =>
  v === 'vault' || v === 'budget' || v === 'insights' || v === 'settings';

/** Reads a sync code from a join link (`/#sync=CODE`) and removes it from the address bar. */
const takeHashCode = (): string | null => {
  const m = window.location.hash.match(/^#sync=([A-Za-z0-9-]+)/);
  if (!m) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  const code = normalizeCode(m[1]);
  return isValidCode(code) ? code : null;
};

export default function App() {
  const store = useDeckCheckStore();
  const sync = useSync(store);
  const { resolved, toggle: toggleTheme } = useTheme();
  const [pendingCode, setPendingCode] = useState<string | null>(() => takeHashCode());
  // New devices get the welcome tour once. Someone opening a sync-join link is mid-task, so skip it for them.
  const [tour, setTour] = useState(() => {
    if (isFirstVisit && pendingCode) markWelcomeSeen();
    return isFirstVisit && !pendingCode;
  });
  const [tab, setTab] = useState<TabId>(() => {
    if (pendingCode) return 'settings';
    try {
      const saved = sessionStorage.getItem(TAB_KEY);
      return isTab(saved) ? saved : 'vault';
    } catch {
      return 'vault';
    }
  });
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    try {
      sessionStorage.setItem(TAB_KEY, tab);
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0 });
  }, [tab]);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  // Quietly refresh market prices of vaulted cards on launch and whenever the app returns to the foreground.
  const { refreshStalePrices } = store;
  useEffect(() => {
    void refreshStalePrices();
    const onVisible = () => document.visibilityState === 'visible' && void refreshStalePrices();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshStalePrices]);

  const unlocked = store.state.vault.filter((v) => v.status === 'unlocked').length;

  return (
    <div className="min-h-dvh">
      <div className="mx-auto max-w-md px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="mb-4 flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-2">
            <span className="foil-frame shrink-0 rounded-xl p-[1.5px]">
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-slate-950 text-emerald-300">
                <ShieldCheck size={20} />
              </span>
            </span>
            <div className="leading-tight">
              <p className="foil-text text-lg font-extrabold tracking-tight">DeckCheck</p>
              <p className="hidden text-xs text-slate-400 min-[360px]:block">Play more. Regret less.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!online && (
              <span
                className="flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-400"
                aria-label="Offline"
              >
                <WifiOff size={12} /> <span className="hidden min-[360px]:inline">Offline</span>
              </span>
            )}
            <button
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-slate-300 transition hover:text-slate-100 active:scale-95"
              aria-label={resolved === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={resolved === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {resolved === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            {sync.enabled && (
              <button
                onClick={() => (sync.status === 'error' ? setTab('settings') : void sync.syncNow())}
                className={`flex h-9 w-9 items-center justify-center rounded-full border border-slate-800 bg-slate-900 ${
                  sync.status === 'error' ? 'text-rose-400' : sync.status === 'offline' ? 'text-slate-400' : 'text-emerald-400'
                }`}
                aria-label={sync.status === 'error' ? 'Sync problem — open settings' : 'Sync now'}
                title={sync.error ?? 'Synced across your devices'}
              >
                {sync.status === 'syncing' ? (
                  <RefreshCw size={15} className="animate-spin" />
                ) : sync.status === 'error' || sync.status === 'offline' ? (
                  <CloudOff size={15} />
                ) : (
                  <Cloud size={15} />
                )}
              </button>
            )}
          </div>
        </header>

        <main>
          {tab === 'vault' && <VaultScreen store={store} />}
          {tab === 'budget' && <BudgetScreen store={store} />}
          {tab === 'insights' && <InsightsScreen store={store} />}
          {tab === 'settings' && (
            <SettingsScreen
              store={store}
              sync={sync}
              pendingCode={pendingCode && pendingCode !== sync.code ? pendingCode : null}
              onPendingHandled={() => setPendingCode(null)}
              onReplayTour={() => setTour(true)}
            />
          )}
        </main>
      </div>
      <BottomNav tab={tab} onChange={setTab} vaultBadge={unlocked} />
      {tour && (
        <Welcome
          onFinish={(action) => {
            markWelcomeSeen();
            if (action === 'clear') store.clearSampleData();
            setTour(false);
          }}
        />
      )}
    </div>
  );
}
