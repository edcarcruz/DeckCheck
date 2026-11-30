/**
 * Minimal client for the free, keyless TCGdex REST API (called straight from the browser).
 * https://api.tcgdex.net/v2/en — returns card metadata plus TCGplayer (USD) and Cardmarket (EUR) pricing.
 * Parsing is split into pure functions so it can be tested without a network.
 */
const BASE = 'https://api.tcgdex.net/v2/en';
const TIMEOUT_MS = 8000;
export const SPIKE_THRESHOLD = 1.2;

export interface CardHit {
  id: string;
  localId: string;
  name: string;
  imageUrl?: string;
}

export interface VariantPrice {
  /** TCGplayer variant key, e.g. 'holofoil', 'reverse-holofoil'. */
  key: string;
  label: string;
  /** USD market price (falls back to mid price). */
  price: number;
  /** Cardmarket short-term spike for this finish, or null if there isn't one. */
  spikePct: number | null;
  /** Cardmarket avg vs 30-day avg, as a signed % (null if unavailable). */
  trendPct: number | null;
}

export interface CardDetail {
  id: string;
  localId: string;
  name: string;
  setName: string;
  rarity?: string;
  imageUrl?: string;
  variants: VariantPrice[];
}

export interface SetHit {
  id: string;
  name: string;
  logoUrl?: string;
  cardCount?: number;
}

export class TcgdexError extends Error {
  constructor(
    message: string,
    readonly offline = false,
  ) {
    super(message);
  }
}

/* ---------------- pure parsing ---------------- */

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** TCGdex image fields are base URLs; the actual file needs an extension appended. */
export const cardImage = (base: unknown, size: 'low' | 'high' = 'low'): string | undefined =>
  typeof base === 'string' && base.startsWith('https://') ? `${base}/${size}.webp` : undefined;

const VARIANT_LABELS: Record<string, string> = {
  normal: 'Normal',
  holofoil: 'Holofoil',
  'reverse-holofoil': 'Reverse Holo',
  '1st-edition': '1st Edition',
  '1st-edition-normal': '1st Ed. Normal',
  '1st-edition-holofoil': '1st Ed. Holofoil',
  'unlimited-normal': 'Unlimited',
  'unlimited-holofoil': 'Unlimited Holofoil',
};
export const variantLabel = (key: string): string =>
  VARIANT_LABELS[key] ?? key.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Compares Cardmarket's current average to its 30-day average for a finish.
 * Holo finishes try the `-holo` pair first, but real data often has `avg-holo` = null,
 * so we fall back to the plain pair whenever either number is missing.
 */
export function trendFor(cardmarket: unknown, variantKey: string): { avg: number; avg30: number; pct: number } | null {
  if (!isObj(cardmarket)) return null;
  const holo: [string, string] = ['avg-holo', 'avg30-holo'];
  const plain: [string, string] = ['avg', 'avg30'];
  const order = /holo/.test(variantKey) ? [holo, plain] : [plain, holo];
  for (const [a, b] of order) {
    const avg = cardmarket[a];
    const avg30 = cardmarket[b];
    if (isNum(avg) && isNum(avg30) && avg30 > 0) {
      return { avg, avg30, pct: Math.round(((avg - avg30) / avg30) * 100) };
    }
  }
  return null;
}

export const isSpike = (t: { avg: number; avg30: number } | null): boolean =>
  !!t && t.avg > t.avg30 * SPIKE_THRESHOLD;

/** Pulls every priced TCGplayer finish out of a card's `pricing` object. */
export function parseVariants(pricing: unknown): VariantPrice[] {
  if (!isObj(pricing) || !isObj(pricing.tcgplayer)) return [];
  const cardmarket = pricing.cardmarket;
  const out: VariantPrice[] = [];
  for (const [key, val] of Object.entries(pricing.tcgplayer)) {
    if (!isObj(val)) continue; // skips the plain `unit` / `updated` fields
    const price = isNum(val.marketPrice) ? val.marketPrice : isNum(val.midPrice) ? val.midPrice : null;
    if (price === null || price <= 0) continue;
    const t = trendFor(cardmarket, key);
    out.push({
      key,
      label: variantLabel(key),
      price: Math.round(price * 100) / 100,
      spikePct: t && isSpike(t) ? t.pct : null,
      trendPct: t ? t.pct : null,
    });
  }
  return out;
}

