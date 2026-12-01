import { useState, type FormEvent } from 'react';
import { Receipt } from 'lucide-react';
import type { Category, TriggerTag } from '../types/deckcheck';
import type { DeckCheckStore } from '../hooks/useDeckCheckStore';
import { TRIGGER_META } from '../utils/constants';
import { money, parseMoney, todayISO } from '../utils/format';
import type { VaultPrefill } from './AddVaultSheet';
import { CardSearch, type PickedCard } from './CardSearch';
import { SetSearch } from './SetSearch';
import type { CardDetail } from '../utils/tcgdex';
import { pickVariant } from '../utils/tcgdex';
import { CounterCheck } from './CounterCheck';
import { CategoryPicker, Field, MoneyInput, PrimaryButton, Sheet, Toggle, TriggerPicker, inputClass } from './ui';

/** Direct logging for planned purchases & tournament entries. Emotional tags route through the Counter Check. */
export function AddExpenseSheet({
  open,
  onClose,
  store,
  onVaultInstead,
  skipCheck = false,
  defaultCategory = 'singles',
}: {
  open: boolean;
  onClose: () => void;
  store: DeckCheckStore;
  onVaultInstead: (prefill: VaultPrefill) => void;
  skipCheck?: boolean;
  defaultCategory?: Category;
}) {
  const { state, addExpense } = store;
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<Category>(defaultCategory);
  const [trigger, setTrigger] = useState<TriggerTag | null>('planned');
  const [date, setDate] = useState(todayISO());
  const [useCredit, setUseCredit] = useState(false);
  const [step, setStep] = useState<'form' | 'check'>('form');
  const [picked, setPicked] = useState<PickedCard | null>(null);

  // Reset the form whenever the sheet opens (or opens for a different bucket). This is done while rendering rather
  // than in an effect, so the sheet never paints a frame of the previous use's category or search results.
  const openKey = open ? `open:${defaultCategory}` : 'closed';
  const [lastOpenKey, setLastOpenKey] = useState('closed');
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (open) {
      setName('');
      setPrice('');
      setCategory(defaultCategory);
      setTrigger('planned');
      setDate(todayISO());
      setUseCredit(false);
      setStep('form');
      setPicked(null);
    }
  }

  const changeCategory = (c: Category) => {
    if (c !== category) {
      // The name/price belong to the previous category's search result — start fresh.
      setPicked(null);
      if (picked || category === 'sealed') {
        setName('');
        setPrice('');
      }
    }
    setCategory(c);
  };

  const pickCard = (card: CardDetail) => {
    const variant = pickVariant(card.variants) ?? null;
    setPicked({ card, variant });
    setName((card.setName ? `${card.name} (${card.setName})` : card.name).slice(0, 80));
    if (variant) setPrice(String(variant.price));
  };

  const priceNum = parseMoney(price);
  const valid = name.trim().length > 0 && priceNum > 0 && trigger !== null && !!date;
  const emotional = trigger ? TRIGGER_META[trigger].emotional : false;

  const commit = () => {
    if (!valid || !trigger) return;
    addExpense({ name, price: priceNum, category, trigger, date }, useCredit);
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (emotional && !skipCheck) setStep('check');
    else commit();
  };

  if (step === 'check' && trigger) {
    return (
      <Sheet open={open} onClose={onClose} title="LGS Counter Check">
        <p className="mb-4 text-sm text-slate-400">
          You tagged <span className="font-semibold text-slate-200">{name}</span> ({money(priceNum)}) as{' '}
          {TRIGGER_META[trigger].label}. Three quick questions before it’s logged.
        </p>
        <CounterCheck
          onProceed={commit}
          onVault={() => {
            onClose();
            onVaultInstead({ name, price: priceNum, category, trigger });
          }}
        />
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="Log a Purchase">
      <form onSubmit={submit}>
        <Field label="Category" group>
          <CategoryPicker value={category} onChange={changeCategory} />
        </Field>
        {category === 'singles' && (
          <CardSearch
            picked={picked}
            onPick={pickCard}
            onVariant={(v) => {
              setPicked((p) => (p ? { ...p, variant: v } : p));
              setPrice(String(v.price));
            }}
            onClear={() => setPicked(null)}
          />
        )}
        {category === 'sealed' && <SetSearch onName={setName} onClear={() => setName('')} />}
        <Field label="Item or event">
          <input
            className={inputClass}
            placeholder="e.g. Friday Night entry, sleeves, playset…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price">
            <MoneyInput value={price} onChange={setPrice} />
          </Field>
          <Field label="Date">
            <input
              type="date"
              className={inputClass}
              value={date}
              max={todayISO()}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Trigger" group>
          <TriggerPicker value={trigger} onChange={setTrigger} />
        </Field>
        <div className="mb-5">
          <Toggle
            checked={useCredit}
            onChange={setUseCredit}
            disabled={state.budget.tradeInBalance <= 0}
            label="Use trade-in credit first"
            sub={
              state.budget.tradeInBalance > 0
                ? `${money(state.budget.tradeInBalance, true)} available`
                : 'No trade-in credit right now'
            }
          />
        </div>
        <PrimaryButton type="submit" disabled={!valid} tone={emotional && !skipCheck ? 'amber' : 'emerald'}>
          <Receipt size={16} />
          {emotional && !skipCheck ? 'Run Counter Check' : 'Log purchase'}
        </PrimaryButton>
        {emotional && !skipCheck && (
          <p className="mt-2 text-center text-xs text-slate-400">Impulse-tagged buys get a 3-question pause first.</p>
        )}
      </form>
    </Sheet>
  );
}
