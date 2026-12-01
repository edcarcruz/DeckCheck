import { describe, expect, it } from 'vitest';
import { buildReport, isCreditEarned, milestoneText, monthTitle, reportMonths } from '../../src/utils/report';
import { at, expense, state, tradeIn, vault } from './helpers';

const decided = (id: string, status: 'resisted' | 'purchased', price: number, trigger: 'fomo' | 'tilt' | 'planned' | 'deal', month: number, day: number, extra = {}) =>
  vault({ id, name: id, status, price, trigger, resolvedAt: at(2026, month, day), createdAt: at(2026, month, day) - 3e8, unlockAt: at(2026, month, day) - 1e8, ...extra });

const nov = state({
  vault: [
    decided('a', 'resisted', 139.99, 'fomo', 11, 5, { initialPrice: 140, currentPrice: 120 }),
    decided('b', 'resisted', 42, 'fomo', 11, 9),
    decided('c', 'resisted', 30, 'tilt', 11, 12),
    decided('d', 'purchased', 60, 'planned', 11, 14),
    decided('e', 'resisted', 99, 'deal', 10, 20), // October: must not count toward November
    vault({ id: 'f', status: 'locked', price: 20, createdAt: at(2026, 11, 20), unlockAt: at(2026, 11, 22), resolvedAt: undefined }),
  ],
  expenses: [
    expense({ id: 'x1', price: 15, date: '2026-11-07' }),
    expense({ id: 'x2', price: 85, category: 'sealed', date: '2026-11-15', creditUsed: 35 }),
    expense({ id: 'x3', price: 50, category: 'singles', date: '2026-10-02' }),
  ],
  tradeIns: [
    tradeIn({ id: 't1', amount: 40, createdAt: at(2026, 11, 3), kind: 'credit' }),
    tradeIn({ id: 't2', amount: -25, createdAt: at(2026, 11, 15), kind: 'spent' }),
    tradeIn({ id: 't3', amount: 10, createdAt: at(2026, 11, 16), kind: 'refund', note: 'Refund: removed X' }),
    tradeIn({ id: 't4', amount: 5, createdAt: at(2026, 11, 17), kind: undefined, note: 'legacy sale' }),
    tradeIn({ id: 't5', amount: 8, createdAt: at(2026, 11, 17), kind: undefined, note: 'Opening balance' }),
  ],
});

describe('buildReport', () => {
  const r = buildReport(nov, '2026-11');

  it('totals what was resisted this month only', () => {
    expect(r.resistedAmount).toBe(211.99);
    expect(r.resistedCount).toBe(3);
  });

  it('computes the cooldown survival rate from decisions made this month', () => {
    expect(r.purchasedCount).toBe(1);
    expect(r.survivalRate).toBe(75);
    expect(buildReport(state(), '2026-11').survivalRate).toBeNull();
  });

  it('counts items vaulted in the month', () => {
    expect(r.vaultedCount).toBeGreaterThanOrEqual(1);
  });

  it('groups passes and buys by trigger and omits triggers with no decisions', () => {
    const by = Object.fromEntries(r.triggers.map((t) => [t.trigger, t]));
    expect(by.fomo).toMatchObject({ passed: 2, bought: 0, passedAmount: 181.99 });
    expect(by.planned).toMatchObject({ passed: 0, bought: 1 });
    expect(by.deal).toBeUndefined();
  });

  it('lists the top 3 dodged bullets with any recorded price drop', () => {
    expect(r.dodged).toHaveLength(3);
    expect(r.dodged[0]).toMatchObject({ id: 'a', drop: 20 });
    expect(r.dodged[1].drop).toBeNull();
    expect(r.dropsTotal).toBe(20);
  });

  it('computes how much spending was funded by trade-in credit', () => {
    expect(r.spend).toMatchObject({ total: 100, credit: 35, cash: 65, creditPct: 35, purchases: 2, creditFunded: 1 });
  });

  it('counts only genuine credit as earned (not refunds, opening balances or spending)', () => {
    expect(r.creditEarned).toBe(45);
    expect(isCreditEarned(tradeIn({ kind: 'refund' }))).toBe(false);
    expect(isCreditEarned(tradeIn({ kind: undefined, note: 'Opening balance' }))).toBe(false);
    expect(isCreditEarned(tradeIn({ kind: undefined, note: 'sold cards' }))).toBe(true);
    expect(isCreditEarned(tradeIn({ amount: -3 }))).toBe(false);
  });

  it('never includes private journal notes', () => {
    expect(JSON.stringify(r)).not.toContain('private note');
  });

  it('marks an empty month', () => {
    expect(buildReport(state(), '2026-05').hasData).toBe(false);
    expect(r.hasData).toBe(true);
  });
});

describe('milestoneText', () => {
  it('translates resisted dollars into booster boxes and tournament entries', () => {
    const r = buildReport(nov, '2026-11');
    expect(r.milestones).toEqual({ boxes: 1.8, entries: 14, packs: 47 });
    expect(milestoneText(r)).toBe('≈ 1.8 booster boxes or 14 tournament entries');
  });
  it('uses booster packs for small amounts and nothing for zero', () => {
    const small = buildReport(state({ vault: [decided('s', 'resisted', 9, 'fomo', 11, 2)] }), '2026-11');
    expect(milestoneText(small)).toBe('≈ 2 booster packs');
    expect(milestoneText(buildReport(state(), '2026-11'))).toBeNull();
  });
});

describe('reportMonths', () => {
  it('lists every month with activity, newest first, always including the current month', () => {
    expect(reportMonths(nov, new Date(2026, 10, 30))).toEqual(['2026-11', '2026-10']);
    expect(reportMonths(state(), new Date(2026, 4, 2))).toEqual(['2026-05']);
  });
  it('titles months', () => {
    expect(monthTitle('2026-11')).toBe('November 2026');
  });
});