export function parseCard(raw: unknown): CardDetail {
  if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') {
    throw new TcgdexError('Unexpected response from TCGdex.');
  }
  const set = isObj(raw.set) ? raw.set : {};
  return {
    id: raw.id,
    localId: String(raw.localId ?? ''),
    name: raw.name,
    setName: typeof set.name === 'string' ? set.name : '',
    rarity: typeof raw.rarity === 'string' ? raw.rarity : undefined,
    imageUrl: cardImage(raw.image),
    variants: parseVariants(raw.pricing),
  };
}

export function parseHits(raw: unknown): CardHit[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => isObj(c) && typeof c.id === 'string' && typeof c.name === 'string')
    .map((c) => ({
      id: c.id as string,
      localId: String(c.localId ?? ''),
      name: c.name as string,
      imageUrl: cardImage(c.image),
    }));
}

export function parseSets(raw: unknown): SetHit[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Record<string, unknown> => isObj(s) && typeof s.id === 'string' && typeof s.name === 'string')
    .map((s) => ({
      id: s.id as string,
      name: s.name as string,
      logoUrl: typeof s.logo === 'string' && s.logo.startsWith('https://') ? `${s.logo}.webp` : undefined,
      cardCount: isObj(s.cardCount) && isNum(s.cardCount.total) ? s.cardCount.total : undefined,
    }));
}

/** Picks the stored finish, or the first priced one if that finish is gone. */
export const pickVariant = (variants: VariantPrice[], key?: string): VariantPrice | undefined =>
  variants.find((v) => v.key === key) ?? variants[0];

/* ---------------- network ---------------- */

async function getJson(path: string, outer?: AbortSignal): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  outer?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(`${BASE}${path}`, { signal: ctrl.signal });
    if (res.status === 404) throw new TcgdexError('Card not found.');
    if (!res.ok) throw new TcgdexError(`TCGdex returned an error (HTTP ${res.status}).`);
    return await res.json();
  } catch (err) {
    if (err instanceof TcgdexError) throw err;
    if (outer?.aborted) throw err; // caller cancelled — let it bubble as an AbortError
    throw new TcgdexError('Couldn’t reach TCGdex. Check your connection, or enter the details manually.', true);
  } finally {
    window.clearTimeout(timer);
    outer?.removeEventListener('abort', onAbort);
  }
}

export async function searchCards(query: string, signal?: AbortSignal): Promise<CardHit[]> {
  const q = encodeURIComponent(query.trim());
  return parseHits(await getJson(`/cards?name=${q}&pagination:page=1&pagination:itemsPerPage=20`, signal));
}

/** Finds sets by name. TCGdex has no sealed-product catalog or prices, so this only helps name the product. */
export async function searchSets(query: string, signal?: AbortSignal): Promise<SetHit[]> {
  const q = encodeURIComponent(query.trim());
  return parseSets(await getJson(`/sets?name=${q}&pagination:page=1&pagination:itemsPerPage=15`, signal));
}

const detailCache = new Map<string, CardDetail>();

export async function getCard(id: string, signal?: AbortSignal): Promise<CardDetail> {
  const hit = detailCache.get(id);
  if (hit) return hit;
  const card = parseCard(await getJson(`/cards/${encodeURIComponent(id)}`, signal));
  detailCache.set(id, card);
  return card;
}

/** Fresh market price for a vaulted card's finish. Bypasses the cache; null if TCGdex has no price. */
export async function fetchCurrentPrice(id: string, variantKey?: string, signal?: AbortSignal): Promise<number | null> {
  const card = parseCard(await getJson(`/cards/${encodeURIComponent(id)}`, signal));
  detailCache.set(id, card);
  return pickVariant(card.variants, variantKey)?.price ?? null;
}
