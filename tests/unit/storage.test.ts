import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY } from '../../src/utils/constants';
import { buildBackup, loadState, saveState } from '../../src/utils/storage';
import { parseState } from '../../src/utils/schema';
import { expense, state, vault } from './helpers';

class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe('localStorage persistence', () => {
  let store: MemoryStorage;
  beforeEach(() => {
    store = new MemoryStorage();
    vi.stubGlobal('localStorage', store);
  });

  it('uses the versioned key deckcheck_v1', () => {
    expect(STORAGE_KEY).toBe('deckcheck_v1');
  });

  it('seeds demo data on a first visit', () => {
    const s = loadState();
    expect(s.vault).toHaveLength(2);
    expect(s.sampleIds).toHaveLength(2);
  });

  it('round-trips what was saved', () => {
    const s = state({ vault: [vault()], expenses: [expense()] });
    saveState(s);
    expect(store.getItem(STORAGE_KEY)).toBeTruthy();
    const back = loadState();
    expect(back.vault[0].name).toBe('Test card');
    expect(back.expenses[0].price).toBe(15);
  });

  it('falls back to demo data if the saved value is corrupt', () => {
    store.setItem(STORAGE_KEY, '{not json');
    expect(loadState().vault).toHaveLength(2);
  });

  it('survives storage that throws (private mode / quota)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(() => saveState(state())).not.toThrow();
    expect(loadState().vault).toHaveLength(2);
  });

  it('exports a backup that imports back to the same data', () => {
    const s = state({ vault: [vault({ price: 42 })], expenses: [expense({ price: 9.5 })] });
    const file = JSON.parse(JSON.stringify(buildBackup(s)));
    expect(file.app).toBe('DeckCheck');
    expect(file.storageKey).toBe('deckcheck_v1');
    const restored = parseState(file);
    expect(restored.vault[0].price).toBe(42);
    expect(restored.expenses[0].price).toBe(9.5);
  });
});
