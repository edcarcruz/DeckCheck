/**
 * Keyword search on top of TCGdex.
 *
 * TCGdex can filter cards by name / set / rarity / type / category, but its name filter only matches one
 * contiguous piece of text ("charizard 151" finds nothing). So we read the user's words ourselves:
 *   "charizard 151 holo"  →  name=charizard, set=151, rarity=holo
 * and fall back to looser matching when that finds nothing. All parsing is pure and unit-tested.
 */
import { CardHit, SetHit, TcgdexError, parseHits, parseSets, tcgdexGet } from './tcgdex';

export const PAGE_SIZE = 20;

/* ---------------- normalising ---------------- */

export const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9.\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const STOPWORDS = new Set(['pokemon', 'card', 'cards', 'tcg']);

export const tokenize = (q: string): string[] =>
  norm(q)
    .split(' ')
    .map((t) => t.replace(/^[.\-]+|[.\-]+$/g, ''))
    .filter((t) => t && !STOPWORDS.has(t));

/** True if `needle` appears in `hay` as whole words ("illustration rare" in "special illustration rare"). */
const hasWords = (hay: string, needle: string): boolean => ` ${hay} `.includes(` ${needle} `);

/* ---------------- vocabulary ---------------- */

export interface VocabSet extends SetHit {
  norm: string;
  normId: string;
}

export interface Vocab {
  sets: VocabSet[];
  rarities: { raw: string; norm: string }[];
  types: string[];
  categories: string[];
}

export const EMPTY_VOCAB: Vocab = { sets: [], rarities: [], types: [], categories: [] };

export function buildVocab(sets: unknown, rarities: unknown, types: unknown, categories: unknown): Vocab {
  const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return {
    sets: parseSets(sets).map((s) => ({ ...s, norm: norm(s.name), normId: norm(s.id) })),
    rarities: strs(rarities).map((raw) => ({ raw, norm: norm(raw) })),
    types: strs(types),
    categories: strs(categories),
  };
}

let vocabPromise: Promise<Vocab> | null = null;

/** Loads the (small) lists of sets, rarities, types and categories once per session. */
export function loadVocab(signal?: AbortSignal): Promise<Vocab> {
  if (!vocabPromise) {
    vocabPromise = Promise.all([
      tcgdexGet('/sets', signal),
      tcgdexGet('/rarities', signal).catch(() => []),
      tcgdexGet('/types', signal).catch(() => []),
      tcgdexGet('/categories', signal).catch(() => []),
    ])
      .then(([sets, rarities, types, categories]) => buildVocab(sets, rarities, types, categories))
      .catch((err) => {
        vocabPromise = null; // try again next time (e.g. was offline)
        throw err;
      });
  }
  return vocabPromise;
}

/* ---------------- interpreting a query ---------------- */

export interface Plan {
  /** Text for TCGdex's `name` filter (one contiguous piece of the card name). */
  name: string;
  setFilter?: { key: 'set.id' | 'set.name'; value: string };
  rarity?: string;
  type?: string;
  category?: string;
  /** Extra words that must also appear in the card name (checked client-side). */
  mustContain?: string[];
  /** Human-readable description of what we're searching for. */
  chips: string[];
  /** Set when a filter was dropped because nothing matched with it. */
  note?: string;
}

const hasFilters = (p: Plan) => !!(p.setFilter || p.rarity || p.type || p.category);

/**
 * TCGdex's rarity list contains card-name and series words ("Pikachu Rare", "Black White Rare", "Mega Attack Rare").
 * Those must never be read as a rarity, or "pikachu holo" would filter on the wrong thing.
 */
const NOT_RARITY_WORDS = new Set(['pikachu', 'black', 'white', 'mega', 'classic', 'collection', 'none', 'legend', 'crown', 'rgb', 'prime', 'lv.x', 'futuristic', 'trainer', 'attack', 'one', 'two', 'three', 'four', 'diamond', 'star']);

type Slot = 'set' | 'rarity' | 'type' | 'category';
interface Found {
  slot: Slot;
  apply: (p: Plan) => void;
  chip: string;
}

