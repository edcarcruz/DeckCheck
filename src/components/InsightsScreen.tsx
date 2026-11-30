import { useMemo, useState } from 'react';
import { Brain, ClipboardCheck, Hand, ShieldCheck, ShoppingBag, TrendingDown } from 'lucide-react';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { byTrigger, isThisMonth } from '../utils/calc';
import { TRIGGERS, TRIGGER_META } from '../utils/constants';
import { money, monthLabel } from '../utils/format';
import { CounterCheckSheet } from './CounterCheckSheet';
import { MonthlyReport } from './MonthlyReport';
import { Card, EmptyState, SectionTitle } from './ui';

function Donut({ planned, impulse }: { planned: number; impulse: number }) {
  const total = planned + impulse;
  const r = 42;
  const c = 2 * Math.PI * r;
  const impulseFrac = total > 0 ? impulse / total : 0;
  return (
    <svg viewBox="0 0 100 100" className="h-32 w-32 -rotate-90" role="img" aria-label="Planned versus impulse split">
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="12" className="stroke-slate-800" />
      {total > 0 && (
        <>
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="#10b981"
            strokeWidth="12"
            strokeDasharray={`${(1 - impulseFrac) * c} ${c}`}
            className="transition-all duration-700"
          />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="#f43f5e"
            strokeWidth="12"
            strokeDasharray={`${impulseFrac * c} ${c}`}
            strokeDashoffset={-(1 - impulseFrac) * c}
            className="transition-all duration-700"
          />
        </>
      )}
    </svg>
  );
}

