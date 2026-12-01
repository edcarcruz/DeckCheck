import { describe, expect, it } from 'vitest';
import { cardImage, isSpike, parseCard, parseHits, parseSets, parseVariants, pickVariant, trendFor, variantLabel } from '../../src/utils/tcgdex';
import { fixture } from './fixtures';

type Raw = { pricing: { cardmarket: Record<string, unknown>; tcgplayer: Record<string, unknown> } };

describe('card search results', () => {
  const hits = parseHits(fixture('search'));

  it('parses real search results', () => {
    expect(hits).toHaveLength(20);
    expect(hits.every((h) => h.id && h.name)).toBe(true);
  });

  it('appends /low.webp to image base URLs and tolerates cards without art', () => {
    expect(hits.filter((h) => h.imageUrl).every((h) => h.imageUrl!.endsWith('/low.webp'))).toBe(true);
    expect(hits.some((h) => h.imageUrl === undefined)).toBe(true);
  });

  it('ignores malformed entries and non-arrays', () => {
    expect(parseHits([{ id: 1 }, null, 'x', { id: 'a', name: 'ok', localId: '3' }])).toEqual([{ id: 'a', name: 'ok', localId: '3', imageUrl: undefined }]);
    expect(parseHits({ error: 'nope' })).toEqual([]);
  });
});

describe('card detail and pricing (real responses)', () => {
  it('reads set, rarity, image and the TCGplayer market price', () => {
    const c = parseCard(fixture('swsh3-20'));
    expect(c).toMatchObject({ id: 'swsh3-20', name: 'Charizard VMAX', setName: 'Darkness Ablaze', rarity: 'Holo Rare VMAX' });
    expect(c.imageUrl).toBe('https://assets.tcgdex.net/en/swsh/swsh3/20/low.webp');
    expect(c.variants).toHaveLength(1);
    expect(c.variants[0]).toMatchObject({ key: 'holofoil', label: 'Holofoil', price: 34.67 });
  });

  it('does not flag ordinary price movement as a spike', () => {
    expect(parseCard(fixture('swsh3-20')).variants[0].spikePct).toBeNull(); // -2%
    expect(parseCard(fixture('base1-4')).variants[0].spikePct).toBeNull(); // +12%, under the 20% threshold
  });

  it('rejects responses that are not a card', () => {
    expect(() => parseCard({ nope: true })).toThrow();
    expect(() => parseCard(null)).toThrow();
  });
});

describe('hype spike detection (Cardmarket avg vs 30-day avg)', () => {
  it('flags a rise of more than 20%', () => {
    const t = trendFor({ avg: 60, avg30: 40 }, 'normal');
    expect(t).toMatchObject({ pct: 50 });
    expect(isSpike(t)).toBe(true);
  });

  it('does not flag exactly +20%, but does flag +21%', () => {
    expect(isSpike({ avg: 48, avg30: 40 })).toBe(false);
    expect(isSpike({ avg: 48.4, avg30: 40 })).toBe(true);
  });

  it('prefers the holo pair for holo finishes, but falls back when avg-holo is null (as in real data)', () => {
    expect(trendFor({ 'avg-holo': 90, 'avg30-holo': 60, avg: 10, avg30: 10 }, 'reverse-holofoil')?.pct).toBe(50);
    const real = (fixture<Raw>('swsh3-20')).pricing.cardmarket;
    expect(real['avg-holo']).toBeNull();
    expect(trendFor(real, 'holofoil')).toMatchObject({ avg: 39.89, avg30: 40.6, pct: -2 });
  });

  it('is safe with missing or zero data', () => {
    expect(trendFor({ avg: 5, avg30: 0 }, 'normal')).toBeNull();
    expect(trendFor(null, 'normal')).toBeNull();
    expect(trendFor(undefined, 'normal')).toBeNull();
    expect(isSpike(null)).toBe(false);
  });

  it('attaches a spike percentage to variants when the card is spiking', () => {
    const v = parseVariants({ tcgplayer: { holofoil: { marketPrice: 30 } }, cardmarket: { avg: 60, avg30: 40 } });
    expect(v[0].spikePct).toBe(50);
    expect(v[0].trendPct).toBe(50);
  });
});

describe('variants', () => {
  const pricing = { tcgplayer: { unit: 'USD', updated: 'x', normal: { marketPrice: null, midPrice: 2.5 }, 'reverse-holofoil': { marketPrice: 7 }, holofoil: { marketPrice: null, midPrice: null } } };

  it('falls back to mid price, and skips unpriced finishes and non-finish fields', () => {
    const v = parseVariants(pricing);
    expect(v.map((x) => [x.key, x.price])).toEqual([['normal', 2.5], ['reverse-holofoil', 7]]);
  });

  it('picks the stored finish, otherwise the first priced one', () => {
    const v = parseVariants(pricing);
    expect(pickVariant(v, 'reverse-holofoil')?.price).toBe(7);
    expect(pickVariant(v, 'gone')?.key).toBe('normal');
    expect(pickVariant([], 'x')).toBeUndefined();
  });

  it('handles cards with no pricing', () => {
    expect(parseVariants(undefined)).toEqual([]);
    expect(parseVariants({})).toEqual([]);
  });

  it('labels finishes', () => {
    expect(variantLabel('reverse-holofoil')).toBe('Reverse Holo');
    expect(variantLabel('1st-edition-holofoil')).toBe('1st Ed. Holofoil');
    expect(variantLabel('some-new-finish')).toBe('Some New Finish');
  });
});

describe('images and sets', () => {
  it('only builds image URLs from https bases', () => {
    expect(cardImage('https://assets.tcgdex.net/x')).toBe('https://assets.tcgdex.net/x/low.webp');
    expect(cardImage('https://assets.tcgdex.net/x', 'high')).toBe('https://assets.tcgdex.net/x/high.webp');
    expect(cardImage(undefined)).toBeUndefined();
    expect(cardImage('http://insecure')).toBeUndefined();
  });

  it('parses the real sets list', () => {
    const sets = parseSets(fixture('sets-all'));
    expect(sets.length).toBeGreaterThan(200);
    expect(sets.find((s) => s.id === 'swsh3')).toMatchObject({ name: 'Darkness Ablaze' });
  });
});