function classify(words: string[], vocab: Vocab, used: Set<Slot>): Found | null {
  const phrase = words.join(' ');
  if (!used.has('set')) {
    const byId = words.length === 1 ? vocab.sets.find((s) => s.normId === phrase) : undefined;
    const exact = vocab.sets.filter((s) => s.norm === phrase);
    if (byId) {
      return { slot: 'set', apply: (p) => (p.setFilter = { key: 'set.id', value: byId.id }), chip: `Set: ${byId.name}` };
    }
    if (exact.length === 1) {
      return { slot: 'set', apply: (p) => (p.setFilter = { key: 'set.id', value: exact[0].id }), chip: `Set: ${exact[0].name}` };
    }
    // Multi-word phrases ("crown zenith") or bare numbers ("151") that appear as whole words in a set name.
    const loose = words.length > 1 || /^\d+$/.test(phrase);
    if (loose && vocab.sets.some((s) => hasWords(s.norm, phrase))) {
      return { slot: 'set', apply: (p) => (p.setFilter = { key: 'set.name', value: phrase }), chip: `Set: “${phrase}”` };
    }
  }
  if (words.length === 1) {
    const type = vocab.types.find((t) => norm(t) === phrase);
    if (type && !used.has('type')) {
      return { slot: 'type', apply: (p) => (p.type = type), chip: `Type: ${type}` };
    }
    const cat = vocab.categories.find((c) => norm(c) === phrase);
    if (cat && !used.has('category')) {
      return { slot: 'category', apply: (p) => (p.category = cat), chip: `Category: ${cat}` };
    }
  }
  if (!used.has('rarity') && (words.length > 1 || phrase.length >= 4) && !words.some((w) => NOT_RARITY_WORDS.has(w))) {
    if (vocab.rarities.some((r) => hasWords(r.norm, phrase))) {
      return { slot: 'rarity', apply: (p) => (p.rarity = phrase), chip: `Rarity: ${phrase}` };
    }
  }
  return null;
}

const planKey = (p: Plan) => JSON.stringify([p.name, p.setFilter, p.rarity, p.type, p.category, p.mustContain]);

/**
 * Turns free-form keywords into an ordered list of searches to try:
 *  1. recognised set / rarity / type / category words become filters, the rest is the card name
 *  2. all words as one contiguous name
 *  3. longest word as the name, others must appear in the name (word order doesn't matter)
 */
export function interpret(query: string, vocab: Vocab): Plan[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];

  const plans: Plan[] = [];
  const full: Plan = { name: '', chips: [] };
  const nameTokens: string[] = [];
  const used = new Set<Slot>();
  for (let i = 0; i < tokens.length; ) {
    let found: Found | null = null;
    let len = 0;
    for (len = Math.min(3, tokens.length - i); len >= 1; len--) {
      found = classify(tokens.slice(i, i + len), vocab, used);
      if (found) break;
    }
    if (found) {
      used.add(found.slot);
      found.apply(full);
      full.chips.push(found.chip);
      i += len;
    } else {
      nameTokens.push(tokens[i]);
      i++;
    }
  }
  full.name = nameTokens.join(' ');
  if (full.name) full.chips.unshift(`Name: “${full.name}”`);
  if (hasFilters(full)) {
    plans.push(full);
    // If nothing matches everything, retry without each optional filter in turn (rarity first: it's the most
    // era-dependent — newer sets don't use "holo" at all).
    const optional: { key: 'rarity' | 'type' | 'category'; chip: string }[] = [
      { key: 'rarity', chip: 'Rarity:' },
      { key: 'type', chip: 'Type:' },
      { key: 'category', chip: 'Category:' },
    ];
    for (const { key, chip } of optional) {
      if (!full[key] || (!full.setFilter && !full.name && Object.keys(full).filter((k) => ['rarity', 'type', 'category'].includes(k) && full[k as 'rarity']).length < 2)) continue;
      const relaxed: Plan = { ...full, [key]: undefined };
      relaxed.chips = full.chips.filter((c) => !c.startsWith(chip));
      relaxed.note = `No cards matched ${key} “${full[key]}”, so that word was ignored.`;
      if (relaxed.name || hasFilters(relaxed)) plans.push(relaxed);
    }
  }

  plans.push({ name: tokens.join(' '), chips: [`Name: “${tokens.join(' ')}”`] });

  if (tokens.length > 1) {
    const longest = [...tokens].sort((a, b) => b.length - a.length)[0];
    const rest = tokens.filter((t, i) => !(t === longest && i === tokens.indexOf(longest)));
    plans.push({
      name: longest,
      mustContain: rest,
      chips: [`Name has: ${tokens.map((t) => `“${t}”`).join(' + ')}`],
    });
  }
  const seen = new Set<string>();
  return plans.filter((p) => (seen.has(planKey(p)) ? false : (seen.add(planKey(p)), true)));
}

