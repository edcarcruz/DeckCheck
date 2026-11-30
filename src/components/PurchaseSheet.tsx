import { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import type { VaultItem } from '../types/deckcheck';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { CATEGORY_META, TRIGGER_META } from '../utils/constants';
import { money, roundMoney } from '../utils/format';
import { CounterCheck } from './CounterCheck';
import { PrimaryButton, Sheet, Toggle, TriggerChip } from './ui';

/** Confirms a mindful purchase of an unlocked vault item, with optional trade-in credit. */
export function PurchaseSheet({
  item,
  onClose,
  store,
  onResist,
}: {
  item: VaultItem | null;
  onClose: () => void;
  store: DeckCheckStore;
  onResist: (item: VaultItem) => void;
}) {
  const { state, summary, purchaseItem } = store;
  const [useCredit, setUseCredit] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (item) {
      setUseCredit(state.budget.tradeInBalance > 0);
      setChecked(!TRIGGER_META[item.trigger].emotional);
    }
    // Only reset when a different item opens.
  }, [item?.id]);

  if (!item) return null;

  const credit = useCredit ? roundMoney(Math.min(state.budget.tradeInBalance, item.price)) : 0;
  const cash = roundMoney(item.price - credit);
  const catSpent = summary.byCategory[item.category];
  const catLimit = state.budget.categoryLimits[item.category];
  const catAfter = roundMoney(catSpent + cash);
  const netAfter = roundMoney(summary.netRemaining - item.price);

  return (
    <Sheet open={!!item} onClose={onClose} title={checked ? 'Mindful Purchase' : 'LGS Counter Check'}>
      {!checked ? (
        <>
          <p className="mb-4 text-sm text-slate-400">
            This was tagged <TriggerChip trigger={item.trigger} />. Quick gut-check before it hits your log.
          </p>
          <CounterCheck
            onProceed={() => setChecked(true)}
            proceedLabel="Continue to purchase"
            onVault={() => {
              onResist(item);
              onClose();
            }}
            vaultLabel={`Pass on it — save ${money(item.price)}`}
          />
        </>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
            <p className="font-semibold text-slate-100">{item.name}</p>
            <p className="text-sm text-slate-500">
              {CATEGORY_META[item.category].label}
              {item.game ? ` · ${item.game}` : ''}
            </p>
            <p className="tabular mt-2 text-2xl font-bold">{money(item.price, true)}</p>
            {item.reason && <p className="mt-2 border-l-2 border-slate-700 pl-3 text-sm italic text-slate-400">“{item.reason}”</p>}
          </div>

          <div className="mt-4">
            <Toggle
              checked={useCredit}
              onChange={setUseCredit}
              disabled={state.budget.tradeInBalance <= 0}
              label="Use trade-in credit first"
              sub={
                state.budget.tradeInBalance > 0
                  ? `${money(state.budget.tradeInBalance, true)} available`
                  : 'No credit available — log a trade-in from the dashboard'
              }
            />
          </div>

          <dl className="mt-4 space-y-2 rounded-2xl border border-slate-800 p-4 text-sm">
            {credit > 0 && (
              <div className="flex justify-between">
                <dt className="text-slate-400">From trade-in credit</dt>
                <dd className="tabular text-sky-300">−{money(credit, true)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-slate-400">From {CATEGORY_META[item.category].short} bucket</dt>
              <dd className="tabular">{money(cash, true)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Bucket after</dt>
              <dd className={`tabular ${catAfter > catLimit ? 'text-rose-400' : 'text-slate-200'}`}>
                {money(catAfter)} / {money(catLimit)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-2">
              <dt className="text-slate-400">Net budget after</dt>
              <dd className={`tabular font-semibold ${netAfter < 0 ? 'text-rose-400' : 'text-emerald-300'}`}>
                {netAfter < 0 ? '−' : ''}
                {money(Math.abs(netAfter))}
              </dd>
            </div>
          </dl>

          <div className="mt-5 space-y-2">
            <PrimaryButton
              onClick={() => {
                purchaseItem(item.id, useCredit);
                onClose();
              }}
            >
              <ShoppingBag size={16} /> Buy & Log {money(item.price, true)}
            </PrimaryButton>
            <PrimaryButton
              tone="slate"
              onClick={() => {
                onResist(item);
                onClose();
              }}
            >
              Actually, I’ll pass
            </PrimaryButton>
          </div>
        </>
      )}
    </Sheet>
  );
}