export function InsightsScreen({ store }: { store: DeckCheckStore }) {
  const { state, summary } = store;
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [checkOpen, setCheckOpen] = useState(false);
  const [view, setView] = useState<'overview' | 'report'>('overview');

  const expenses = useMemo(
    () => (scope === 'month' ? state.expenses.filter((e) => isThisMonth(e)) : state.expenses),
    [state.expenses, scope],
  );
  const trig = useMemo(() => byTrigger(expenses), [expenses]);
  const planned = trig.planned.amount + trig.deal.amount;
  const impulse = trig.fomo.amount + trig.tilt.amount;
  const total = planned + impulse;
  const impulsePct = total > 0 ? Math.round((impulse / total) * 100) : 0;
  const maxTrig = Math.max(1, ...TRIGGERS.map((t) => trig[t].amount));

  const resolved = state.vault.filter((v) => v.status === 'resisted' || v.status === 'purchased');
  const resisted = resolved.filter((v) => v.status === 'resisted');
  const resistRate = resolved.length ? Math.round((resisted.length / resolved.length) * 100) : 0;
  const vaultByTrigger = TRIGGERS.map((t) => {
    const items = resolved.filter((v) => v.trigger === t);
    const r = items.filter((v) => v.status === 'resisted').length;
    return { t, total: items.length, resisted: r };
  });

  const coaching =
    total === 0
      ? 'Log a few purchases to see what’s really driving your spending.'
      : impulsePct >= 50
        ? `${impulsePct}% of spending was emotional. Try vaulting every Hype or Tilt buy this week.`
        : impulsePct >= 25
          ? `${impulsePct}% impulse spend. Solid — the Counter Check can push that lower.`
          : `Only ${impulsePct}% impulse spend. Your buys are deliberate. Keep it up.`;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{view === 'report' ? 'Wrapped' : 'Mindset'}</h1>
        {view === 'overview' && (
        <div className="flex rounded-lg border border-slate-800 p-0.5 text-xs">
          {(['month', 'all'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              className={`min-h-8 rounded-md px-3 ${scope === s ? 'bg-slate-800 text-slate-100' : 'text-slate-400'}`}
            >
              {s === 'month' ? monthLabel().split(' ')[0] : 'All time'}
            </button>
          ))}
        </div>
        )}
      </div>

      <div className="mt-3 flex rounded-xl border border-slate-800 bg-slate-900 p-1 text-sm" role="tablist" aria-label="Insights view">
        {([
          ['overview', 'Overview'],
          ['report', 'Monthly report'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`min-h-10 flex-1 rounded-lg font-medium transition ${
              view === id ? 'bg-slate-800 text-emerald-300' : 'text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'report' ? (
        <MonthlyReport state={state} />
      ) : (
      <>
      <Card className="mt-4 p-5">
        <div className="flex items-center gap-5">
          <div className="relative">
            <Donut planned={planned} impulse={impulse} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="tabular text-2xl font-bold">{impulsePct}%</span>
              <span className="text-[11px] uppercase tracking-wide text-slate-400">impulse</span>
            </div>
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Planned + Deals
              </p>
              <p className="tabular text-xl font-semibold">{money(planned)}</p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="h-2 w-2 rounded-full bg-rose-500" /> FOMO + Tilt
              </p>
              <p className="tabular text-xl font-semibold">{money(impulse)}</p>
            </div>
          </div>
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-950 p-3 text-sm text-slate-300">
          <Brain size={16} className="mt-0.5 shrink-0 text-emerald-400" />
          {coaching}
        </p>
      </Card>

      <SectionTitle>Spending by trigger</SectionTitle>
      <Card className="p-4">
        {total === 0 ? (
          <p className="py-4 text-center text-sm text-slate-400">No purchases in this period yet.</p>
        ) : (
          <ul className="space-y-4">
            {TRIGGERS.map((t) => {
              const m = TRIGGER_META[t];
              const d = trig[t];
              return (
                <li key={t}>
                  <div className="mb-1 flex items-baseline justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-slate-300">
                      <span className={`h-2 w-2 rounded-full ${m.dot}`} />
                      {m.label}
                      {m.emotional && <span className="text-[11px] uppercase tracking-wide text-slate-500">impulse</span>}
                    </span>
                    <span className="tabular text-slate-400">
                      <span className="font-semibold text-slate-100">{money(d.amount)}</span> · {d.count}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full ${m.bar} transition-[width] duration-700`}
                      style={{ width: `${(d.amount / maxTrig) * 100}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <SectionTitle>Vault performance</SectionTitle>
      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3 text-center">
          <ShieldCheck size={18} className="mx-auto text-emerald-400" />
          <p className="tabular mt-1 text-lg font-bold text-emerald-300">{money(summary.fomoResisted)}</p>
          <p className="text-xs text-slate-400">saved</p>
        </Card>
        <Card className="p-3 text-center">
          <Hand size={18} className="mx-auto text-sky-400" />
          <p className="tabular mt-1 text-lg font-bold">{resistRate}%</p>
          <p className="text-xs text-slate-400">pass rate</p>
        </Card>
        <Card className="p-3 text-center">
          <ShoppingBag size={18} className="mx-auto text-slate-400" />
          <p className="tabular mt-1 text-lg font-bold">{resolved.length - resisted.length}</p>
          <p className="text-xs text-slate-400">mindful buys</p>
        </Card>
      </div>

      {resolved.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            icon={<TrendingDown size={32} />}
            title="No vault decisions yet"
            body="Once cooldowns end and you decide, you’ll see which triggers you beat most often."
          />
        </div>
      ) : (
        <Card className="mt-3 p-4">
          <p className="mb-3 text-xs text-slate-400">Passed vs. bought after cooldown, per trigger</p>
          <ul className="space-y-3">
            {vaultByTrigger
              .filter((v) => v.total > 0)
              .map(({ t, total: n, resisted: r }) => (
                <li key={t}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-slate-300">{TRIGGER_META[t].label}</span>
                    <span className="tabular text-slate-400">
                      {r}/{n} passed
                    </span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full bg-emerald-500" style={{ width: `${(r / n) * 100}%` }} />
                    <div className="h-full bg-slate-600" style={{ width: `${((n - r) / n) * 100}%` }} />
                  </div>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <button
        onClick={() => setCheckOpen(true)}
        className="mt-6 flex w-full items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-left hover:bg-emerald-500/15"
      >
        <ClipboardCheck size={24} className="text-emerald-400" />
        <span>
          <span className="block font-semibold text-emerald-200">LGS Counter Check</span>
          <span className="text-sm text-emerald-300/70">3 questions before you hand over your card.</span>
        </span>
      </button>

      </>
      )}

      <CounterCheckSheet open={checkOpen} onClose={() => setCheckOpen(false)} store={store} />
    </div>
  );
}
