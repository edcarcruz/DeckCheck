import type { BudgetConfig, Category, DeckCheckState, ExpenseItem, TriggerTag, VaultItem } from '../types/deckcheck';
import { CATEGORIES, TRIGGERS } from './constants';
import { monthKey, roundMoney } from './format';

/** Cash portion of an expense — the part that counts against the monthly budget. */
export const cashPortion = (e: ExpenseItem): number => roundMoney(e.price - (e.creditUsed ?? 0));

export const isThisMonth = (e: ExpenseItem, now = new Date()): boolean =>
  e.date.startsWith(monthKey(now));

export const effectiveStatus = (item: VaultItem, now: number): VaultItem['status'] =>
  item.status === 'locked' && now >= item.unlockAt ? 'unlocked' : item.status;

export interface BudgetSummary {
  monthExpenses: ExpenseItem[];
  totalSpent: number;
  netRemaining: number;
  available: number;
  pctUsed: number;
  byCategory: Record<Category, number>;
  fomoResisted: number;
  resistedCount: number;
}

export const summarize = (state: DeckCheckState, now = new Date()): BudgetSummary => {
  const monthExpenses = state.expenses.filter((e) => isThisMonth(e, now));
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  let totalSpent = 0;
  for (const e of monthExpenses) {
    const cash = cashPortion(e);
    byCategory[e.category] = roundMoney(byCategory[e.category] + cash);
    totalSpent += cash;
  }
  totalSpent = roundMoney(totalSpent);
  const { monthlyLimit, tradeInBalance } = state.budget;
  const available = roundMoney(monthlyLimit + tradeInBalance);
  const netRemaining = roundMoney(available - totalSpent);
  const pctUsed = available > 0 ? (totalSpent / available) * 100 : totalSpent > 0 ? 100 : 0;
  const resisted = state.vault.filter((v) => v.status === 'resisted');
  return {
    monthExpenses,
    totalSpent,
    netRemaining,
    available,
    pctUsed,
    byCategory,
    fomoResisted: roundMoney(resisted.reduce((s, v) => s + v.price, 0)),
    resistedCount: resisted.length,
  };
};

export const byTrigger = (expenses: ExpenseItem[]): Record<TriggerTag, { amount: number; count: number }> => {
  const out = Object.fromEntries(TRIGGERS.map((t) => [t, { amount: 0, count: 0 }])) as Record<
    TriggerTag,
    { amount: number; count: number }
  >;
  for (const e of expenses) {
    out[e.trigger].amount = roundMoney(out[e.trigger].amount + e.price);
    out[e.trigger].count += 1;
  }
  return out;
};

/** Health color tier for a usage percentage. */
export type HealthTier = 'good' | 'warn' | 'danger';
export const healthTier = (pct: number): HealthTier => (pct >= 90 ? 'danger' : pct >= 75 ? 'warn' : 'good');

/** Bar fill per tier; the bar animates between them with a CSS color transition. */
export const HEALTH_FILL: Record<HealthTier, string> = {
  good: '#10b981',
  warn: '#f59e0b',
  danger: '#f43f5e',
};

export const HEALTH_TEXT: Record<HealthTier, string> = {
  good: 'text-emerald-400',
  warn: 'text-amber-400',
  danger: 'text-rose-400',
};

/** Dollar limits from percentages of the monthly limit. */
export const limitsFromPercents = (
  monthlyLimit: number,
  percents: Record<Category, number>,
): Record<Category, number> =>
  Object.fromEntries(CATEGORIES.map((c) => [c, roundMoney((monthlyLimit * percents[c]) / 100)])) as Record<
    Category,
    number
  >;

/** Percentages (whole numbers) that current dollar limits represent of the monthly limit. */
export const percentsFromLimits = (
  monthlyLimit: number,
  limits: Record<Category, number>,
): Record<Category, number> =>
  Object.fromEntries(
    CATEGORIES.map((c) => [c, monthlyLimit > 0 ? Math.round((limits[c] / monthlyLimit) * 100) : 0]),
  ) as Record<Category, number>;

/** Returns a budget whose `categoryLimits` are consistent with its mode and percentages. */
export const normalizeBudget = (b: BudgetConfig): BudgetConfig => {
  if (b.limitMode !== 'percent') return { ...b, limitMode: 'amount' };
  const categoryPercents = b.categoryPercents ?? percentsFromLimits(b.monthlyLimit, b.categoryLimits);
  return { ...b, categoryPercents, categoryLimits: limitsFromPercents(b.monthlyLimit, categoryPercents) };
};

export type PriceDelta = { kind: 'down'; diff: number } | { kind: 'up'; pct: number };

/** Price movement since a card was vaulted. Only meaningful moves are reported (any drop, or a rise over 15%). */
export const priceDelta = (v: Pick<VaultItem, 'initialPrice' | 'currentPrice'>): PriceDelta | null => {
  const { initialPrice: a, currentPrice: b } = v;
  if (a === undefined || b === undefined || a <= 0) return null;
  const diff = roundMoney(a - b);
  if (diff >= 0.01) return { kind: 'down', diff };
  const pct = Math.round(((b - a) / a) * 100);
  return pct > 15 ? { kind: 'up', pct } : null;
};
