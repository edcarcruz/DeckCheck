import { useEffect, useState } from 'react';
import { ShieldCheck, WifiOff } from 'lucide-react';
import type { TabId } from './types/deckcheck';
import { useDeckCheckStore } from './hooks/useDeckCheckStore';
import { BottomNav } from './components/BottomNav';
import { BudgetScreen } from './components/BudgetScreen';
import { InsightsScreen } from './components/InsightsScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { VaultScreen } from './components/VaultScreen';

const TAB_KEY = 'deckcheck_v1_tab';
const isTab = (v: string | null): v is TabId =>
  v === 'vault' || v === 'budget' || v === 'insights' || v === 'settings';

export default function App() {
  const store = useDeckCheckStore();
  const [tab, setTab] = useState<TabId>(() => {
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

  const unlocked = store.state.vault.filter((v) => v.status === 'unlocked').length;

  return (
    <div className="min-h-dvh bg-slate-950">
      <div className="mx-auto max-w-md px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
              <ShieldCheck size={20} />
            </span>
            <div className="leading-tight">
              <p className="text-lg font-bold tracking-tight">DeckCheck</p>
              <p className="text-[11px] text-slate-500">Play more. Regret less.</p>
            </div>
          </div>
          {!online && (
            <span className="flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-400">
              <WifiOff size={12} /> Offline
            </span>
          )}
        </header>

        <main>
          {tab === 'vault' && <VaultScreen store={store} />}
          {tab === 'budget' && <BudgetScreen store={store} />}
          {tab === 'insights' && <InsightsScreen store={store} />}
          {tab === 'settings' && <SettingsScreen store={store} />}
        </main>
      </div>
      <BottomNav tab={tab} onChange={setTab} vaultBadge={unlocked} />
    </div>
  );
}
