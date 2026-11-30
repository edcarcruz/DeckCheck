/** Monthly "DeckCheck Wrapped" aggregation. Pure functions over the local state — no network. */
import type { DeckCheckState, ExpenseItem, TradeInEntry, TriggerTag, VaultItem } from '../types/deckcheck';
import { TRIGGERS } from './constants';
import { monthKey, roundMoney } from './format';
import { cashPortion } from './calc';

/** Reference prices for the "what could that have been" comparison. Deliberately round, labelled "~". */
export const BOX_PRICE = 120;
export const ENTRY_PRICE = 15;
export const PACK_PRICE = 4.5;

export interface TriggerRow {
  trigger: TriggerTag;
  passed: number;
  bought: number;
  passedAmount: number;
}

export interface DodgedBullet {
  id: string;
  name: string;
  price: number;
  imageUrl?: string;
  /** Market price drop since vaulting (positive = it got cheaper), if tracked. */
  drop: number | null;
}

export interface MonthlyReport {
  month: string;
  resistedAmount: number;
  resistedCount: number;
  purchasedAmount: number;
  purchasedCount: number;
  /** Percent of decided vault items you passed on; null if nothing was decided. */
  survivalRate: number | null;
  vaultedCount: number;
  milestones: { boxes: number; entries: number; packs: number };
  triggers: TriggerRow[];
  dodged: DodgedBullet[];
  /** Total market price drops across passed items (what waiting was worth). */
  dropsTotal: number;
  spend: {
    total: number;
    credit: number;
    cash: number;
    creditPct: number | null;
    purchases: number;
    creditFunded: number;
  };
  creditEarned: number;
  monthlyLimit: number;
  hasData: boolean;
}

const monthOf = (ts: number): string => monthKey(new Date(ts));
const decidedAt = (v: VaultItem): number => v.resolvedAt ?? v.unlockAt;

/** Whether a trade-in entry is real credit coming in (vs. bookkeeping like refunds or opening balances). */
export const isCreditEarned = (t: TradeInEntry): boolean =>
  t.amount > 0 && (t.kind ? t.kind === 'credit' : !/^(Refund|Opening balance)/.test(t.note));

export function reportMonths(state: DeckCheckState, now = new Date()): string[] {
  const set = new Set<string>([monthKey(now)]);
  for (const e of state.expenses) set.add(e.date.slice(0, 7));
  for (const v of state.vault) {
    set.add(monthOf(v.createdAt));
    if (v.status === 'resisted' || v.status === 'purchased') set.add(monthOf(decidedAt(v)));
  }
  for (const t of state.tradeIns) if (isCreditEarned(t)) set.add(monthOf(t.createdAt));
  return [...set].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
}

export function buildReport(state: DeckCheckState, month: string): MonthlyReport {
  const decided = state.vault.filter(
    (v) => (v.status === 'resisted' || v.status === 'purchased') && monthOf(decidedAt(v)) === month,
  );
  const resisted = decided.filter((v) => v.status === 'resisted');
  const purchased = decided.filter((v) => v.status === 'purchased');
  const resistedAmount = roundMoney(resisted.reduce((s, v) => s + v.price, 0));

  const triggers: TriggerRow[] = TRIGGERS.map((trigger) => {
    const mine = decided.filter((v) => v.trigger === trigger);
    const passed = mine.filter((v) => v.status === 'resisted');
    return {
      trigger,
      passed: passed.length,
      bought: mine.length - passed.length,
      passedAmount: roundMoney(passed.reduce((s, v) => s + v.price, 0)),
    };
  }).filter((r) => r.passed + r.bought > 0);

  const drop = (v: VaultItem): number | null => {
    if (v.initialPrice === undefined || v.currentPrice === undefined) return null;
    const d = roundMoney(v.initialPrice - v.currentPrice);
    return d >= 0.01 ? d : null;
  };
  const dodged: DodgedBullet[] = [...resisted]
    .sort((a, b) => b.price - a.price)
    .slice(0, 3)
    .map((v) => ({ id: v.id, name: v.name, price: v.price, imageUrl: v.imageUrl, drop: drop(v) }));
  const dropsTotal = roundMoney(resisted.reduce((s, v) => s + (drop(v) ?? 0), 0));

  const exps: ExpenseItem[] = state.expenses.filter((e) => e.date.startsWith(month));
  const total = roundMoney(exps.reduce((s, e) => s + e.price, 0));
  const credit = roundMoney(exps.reduce((s, e) => s + (e.creditUsed ?? 0), 0));
  const cash = roundMoney(exps.reduce((s, e) => s + cashPortion(e), 0));

  const creditEarned = roundMoney(
    state.tradeIns.filter((t) => isCreditEarned(t) && monthOf(t.createdAt) === month).reduce((s, t) => s + t.amount, 0),
  );

  const vaultedCount = state.vault.filter((v) => monthOf(v.createdAt) === month).length;

  return {
    month,
    resistedAmount,
    resistedCount: resisted.length,
    purchasedAmount: roundMoney(purchased.reduce((s, v) => s + v.price, 0)),
    purchasedCount: purchased.length,
    survivalRate: decided.length ? Math.round((resisted.length / decided.length) * 100) : null,
    vaultedCount,
    milestones: {
      boxes: Math.round((resistedAmount / BOX_PRICE) * 10) / 10,
      entries: Math.round(resistedAmount / ENTRY_PRICE),
      packs: Math.round(resistedAmount / PACK_PRICE),
    },
    triggers,
    dodged,
    dropsTotal,
    spend: {
      total,
      credit,
      cash,
      creditPct: total > 0 ? Math.round((credit / total) * 100) : null,
      purchases: exps.length,
      creditFunded: exps.filter((e) => (e.creditUsed ?? 0) > 0).length,
    },
    creditEarned,
    monthlyLimit: state.budget.monthlyLimit,
    hasData: decided.length > 0 || exps.length > 0 || vaultedCount > 0 || creditEarned > 0,
  };
}

/** Human wording for the milestone comparison: "≈ 1.2 booster boxes or 9 tournament entries". */
export function milestoneText(r: MonthlyReport): string | null {
  if (r.resistedAmount <= 0) return null;
  const { boxes, entries, packs } = r.milestones;
  if (r.resistedAmount < ENTRY_PRICE) return `≈ ${packs} booster pack${packs === 1 ? '' : 's'}`;
  const b = boxes >= 0.1 ? `${boxes} booster box${boxes === 1 ? '' : 'es'}` : null;
  const e = `${entries} tournament entr${entries === 1 ? 'y' : 'ies'}`;
  return b ? `≈ ${b} or ${e}` : `≈ ${e}`;
}

export const parseMonth = (m: string): Date => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1);
};

export const monthTitle = (m: string): string =>
  parseMonth(m).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
