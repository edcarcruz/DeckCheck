import { useMemo, useState } from 'react';
import { CalendarDays, Layers, Package, Plus, Receipt, SlidersHorizontal, Sparkles, Trash2, Wallet } from 'lucide-react';
import type { Category } from '../types/deckcheck';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { HEALTH_FILL, HEALTH_TEXT, cashPortion, healthTier, isThisMonth, percentsFromLimits } from '../utils/calc';
import { CATEGORIES, CATEGORY_META } from '../utils/constants';
import { money, shortDate } from '../utils/format';
import { AddExpenseSheet } from './AddExpenseSheet';
import { AddVaultSheet, type VaultPrefill } from './AddVaultSheet';
import { Dashboard } from './Dashboard';
import { LimitsSheet } from './LimitsSheet';
import { Card, EmptyState, InlineMoneyEdit, SectionTitle, TriggerChip } from './ui';

const CATEGORY_ICON: Record<Category, typeof Layers> = {
  singles: Layers,
  sealed: Package,
  events: CalendarDays,
};

export function BudgetScreen({ store }: { store: DeckCheckStore }) {
  const { state, summary, setMonthlyLimit, setCategoryLimit, setCategoryPercent, setLimitMode, deleteExpense } = store;
  const [limitsOpen, setLimitsOpen] = useState(false);
  const percentMode = state.budget.limitMode === 'percent';
  const percents = state.budget.categoryPercents ?? percentsFromLimits(state.budget.monthlyLimit, state.budget.categoryLimits);
  const pctTotal = Math.round(CATEGORIES.reduce((s, c) => s + percents[c], 0) * 10) / 10;
  const [logOpen, setLogOpen] = useState(false);
  const [logCategory, setLogCategory] = useState<Category>('singles');
  const [vaultPrefill, setVaultPrefill] = useState<VaultPrefill | null>(null);
  const [scope, setScope] = useState<'month' | 'all'>('month');

  const catTotal = CATEGORIES.reduce((s, c) => s + state.budget.categoryLimits[c], 0);
  const mismatch = Math.round(catTotal) !== Math.round(state.budget.monthlyLimit);

  const expenses = useMemo(
    () =>
      (scope === 'month' ? state.expenses.filter((e) => isThisMonth(e)) : state.expenses)
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.expenses, scope],
  );

  const openLog = (c: Category) => {
    setLogCategory(c);
    setLogOpen(true);
  };

  return (
    <div>
      <Dashboard store={store} />

      <SectionTitle>Limits</SectionTitle>
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm text-slate-300">
            <Wallet size={16} className="text-emerald-400" /> Monthly hobby limit
          </span>
          <InlineMoneyEdit
            value={state.budget.monthlyLimit}
            onSave={setMonthlyLimit}
            label="monthly limit"
            className="text-lg font-semibold"
          />
        </div>
        <div className="mt-3 flex items-center gap-2">
          <div className="flex flex-1 rounded-xl border border-slate-800 bg-slate-950 p-1 text-sm" role="radiogroup" aria-label="Bucket limit type">
            {([
              ['amount', '$ amounts'],
              ['percent', '% of monthly'],
            ] as const).map(([m, label]) => (
              <button
                key={m}
                role="radio"
                aria-checked={(state.budget.limitMode ?? 'amount') === m}
                onClick={() => setLimitMode(m)}
                className={`min-h-10 flex-1 rounded-lg font-medium transition ${
                  (state.budget.limitMode ?? 'amount') === m ? 'bg-slate-800 text-emerald-300' : 'text-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setLimitsOpen(true)}
            className="flex min-h-12 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm font-medium text-slate-100 hover:bg-slate-700"
          >
            <SlidersHorizontal size={16} /> Edit
          </button>
        </div>
        {percentMode && pctTotal !== 100 && (
          <p className={`mt-2 rounded-lg bg-slate-950 px-3 py-2 text-xs ${pctTotal > 100 ? 'text-rose-300' : 'text-amber-300'}`}>
            Buckets add up to {pctTotal}% of your monthly limit
            {pctTotal < 100 ? ` — ${Math.round((100 - pctTotal) * 10) / 10}% unassigned.` : '.'}
          </p>
        )}
        {!percentMode && mismatch && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-950 px-3 py-2 text-xs text-slate-400">
            <span>
              Category limits add up to <span className="tabular text-slate-200">{money(catTotal)}</span>.
            </span>
            <button
              onClick={() => setMonthlyLimit(catTotal)}
              className="shrink-0 rounded-md border border-slate-700 px-2 py-1 font-medium text-slate-200 hover:bg-slate-800"
            >
              Match
            </button>
          </div>
        )}
      </Card>

      <SectionTitle>Category buckets</SectionTitle>
      <div className="space-y-3">
        {CATEGORIES.map((c) => {
          const spent = summary.byCategory[c];
          const limit = state.budget.categoryLimits[c];
          const pct = limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0;
          const tier = healthTier(pct);
          const Icon = CATEGORY_ICON[c];
          const left = limit - spent;
          return (
            <Card key={c} className="p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-100">{CATEGORY_META[c].label}</p>
                  <p className="text-xs text-slate-500">{CATEGORY_META[c].hint}</p>
                </div>
                <button
                  onClick={() => openLog(c)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700"
                  aria-label={`Log ${CATEGORY_META[c].short} purchase`}
                >
                  <Plus size={18} />
                </button>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-700"
                  style={{ width: `${Math.min(100, pct)}%`, backgroundColor: HEALTH_FILL[tier] }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-sm">
                <span className={`tabular ${HEALTH_TEXT[tier]}`}>
                  {money(spent)} spent · {left >= 0 ? `${money(left)} left` : `${money(-left)} over`}
                </span>
                <span className="flex items-center text-xs text-slate-500">
                  limit
                  {percentMode ? (
                    <>
                      <InlineMoneyEdit
                        value={percents[c]}
                        onSave={(n) => setCategoryPercent(c, n)}
                        label={`${CATEGORY_META[c].short} percent of monthly`}
                        className="text-sm text-slate-300"
                        unit="%"
                      />
                      <span className="tabular">= {money(limit)}</span>
                    </>
                  ) : (
                    <InlineMoneyEdit
                      value={limit}
                      onSave={(n) => setCategoryLimit(c, n)}
                      label={`${CATEGORY_META[c].short} limit`}
                      className="text-sm text-slate-300"
                    />
                  )}
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      <SectionTitle
        action={
          <div className="flex rounded-lg border border-slate-800 p-0.5 text-xs">
            {(['month', 'all'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={`rounded-md px-2.5 py-1 ${scope === s ? 'bg-slate-800 text-slate-100' : 'text-slate-500'}`}
              >
                {s === 'month' ? 'This month' : 'All'}
              </button>
            ))}
          </div>
        }
      >
        Expense log
      </SectionTitle>

      <button
        onClick={() => openLog('events')}
        className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/15"
      >
        <Receipt size={16} /> Log planned purchase or event entry
      </button>

      {expenses.length === 0 ? (
        <EmptyState
          icon={<Receipt size={32} />}
          title="No purchases logged"
          body="Log tournament entries and planned pickups here. Tempting extras belong in the Vault."
        />
      ) : (
        <ul className="divide-y divide-slate-800 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
          {expenses.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-3 pl-4 pr-2">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-200">
                  {e.fromVault && <Sparkles size={13} className="shrink-0 text-emerald-400" aria-label="From vault" />}
                  <span className="truncate">{e.name}</span>
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{shortDate(e.date)}</span>
                  <span>· {CATEGORY_META[e.category].short}</span>
                  <TriggerChip trigger={e.trigger} />
                </p>
              </div>
              <div className="text-right">
                <p className="tabular text-sm font-semibold text-slate-100">{money(e.price, true)}</p>
                {e.creditUsed ? (
                  <p className="tabular text-[11px] text-sky-300">
                    {money(e.creditUsed, true)} credit · {money(cashPortion(e), true)} cash
                  </p>
                ) : null}
              </div>
              <button
                onClick={() => {
                  if (window.confirm(`Delete “${e.name}”?${e.creditUsed ? ' Trade-in credit will be refunded.' : ''}`)) {
                    deleteExpense(e.id);
                  }
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-800 hover:text-rose-400"
                aria-label={`Delete ${e.name}`}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <LimitsSheet open={limitsOpen} onClose={() => setLimitsOpen(false)} store={store} />
      <AddExpenseSheet
        open={logOpen}
        onClose={() => setLogOpen(false)}
        store={store}
        defaultCategory={logCategory}
        onVaultInstead={(p) => setVaultPrefill(p)}
      />
      <AddVaultSheet
        open={vaultPrefill !== null}
        prefill={vaultPrefill ?? undefined}
        onClose={() => setVaultPrefill(null)}
        onSubmit={store.addVaultItem}
      />
    </div>
  );
}
