export type Category = 'singles' | 'sealed' | 'events';

export type TriggerTag = 'planned' | 'deal' | 'fomo' | 'tilt';

export type VaultStatus = 'locked' | 'unlocked' | 'resisted' | 'purchased';

export interface VaultItem {
  id: string;
  name: string;
  game?: string;
  price: number;
  category: Category;
  trigger: TriggerTag;
  reason: string;
  createdAt: number;
  unlockAt: number;
  status: VaultStatus;
  /** Timestamp of the resist/purchase decision, if any. */
  resolvedAt?: number;
}

export interface ExpenseItem {
  id: string;
  name: string;
  price: number;
  category: Category;
  trigger: TriggerTag;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  fromVault?: boolean;
  /** Portion of `price` paid with trade-in / sell credit (does not count against cash budget). */
  creditUsed?: number;
}

/** How category limits are set: fixed dollar amounts, or a percentage of the monthly limit. */
export type LimitMode = 'amount' | 'percent';

export interface BudgetConfig {
  monthlyLimit: number;
  /** Effective dollar limit per bucket (derived from `categoryPercents` in percent mode). */
  categoryLimits: Record<Category, number>;
  tradeInBalance: number;
  limitMode?: LimitMode;
  /** Share of `monthlyLimit` per bucket, 0–100. Used when `limitMode` is 'percent'. */
  categoryPercents?: Record<Category, number>;
}

export interface TradeInEntry {
  id: string;
  note: string;
  /** Positive = credit added (sold/traded in), negative = manual correction. */
  amount: number;
  createdAt: number;
}

export interface DeckCheckState {
  version: 1;
  vault: VaultItem[];
  expenses: ExpenseItem[];
  budget: BudgetConfig;
  tradeIns: TradeInEntry[];
  /** IDs of seeded sample records so they can be cleared in one tap. */
  sampleIds: string[];
}

export type TabId = 'vault' | 'budget' | 'insights' | 'settings';
