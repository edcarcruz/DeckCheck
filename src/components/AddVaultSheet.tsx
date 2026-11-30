import { useEffect, useState, type FormEvent } from 'react';
import { Lock, Timer } from 'lucide-react';
import type { CardDetail, VariantPrice } from '../utils/tcgdex';
import { pickVariant } from '../utils/tcgdex';
import { CardSearch, type PickedCard } from './CardSearch';
import { SetSearch } from './SetSearch';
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

const GAME_CHIPS = ['Pokémon TCG', 'Magic: The Gathering', 'Yu-Gi-Oh!', 'Lorcana'];
const isPokemon = (g: string) => /pok[eé]mon/i.test(g);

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
  const [picked, setPicked] = useState<PickedCard | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(prefill?.name ?? '');
    setGame('');
    setPrice(prefill?.price ? String(prefill.price) : '');
    setCategory(prefill?.category ?? 'singles');
    setTrigger(prefill?.trigger ?? null);
    setReason('');
    setExtended(false);
    setPicked(null);
  }, [open, prefill]);

  const priceNum = parseMoney(price);
  const highCost = priceNum > HIGH_COST_THRESHOLD;
  const hours = highCost && extended ? COOLDOWN_EXTENDED_HOURS : COOLDOWN_DEFAULT_HOURS;
  const valid = name.trim().length > 0 && priceNum > 0 && trigger !== null && reason.trim().length >= 3;

  const pokemon = isPokemon(game);

  const pickCard = (card: CardDetail) => {
    const variant = pickVariant(card.variants) ?? null;
    setPicked({ card, variant });
    setName(card.name);
    setCategory('singles');
    if (variant) setPrice(String(variant.price));
  };

  const pickVariantPrice = (variant: VariantPrice) => {
    setPicked((p) => (p ? { ...p, variant } : p));
    setPrice(String(variant.price));
  };

  const changeCategory = (c: Category) => {
    if (c !== category && (picked || category === 'sealed')) {
      setPicked(null);
      setName('');
      setPrice('');
    }
    setCategory(c);
  };

  const changeGame = (g: string) => {
    setGame(g);
    if (!isPokemon(g)) setPicked(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid || !trigger) return;
    const market =
      pokemon && picked?.variant
        ? {
            tcgdexId: picked.card.id,
            variant: picked.variant.key,
            setName: picked.card.setName,
            imageUrl: picked.card.imageUrl,
            price: picked.variant.price,
          }
        : undefined;
    onSubmit({ name, game, price: priceNum, category, trigger, reason, cooldownHours: hours, market });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add to Cooldown Vault">
      <form onSubmit={submit}>
        <p className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-3 text-sm text-amber-200/90">
          Don’t buy it yet. Lock it in the vault, walk away, and decide with a cooler head.
        </p>
        <Field label="Game">
          <input
            className={inputClass}
            placeholder="Pokémon TCG, MTG, Lorcana…"
            value={game}
            onChange={(e) => changeGame(e.target.value)}
            maxLength={40}
            autoComplete="off"
          />
        </Field>
        <div className="-mt-2 mb-4 flex flex-wrap gap-2" role="group" aria-label="Popular games">
          {GAME_CHIPS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => changeGame(g)}
              className={`min-h-9 rounded-full border px-3 text-xs font-medium transition ${
                game === g
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 text-slate-300 hover:border-slate-600'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
        <Field label="Category" group>
          <CategoryPicker value={category} onChange={changeCategory} />
        </Field>
        {pokemon && category === 'sealed' && <SetSearch onName={setName} onClear={() => setName('')} />}
        {pokemon && category !== 'sealed' && (
          <CardSearch
            picked={picked}
            onPick={pickCard}
            onVariant={pickVariantPrice}
            onClear={() => setPicked(null)}
          />
        )}
        <Field label="What is it?">
          <input
            className={inputClass}
            placeholder="e.g. Borderless mythic, collector box…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </Field>
        <Field label="Your price" hint={picked?.variant ? 'Filled from the market price — change it if your deal differs.' : undefined}>
          <MoneyInput value={price} onChange={setPrice} />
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
