import { test, expect } from '@playwright/test';
import { fixture, mockTcgdex, openApp, prepare, spikingCard, tab } from './fixtures';

const state = (page: import('@playwright/test').Page) => page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!));

test.describe('live market checks (TCGdex, mocked)', () => {
  test.beforeEach(async ({ context }) => prepare(context));

  test('keyword search sends interpreted filters, and picking a card fills name, set and price', async ({ page }) => {
    const api = await mockTcgdex(page);
    await openApp(page);
    await page.getByRole('button', { name: /Tempted\? Vault it/ }).click();
    await page.getByRole('button', { name: 'Pokémon TCG', exact: true }).click();
    await page.getByPlaceholder(/charizard 151/).fill('charizard 151 holo');
    await expect(page.getByRole('option').first()).toBeVisible();

    const search = api.requests.find((r) => r.includes('name='))!;
    expect(search).toContain('name=charizard');
    expect(search).toContain('set.id=sv03.5'); // "151" is recognised as a set
    expect(search).toContain('rarity=holo');
    await expect(page.getByText(/Searching.*Name: “charizard”.*Set: 151.*Rarity: holo/)).toBeVisible();

    await page.getByRole('option').first().click();
    await expect(page.getByRole('button', { name: 'Remove selected card' })).toBeVisible();
    await expect(page.getByPlaceholder(/Borderless mythic/)).toHaveValue('Charizard VMAX');
    await expect(page.getByPlaceholder('0.00')).toHaveValue('34.67');
    await expect(page.getByText('Darkness Ablaze')).toBeVisible();
  });

  test('a hyped card shows the spike alert, and finishes switch the price', async ({ page }) => {
    await mockTcgdex(page, { detail: spikingCard });
    await openApp(page);
    await page.getByRole('button', { name: /Tempted\? Vault it/ }).click();
    await page.getByRole('button', { name: 'Pokémon TCG', exact: true }).click();
    await page.getByPlaceholder(/charizard 151/).fill('hyped');
    await page.getByRole('option').first().click();
    await expect(page.getByText('Hype Spike Alert (+50% vs 30d avg)')).toBeVisible();
    await page.getByRole('radio', { name: /Normal/ }).click();
    await expect(page.getByPlaceholder('0.00')).toHaveValue('12.5'); // mid-price fallback
    await page.getByRole('radio', { name: /Holofoil/ }).click();
    await expect(page.getByPlaceholder('0.00')).toHaveValue('34.67');
  });

  test('vaulting a searched card saves its market data for price tracking', async ({ page }) => {
    await mockTcgdex(page);
    await openApp(page);
    await page.getByRole('button', { name: /Tempted\? Vault it/ }).click();
    await page.getByRole('button', { name: 'Pokémon TCG', exact: true }).click();
    await page.getByPlaceholder(/charizard 151/).fill('charizard');
    await page.getByRole('option').first().click();
    await page.getByRole('button', { name: /Hype \/ FOMO/ }).click();
    await page.getByPlaceholder(/I just saw it/).fill('Everyone is pulling it');
    await page.getByRole('button', { name: /^Lock for/ }).click();
    const item = (await state(page)).vault[0];
    expect(item).toMatchObject({ tcgdexId: 'pl4-1', variant: 'holofoil', setName: 'Darkness Ablaze', initialPrice: 34.67, currentPrice: 34.67 });
    expect(item.imageUrl).toMatch(/low\.webp$/);
  });

  test('typing details by hand still works for sealed or other-game items', async ({ page }) => {
    await mockTcgdex(page, { offline: true });
    await openApp(page);
    await page.getByRole('button', { name: /Tempted\? Vault it/ }).click();
    await page.getByRole('button', { name: 'Pokémon TCG', exact: true }).click();
    await page.getByPlaceholder(/charizard 151/).fill('pikachu');
    await expect(page.getByText(/Couldn’t reach TCGdex/)).toBeVisible();
    await page.getByPlaceholder(/Borderless mythic/).fill('Crown Zenith ETB');
    await page.getByPlaceholder('0.00').fill('49.99');
    await page.getByRole('button', { name: /Planned/ }).click();
    await page.getByPlaceholder(/I just saw it/).fill('Set review');
    await page.getByRole('button', { name: /^Lock for/ }).click();
    const item = (await state(page)).vault[0];
    expect(item).toMatchObject({ name: 'Crown Zenith ETB', price: 49.99 });
    expect(item.tcgdexId).toBeUndefined();
  });

  test('stale prices refresh on load and show drop and rise badges; fresh ones are left alone', async ({ page, context }) => {
    const now = Date.now();
    const H = 3600e3;
    const card = (id: string, name: string, init: number, checked: number) => ({
      id, name, price: init, category: 'singles', trigger: 'fomo', reason: 'wanted', createdAt: now - 20 * H, unlockAt: now + 28 * H, status: 'locked',
      tcgdexId: id, variant: 'holofoil', setName: 'Demo', initialPrice: init, currentPrice: init, lastPriceCheckAt: checked,
    });
    const seeded = { version: 1, vault: [card('down-1', 'Dropper', 40, now - 26 * H), card('up-1', 'Climber', 30, now - 26 * H), card('fresh-1', 'Fresh', 20, now)], expenses: [], budget: { monthlyLimit: 200, categoryLimits: { singles: 100, sealed: 60, events: 40 }, tradeInBalance: 0 }, tradeIns: [], sampleIds: [] };
    await context.addInitScript((s) => localStorage.getItem('deckcheck_v1') === null && localStorage.setItem('deckcheck_v1', JSON.stringify(s)), seeded);
    const api = await mockTcgdex(page, {
      detail: (id) => {
        const c = fixture('swsh3-20');
        c.id = id;
        c.pricing.tcgplayer.holofoil.marketPrice = id === 'down-1' ? 31.5 : id === 'up-1' ? 36 : 20;
        return c;
      },
    });
    await openApp(page);
    await expect(page.getByText('↓ $8.50 since vaulted')).toBeVisible();
    await expect(page.getByText('↑ +20% while cooling down')).toBeVisible();
    expect(api.requests.filter((r) => r.includes('/cards/')).sort().map((r) => r.split('/').pop())).toEqual(['down-1', 'up-1']); // 'fresh-1' not refetched
    await expect(page.getByText(/since vaulted|while cooling down/)).toHaveCount(2);
  });

  test('logging a Singles purchase uses the same search, with the spike warning at the counter', async ({ page }) => {
    await mockTcgdex(page, { detail: spikingCard });
    await openApp(page);
    await tab(page, 'Budget');
    await page.getByRole('button', { name: /Log Singles purchase/ }).click();
    await page.getByPlaceholder(/charizard 151/).fill('hyped');
    await page.getByRole('option').first().click();
    await expect(page.getByText('Hype Spike Alert')).toBeVisible();
    await expect(page.getByPlaceholder(/Friday Night/)).toHaveValue('Hyped Charizard (Darkness Ablaze)');
    await page.getByRole('button', { name: 'Log purchase' }).click();
    const exp = (await state(page)).expenses[0];
    expect(exp).toMatchObject({ category: 'singles', price: 34.67 });
  });

  test('sealed purchases: "151 etb" builds the product name, price stays manual', async ({ page }) => {
    await mockTcgdex(page);
    await openApp(page);
    await tab(page, 'Budget');
    await page.getByRole('button', { name: /Log Sealed purchase/ }).click();
    await page.getByPlaceholder(/151 etb/).fill('151 etb');
    await page.getByRole('dialog').getByRole('button', { name: /^151/ }).first().click();
    await expect(page.getByPlaceholder(/Friday Night/)).toHaveValue('151 Elite Trainer Box');
    await expect(page.getByRole('radio', { name: 'Elite Trainer Box' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText(/doesn’t list sealed-product prices/)).toBeVisible();
    await page.getByRole('radio', { name: 'Booster Bundle' }).click();
    await expect(page.getByPlaceholder(/Friday Night/)).toHaveValue('151 Booster Bundle');
  });

  test('the search is cancelled out of a stale category when you switch buckets', async ({ page }) => {
    await mockTcgdex(page);
    await openApp(page);
    await tab(page, 'Budget');
    await page.getByRole('button', { name: /Log Singles purchase/ }).click();
    await page.getByPlaceholder(/charizard 151/).fill('charizard');
    await page.getByRole('option').first().click();
    await page.getByRole('button', { name: 'Sealed', exact: true }).click();
    await expect(page.getByPlaceholder(/Friday Night/)).toHaveValue('');
    await expect(page.getByPlaceholder('0.00')).toHaveValue('');
  });

  test('"Show more results" pages through long result lists', async ({ page }) => {
    const hit = (n: number) => ({ id: `sv03.5-${n}`, localId: String(n), name: 'Charizard ex' });
    await mockTcgdex(page, { cards: (q) => (q.get('pagination:page') === '1' ? Array.from({ length: 20 }, (_, i) => hit(i + 1)) : [hit(21), hit(22), hit(23)]) });
    await openApp(page);
    await page.getByRole('button', { name: /Tempted\? Vault it/ }).click();
    await page.getByRole('button', { name: 'Pokémon TCG', exact: true }).click();
    await page.getByPlaceholder(/charizard 151/).fill('charizard');
    await expect(page.getByRole('option')).toHaveCount(20);
    await page.getByRole('button', { name: /Show more results/ }).click();
    await expect(page.getByRole('option')).toHaveCount(23);
    await expect(page.getByRole('button', { name: /Show more results/ })).toHaveCount(0);
  });
});
