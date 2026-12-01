/*
 * Device sync: record-level merge shared by the app and the Cloudflare Worker.
 * - Vault items and expenses: newest `updatedAt` wins per record.
 * - Trade-in entries are append-only; the credit balance is recomputed from them.
 * - Deletions are kept as tombstones so they propagate instead of reappearing.
 * - Limits (monthly / category / mode) are last-writer-wins via `budgetUpdatedAt`.
 * No browser APIs here.
 */
import type {
  BudgetConfig,
  DeckCheckState,
  ExpenseItem,
  TradeInEntry,
  VaultItem,
  VaultStatus,
} from '../types/deckcheck';
import { normalizeBudget } from './calc';
import { roundMoney, uid } from './format';

const STATUS_RANK: Record<VaultStatus, number> = { locked: 0, unlocked: 1, resisted: 2, purchased: 2 };

const vaultTime = (v: VaultItem) => v.updatedAt ?? v.resolvedAt ?? v.createdAt;
const expenseTime = (e: ExpenseItem) => e.updatedAt ?? 0;

function mergeById<T extends { id: string }>(
  a: T[],
  b: T[],
  deleted: Record<string, number>,
  pick: (x: T, y: T) => T,
): T[] {
  const map = new Map<string, T>();
  for (const item of [...a, ...b]) {
    if (deleted[item.id] !== undefined) continue;
    const prev = map.get(item.id);
    map.set(item.id, prev ? pick(prev, item) : item);
  }
  return [...map.values()];
}

/** Picks the winning copy, then keeps whichever price reading is newer (price checks aren't edits). */
const pickVault = (x: VaultItem, y: VaultItem): VaultItem => {
  const w = pickVaultBase(x, y);
  const l = w === x ? y : x;
  return (l.lastPriceCheckAt ?? 0) > (w.lastPriceCheckAt ?? 0)
    ? { ...w, currentPrice: l.currentPrice, lastPriceCheckAt: l.lastPriceCheckAt }
    : w;
};

const pickVaultBase = (x: VaultItem, y: VaultItem): VaultItem => {
  const tx = vaultTime(x);
  const ty = vaultTime(y);
  if (tx !== ty) return tx > ty ? x : y;
  // Same edit time: the further-along status wins (e.g. auto-unlock vs. still-locked copy).
  return STATUS_RANK[y.status] > STATUS_RANK[x.status] ? y : x;
};

const pickExpense = (x: ExpenseItem, y: ExpenseItem): ExpenseItem => (expenseTime(y) > expenseTime(x) ? y : x);
const pickFirst = <T>(x: T): T => x;

export const tradeInSum = (entries: TradeInEntry[]): number => roundMoney(entries.reduce((s, t) => s + t.amount, 0));

const budgetLimits = (b: BudgetConfig) => ({
  monthlyLimit: b.monthlyLimit,
  categoryLimits: b.categoryLimits,
  limitMode: b.limitMode,
  categoryPercents: b.categoryPercents,
});

/** Merges two copies of the app state. Commutative, so either side can run it. */
export function mergeStates(a: DeckCheckState, b: DeckCheckState): DeckCheckState {
  const deleted: Record<string, number> = { ...(a.deleted ?? {}) };
  for (const [id, t] of Object.entries(b.deleted ?? {})) deleted[id] = Math.max(deleted[id] ?? 0, t);

  const vault = mergeById(a.vault, b.vault, deleted, pickVault).sort(
    (x, y) => y.createdAt - x.createdAt || x.id.localeCompare(y.id),
  );
  const expenses = mergeById(a.expenses, b.expenses, deleted, pickExpense).sort(
    (x, y) => y.date.localeCompare(x.date) || expenseTime(y) - expenseTime(x) || x.id.localeCompare(y.id),
  );
  const tradeIns = mergeById(a.tradeIns, b.tradeIns, deleted, pickFirst).sort(
    (x, y) => y.createdAt - x.createdAt || x.id.localeCompare(y.id),
  );

  const ta = a.budgetUpdatedAt ?? 0;
  const tb = b.budgetUpdatedAt ?? 0;
  const winner = tb > ta ? b : ta > tb ? a : JSON.stringify(budgetLimits(b.budget)) > JSON.stringify(budgetLimits(a.budget)) ? b : a;
  const budget = normalizeBudget({
    ...winner.budget,
    tradeInBalance: Math.max(0, tradeInSum(tradeIns)),
  });

  const present = new Set([...vault.map((v) => v.id), ...expenses.map((e) => e.id)]);
  const sampleIds = [...new Set([...a.sampleIds, ...b.sampleIds])].filter((id) => present.has(id)).sort();

  const sortedDeleted = Object.fromEntries(Object.entries(deleted).sort(([x], [y]) => x.localeCompare(y)));

  return {
    version: 1,
    vault,
    expenses,
    budget,
    tradeIns,
    sampleIds,
    deleted: sortedDeleted,
    budgetUpdatedAt: Math.max(ta, tb) || undefined,
  };
}

