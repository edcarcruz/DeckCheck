/* Pure data model helpers (no browser APIs) — shared by the app and the sync Worker. */
import type {
  BudgetConfig,
  Category,
  DeckCheckState,
  ExpenseItem,
  TradeInEntry,
  TriggerTag,
  VaultItem,
  VaultStatus,
} from '../types/deckcheck';
import { CATEGORIES, COOLDOWN_DEFAULT_HOURS, HOUR_MS, TRIGGERS } from './constants';
import { roundMoney, uid } from './format';
import { normalizeBudget } from './calc';

export const DEFAULT_BUDGET: BudgetConfig = {
  monthlyLimit: 200,
  categoryLimits: { singles: 100, sealed: 60, events: 40 },
  tradeInBalance: 0,
  limitMode: 'amount',
};

export const createSampleState = (now = Date.now()): DeckCheckState => {
  const lockedId = uid();
  const resistedId = uid();
  const createdLocked = now - 14 * HOUR_MS - 23 * 60 * 1000;
  const createdResisted = now - 5 * 24 * HOUR_MS;
  const vault: VaultItem[] = [
    {
      id: lockedId,
      name: 'Alt-Art Secret Rare (Chase Single)',
      game: 'Pokémon TCG',
      price: 42,
      category: 'singles',
      trigger: 'fomo',
      reason: 'Saw three people pull it on stream last night and the price jumped. Feels like now or never.',
      createdAt: createdLocked,
      unlockAt: createdLocked + COOLDOWN_DEFAULT_HOURS * HOUR_MS,
      status: 'locked',
    },
    {
      id: resistedId,
      name: 'Set Booster Box — Launch Weekend',
      game: 'Magic: The Gathering',
      price: 139.99,
      category: 'sealed',
      trigger: 'fomo',
      reason: 'Everyone at the prerelease was cracking boxes. I don’t even draft this format.',
      createdAt: createdResisted,
      unlockAt: createdResisted + 72 * HOUR_MS,
      status: 'resisted',
      resolvedAt: createdResisted + 74 * HOUR_MS,
    },
  ];
  return {
    version: 1,
    vault,
    expenses: [],
    budget: { ...DEFAULT_BUDGET, categoryLimits: { ...DEFAULT_BUDGET.categoryLimits } },
    tradeIns: [],
    sampleIds: [lockedId, resistedId],
  };
};

export const createEmptyState = (): DeckCheckState => ({
  version: 1,
  vault: [],
  expenses: [],
  budget: { ...DEFAULT_BUDGET, categoryLimits: { ...DEFAULT_BUDGET.categoryLimits } },
  tradeIns: [],
  sampleIds: [],
});

/* ---------- validation / sanitising (used for load + import) ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const isCategory = (v: unknown): v is Category => CATEGORIES.includes(v as Category);
const isTrigger = (v: unknown): v is TriggerTag => TRIGGERS.includes(v as TriggerTag);
const STATUSES: VaultStatus[] = ['locked', 'unlocked', 'resisted', 'purchased'];
const isStatus = (v: unknown): v is VaultStatus => STATUSES.includes(v as VaultStatus);

const KINDS = ['credit', 'correction', 'spent', 'refund', 'opening'] as const;

/** Live-price fields are validated strictly: they come from imported files and synced devices. */
const sanitizeMarket = (raw: Record<string, unknown>): Partial<VaultItem> => {
  const id = typeof raw.tcgdexId === 'string' && /^[\w.\-]{1,40}$/.test(raw.tcgdexId) ? raw.tcgdexId : undefined;
  if (!id) return {};
  const price = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? roundMoney(v) : undefined);
  return {
    tcgdexId: id,
    variant: typeof raw.variant === 'string' && /^[\w\-]{1,40}$/.test(raw.variant) ? raw.variant : undefined,
    setName: typeof raw.setName === 'string' ? raw.setName.slice(0, 80) : undefined,
    imageUrl:
      typeof raw.imageUrl === 'string' && raw.imageUrl.startsWith('https://assets.tcgdex.net/') ? raw.imageUrl : undefined,
    initialPrice: price(raw.initialPrice),
    currentPrice: price(raw.currentPrice),
    lastPriceCheckAt: typeof raw.lastPriceCheckAt === 'number' ? raw.lastPriceCheckAt : undefined,
  };
};

