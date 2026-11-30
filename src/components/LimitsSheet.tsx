import { useEffect, useState } from 'react';
import { DollarSign, Percent, Save } from 'lucide-react';
import type { Category, LimitMode } from '../types/deckcheck';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { limitsFromPercents, percentsFromLimits } from '../utils/calc';
import { CATEGORIES, CATEGORY_META } from '../utils/constants';
import { money, parseMoney, roundMoney } from '../utils/format';
import { Field, MoneyInput, PrimaryButton, Sheet, inputClass } from './ui';

type Draft = Record<Category, string>;

const PRESETS: { label: string; split: Record<Category, number> }[] = [
  { label: 'Even', split: { singles: 34, sealed: 33, events: 33 } },
  { label: 'Deck builder', split: { singles: 60, sealed: 15, events: 25 } },
  { label: 'Collector', split: { singles: 30, sealed: 55, events: 15 } },
  { label: 'Grinder', split: { singles: 40, sealed: 10, events: 50 } },
];

const toDraft = (r: Record<Category, number>): Draft =>
  Object.fromEntries(CATEGORIES.map((c) => [c, String(r[c])])) as Draft;
const fromDraft = (d: Draft): Record<Category, number> =>
  Object.fromEntries(CATEGORIES.map((c) => [c, parseMoney(d[c])])) as Record<Category, number>;

/** Edit the monthly limit and all three bucket limits at once, as dollars or percentages. */
export function LimitsSheet({ open, onClose, store }: { open: boolean; onClose: () => void; store: DeckCheckStore }) {
  const { budget } = store.state;
  const [monthly, setMonthly] = useState('');
  const [mode, setMode] = useState<LimitMode>('amount');
  const [amounts, setAmounts] = useState<Draft>(toDraft(budget.categoryLimits));
  const [percents, setPercents] = useState<Draft>(toDraft(budget.categoryLimits));

  useEffect(() => {
    if (!open) return;
    setMonthly(String(budget.monthlyLimit));
    setMode(budget.limitMode ?? 'amount');
    setAmounts(toDraft(budget.categoryLimits));
    setPercents(toDraft(budget.categoryPercents ?? percentsFromLimits(budget.monthlyLimit, budget.categoryLimits)));
    // Re-seed only when the sheet opens.
  }, [open]);

  const monthlyNum = parseMoney(monthly);
  const amountNums = fromDraft(amounts);
  const pctNums = fromDraft(percents);
  const effective = mode === 'percent' ? limitsFromPercents(monthlyNum, pctNums) : amountNums;
  const totalAmount = roundMoney(CATEGORIES.reduce((s, c) => s + effective[c], 0));
  const totalPct = Math.round(CATEGORIES.reduce((s, c) => s + pctNums[c], 0) * 10) / 10;

  const switchMode = (next: LimitMode) => {
    if (next === mode) return;
    // Convert so the buckets keep the same dollar value when you flip modes.
    if (next === 'percent') setPercents(toDraft(percentsFromLimits(monthlyNum, amountNums)));
    else setAmounts(toDraft(limitsFromPercents(monthlyNum, pctNums)));
    setMode(next);
  };

  const save = () => {
    store.saveLimits({
      monthlyLimit: monthlyNum,
      limitMode: mode,
      categoryLimits: effective,
      categoryPercents: pctNums,
    });
    onClose();
  };

  const remainder = mode === 'percent' ? roundMoney(100 - totalPct) : roundMoney(monthlyNum - totalAmount);
  const statusTone = remainder === 0 ? 'text-emerald-300' : remainder > 0 ? 'text-amber-300' : 'text-rose-300';
  const statusText =
    mode === 'percent'
      ? remainder === 0
        ? '100% allocated'
        : remainder > 0
          ? `${remainder}% unallocated`
          : `${-remainder}% over — buckets add up to more than your monthly limit`
      : remainder === 0
        ? 'Buckets match your monthly limit'
        : remainder > 0
          ? `${money(remainder)} not assigned to a bucket`
          : `${money(-remainder)} more than your monthly limit`;

  return (
    <Sheet open={open} onClose={onClose} title="Edit limits">
      <Field label="Monthly hobby limit">
        <MoneyInput value={monthly} onChange={setMonthly} />
      </Field>

      <div className="mb-4">
        <span className="mb-1.5 block text-sm font-medium text-slate-300">Set bucket limits as</span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {(
            [
              ['amount', 'Dollar amounts', DollarSign],
              ['percent', 'Percentages', Percent],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => switchMode(m)}
              className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-medium transition ${
                mode === m
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'percent' && (
        <div className="mb-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setPercents(toDraft(p.split))}
              className="min-h-9 rounded-full border border-slate-700 bg-slate-950 px-3 text-xs text-slate-300 hover:border-emerald-500/50"
            >
              {p.label} {p.split.singles}/{p.split.sealed}/{p.split.events}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {CATEGORIES.map((c) => (
          <div key={c} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-200">{CATEGORY_META[c].label}</span>
              <span className="tabular text-xs text-slate-500">
                {mode === 'percent'
                  ? `= ${money(effective[c])}`
                  : monthlyNum > 0
                    ? `${Math.round((effective[c] / monthlyNum) * 100)}% of monthly`
                    : ''}
              </span>
            </div>
            {mode === 'percent' ? (
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={pctNums[c]}
                  onChange={(e) => setPercents({ ...percents, [c]: e.target.value })}
                  className="h-2 flex-1 cursor-pointer accent-emerald-500"
                  aria-label={`${CATEGORY_META[c].short} percent`}
                />
                <div className="relative w-20">
                  <input
                    inputMode="decimal"
                    value={percents[c]}
                    onChange={(e) => setPercents({ ...percents, [c]: e.target.value.replace(/[^0-9.]/g, '') })}
                    className={`${inputClass} tabular py-2 pr-7 text-right`}
                    aria-label={`${CATEGORY_META[c].short} percent value`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">%</span>
                </div>
              </div>
            ) : (
              <MoneyInput value={amounts[c]} onChange={(v) => setAmounts({ ...amounts, [c]: v })} />
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-slate-950 px-3.5 py-3 text-sm">
        <span className={statusTone}>{statusText}</span>
        {remainder !== 0 && mode === 'amount' && (
          <button
            type="button"
            onClick={() => setMonthly(String(totalAmount))}
            className="shrink-0 rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-200"
          >
            Set monthly to {money(totalAmount)}
          </button>
        )}
      </div>

      <PrimaryButton onClick={save} className="mt-5">
        <Save size={16} /> Save limits
      </PrimaryButton>
    </Sheet>
  );
}