/* ---------------- running a plan ---------------- */

export function planPath(plan: Plan, page: number): string {
  const q: string[] = [];
  if (plan.name) q.push(`name=${encodeURIComponent(plan.name)}`);
  if (plan.setFilter) q.push(`${plan.setFilter.key}=${encodeURIComponent(plan.setFilter.value)}`);
  if (plan.rarity) q.push(`rarity=${encodeURIComponent(plan.rarity)}`);
  if (plan.type) q.push(`types=${encodeURIComponent(plan.type)}`);
  if (plan.category) q.push(`category=${encodeURIComponent(plan.category)}`);
  q.push(`pagination:page=${page}`, `pagination:itemsPerPage=${PAGE_SIZE}`);
  return `/cards?${q.join('&')}`;
}

export interface SearchPage {
  hits: CardHit[];
  hasMore: boolean;
  plan: Plan;
  page: number;
  /** True when the first, most specific reading found nothing and a looser one was used. */
  relaxed: boolean;
}

const matchesAll = (hit: CardHit, words?: string[]) => !words?.length || words.every((w) => norm(hit.name).includes(w));

export async function fetchPlanPage(plan: Plan, page: number, signal?: AbortSignal): Promise<{ hits: CardHit[]; hasMore: boolean }> {
  const raw = parseHits(await tcgdexGet(planPath(plan, page), signal));
  return { hits: raw.filter((h) => matchesAll(h, plan.mustContain)), hasMore: raw.length >= PAGE_SIZE };
}

/** Keyword search: tries each interpretation in turn and returns the first that finds cards. */
export async function keywordSearch(query: string, signal?: AbortSignal): Promise<SearchPage | null> {
  let vocab = EMPTY_VOCAB;
  try {
    vocab = await loadVocab(signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    // Without the lists we can still do a plain name search.
  }
  const plans = interpret(query, vocab);
  if (plans.length === 0) return null;
  let last: SearchPage | null = null;
  for (let i = 0; i < plans.length; i++) {
    const { hits, hasMore } = await fetchPlanPage(plans[i], 1, signal);
    last = { hits, hasMore, plan: plans[i], page: 1, relaxed: i > 0 && (hasFilters(plans[0]) || !!plans[i].note) };
    if (hits.length > 0) return last;
  }
  return last;
}

/* ---------------- sealed products: local set search ---------------- */

const PRODUCT_WORDS: { type: string; re: RegExp }[] = [
  { type: 'Elite Trainer Box', re: /\b(etb|elite trainer box|elite trainer)\b/ },
  { type: 'Booster Bundle', re: /\b(booster bundle|bundle)\b/ },
  { type: 'Build & Battle Box', re: /\b(build and battle box|build and battle|build battle|build)\b/ },
  { type: 'Collection Box', re: /\b(collection box|collection)\b/ },
  { type: 'Booster Pack', re: /\b(booster packs?|packs?)\b/ },
  { type: 'Booster Box', re: /\b(booster box|display|box)\b/ },
  { type: 'Tin', re: /\btins?\b/ },
];

/** Pulls a product type ("etb", "booster bundle", …) out of a query and returns what's left for set matching. */
export function splitProduct(query: string): { type?: string; rest: string } {
  let rest = ` ${norm(query).replace(/&/g, ' and ')} `;
  let type: string | undefined;
  for (const { type: t, re } of PRODUCT_WORDS) {
    if (re.test(rest)) {
      type = type ?? t;
      rest = rest.replace(new RegExp(re.source, 'g'), ' ');
    }
  }
  rest = rest.replace(/\bbooster\b/g, ' ');
  return { type, rest: rest.replace(/\s+/g, ' ').trim() };
}

/** Finds sets whose name or id contains every keyword. Newest sets first. */
export function findSets(vocab: Vocab, query: string, limit = 15): { sets: VocabSet[]; type?: string } {
  const { type, rest } = splitProduct(query);
  const words = tokenize(rest);
  if (words.length === 0) return { sets: [], type };
  const sets = vocab.sets
    .filter((s) => words.every((w) => s.norm.includes(w) || s.normId.includes(w)))
    .reverse()
    .slice(0, limit);
  return { sets, type };
}

export { TcgdexError };
