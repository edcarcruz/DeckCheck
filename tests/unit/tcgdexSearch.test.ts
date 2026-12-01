import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildVocab, findSets, interpret, keywordSearch, norm, planPath, splitProduct, tokenize } from '../../src/utils/tcgdexSearch';
import { fixture } from './fixtures';

const vocab = buildVocab(fixture('sets-all'), fixture('rarities'), fixture('types'), fixture('categories'));
const first = (q: string) => interpret(q, vocab)[0];
const query = (q: string) => planPath(first(q), 1).replace('/cards?', '').replace(/&pagination.*/, '');

describe('normalizing', () => {
  it('lowercases, strips accents and punctuation', () => {
    expect(norm("Pokémon  Trainer's  Kit!")).toBe('pokemon trainers kit');
    expect(tokenize('Pokémon cards charizard')).toEqual(['charizard']); // filler words dropped
    expect(tokenize('')).toEqual([]);
  });
});

describe('interpreting keywords', () => {
  it('splits a name from a set', () => {
    expect(query('charizard 151')).toBe('name=charizard&set.id=sv03.5');
  });

  it('reads multi-word set names and set ids', () => {
    expect(query('darkness ablaze charizard')).toBe('name=charizard&set.id=swsh3'); // not the "Darkness" type
    expect(query('sv03.5 secret')).toBe('set.id=sv03.5&rarity=secret');
  });

  it('reads rarity phrases', () => {
    expect(query('pikachu special illustration rare')).toBe('name=pikachu&rarity=special%20illustration%20rare');
    expect(query('pikachu holo')).toBe('name=pikachu&rarity=holo');
  });

  it('never mistakes card or series words for a rarity ("Pikachu Rare", "Mega Attack Rare")', () => {
    expect(first('pikachu holo').name).toBe('pikachu');
    expect(first('mega hyper rare')).toMatchObject({ name: 'mega', rarity: 'hyper rare' });
  });

  it('reads types and categories, preferring them over rarity words ("Full Art Trainer")', () => {
    expect(query('water energy')).toBe('types=Water&category=Energy');
    expect(query('pokemon trainer')).toBe('category=Trainer');
  });

  it('plans fall back from specific to loose', () => {
    const plans = interpret('charizard 151 holo', vocab);
    expect(plans).toHaveLength(4);
    expect(plans[0].rarity).toBe('holo');
    expect(plans[1].note).toMatch(/rarity/); // same search without the rarity
    expect(plans[2].name).toBe('charizard 151 holo'); // all words as one name
    expect(plans[3].mustContain).toEqual(['151', 'holo']); // any word order
  });

  it('does not make pointless retries for a plain name', () => {
    expect(interpret('charizard', vocab)).toHaveLength(1);
  });

  it('returns nothing for empty or filler-only queries', () => {
    expect(interpret('', vocab)).toEqual([]);
    expect(interpret('  pokemon cards ', vocab)).toEqual([]);
  });
});

describe('sealed products (local set search)', () => {
  it('detects the product type and leaves the set words', () => {
    expect(splitProduct('151 etb')).toEqual({ type: 'Elite Trainer Box', rest: '151' });
    expect(splitProduct('crown zenith booster bundle')).toEqual({ type: 'Booster Bundle', rest: 'crown zenith' });
    expect(splitProduct('obsidian flames booster box').type).toBe('Booster Box');
    expect(splitProduct('paldea evolved tin')).toEqual({ type: 'Tin', rest: 'paldea evolved' });
    expect(splitProduct('151').type).toBeUndefined();
  });

  it('finds sets by name words in any case or order, newest first', () => {
    expect(findSets(vocab, '151 etb')).toMatchObject({ type: 'Elite Trainer Box' });
    expect(findSets(vocab, '151 etb').sets.map((s) => s.id)).toContain('sv03.5');
    expect(findSets(vocab, 'DARKNESS ablaze box').sets[0]?.id).toBe('swsh3');
    expect(findSets(vocab, 'swsh3').sets.map((s) => s.id)).toContain('swsh3');
    expect(findSets(vocab, 'crown zenith').sets.every((s) => s.norm.includes('crown') && s.norm.includes('zenith'))).toBe(true);
  });

  it('asks for a set when only a product word is given', () => {
    expect(findSets(vocab, 'etb')).toMatchObject({ sets: [], type: 'Elite Trainer Box' });
  });
});

/** A tiny fake TCGdex: serves the vocab lists and answers /cards using canned results keyed by the query string. */
function fakeApi(cards: (params: URLSearchParams) => unknown[]) {
  const calls: string[] = [];
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = new URL(url);
      const vocabs: Record<string, string> = { '/v2/en/sets': 'sets-all', '/v2/en/rarities': 'rarities', '/v2/en/types': 'types', '/v2/en/categories': 'categories' };
      if (vocabs[u.pathname]) return new Response(JSON.stringify(fixture(vocabs[u.pathname])), { status: 200 });
      calls.push(decodeURIComponent(u.search));
      return new Response(JSON.stringify(cards(u.searchParams)), { status: 200 });
    }),
  );
  return calls;
}
const hit = (n: number) => ({ id: `sv03.5-${String(n).padStart(3, '0')}`, localId: String(n), name: 'Charizard ex' });

describe('keywordSearch (stubbed network)', () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeAll(() => vi.stubGlobal('window', globalThis));

  it('sends the interpreted filters and returns the first plan that finds cards', async () => {
    const calls = fakeApi(() => [hit(1), hit(2)]);
    const r = await keywordSearch('charizard 151 holo');
    expect(calls[0]).toContain('name=charizard');
    expect(calls[0]).toContain('set.id=sv03.5');
    expect(calls[0]).toContain('rarity=holo');
    expect(r?.hits).toHaveLength(2);
    expect(r?.relaxed).toBe(false);
  });

  it('retries without a filter that matches nothing, and says so', async () => {
    const calls = fakeApi((p) => (p.get('rarity') ? [] : [hit(1)]));
    const r = await keywordSearch('charizard 151 secret');
    expect(calls).toHaveLength(2);
    expect(calls[1]).not.toContain('rarity=');
    expect(r?.relaxed).toBe(true);
    expect(r?.plan.note).toMatch(/rarity/);
  });

  it('returns an empty result (not an error) when nothing matches anywhere', async () => {
    fakeApi(() => []);
    const r = await keywordSearch('zzz qqq');
    expect(r?.hits).toEqual([]);
  });

  it('reports hasMore when a full page comes back', async () => {
    fakeApi(() => Array.from({ length: 20 }, (_, i) => hit(i + 1)));
    const r = await keywordSearch('charizard');
    expect(r?.hits).toHaveLength(20);
    expect(r?.hasMore).toBe(true);
  });

  it('returns null for an empty query', async () => {
    fakeApi(() => []);
    expect(await keywordSearch('')).toBeNull();
  });
});
