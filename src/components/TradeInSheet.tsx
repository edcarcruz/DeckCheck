import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { money, parseMoney, relativeTime } from '../utils/format';
import { Field, MoneyInput, PrimaryButton, Sheet, inputClass } from './ui';

const QUICK = [5, 10, 25, 50];

export function TradeInSheet({
  open,
  onClose,
  store,
}: {
  open: boolean;
  onClose: () => void;
  store: DeckCheckStore;
}) {
  const { state, adjustTradeIn } = store;
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const value = parseMoney(amount);

  const submit = (sign: 1 | -1) => {
    if (value <= 0) return;
    adjustTradeIn(sign * value, note || (sign > 0 ? 'Traded in / sold cards' : 'Manual correction'));
    setAmount('');
    setNote('');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Trade-In / Sell Credit">
      <div className="mb-5 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4">
        <p className="text-xs uppercase tracking-wide text-sky-300/80">Current credit</p>
        <p className="tabular text-3xl font-bold text-sky-300">{money(state.budget.tradeInBalance)}</p>
        <p className="mt-1 text-xs text-slate-400">
          Sold a binder page or traded in bulk? Log it here. Credit adds to your net budget and can be applied first
          when you make a mindful purchase.
        </p>
      </div>

      <Field label="Amount">
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      <div className="-mt-2 mb-4 flex gap-2">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setAmount(String(parseMoney(amount) + q))}
            className="tabular min-h-10 flex-1 rounded-lg border border-slate-700 bg-slate-950 text-sm text-slate-300 hover:border-sky-500/50"
          >
            +{q}
          </button>
        ))}
      </div>
      <Field label="What did you sell or trade?">
        <input
          className={inputClass}
          placeholder="e.g. 12 bulk rares to LGS buylist"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={80}
        />
      </Field>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <PrimaryButton onClick={() => submit(1)} disabled={value <= 0}>
          <Plus size={18} /> Add credit
        </PrimaryButton>
        <button
          type="button"
          onClick={() => submit(-1)}
          disabled={value <= 0 || state.budget.tradeInBalance <= 0}
          className="flex min-h-12 items-center gap-1 rounded-xl border border-slate-700 px-4 text-sm text-slate-300 disabled:opacity-40"
          aria-label="Remove credit"
        >
          <Minus size={16} /> Remove
        </button>
      </div>

      {state.tradeIns.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent activity</p>
          <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800">
            {state.tradeIns.slice(0, 8).map((t) => (
              <li key={t.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate text-slate-300">{t.note}</span>
                  <span className="text-xs text-slate-500">{relativeTime(t.createdAt)}</span>
                </span>
                <span className={`tabular font-medium ${t.amount > 0 ? 'text-sky-300' : 'text-slate-400'}`}>
                  {t.amount > 0 ? '+' : '−'}
                  {money(Math.abs(t.amount), true)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