/**
 * Compares state before/after a local edit and stamps what changed:
 * edited or new records get `updatedAt`, removed records get a tombstone,
 * and limit changes bump `budgetUpdatedAt`.
 */
export function stampChanges(prev: DeckCheckState, next: DeckCheckState, now = Date.now()): DeckCheckState {
  if (prev === next) return next;
  const prevVault = new Map(prev.vault.map((v) => [v.id, v]));
  const prevExp = new Map(prev.expenses.map((e) => [e.id, e]));
  const vault = next.vault.map((v) => (prevVault.get(v.id) === v ? v : { ...v, updatedAt: now }));
  const expenses = next.expenses.map((e) => (prevExp.get(e.id) === e ? e : { ...e, updatedAt: now }));

  const deleted = { ...(next.deleted ?? prev.deleted ?? {}) };
  const nextIds = new Set([...next.vault, ...next.expenses, ...next.tradeIns].map((r) => r.id));
  for (const r of [...prev.vault, ...prev.expenses, ...prev.tradeIns]) {
    if (!nextIds.has(r.id)) deleted[r.id] = now;
  }

  const limitsChanged = JSON.stringify(budgetLimits(prev.budget)) !== JSON.stringify(budgetLimits(next.budget));
  return {
    ...next,
    vault,
    expenses,
    deleted,
    budgetUpdatedAt: limitsChanged ? now : (next.budgetUpdatedAt ?? prev.budgetUpdatedAt),
  };
}

/** Makes the credit history explain the current balance before the first sync. */
export function prepareForSync(state: DeckCheckState, now = Date.now()): DeckCheckState {
  const diff = roundMoney(state.budget.tradeInBalance - tradeInSum(state.tradeIns));
  if (Math.abs(diff) < 0.01) return state;
  const entry: TradeInEntry = { id: uid(), note: 'Opening balance', amount: diff, createdAt: now, kind: 'opening' };
  return { ...state, tradeIns: [entry, ...state.tradeIns] };
}

/** Stable string for "did anything change?" checks. */
export const fingerprint = (s: DeckCheckState): string => JSON.stringify(mergeStates(s, s));

/* ---------------- Sync codes ---------------- */

/** No 0/O, 1/I/L to keep codes easy to read and type. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 20;
export const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export const normalizeCode = (raw: string): string =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

export const isValidCode = (code: string): boolean => CODE_PATTERN.test(code);

/**
 * Pulls a sync code out of scanned QR text: either a join link (`…/#sync=CODE`) or a bare code. Anything else
 * (a website, a Wi-Fi code, a random sentence) returns null so stray QR codes are never mistaken for a code.
 */
export const extractSyncCode = (text: string): string | null => {
  const t = text.trim();
  const fromLink = t.match(/[#&?]sync=([A-Za-z0-9-]+)/);
  if (!fromLink && !/^[A-Za-z0-9\- ]+$/.test(t)) return null;
  const code = normalizeCode(fromLink ? fromLink[1] : t);
  return isValidCode(code) ? code : null;
};

export const formatCode = (code: string): string => code.match(/.{1,4}/g)?.join('-') ?? code;

/** Random sync code (~99 bits). Uses rejection sampling so every character is equally likely. */
export const generateCode = (): string => {
  const out: string[] = [];
  const limit = 256 - (256 % CODE_ALPHABET.length);
  while (out.length < CODE_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    for (const b of bytes) {
      if (b < limit && out.length < CODE_LENGTH) out.push(CODE_ALPHABET[b % CODE_ALPHABET.length]);
    }
  }
  return out.join('');
};
