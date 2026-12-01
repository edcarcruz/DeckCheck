import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Hand, History, Lock, Plus, ShoppingBag, Sparkles, Vault } from 'lucide-react';
import type { VaultItem } from '../types/deckcheck';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { useNow } from '../hooks/useNow';
import { effectiveStatus } from '../utils/calc';
import { money, relativeTime } from '../utils/format';
import { AddVaultSheet } from './AddVaultSheet';
import { CounterCheckSheet } from './CounterCheckSheet';
import { Dashboard } from './Dashboard';
import { PurchaseSheet } from './PurchaseSheet';
import { EmptyState, SectionTitle, TriggerChip } from './ui';
import { VaultCard } from './VaultCard';

const CONFETTI_COLORS = ['bg-emerald-400', 'bg-sky-400', 'bg-amber-300', 'bg-emerald-200'];

function Celebration({ item, onDone }: { item: VaultItem; onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, 3200);
    return () => window.clearTimeout(id);
  }, [onDone]);
  return (
    <div className="animate-pop relative mb-3 overflow-hidden rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4" role="status">
      {Array.from({ length: 14 }).map((_, i) => (
        <span
          key={i}
          className={`confetti-bit absolute bottom-2 h-1.5 w-1.5 rounded-sm ${CONFETTI_COLORS[i % CONFETTI_COLORS.length]}`}
          style={{ left: `${6 + i * 6.5}%`, animationDelay: `${(i % 5) * 0.08}s` }}
        />
      ))}
      <div className="relative flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500 text-emerald-950">
          <Sparkles size={22} />
        </span>
        <div>
          <p className="font-semibold text-emerald-200">Nice pass. {money(item.price)} stays in your pocket.</p>
          <p className="text-sm text-emerald-300/80">That urge was real — and you outlasted it.</p>
        </div>
      </div>
    </div>
  );
}

export function VaultScreen({ store }: { store: DeckCheckStore }) {
  const { state, addVaultItem, resistItem, fastForward, deleteVaultItem, refreshPrice } = store;
  const now = useNow(1000);
  const [addOpen, setAddOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [buying, setBuying] = useState<VaultItem | null>(null);
  const [celebrate, setCelebrate] = useState<VaultItem | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const active = useMemo(
    () =>
      state.vault
        .filter((v) => v.status === 'locked' || v.status === 'unlocked')
        .sort((a, b) => a.unlockAt - b.unlockAt),
    [state.vault],
  );
  const history = useMemo(
    () =>
      state.vault
        .filter((v) => v.status === 'resisted' || v.status === 'purchased')
        .sort((a, b) => (b.resolvedAt ?? b.unlockAt) - (a.resolvedAt ?? a.unlockAt)),
    [state.vault],
  );
  const readyCount = active.filter((v) => effectiveStatus(v, now) === 'unlocked').length;

  const resist = (item: VaultItem) => {
    resistItem(item.id);
    void refreshPrice(item.id); // best-effort final price check, so history can show what you dodged
    setCelebrate(item);
    if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
  };

  const confirmDelete = (item: VaultItem) => {
    if (window.confirm(`Remove “${item.name}” from the vault? This won’t count as resisted.`)) {
      deleteVaultItem(item.id);
    }
  };

  const shownHistory = showAllHistory ? history : history.slice(0, 5);

  return (
    <div>
      <Dashboard store={store} />

      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
        <button
          onClick={() => setAddOpen(true)}
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 font-semibold text-amber-950 shadow-lg shadow-amber-500/10 transition hover:bg-amber-400 active:scale-[0.98]"
        >
          <Plus size={20} /> Tempted? Vault it
        </button>
        <button
          onClick={() => setCheckOpen(true)}
          className="flex min-h-14 flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          aria-label="Open LGS Counter Check, a deck sanity check before an impulse buy"
        >
          <ClipboardCheck size={18} className="text-emerald-400" />
          Counter Check
          <span className="text-[11px] font-normal leading-tight text-slate-400">Deck sanity check</span>
        </button>
      </div>

      <SectionTitle
        action={
          readyCount > 0 ? (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
              {readyCount} ready to decide
            </span>
          ) : null
        }
      >
        Cooldown Vault
      </SectionTitle>

      {celebrate && <Celebration item={celebrate} onDone={() => setCelebrate(null)} />}

      {active.length === 0 ? (
        <EmptyState
          icon={<Vault size={36} />}
          title="Vault is empty"
          body="Next time something calls your name at the counter, lock it here for 48 hours before buying."
        />
      ) : (
        <div className="space-y-3">
          {active.map((item) => (
            <VaultCard
              key={item.id}
              item={item}
              now={now}
              onResist={() => resist(item)}
              onPurchase={() => setBuying(item)}
              onFastForward={() => fastForward(item.id, 48)}
              onDelete={() => confirmDelete(item)}
            />
          ))}
        </div>
      )}

      {history.length > 0 && (
        <>
          <SectionTitle>
            <span className="inline-flex items-center gap-1.5">
              <History size={13} /> Vault history
            </span>
          </SectionTitle>
          <ul className="divide-y divide-slate-800 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            {shownHistory.map((v) => (
              <li key={v.id} className="flex items-center gap-3 px-4 py-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    v.status === 'resisted' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {v.status === 'resisted' ? <Hand size={16} /> : <ShoppingBag size={16} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-200">{v.name}</span>
                  <span className="flex items-center gap-2 text-xs text-slate-400">
                    <TriggerChip trigger={v.trigger} />
                    {v.status === 'resisted' ? 'Resisted' : 'Bought mindfully'}
                    {v.resolvedAt ? ` · ${relativeTime(v.resolvedAt, now)}` : ''}
                  </span>
                </span>
                <span
                  className={`tabular text-sm font-semibold ${v.status === 'resisted' ? 'text-emerald-300' : 'text-slate-400'}`}
                >
                  {v.status === 'resisted' ? '+' : ''}
                  {money(v.price)}
                </span>
              </li>
            ))}
          </ul>
          {history.length > 5 && (
            <button
              onClick={() => setShowAllHistory((s) => !s)}
              className="mt-2 w-full py-2 text-sm text-slate-400 hover:text-slate-300"
            >
              {showAllHistory ? 'Show less' : `Show all ${history.length}`}
            </button>
          )}
        </>
      )}

      <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
        <Lock size={12} /> 48h default · 72h option for items over $50
      </p>

      <AddVaultSheet open={addOpen} onClose={() => setAddOpen(false)} onSubmit={addVaultItem} />
      <PurchaseSheet item={buying} onClose={() => setBuying(null)} store={store} onResist={resist} />
      <CounterCheckSheet open={checkOpen} onClose={() => setCheckOpen(false)} store={store} />
    </div>
  );
}
