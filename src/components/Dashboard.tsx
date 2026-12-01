import { useState } from 'react';
import { ArrowRightLeft, Plus, ShieldCheck, Wallet } from 'lucide-react';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { HEALTH_FILL, HEALTH_TEXT, healthTier } from '../utils/calc';
import { money, monthLabel } from '../utils/format';
import { Card } from './ui';
import { TradeInSheet } from './TradeInSheet';

export function Dashboard({ store }: { store: DeckCheckStore }) {
  const { summary, state } = store;
  const [tradeOpen, setTradeOpen] = useState(false);
  const tier = healthTier(summary.pctUsed);
  const pct = Math.min(100, Math.max(0, summary.pctUsed));
  const over = summary.netRemaining < 0;

  return (
    <>
      <div className="foil-frame rounded-[18px] p-[1.5px] shadow-lg shadow-black/40">
      <Card className="overflow-hidden !rounded-[16.5px] !border-0">
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
                Net hobby budget · {monthLabel()}
              </p>
              <p
                className={`tabular mt-1 text-4xl font-bold tracking-tight ${over ? 'text-rose-400' : 'text-slate-50'}`}
              >
                {over && '−'}
                {money(Math.abs(summary.netRemaining))}
              </p>
              <p className="mt-0.5 text-sm text-slate-400">
                {over ? 'over budget' : 'remaining'} · {money(summary.totalSpent)} of {money(summary.available)}
              </p>
            </div>
            <div
              className="foil-sheen flex shrink-0 flex-col items-center rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-center"
              title="Total value of vault items you chose to pass on"
            >
              <ShieldCheck size={18} className="text-emerald-400" />
              <span className="tabular mt-0.5 text-lg font-bold leading-tight text-emerald-300">
                {money(summary.fomoResisted)}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-400/80">
                FOMO Resisted
              </span>
            </div>
          </div>

          <div className="mt-4">
            <div
              className="h-3 w-full overflow-hidden rounded-full bg-slate-800"
              role="progressbar"
              aria-valuenow={Math.round(summary.pctUsed)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Budget used"
            >
              <div
                className="h-full rounded-full transition-[width,background-color] duration-700 ease-out"
                style={{ width: `${pct}%`, backgroundColor: HEALTH_FILL[tier] }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className={`font-semibold ${HEALTH_TEXT[tier]}`}>
                {Math.round(summary.pctUsed)}% used
                {tier === 'warn' && ' · slow down'}
                {tier === 'danger' && ' · vault everything'}
              </span>
              <span className="text-slate-400">
                {summary.resistedCount} pass{summary.resistedCount === 1 ? '' : 'es'} logged
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={() => setTradeOpen(true)}
          className="block w-full border-t border-slate-800 bg-slate-950/40 px-5 py-3.5 text-left transition hover:bg-slate-800/40"
        >
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-300 max-[340px]:hidden">
              <Wallet size={20} />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-200">Trade-In / Sell Credit</span>
            <span className="tabular text-lg font-semibold text-sky-300">{money(state.budget.tradeInBalance)}</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-200">
              <Plus size={18} />
            </span>
          </span>
          {/* Own full-width line so the helper text never wraps; icon and size give way on very narrow phones. */}
          <span className="mt-2 flex items-center gap-1 whitespace-nowrap text-xs text-slate-400 max-[340px]:text-[11px]">
            <ArrowRightLeft size={12} className="shrink-0 max-[340px]:hidden" /> Offset spending with cards you sell or trade
          </span>
        </button>
      </Card>
      </div>
      <TradeInSheet open={tradeOpen} onClose={() => setTradeOpen(false)} store={store} />
    </>
  );
}
