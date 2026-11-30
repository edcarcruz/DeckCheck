import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ImageOff, Info, Loader2, Search, TrendingUp, X } from 'lucide-react';
import { SPIKE_THRESHOLD, TcgdexError, getCard, type CardDetail, type CardHit, type VariantPrice } from '../utils/tcgdex';
import { fetchPlanPage, keywordSearch, type SearchPage } from '../utils/tcgdexSearch';
import { money } from '../utils/format';
import { inputClass } from './ui';

export interface PickedCard {
  card: CardDetail;
  variant: VariantPrice | null;
}

const DEBOUNCE_MS = 350;

function Thumb({ src, className }: { src?: string; className: string }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) {
    return (
      <span className={`flex shrink-0 items-center justify-center rounded-md bg-slate-800 text-slate-500 ${className}`}>
        <ImageOff size={16} />
      </span>
    );
  }
  return <img src={src} alt="" loading="lazy" onError={() => setBad(true)} className={`shrink-0 rounded-md object-cover ${className}`} />;
}

/** Debounced TCGdex card search with variant picker and hype-spike warning. */
export function CardSearch({
  picked,
  onPick,
  onVariant,
  onClear,
}: {
  picked: PickedCard | null;
  onPick: (card: CardDetail) => void;
  onVariant: (variant: VariantPrice) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<CardHit[]>([]);
  const [found, setFound] = useState<SearchPage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [loadingCard, setLoadingCard] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // Debounced search; each keystroke cancels the previous request.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setFound(null);
      setState('idle');
      return;
    }
    setState('loading');
    const ctrl = new AbortController();
    const id = window.setTimeout(async () => {
      try {
        const res = await keywordSearch(q, ctrl.signal);
        setFound(res);
        setHits(res?.hits ?? []);
        setState('done');
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setError(err instanceof TcgdexError ? err.message : 'Search failed.');
        setState('error');
      }
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(id);
      ctrl.abort();
    };
  }, [query]);

  const showMore = async () => {
    if (!found) return;
    setLoadingMore(true);
    try {
      const next = await fetchPlanPage(found.plan, found.page + 1);
      const seen = new Set(hits.map((h) => h.id));
      setHits([...hits, ...next.hits.filter((h) => !seen.has(h.id))]);
      setFound({ ...found, page: found.page + 1, hasMore: next.hasMore });
    } catch (err) {
      setError(err instanceof TcgdexError ? err.message : 'Couldn’t load more.');
      setState('error');
    } finally {
      setLoadingMore(false);
    }
  };

  const choose = async (hit: CardHit) => {
    setLoadingCard(hit.id);
    try {
      const card = await getCard(hit.id);
      onPick(card);
      setQuery('');
      setHits([]);
      setState('idle');
    } catch (err) {
      setError(err instanceof TcgdexError ? err.message : 'Couldn’t load that card.');
      setState('error');
    } finally {
      setLoadingCard(null);
    }
  };

  if (picked) {
    const { card, variant } = picked;
    const spike = variant?.spikePct ?? null;
    return (
      <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-950 p-3">
        <div className="flex gap-3">
          <Thumb src={card.imageUrl} className="h-[84px] w-[60px]" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-100">{card.name}</p>
            <p className="truncate text-xs text-slate-400">
              {card.setName || 'Unknown set'} · #{card.localId}
              {card.rarity ? ` · ${card.rarity}` : ''}
            </p>
            {variant ? (
              <p className="tabular mt-1.5 text-sm text-slate-200">
                Market <span className="font-semibold text-emerald-300">{money(variant.price, true)}</span>
                <span className="text-xs text-slate-400"> · TCGplayer USD</span>
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-amber-300">No market price listed — enter your own below.</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClear}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800"
            aria-label="Remove selected card"
          >
            <X size={16} />
          </button>
        </div>

        {card.variants.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Card finish">
            {card.variants.map((v) => (
              <button
                key={v.key}
                type="button"
                role="radio"
                aria-checked={variant?.key === v.key}
                onClick={() => onVariant(v)}
                className={`min-h-9 rounded-full border px-3 text-xs font-medium transition ${
                  variant?.key === v.key
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                {v.label} · {money(v.price)}
              </button>
            ))}
          </div>
        )}

        {spike !== null ? (
          <div role="alert" className="mt-3 flex gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-amber-300">Hype Spike Alert (+{spike}% vs 30d avg)</p>
              <p className="mt-0.5 text-xs text-amber-200/80">
                This card’s price is well above its 30-day average. Spikes like this often settle — a good reason to let
                the cooldown run.
              </p>
            </div>
          </div>
        ) : variant?.trendPct != null ? (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
            <TrendingUp size={13} className="shrink-0" />
            {variant.trendPct > 0 ? '+' : ''}
            {variant.trendPct}% vs 30-day average — no unusual spike (alert at +{Math.round((SPIKE_THRESHOLD - 1) * 100)}%).
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mb-4" ref={boxRef}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-300">Search Pokémon cards (live prices)</span>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            className={`${inputClass} pl-10`}
            placeholder="e.g. charizard 151 holo, water energy…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded={state === 'done' && hits.length > 0}
            aria-controls="card-results"
          />
          {state === 'loading' && (
            <Loader2 size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
          )}
        </div>
      </label>
      <p className="mt-1 text-xs text-slate-400">
        Type keywords: a name plus a set, rarity or type — like “charizard 151”, “pikachu illustration rare” or “water
        energy”. Optional; skip it to type the details yourself.
      </p>

      {state === 'error' && <p className="mt-2 rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>}
      {state === 'done' && hits.length === 0 && (
        <p className="mt-2 rounded-lg bg-slate-950 px-3 py-2 text-sm text-slate-400">No cards found. Try another spelling, or enter it manually.</p>
      )}
      {state === 'done' && found && hits.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-400" aria-live="polite">
          <Info size={13} className="mt-0.5 shrink-0" />
          <span>
            Searching {found.plan.chips.join(' · ')}
            {found.plan.note && <span className="block text-amber-300">{found.plan.note}</span>}
            {found.relaxed && !found.plan.note && (
              <span className="block text-amber-300">Looser match: showing cards whose name contains your words.</span>
            )}
          </span>
        </p>
      )}
      {state === 'done' && hits.length > 0 && (
        <ul id="card-results" role="listbox" className="mt-2 max-h-72 divide-y divide-slate-800 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950">
          {hits.map((h) => (
            <li key={h.id} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => void choose(h)}
                disabled={loadingCard !== null}
                className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-800/60 disabled:opacity-60"
              >
                <Thumb src={h.imageUrl} className="h-12 w-9" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-100">{h.name}</span>
                  <span className="block truncate text-xs text-slate-400">
                    #{h.localId} · {h.id}
                  </span>
                </span>
                {loadingCard === h.id && <Loader2 size={16} className="animate-spin text-slate-400" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {state === 'done' && found?.hasMore && (
        <button
          type="button"
          onClick={() => void showMore()}
          disabled={loadingMore}
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-60"
        >
          {loadingMore && <Loader2 size={15} className="animate-spin" />} Show more results
        </button>
      )}
    </div>
  );
}
