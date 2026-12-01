import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  extractSyncCode,
  fingerprint,
  formatCode,
  generateCode,
  isValidCode,
  mergeStates,
  normalizeCode,
  prepareForSync,
  stampChanges,
  tradeInSum,
} from '../../src/utils/sync';
import { expense, state, tradeIn, vault } from './helpers';

const base = () => stampChanges(state(), state({ vault: [vault({ id: 'v1', status: 'unlocked' })], expenses: [expense()] }), 5_000);

describe('mergeStates', () => {
  it('is commutative and idempotent', () => {
    const a = stampChanges(base(), { ...base(), vault: [] }, 6_000);
    const b = stampChanges(base(), { ...base(), expenses: [expense({ id: 'e2', name: 'Sleeves' })] }, 7_000);
    expect(JSON.stringify(mergeStates(a, b))).toBe(JSON.stringify(mergeStates(b, a)));
    const m = mergeStates(a, b);
    expect(JSON.stringify(mergeStates(m, m))).toBe(JSON.stringify(m));
    expect(fingerprint(m)).toBe(fingerprint(mergeStates(m, a)));
  });

  it('combines edits made offline on two devices', () => {
    const start = base();
    const phone = stampChanges(
      start,
      {
        ...start,
        vault: start.vault.map((v) => ({ ...v, status: 'resisted' as const })),
        tradeIns: [tradeIn({ id: 't1', amount: 20, createdAt: 6_000 })],
        budget: { ...start.budget, tradeInBalance: 20 },
      },
      6_000,
    );
    const tablet = stampChanges(
      start,
      { ...start, expenses: [expense({ id: 'e2', name: 'Sleeves', price: 12 })], budget: { ...start.budget, monthlyLimit: 300 } },
      7_000,
    );
    const merged = mergeStates(phone, tablet);
    expect(merged.vault[0].status).toBe('resisted'); // phone's decision
    expect(merged.expenses.map((e) => e.id)).toEqual(['e2']); // tablet deleted e1 and added e2
    expect(merged.budget.monthlyLimit).toBe(300); // tablet's limit change
    expect(merged.budget.tradeInBalance).toBe(20); // phone's credit
  });

  it('keeps the newest edit of a record and never lets a stale copy undo it', () => {
    const start = base();
    const newer = stampChanges(start, { ...start, vault: start.vault.map((v) => ({ ...v, name: 'Renamed' })) }, 9_000);
    expect(mergeStates(newer, start).vault[0].name).toBe('Renamed');
    expect(mergeStates(start, newer).vault[0].name).toBe('Renamed');
  });

  it('propagates deletions via tombstones so deleted items do not come back', () => {
    const start = base();
    const deleted = stampChanges(start, { ...start, expenses: [] }, 8_000);
    expect(deleted.deleted?.e1).toBe(8_000);
    expect(mergeStates(deleted, start).expenses).toHaveLength(0);
    expect(mergeStates(start, deleted).expenses).toHaveLength(0);
  });

  it('an automatic unlock beats a stale locked copy with the same timestamp', () => {
    const locked = state({ vault: [vault({ status: 'locked' })] });
    const unlocked = state({ vault: [vault({ status: 'unlocked' })] });
    expect(mergeStates(locked, unlocked).vault[0].status).toBe('unlocked');
    expect(mergeStates(unlocked, locked).vault[0].status).toBe('unlocked');
  });

  it('keeps a newer price check even when the other copy wins on status', () => {
    const card = vault({ status: 'unlocked', tcgdexId: 'a-1', initialPrice: 10, currentPrice: 10, lastPriceCheckAt: 100, updatedAt: 50 });
    const phone = state({ vault: [{ ...card, currentPrice: 8, lastPriceCheckAt: 300 }] });
    const tablet = state({ vault: [{ ...card, status: 'resisted', resolvedAt: 200, updatedAt: 200 }] });
    const a = mergeStates(phone, tablet);
    expect(a.vault[0].status).toBe('resisted'); // the decision wins...
    expect(a.vault[0].currentPrice).toBe(8); // ...but the fresher price is kept
    expect(JSON.stringify(a)).toBe(JSON.stringify(mergeStates(tablet, phone)));
  });

  it('treats trade-in entries as an append-only log and recomputes the balance', () => {
    const a = state({ tradeIns: [tradeIn({ id: 'x', amount: 30 })] });
    const b = state({ tradeIns: [tradeIn({ id: 'y', amount: 25, createdAt: 2_000 }), tradeIn({ id: 'z', amount: -10, createdAt: 3_000, kind: 'spent' })] });
    const m = mergeStates(a, b);
    expect(m.tradeIns).toHaveLength(3);
    expect(m.budget.tradeInBalance).toBe(45);
    expect(tradeInSum(m.tradeIns)).toBe(45);
  });

  it('never lets the credit balance go negative', () => {
    const m = mergeStates(state({ tradeIns: [tradeIn({ amount: -5, kind: 'correction' })] }), state());
    expect(m.budget.tradeInBalance).toBe(0);
  });

  it('resolves limit edits last-writer-wins', () => {
    const a = state({ budget: { ...state().budget, monthlyLimit: 250 }, budgetUpdatedAt: 100 });
    const b = state({ budget: { ...state().budget, monthlyLimit: 400 }, budgetUpdatedAt: 200 });
    expect(mergeStates(a, b).budget.monthlyLimit).toBe(400);
    expect(mergeStates(b, a).budget.monthlyLimit).toBe(400);
  });

  it('drops sample ids whose records no longer exist', () => {
    const m = mergeStates(state({ vault: [vault({ id: 's1' })], sampleIds: ['s1', 'gone'] }), state());
    expect(m.sampleIds).toEqual(['s1']);
  });
});

