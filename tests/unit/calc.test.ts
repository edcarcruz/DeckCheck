import { describe, expect, it } from 'vitest';
import {
  byTrigger,
  cashPortion,
  effectiveStatus,
  healthTier,
  limitsFromPercents,
  normalizeBudget,
  percentsFromLimits,
  priceDelta,
  summarize,
} from '../../src/utils/calc';
import { expense, state, vault } from './helpers';

const NOV = new Date(2026, 10, 15);

describe('summarize (budget health)', () => {
  it('computes net remaining as limit + trade-in balance - cash spent', () => {
    const s = state({
      budget: { monthlyLimit: 200, categoryLimits: { singles: 100, sealed: 60, events: 40 }, tradeInBalance: 25 },
      expenses: [expense({ id: 'a', price: 50, category: 'singles' }), expense({ id: 'b', price: 30, category: 'sealed' })],
    });
    const r = summarize(s, NOV);
    expect(r.totalSpent).toBe(80);
    expect(r.available).toBe(225);
    expect(r.netRemaining).toBe(145);
    expect(r.byCategory).toEqual({ singles: 50, sealed: 30, events: 0 });
    expect(r.pctUsed).toBeCloseTo((80 / 225) * 100);
  });

  it('counts only the credit-free (cash) part of an expense', () => {
    const e = expense({ price: 85, creditUsed: 35 });
    expect(cashPortion(e)).toBe(50);
    expect(summarize(state({ expenses: [e] }), NOV).totalSpent).toBe(50);
  });

  it('only counts the selected calendar month', () => {
    const s = state({ expenses: [expense({ id: 'a', price: 10, date: '2026-11-03' }), expense({ id: 'b', price: 99, date: '2026-10-31' })] });
    expect(summarize(s, NOV).totalSpent).toBe(10);
  });

  it('totals the FOMO Resisted dollars from resisted vault items only', () => {
    const s = state({
      vault: [
        vault({ id: 'a', status: 'resisted', price: 139.99 }),
        vault({ id: 'b', status: 'resisted', price: 42 }),
        vault({ id: 'c', status: 'purchased', price: 60 }),
        vault({ id: 'd', status: 'locked', price: 20 }),
      ],
    });
    const r = summarize(s, NOV);
    expect(r.fomoResisted).toBe(181.99);
    expect(r.resistedCount).toBe(2);
  });

  it('handles a zero budget without dividing by zero', () => {
    const empty = state({ budget: { monthlyLimit: 0, categoryLimits: { singles: 0, sealed: 0, events: 0 }, tradeInBalance: 0 } });
    expect(summarize(empty, NOV).pctUsed).toBe(0);
    const spent = { ...empty, expenses: [expense({ price: 5 })] };
    expect(summarize(spent, NOV).pctUsed).toBe(100);
  });
});

describe('healthTier thresholds (emerald < 75, amber 75-89, rose >= 90)', () => {
  it.each([
    [0, 'good'],
    [74.9, 'good'],
    [75, 'warn'],
    [89.9, 'warn'],
    [90, 'danger'],
    [140, 'danger'],
  ])('%d%% => %s', (pct, tier) => {
    expect(healthTier(pct)).toBe(tier);
  });
});

describe('effectiveStatus', () => {
  it('unlocks a locked item once its time has passed, and leaves decided items alone', () => {
    expect(effectiveStatus(vault({ unlockAt: 100 }), 99)).toBe('locked');
    expect(effectiveStatus(vault({ unlockAt: 100 }), 100)).toBe('unlocked');
    expect(effectiveStatus(vault({ unlockAt: 100, status: 'resisted' }), 999)).toBe('resisted');
  });
});

describe('byTrigger', () => {
  it('sums spend and counts per trigger tag', () => {
    const r = byTrigger([expense({ id: 'a', price: 10, trigger: 'fomo' }), expense({ id: 'b', price: 5.5, trigger: 'fomo' }), expense({ id: 'c', price: 20, trigger: 'planned' })]);
    expect(r.fomo).toEqual({ amount: 15.5, count: 2 });
    expect(r.planned).toEqual({ amount: 20, count: 1 });
    expect(r.tilt).toEqual({ amount: 0, count: 0 });
  });
});

describe('percentage limits', () => {
  it('converts between dollars and percentages', () => {
    expect(limitsFromPercents(300, { singles: 60, sealed: 15, events: 25 })).toEqual({ singles: 180, sealed: 45, events: 75 });
    expect(percentsFromLimits(200, { singles: 100, sealed: 60, events: 40 })).toEqual({ singles: 50, sealed: 30, events: 20 });
    expect(percentsFromLimits(0, { singles: 5, sealed: 5, events: 5 })).toEqual({ singles: 0, sealed: 0, events: 0 });
  });

  it('keeps bucket dollars in step with the monthly limit in percent mode', () => {
    const b = normalizeBudget({ monthlyLimit: 400, categoryLimits: { singles: 1, sealed: 1, events: 1 }, tradeInBalance: 0, limitMode: 'percent', categoryPercents: { singles: 50, sealed: 30, events: 20 } });
    expect(b.categoryLimits).toEqual({ singles: 200, sealed: 120, events: 80 });
  });

  it('leaves dollar mode alone', () => {
    const b = normalizeBudget({ monthlyLimit: 200, categoryLimits: { singles: 100, sealed: 60, events: 40 }, tradeInBalance: 0 });
    expect(b.limitMode).toBe('amount');
    expect(b.categoryLimits.singles).toBe(100);
  });
});

describe('priceDelta (vault price badges)', () => {
  it('reports any drop in dollars', () => {
    expect(priceDelta({ initialPrice: 42, currentPrice: 31.5 })).toEqual({ kind: 'down', diff: 10.5 });
    expect(priceDelta({ initialPrice: 40, currentPrice: 39.99 })).toEqual({ kind: 'down', diff: 0.01 });
  });

  it('reports a rise only above 15%', () => {
    expect(priceDelta({ initialPrice: 40, currentPrice: 47 })).toEqual({ kind: 'up', pct: 18 });
    expect(priceDelta({ initialPrice: 40, currentPrice: 46 })).toBeNull(); // exactly +15%
    expect(priceDelta({ initialPrice: 40, currentPrice: 40.2 })).toBeNull();
  });

  it('ignores manual items and zero prices', () => {
    expect(priceDelta({ initialPrice: undefined, currentPrice: 5 })).toBeNull();
    expect(priceDelta({ initialPrice: 0, currentPrice: 5 })).toBeNull();
  });
});
