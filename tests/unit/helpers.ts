import type { DeckCheckState, ExpenseItem, TradeInEntry, VaultItem } from '../../src/types/deckcheck';
import { createEmptyState } from '../../src/utils/schema';

export const vault = (o: Partial<VaultItem> = {}): VaultItem => ({
  id: 'v1',
  name: 'Test card',
  price: 10,
  category: 'singles',
  trigger: 'fomo',
  reason: 'private note',
  createdAt: 1_000,
  unlockAt: 2_000,
  status: 'locked',
  ...o,
});

export const expense = (o: Partial<ExpenseItem> = {}): ExpenseItem => ({
  id: 'e1',
  name: 'Entry',
  price: 15,
  category: 'events',
  trigger: 'planned',
  date: '2026-11-01',
  ...o,
});

export const tradeIn = (o: Partial<TradeInEntry> = {}): TradeInEntry => ({
  id: 't1',
  note: 'sold binder',
  amount: 20,
  createdAt: 1_000,
  kind: 'credit',
  ...o,
});

export const state = (o: Partial<DeckCheckState> = {}): DeckCheckState => ({ ...createEmptyState(), ...o });

/** Local-time timestamp at noon, so month boundaries behave the same in every timezone. */
export const at = (y: number, month1: number, day: number): number => new Date(y, month1 - 1, day, 12).getTime();
