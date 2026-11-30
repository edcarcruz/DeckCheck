import { FastForward, Hand, Lock, LockOpen, ShoppingBag, Trash2, Wind } from 'lucide-react';
import type { VaultItem } from '../types/deckcheck';
import { effectiveStatus } from '../utils/calc';
import { CATEGORY_META, GROUNDING_PROMPTS } from '../utils/constants';
import { countdown, money, relativeTime } from '../utils/format';
import { Card, TriggerChip } from './ui';

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function VaultCard({
  item,
  now,
  onResist,
  onPurchase,
  onFastForward,
  onDelete,
}: {
  item: VaultItem;
  now: number;
  onResist: () => void;
  onPurchase: () => void;
  onFastForward: () => void;
  onDelete: () => void;
}) {
  const status = effectiveStatus(item, now);
  const locked = status === 'locked';
  const total = item.unlockAt - item.createdAt;
  const elapsed = Math.min(1, Math.max(0, (now - item.createdAt) / total));
  // Rotate the grounding prompt every 30 seconds, offset per item.
  const prompt = GROUNDING_PROMPTS[(hash(item.id) + Math.floor(now / 30000)) % GROUNDING_PROMPTS.length];

  return (
    <Card className={`overflow-hidden ${locked ? '' : 'border-emerald-500/40'}`}>
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              locked ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'
            }`}
          >
            {locked ? <Lock size={20} /> : <LockOpen size={20} />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-100">{item.name}</p>
            <p className="truncate text-xs text-slate-500">
              {CATEGORY_META[item.category].short}
              {item.game ? ` · ${item.game}` : ''} · added {relativeTime(item.createdAt, now)}
            </p>
            <div className="mt-1.5">
              <TriggerChip trigger={item.trigger} />
            </div>
          </div>
          <p className="tabular text-lg font-bold text-slate-100">{money(item.price)}</p>
        </div>

        {item.reason && (
          <p className="mt-3 border-l-2 border-slate-700 pl-3 text-sm italic text-slate-400">“{item.reason}”</p>
        )}

        {locked ? (
          <>
            <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-amber-300/80">Cooling down</span>
                <span className="tabular font-mono text-2xl font-bold text-amber-300" aria-live="off">
                  {countdown(item.unlockAt - now)}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-amber-500 transition-[width] duration-1000 ease-linear"
                  style={{ width: `${elapsed * 100}%` }}
                />
              </div>
              <p className="mt-2.5 flex items-start gap-2 text-sm text-slate-300">
                <Wind size={16} className="mt-0.5 shrink-0 text-amber-400/70" />
                {prompt}
              </p>
            </div>
            <button
              disabled
              className="mt-3 flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950 text-sm font-semibold text-slate-600"
            >
              <Lock size={15} /> Buy & Log unlocks when the timer ends
            </button>
          </>
        ) : (
          <>
            <p className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 text-sm text-emerald-200">
              Cooldown complete. Re-read your note above — do you still want it?
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={onResist}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 active:scale-[0.98]"
              >
                <Hand size={16} /> Resisted (Pass)
              </button>
              <button
                onClick={onPurchase}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 text-sm font-semibold text-slate-100 transition hover:bg-slate-700 active:scale-[0.98]"
              >
                <ShoppingBag size={16} /> Mindful Purchase
              </button>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-800/70 px-4 py-1.5">
        {locked ? (
          <button
            onClick={onFastForward}
            className="flex min-h-9 items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-600 hover:text-slate-400"
          >
            <FastForward size={12} /> Dev / Demo: Fast-Forward +48h
          </button>
        ) : (
          <span className="text-[11px] text-slate-600">Unlocked {relativeTime(item.unlockAt, now)}</span>
        )}
        <button
          onClick={onDelete}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-800 hover:text-rose-400"
          aria-label={`Remove ${item.name} from vault`}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </Card>
  );
}
