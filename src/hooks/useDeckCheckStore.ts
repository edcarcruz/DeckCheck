import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BudgetConfig,
  Category,
  DeckCheckState,
  ExpenseItem,
  LimitMode,
  TriggerTag,
  VaultItem,
} from '../types/deckcheck';
import { HOUR_MS } from '../utils/constants';
import { roundMoney, todayISO, uid } from '../utils/format';
import { createEmptyState, createSampleState, loadState, saveState } from '../utils/storage';
import { normalizeBudget, percentsFromLimits, summarize } from '../utils/calc';
import { fingerprint, mergeStates, stampChanges } from '../utils/sync';
import { fetchCurrentPrice } from '../utils/tcgdex';

export interface NewVaultInput {
  name: string;
  game?: string;
  price: number;
  category: Category;
  trigger: TriggerTag;
  reason: string;
  cooldownHours: number;
  /** Set when the item was picked from the TCGdex card search. */
  market?: {
    tcgdexId: string;
    variant: string;
    setName: string;
    imageUrl?: string;
    /** USD market price at the time of vaulting. */
    price: number;
  };
}

export const PRICE_STALE_MS = 24 * HOUR_MS;
const PRICE_RETRY_MS = 15 * 60 * 1000;

export interface NewExpenseInput {
  name: string;
  price: number;
  category: Category;
  trigger: TriggerTag;
  date: string;
}

/** Applies trade-in credit (if requested) and returns the expense + updated state pieces. */
const applyPurchase = (
  state: DeckCheckState,
  input: Omit<ExpenseItem, 'id' | 'creditUsed'>,
  useCredit: boolean,
): DeckCheckState => {
  const credit = useCredit ? roundMoney(Math.min(state.budget.tradeInBalance, input.price)) : 0;
  const expense: ExpenseItem = { ...input, id: uid(), creditUsed: credit > 0 ? credit : undefined };
  return {
    ...state,
    expenses: [expense, ...state.expenses],
    budget: { ...state.budget, tradeInBalance: roundMoney(state.budget.tradeInBalance - credit) },
    tradeIns:
      credit > 0
        ? [{ id: uid(), note: `Applied to ${input.name}`, amount: -credit, createdAt: Date.now(), kind: 'spent' as const }, ...state.tradeIns]
        : state.tradeIns,
  };
};

