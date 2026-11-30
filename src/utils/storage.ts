import type { DeckCheckState } from '../types/deckcheck';
import { STORAGE_KEY } from './constants';
import { createSampleState, parseState } from './schema';

export { DEFAULT_BUDGET, createEmptyState, createSampleState, parseState } from './schema';

export const loadState = (): DeckCheckState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSampleState();
    return parseState(JSON.parse(raw));
  } catch {
    return createSampleState();
  }
};

export const saveState = (state: DeckCheckState): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Storage full or blocked (private mode): app keeps working in memory. */
  }
};

export const buildBackup = (state: DeckCheckState) => ({
  app: 'DeckCheck',
  storageKey: STORAGE_KEY,
  exportedAt: new Date().toISOString(),
  data: state,
});