describe('stampChanges', () => {
  it('stamps only new or edited records, tombstones removals, and tracks limit edits', () => {
    const prev = state({ vault: [vault({ id: 'keep' }), vault({ id: 'edit' }), vault({ id: 'drop' })] });
    const keep = prev.vault[0];
    const next = { ...prev, vault: [keep, { ...prev.vault[1], name: 'x' }, vault({ id: 'new' })], budget: { ...prev.budget, monthlyLimit: 999 } };
    const out = stampChanges(prev, next, 42);
    const byId = Object.fromEntries(out.vault.map((v) => [v.id, v]));
    expect(byId.keep.updatedAt).toBeUndefined();
    expect(byId.edit.updatedAt).toBe(42);
    expect(byId.new.updatedAt).toBe(42);
    expect(out.deleted?.drop).toBe(42);
    expect(out.budgetUpdatedAt).toBe(42);
  });

  it('leaves an unchanged state untouched', () => {
    const s = base();
    expect(stampChanges(s, s, 99)).toBe(s);
  });
});

describe('prepareForSync', () => {
  it('adds an opening-balance entry when the credit history does not explain the balance', () => {
    const s = state({ budget: { ...state().budget, tradeInBalance: 18 } });
    const out = prepareForSync(s, 1);
    expect(out.tradeIns).toHaveLength(1);
    expect(out.tradeIns[0]).toMatchObject({ amount: 18, kind: 'opening' });
    expect(prepareForSync(out, 2)).toBe(out); // already explained: no change
  });
});

describe('sync codes', () => {
  it('generates 20 characters from the unambiguous alphabet', () => {
    const codes = new Set(Array.from({ length: 200 }, generateCode));
    expect(codes.size).toBe(200);
    for (const c of codes) {
      expect(c).toHaveLength(CODE_LENGTH);
      expect([...c].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true);
      expect(isValidCode(c)).toBe(true);
    }
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it('normalizes and formats codes', () => {
    expect(normalizeCode(' abcd-efgh jkmn ')).toBe('ABCDEFGHJKMN');
    expect(formatCode('ABCDEFGHJKMNPQRSTUVW')).toBe('ABCD-EFGH-JKMN-PQRS-TUVW');
    expect(isValidCode('ABCDEFGHJKMNPQRSTUV')).toBe(false); // 19
    expect(isValidCode('ABCDEFGHJKMNPQRSTUV0')).toBe(false); // 0 not in alphabet
  });
});

describe('extractSyncCode (QR scanner input)', () => {
  const C = 'ABCDEFGHJKMNPQRSTUVW';
  it.each([
    [`https://deckcheck.example/#sync=${C}`, 'a join link'],
    [`http://localhost:4173/#sync=${C.toLowerCase()}`, 'a link with a lowercase code'],
    [`https://x.dev/?a=1&sync=${C}`, 'sync= in a query string'],
    [C, 'a bare code'],
    [formatCode(C), 'a dashed code'],
    [`  ${C}\n`, 'surrounding whitespace'],
  ])('accepts %s (%s)', (text) => {
    expect(extractSyncCode(text)).toBe(C);
  });

  it('round-trips generated codes', () => {
    const g = generateCode();
    expect(extractSyncCode(g)).toBe(g);
    expect(extractSyncCode(`https://a.b/#sync=${formatCode(g)}`)).toBe(g);
  });

  it.each([
    ['https://example.com/hello'],
    ['WIFI:T:WPA;S:MyNet;P:password123;;'],
    ['hello world'],
    [''],
    ['https://x.dev/#sync=ABC'],
    [`https://x.dev/#sync=${C}EXTRA`],
    ['https://x.dev/ABCDEFGHJKMNPQRSTUVW'], // a code-looking path is not enough: needs #sync=
    ['0123456789ABCDEFGHIJ'],
  ])('rejects %j', (text) => {
    expect(extractSyncCode(text)).toBeNull();
  });
});