export function useDeckCheckStore() {
  const [state, setState] = useState<DeckCheckState>(loadState);

  /** Applies a local edit and stamps changed records so they merge correctly across devices. */
  const commit = useCallback((fn: (s: DeckCheckState) => DeckCheckState) => {
    setState((s) => stampChanges(s, fn(s)));
  }, []);

  // Persist every change.
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Flip locked → unlocked once cooldowns expire (checked every second).
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      setState((s) =>
        s.vault.some((v) => v.status === 'locked' && v.unlockAt <= now)
          ? {
              ...s,
              vault: s.vault.map((v) =>
                v.status === 'locked' && v.unlockAt <= now ? { ...v, status: 'unlocked' } : v,
              ),
            }
          : s,
      );
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Keep multiple open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === 'deckcheck_v1') setState(loadState());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const summary = useMemo(() => summarize(state), [state]);

  /* ---------------- Vault ---------------- */

  const addVaultItem = useCallback((input: NewVaultInput) => {
    const createdAt = Date.now();
    const item: VaultItem = {
      id: uid(),
      name: input.name.trim(),
      game: input.game?.trim() || undefined,
      price: roundMoney(input.price),
      category: input.category,
      trigger: input.trigger,
      reason: input.reason.trim(),
      createdAt,
      unlockAt: createdAt + input.cooldownHours * HOUR_MS,
      status: 'locked',
      ...(input.market
        ? {
            tcgdexId: input.market.tcgdexId,
            variant: input.market.variant,
            setName: input.market.setName || undefined,
            imageUrl: input.market.imageUrl,
            initialPrice: roundMoney(input.market.price),
            currentPrice: roundMoney(input.market.price),
            lastPriceCheckAt: createdAt,
          }
        : {}),
    };
    commit((s) => ({ ...s, vault: [item, ...s.vault] }));
  }, [commit]);

  /** Dev / demo helper: shifts an item's timeline back so the cooldown elapses faster. */
  const fastForward = useCallback((id: string, hours = 48) => {
    const shift = hours * HOUR_MS;
    commit((s) => ({
      ...s,
      vault: s.vault.map((v) => {
        if (v.id !== id || v.status !== 'locked') return v;
        const unlockAt = v.unlockAt - shift;
        return {
          ...v,
          createdAt: v.createdAt - shift,
          unlockAt,
          status: unlockAt <= Date.now() ? 'unlocked' : 'locked',
        };
      }),
    }));
  }, [commit]);

  const resistItem = useCallback((id: string) => {
    commit((s) => ({
      ...s,
      vault: s.vault.map((v) =>
        v.id === id && v.status === 'unlocked' ? { ...v, status: 'resisted', resolvedAt: Date.now() } : v,
      ),
    }));
  }, [commit]);

  const purchaseItem = useCallback((id: string, useCredit: boolean) => {
    commit((s) => {
      const item = s.vault.find((v) => v.id === id);
      if (!item || item.status !== 'unlocked') return s;
      const next = applyPurchase(
        s,
        {
          name: item.name,
          price: item.price,
          category: item.category,
          trigger: item.trigger,
          date: todayISO(),
          fromVault: true,
        },
        useCredit,
      );
      return {
        ...next,
        vault: next.vault.map((v) => (v.id === id ? { ...v, status: 'purchased', resolvedAt: Date.now() } : v)),
      };
    });
  }, [commit]);

  const deleteVaultItem = useCallback((id: string) => {
    commit((s) => ({
      ...s,
      vault: s.vault.filter((v) => v.id !== id),
      sampleIds: s.sampleIds.filter((x) => x !== id),
    }));
  }, [commit]);

  /* ---------------- Expenses ---------------- */

  const addExpense = useCallback((input: NewExpenseInput, useCredit: boolean) => {
    commit((s) =>
      applyPurchase(
        s,
        {
          name: input.name.trim(),
          price: roundMoney(input.price),
          category: input.category,
          trigger: input.trigger,
          date: input.date,
        },
        useCredit,
      ),
    );
  }, [commit]);

  /** Deletes an expense and refunds any trade-in credit it consumed. */
  const deleteExpense = useCallback((id: string) => {
    commit((s) => {
      const exp = s.expenses.find((e) => e.id === id);
      if (!exp) return s;
      const refund = exp.creditUsed ?? 0;
      return {
        ...s,
        expenses: s.expenses.filter((e) => e.id !== id),
        sampleIds: s.sampleIds.filter((x) => x !== id),
        budget: { ...s.budget, tradeInBalance: roundMoney(s.budget.tradeInBalance + refund) },
        tradeIns:
          refund > 0
            ? [{ id: uid(), note: `Refund: removed ${exp.name}`, amount: refund, createdAt: Date.now(), kind: 'refund' as const }, ...s.tradeIns]
            : s.tradeIns,
      };
    });
  }, [commit]);

  /* ---------------- Budget ---------------- */

  const setMonthlyLimit = useCallback((monthlyLimit: number) => {
    commit((s) => ({
      ...s,
      budget: normalizeBudget({ ...s.budget, monthlyLimit: roundMoney(Math.max(0, monthlyLimit)) }),
    }));
  }, [commit]);

  /** Sets one bucket's share of the monthly limit (percent mode). */
  const setCategoryPercent = useCallback((category: Category, value: number) => {
    commit((s) => {
      const base = s.budget.categoryPercents ?? percentsFromLimits(s.budget.monthlyLimit, s.budget.categoryLimits);
      const pct = Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
      return {
        ...s,
        budget: normalizeBudget({ ...s.budget, limitMode: 'percent', categoryPercents: { ...base, [category]: pct } }),
      };
    });
  }, [commit]);

  /** Switches between dollar and percentage limits, converting the current values so nothing jumps. */
  const setLimitMode = useCallback((mode: LimitMode) => {
    commit((s) => {
      if ((s.budget.limitMode ?? 'amount') === mode) return s;
      if (mode === 'percent') {
        return {
          ...s,
          budget: normalizeBudget({
            ...s.budget,
            limitMode: 'percent',
            categoryPercents: percentsFromLimits(s.budget.monthlyLimit, s.budget.categoryLimits),
          }),
        };
      }
      return { ...s, budget: { ...s.budget, limitMode: 'amount' } };
    });
  }, [commit]);

  /** Saves the whole limits panel in one step. */
  const saveLimits = useCallback(
    (input: {
      monthlyLimit: number;
      limitMode: LimitMode;
      categoryLimits: Record<Category, number>;
      categoryPercents: Record<Category, number>;
    }) => {
      commit((s) => ({
        ...s,
        budget: normalizeBudget({
          ...s.budget,
          monthlyLimit: roundMoney(Math.max(0, input.monthlyLimit)),
          limitMode: input.limitMode,
          categoryLimits: input.categoryLimits,
          categoryPercents: input.limitMode === 'percent' ? input.categoryPercents : s.budget.categoryPercents,
        }),
      }));
    },
    [],
  );

  const setCategoryLimit = useCallback((category: Category, value: number) => {
    commit((s) => ({
      ...s,
      budget: {
        ...s.budget,
        limitMode: 'amount',
        categoryLimits: { ...s.budget.categoryLimits, [category]: roundMoney(Math.max(0, value)) },
      },
    }));
  }, [commit]);

  /** Adds (positive) or removes (negative) trade-in / sell credit. Balance never drops below zero. */
  const adjustTradeIn = useCallback((amount: number, note: string) => {
    commit((s) => {
      const nextBalance = roundMoney(Math.max(0, s.budget.tradeInBalance + amount));
      const applied = roundMoney(nextBalance - s.budget.tradeInBalance);
      if (applied === 0) return s;
      return {
        ...s,
        budget: { ...s.budget, tradeInBalance: nextBalance },
        tradeIns: [
          {
            id: uid(),
            note: note.trim() || (applied > 0 ? 'Trade-in credit' : 'Correction'),
            amount: applied,
            createdAt: Date.now(),
            kind: applied > 0 ? ('credit' as const) : ('correction' as const),
          },
          ...s.tradeIns,
        ],
      };
    });
  }, [commit]);

  const updateBudget = useCallback((patch: Partial<BudgetConfig>) => {
    commit((s) => ({ ...s, budget: { ...s.budget, ...patch } }));
  }, [commit]);

  /* ---------------- Data management ---------------- */

  const clearSampleData = useCallback(() => {
    commit((s) => {
      const ids = new Set(s.sampleIds);
      return {
        ...s,
        vault: s.vault.filter((v) => !ids.has(v.id)),
        expenses: s.expenses.filter((e) => !ids.has(e.id)),
        sampleIds: [],
      };
    });
  }, [commit]);

  const loadSampleData = useCallback(() => {
    commit((s) => {
      const sample = createSampleState();
      return {
        ...s,
        vault: [...sample.vault, ...s.vault],
        sampleIds: [...s.sampleIds, ...sample.sampleIds],
      };
    });
  }, [commit]);

  /* ---------------- Live prices (TCGdex) ---------------- */

  const stateRef = useRef(state);
  stateRef.current = state;
  const lastAttempt = useRef(new Map<string, number>());

  /** Re-checks one vaulted card's market price. Silent on failure (offline, rate limit, card removed). */
  const refreshPrice = useCallback(async (id: string): Promise<void> => {
    const item = stateRef.current.vault.find((v) => v.id === id);
    if (!item?.tcgdexId) return;
    lastAttempt.current.set(id, Date.now());
    try {
      const price = await fetchCurrentPrice(item.tcgdexId, item.variant);
      if (price === null) return;
      // Not a user edit, so this deliberately isn't stamped: it must never overrule a decision made on another device.
      setState((s) => ({
        ...s,
        vault: s.vault.map((v) =>
          v.id === id ? { ...v, currentPrice: price, lastPriceCheckAt: Date.now() } : v,
        ),
      }));
    } catch {
      /* try again next time */
    }
  }, []);

  /** Refreshes active vault cards whose last price check is over 24 hours old. */
  const refreshStalePrices = useCallback(async (): Promise<void> => {
    const now = Date.now();
    const due = stateRef.current.vault.filter(
      (v) =>
        (v.status === 'locked' || v.status === 'unlocked') &&
        v.tcgdexId &&
        now - (v.lastPriceCheckAt ?? 0) > PRICE_STALE_MS &&
        now - (lastAttempt.current.get(v.id) ?? 0) > PRICE_RETRY_MS,
    );
    for (const v of due) await refreshPrice(v.id);
  }, [refreshPrice]);

  const resetAll = useCallback(() => commit(() => createEmptyState()), [commit]);
  const replaceState = useCallback((next: DeckCheckState) => commit(() => next), [commit]);

  /* ---------------- Sync ---------------- */

  /** Merges state received from another device. Not stamped: these aren't local edits. */
  const applyRemote = useCallback((remote: DeckCheckState) => {
    setState((s) => {
      const merged = mergeStates(s, remote);
      return fingerprint(merged) === fingerprint(s) ? s : merged;
    });
  }, []);

  /** Before joining sync: drop this device's demo items without deleting them elsewhere. */
  const dropLocalSamples = useCallback(() => {
    setState((s) => {
      const ids = new Set(s.sampleIds);
      return {
        ...s,
        vault: s.vault.filter((v) => !ids.has(v.id)),
        expenses: s.expenses.filter((e) => !ids.has(e.id)),
        sampleIds: [],
      };
    });
  }, []);

  return {
    state,
    summary,
    addVaultItem,
    fastForward,
    resistItem,
    purchaseItem,
    deleteVaultItem,
    addExpense,
    deleteExpense,
    setMonthlyLimit,
    setCategoryLimit,
    setCategoryPercent,
    setLimitMode,
    saveLimits,
    adjustTradeIn,
    updateBudget,
    clearSampleData,
    loadSampleData,
    resetAll,
    replaceState,
    applyRemote,
    dropLocalSamples,
    refreshPrice,
    refreshStalePrices,
  };
}

export type DeckCheckStore = ReturnType<typeof useDeckCheckStore>;
