import { describe, expect, it } from 'vitest';
import { DEFAULT_BUDGET, createEmptyState, createSampleState, parseState } from '../../src/utils/schema';
import { expense, state, tradeIn, vault } from './helpers';

const valid = () => JSON.parse(JSON.stringify(state({ vault: [vault()], expenses: [expense()], tradeIns: [tradeIn()] })));

describe('parseState', () => {
  it('accepts a valid state and a wrapped backup file', () => {
    const s = parseState(valid());
    expect(s.vault).toHaveLength(1);
    expect(parseState({ app: 'DeckCheck', exportedAt: 'x', data: valid() }).expenses).toHaveLength(1);
  });

  it.each([[null], ['text'], [42], [[]], [{}], [{ ...valid(), version: 2 }], [{ ...valid(), vault: 'nope' }]])('rejects %j', (bad) => {
    expect(() => parseState(bad)).toThrow();
  });

  it('drops records that are malformed instead of failing the whole import', () => {
    const raw = valid();
    raw.vault.push({ id: 'x', name: '', category: 'singles', trigger: 'fomo', status: 'locked' }); // no name
    raw.vault.push({ id: 'y', name: 'ok', category: 'weird', trigger: 'fomo', status: 'locked' }); // bad category
    raw.expenses.push({ id: 'z', name: 'bad date', price: 5, category: 'events', trigger: 'planned', date: '11/01/2026' });
    const s = parseState(raw);
    expect(s.vault.map((v) => v.id)).toEqual(['v1']);
    expect(s.expenses.map((e) => e.id)).toEqual(['e1']);
  });

  it('clamps and rounds numbers, and strips unknown fields', () => {
    const raw = valid();
    raw.vault[0].price = -5;
    raw.vault[0].hacker = '<script>';
    raw.expenses[0].price = 12.3456;
    raw.expenses[0].creditUsed = 999; // more than the price
    const s = parseState(raw);
    expect(s.vault[0].price).toBe(0);
    expect(s.vault[0]).not.toHaveProperty('hacker');
    expect(s.expenses[0].price).toBe(12.35);
    expect(s.expenses[0].creditUsed).toBe(12.35);
  });

  it('only accepts market data with a safe TCGdex id and image host', () => {
    const raw = valid();
    raw.vault = [
      { ...raw.vault[0], id: 'a', tcgdexId: 'swsh3-20', imageUrl: 'https://assets.tcgdex.net/en/swsh/swsh3/20/low.webp', currentPrice: 30, initialPrice: 34 },
      { ...raw.vault[0], id: 'b', tcgdexId: '../../x?y', imageUrl: 'https://assets.tcgdex.net/x' },
      { ...raw.vault[0], id: 'c', tcgdexId: 'ok-1', imageUrl: 'https://evil.example/pixel.png' },
    ];
    const [a, b, c] = parseState(raw).vault;
    expect(a).toMatchObject({ tcgdexId: 'swsh3-20', currentPrice: 30, initialPrice: 34 });
    expect(b.tcgdexId).toBeUndefined();
    expect(b.imageUrl).toBeUndefined();
    expect(c.tcgdexId).toBe('ok-1');
    expect(c.imageUrl).toBeUndefined(); // wrong host: dropped
  });

  it('keeps trade-in kinds, tombstones and the budget timestamp', () => {
    const raw = valid();
    raw.tradeIns = [tradeIn({ kind: 'refund', amount: 5 }), { ...tradeIn({ id: 'k' }), kind: 'bogus' }];
    raw.deleted = { gone: 123, bad: 'x' };
    raw.budgetUpdatedAt = 777;
    const s = parseState(raw);
    expect(s.tradeIns[0].kind).toBe('refund');
    expect(s.tradeIns[1].kind).toBeUndefined();
    expect(s.deleted).toEqual({ gone: 123 });
    expect(s.budgetUpdatedAt).toBe(777);
  });

  it('derives dollar limits from percentages when in percent mode', () => {
    const raw = valid();
    raw.budget = { monthlyLimit: 300, categoryLimits: { singles: 1, sealed: 1, events: 1 }, tradeInBalance: 0, limitMode: 'percent', categoryPercents: { singles: 60, sealed: 15, events: 25 } };
    expect(parseState(raw).budget.categoryLimits).toEqual({ singles: 180, sealed: 45, events: 75 });
  });

  it('falls back to default limits for missing or invalid budget values', () => {
    const raw = valid();
    raw.budget = { monthlyLimit: 'lots', categoryLimits: null, tradeInBalance: -4 };
    const b = parseState(raw).budget;
    expect(b.monthlyLimit).toBe(DEFAULT_BUDGET.monthlyLimit);
    expect(b.categoryLimits).toEqual(DEFAULT_BUDGET.categoryLimits);
    expect(b.tradeInBalance).toBe(0);
  });
});

describe('seed data', () => {
  it('creates two demo items: one active cooldown and one resisted FOMO box', () => {
    const now = Date.UTC(2026, 10, 30, 12);
    const s = createSampleState(now);
    expect(s.vault).toHaveLength(2);
    expect(s.sampleIds).toHaveLength(2);
    expect(s.vault.map((v) => v.status).sort()).toEqual(['locked', 'resisted']);
    const locked = s.vault.find((v) => v.status === 'locked')!;
    expect(locked.unlockAt).toBeGreaterThan(now);
    expect(locked.unlockAt - locked.createdAt).toBe(48 * 3600 * 1000);
  });

  it('creates an empty state', () => {
    expect(createEmptyState()).toMatchObject({ version: 1, vault: [], expenses: [], tradeIns: [], sampleIds: [] });
  });
});
