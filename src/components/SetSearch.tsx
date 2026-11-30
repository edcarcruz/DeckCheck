import { useEffect, useState } from 'react';
import { ImageOff, Info, Loader2, Search, X } from 'lucide-react';
import { TcgdexError, type SetHit } from '../utils/tcgdex';
import { findSets, loadVocab } from '../utils/tcgdexSearch';
import { inputClass } from './ui';

export const PRODUCT_TYPES = [
  'Booster Box',
  'Booster Bundle',
  'Elite Trainer Box',
  'Booster Pack',
  'Tin',
  'Collection Box',
  'Build & Battle Box',
];


function Logo({ src }: { src?: string }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) {
    return (
      <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md bg-slate-800 text-slate-500">
        <ImageOff size={15} />
      </span>
    );
  }
  return <img src={src} alt="" loading="lazy" onError={() => setBad(true)} className="h-9 w-14 shrink-0 object-contain" />;
}

/**
 * Sealed products: TCGdex has sets but no sealed catalog or prices, so this picks the set and product
 * type to build a clean name ("Darkness Ablaze Elite Trainer Box"). The price stays manual.
 */
export function SetSearch({
  onName,
  onClear,
}: {
  /** Called with the composed product name whenever the set or type changes. */
  onName: (name: string) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SetHit[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [set, setSet] = useState<SetHit | null>(null);
  const [type, setType] = useState(PRODUCT_TYPES[0]);
  const [detected, setDetected] = useState<string | undefined>(undefined);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setState('idle');
      return;
    }
    setState('loading');
    const ctrl = new AbortController();
    const id = window.setTimeout(async () => {
      try {
        // The set list is small, so it's fetched once and searched locally — every keyword must match.
        const res = findSets(await loadVocab(ctrl.signal), q);
        setHits(res.sets);
        setDetected(res.type);
        setState('done');
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setError(err instanceof TcgdexError ? err.message : 'Search failed.');
        setState('error');
      }
    }, 150);
    return () => {
      window.clearTimeout(id);
      ctrl.abort();
    };
  }, [query]);

  const choose = (s: SetHit, t: string) => {
    setSet(s);
    setType(t);
    setQuery('');
    setHits([]);
    setState('idle');
    onName(`${s.name} ${t}`.slice(0, 80));
  };

  if (set) {
    return (
      <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-950 p-3">
        <div className="flex items-center gap-3">
          <Logo src={set.logoUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-100">{set.name}</p>
            <p className="text-xs text-slate-400">
              {set.id}
              {set.cardCount ? ` · ${set.cardCount} cards` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSet(null);
              onClear();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800"
            aria-label="Remove selected set"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Product type">
          {PRODUCT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => choose(set, t)}
              className={`min-h-9 rounded-full border px-3 text-xs font-medium transition ${
                type === t
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 text-slate-300 hover:border-slate-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-400">
          <Info size={13} className="mt-0.5 shrink-0" />
          TCGdex doesn’t list sealed-product prices, so enter what you’re paying below.
        </p>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-300">Search sealed Pokémon products</span>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            className={`${inputClass} pl-10`}
            placeholder="e.g. 151 etb, crown zenith booster bundle…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          {state === 'loading' && (
            <Loader2 size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
          )}
        </div>
      </label>
      <p className="mt-1 text-xs text-slate-400">
        Type a set plus what it is — “151 etb”, “paldea evolved tin”, “obsidian flames booster box”. Optional; you enter
        the price.
      </p>
      {state === 'error' && <p className="mt-2 rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>}
      {state === 'done' && hits.length === 0 && (
        <p className="mt-2 rounded-lg bg-slate-950 px-3 py-2 text-sm text-slate-400">
          {detected ? `Got “${detected}” — now add a set name (like “151” or “crown zenith”).` : 'No sets found. Try fewer words, or type the name yourself below.'}
        </p>
      )}
      {state === 'done' && hits.length > 0 && (
        <ul className="mt-2 max-h-64 divide-y divide-slate-800 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => choose(h, detected ?? type)}
                className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-800/60"
              >
                <Logo src={h.logoUrl} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-100">{h.name}</span>
                  <span className="block text-xs text-slate-400">
                    {h.id}
                    {h.cardCount ? ` · ${h.cardCount} cards` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
