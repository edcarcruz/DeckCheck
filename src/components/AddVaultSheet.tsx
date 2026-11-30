import { useEffect, useState, type FormEvent } from 'react';
import { Lock, Timer } from 'lucide-react';
import type { Category, TriggerTag } from '../types/deckcheck';
import type { NewVaultInput } from '../hooks/useDeckCheckStore';
import {
  COOLDOWN_DEFAULT_HOURS,
  COOLDOWN_EXTENDED_HOURS,
  HIGH_COST_THRESHOLD,
} from '../utils/constants';
import { money, parseMoney } from '../utils/format';
import { CategoryPicker, Field, MoneyInput, PrimaryButton, Sheet, TriggerPicker, inputClass } from './ui';

export interface VaultPrefill {
  name?: string;
  price?: number;
  category?: Category;
  trigger?: TriggerTag;
}

export function AddVaultSheet({
  open,
  onClose,
  onSubmit,
  prefill,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: NewVaultInput) => void;
  prefill?: VaultPrefill;
}) {
  const [name, setName] = useState('');
  const [game, setGame] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<Category>('singles');
  const [trigger, setTrigger] = useState<TriggerTag | null>(null);
  const [reason, setReason] = useState('');
  const [extended, setExtended] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(prefill?.name ?? '');
    setGame('');
    setPrice(prefill?.price ? String(prefill.price) : '');
    setCategory(prefill?.category ?? 'singles');
    setTrigger(prefill?.trigger ?? null);
    setReason('');
    setExtended(false);
  }, [open, prefill]);

  const priceNum = parseMoney(price);
  const highCost = priceNum > HIGH_COST_THRESHOLD;
  const hours = highCost && extended ? COOLDOWN_EXTENDED_HOURS : COOLDOWN_DEFAULT_HOURS;
  const valid = name.trim().length > 0 && priceNum > 0 && trigger !== null && reason.trim().length >= 3;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid || !trigger) return;
    onSubmit({ name, game, price: priceNum, category, trigger, reason, cooldownHours: hours });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add to Cooldown Vault">
      <form onSubmit={submit}>
        <p className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-3 text-sm text-amber-200/90">
          Don’t buy it yet. Lock it in the vault, walk away, and decide with a cooler head.
        </p>
        <Field label="What is it?">
          <input
            className={inputClass}
            placeholder="e.g. Borderless mythic, collector box…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoFocus
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price">
            <MoneyInput value={price} onChange={setPrice} />
          </Field>
          <Field label="Game (optional)">
            <input
              className={inputClass}
              placeholder="MTG, Lorcana…"
              value={game}
              onChange={(e) => setGame(e.target.value)}
              maxLength={40}
            />
          </Field>
        </div>
        <Field label="Category" group>
          <CategoryPicker value={category} onChange={setCategory} />
        </Field>
        <Field label="What’s driving this? (required)" group>
          <TriggerPicker value={trigger} onChange={setTrigger} />
        </Field>
        <Field label="Why do I want this right now?" hint="Be honest. Future-you will read this when the timer ends.">
          <textarea
            className={`${inputClass} min-h-24 resize-none`}
            placeholder="I just saw it… / It completes my playset… / I lost three rounds and…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={280}
          />
        </Field>

        <div className="mb-5">
          <span className="mb-1.5 block text-sm font-medium text-slate-300">Cooldown</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setExtended(false)}
              className={`min-h-12 rounded-xl border text-sm font-medium transition ${
                hours === COOLDOWN_DEFAULT_HOURS
                  ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              48 hours
            </button>
            <button
              type="button"
              disabled={!highCost}
              onClick={() => setExtended(true)}
              className={`min-h-12 rounded-xl border text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                hours === COOLDOWN_EXTENDED_HOURS
                  ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                  : 'border-slate-700 bg-slate-950 text-slate-400'
              }`}
            >
              72 hours
            </button>
          </div>
          <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-400">
            <Timer size={12} />
            {highCost
              ? `High-cost item (over ${money(HIGH_COST_THRESHOLD)}) — a longer cooldown is recommended.`
              : `72-hour cooldown unlocks for items over ${money(HIGH_COST_THRESHOLD)}.`}
          </p>
        </div>

        <PrimaryButton type="submit" tone="amber" disabled={!valid}>
          <Lock size={16} /> Lock for {hours}h
        </PrimaryButton>
      </form>
    </Sheet>
  );
}