const sanitizeVault = (raw: unknown): VaultItem | null => {
  if (!isObj(raw) || !isCategory(raw.category) || !isTrigger(raw.trigger) || !isStatus(raw.status)) {
    return null;
  }
  const name = str(raw.name).trim();
  if (!name) return null;
  const createdAt = num(raw.createdAt, Date.now());
  return {
    id: str(raw.id) || uid(),
    name,
    game: typeof raw.game === 'string' && raw.game.trim() ? raw.game.trim() : undefined,
    price: roundMoney(Math.max(0, num(raw.price))),
    category: raw.category,
    trigger: raw.trigger,
    reason: str(raw.reason),
    createdAt,
    unlockAt: num(raw.unlockAt, createdAt + COOLDOWN_DEFAULT_HOURS * HOUR_MS),
    status: raw.status,
    resolvedAt: typeof raw.resolvedAt === 'number' ? raw.resolvedAt : undefined,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
    ...sanitizeMarket(raw),
  };
};

const sanitizeExpense = (raw: unknown): ExpenseItem | null => {
  if (!isObj(raw) || !isCategory(raw.category) || !isTrigger(raw.trigger)) return null;
  const name = str(raw.name).trim();
  const date = str(raw.date);
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const price = roundMoney(Math.max(0, num(raw.price)));
  return {
    id: str(raw.id) || uid(),
    name,
    price,
    category: raw.category,
    trigger: raw.trigger,
    date,
    fromVault: raw.fromVault === true ? true : undefined,
    creditUsed:
      typeof raw.creditUsed === 'number' && raw.creditUsed > 0
        ? roundMoney(Math.min(price, raw.creditUsed))
        : undefined,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
  };
};

const sanitizeTradeIn = (raw: unknown): TradeInEntry | null => {
  if (!isObj(raw)) return null;
  const amount = num(raw.amount, NaN);
  if (!Number.isFinite(amount) || amount === 0) return null;
  return {
    id: str(raw.id) || uid(),
    note: str(raw.note, 'Trade-in'),
    amount: roundMoney(amount),
    createdAt: num(raw.createdAt, Date.now()),
    kind: KINDS.find((k) => k === raw.kind),
  };
};

/** Validates arbitrary JSON into a DeckCheckState. Throws with a readable message if unusable. */
export const parseState = (raw: unknown): DeckCheckState => {
  if (!isObj(raw)) throw new Error('Backup file is not a JSON object.');
  const data = isObj(raw.data) && raw.app === 'DeckCheck' ? raw.data : raw;
  if (!isObj(data)) throw new Error('Backup file has no data.');
  if (data.version !== 1) throw new Error('Unsupported backup version.');
  if (!Array.isArray(data.vault) || !Array.isArray(data.expenses) || !isObj(data.budget)) {
    throw new Error('Backup is missing vault, expenses, or budget.');
  }
  const b = data.budget;
  const limits = isObj(b.categoryLimits) ? b.categoryLimits : {};
  const pcts = isObj(b.categoryPercents) ? b.categoryPercents : null;
  const pct = (v: unknown) => Math.min(100, Math.max(0, num(v)));
  const deleted: Record<string, number> = {};
  if (isObj(data.deleted)) {
    for (const [id, t] of Object.entries(data.deleted)) if (typeof t === 'number') deleted[id] = t;
  }
  const state: DeckCheckState = {
    version: 1,
    deleted,
    budgetUpdatedAt: typeof data.budgetUpdatedAt === 'number' ? data.budgetUpdatedAt : undefined,
    vault: data.vault.map(sanitizeVault).filter((v): v is VaultItem => v !== null),
    expenses: data.expenses.map(sanitizeExpense).filter((e): e is ExpenseItem => e !== null),
    budget: {
      monthlyLimit: Math.max(0, num(b.monthlyLimit, DEFAULT_BUDGET.monthlyLimit)),
      categoryLimits: {
        singles: Math.max(0, num(limits.singles, DEFAULT_BUDGET.categoryLimits.singles)),
        sealed: Math.max(0, num(limits.sealed, DEFAULT_BUDGET.categoryLimits.sealed)),
        events: Math.max(0, num(limits.events, DEFAULT_BUDGET.categoryLimits.events)),
      },
      tradeInBalance: roundMoney(Math.max(0, num(b.tradeInBalance))),
      limitMode: b.limitMode === 'percent' ? 'percent' : 'amount',
      categoryPercents: pcts
        ? { singles: pct(pcts.singles), sealed: pct(pcts.sealed), events: pct(pcts.events) }
        : undefined,
    },
    tradeIns: Array.isArray(data.tradeIns)
      ? data.tradeIns.map(sanitizeTradeIn).filter((t): t is TradeInEntry => t !== null)
      : [],
    sampleIds: Array.isArray(data.sampleIds)
      ? data.sampleIds.filter((s): s is string => typeof s === 'string')
      : [],
  };
  return { ...state, budget: normalizeBudget(state.budget) };
};

