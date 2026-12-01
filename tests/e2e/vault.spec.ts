import { test, expect } from '@playwright/test';
import { openApp, prepare, tab } from './fixtures';

test.describe('Cooldown Vault', () => {
  test.beforeEach(async ({ context }) => prepare(context));

  test('first visit shows the demo cooldown card and the resisted FOMO box', async ({ page }) => {
    await openApp(page);
    await expect(page.getByText('Alt-Art Secret Rare')).toBeVisible();
    await expect(page.getByText('FOMO Resisted', { exact: true })).toBeVisible();
    await expect(page.getByText('$139.99', { exact: true })).toBeVisible(); // the seeded resisted box counts toward the badge
    await expect(page.getByText(/Cooling down/i)).toBeVisible();
    await expect(page.getByText(/\d\d:\d\d:\d\d/).first()).toBeVisible();
  });

  test('a locked item cannot be bought and shows a grounding prompt', async ({ page }) => {
    await openApp(page);
    await expect(page.getByRole('button', { name: /Buy & Log unlocks when the timer ends/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Resisted \(Pass\)/ })).toHaveCount(0);
  });

  test('the Demo fast-forward unlocks the card and Resisted adds to the FOMO Resisted total', async ({ page }) => {
    await openApp(page);
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!).vault.find((v: any) => v.status === 'locked').unlockAt);
    await page.getByRole('button', { name: 'Demo: Fast-Forward +48h' }).click();
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!).vault.find((v: any) => v.name.startsWith('Alt-Art')).unlockAt);
    expect(before - after).toBe(48 * 3600 * 1000); // exactly 48 hours, via the real timer logic

    await expect(page.getByText('Cooldown complete')).toBeVisible();
    await page.getByRole('button', { name: /Resisted \(Pass\)/ }).click();
    await expect(page.getByText(/Nice pass/)).toBeVisible();
    await expect(page.getByText('$181.99')).toBeVisible(); // 139.99 + 42
  });

  test('a Mindful Purchase logs the expense, uses trade-in credit first and marks the item purchased', async ({ page }) => {
    await openApp(page);
    // Add $20 of trade-in credit.
    await page.getByRole('button', { name: /Trade-In \/ Sell Credit/ }).click();
    await page.getByPlaceholder('0.00').fill('20');
    await page.getByRole('button', { name: 'Add credit' }).click();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Demo: Fast-Forward +48h' }).click();
    await page.getByRole('button', { name: /Mindful Purchase/ }).click();
    // Impulse-tagged (Hype/FOMO) items go through the Counter Check first: answer all three.
    for (const answer of ['No', 'Yes', 'Yes']) await page.getByRole('button', { name: answer, exact: true }).click();
    await page.getByRole('button', { name: 'Continue to purchase' }).click();
    await page.getByRole('button', { name: /Buy & Log/ }).click();

    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!));
    const exp = s.expenses[0];
    expect(exp).toMatchObject({ name: 'Alt-Art Secret Rare (Chase Single)', price: 42, fromVault: true, creditUsed: 20 });
    expect(s.budget.tradeInBalance).toBe(0);
    expect(s.vault.find((v: any) => v.name.startsWith('Alt-Art')).status).toBe('purchased');
  });

  test('adding an item needs a trigger tag and a reflection note, and offers 72 hours above $50', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: /Tempted\? Vault it/ }).click();
    const lock = page.getByRole('button', { name: /^Lock for/ });
    await page.getByPlaceholder(/Borderless mythic/).fill('Booster Box');
    await page.getByPlaceholder('0.00').fill('30');
    await expect(lock).toBeDisabled(); // no trigger or note yet
    await page.getByRole('button', { name: /Good Deal/ }).click();
    await expect(lock).toBeDisabled(); // still no note
    await expect(page.getByRole('button', { name: '72 hours' })).toBeDisabled(); // not over $50
    await page.getByPlaceholder(/I just saw it/).fill('It is cheaper than usual');
    await expect(lock).toHaveText(/Lock for 48h/);

    await page.getByPlaceholder('0.00').fill('80');
    await expect(page.getByRole('button', { name: '72 hours' })).toBeEnabled();
    await page.getByRole('button', { name: '72 hours' }).click();
    await expect(lock).toHaveText(/Lock for 72h/);
    await lock.click();

    const item = await page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!).vault[0]);
    expect(item).toMatchObject({ name: 'Booster Box', price: 80, trigger: 'deal', status: 'locked' });
    expect(item.unlockAt - item.createdAt).toBe(72 * 3600 * 1000);
  });

  test('"Clear Sample Data" removes only the demo items', async ({ page }) => {
    await openApp(page);
    await tab(page, 'Settings');
    await page.getByRole('button', { name: /Clear Sample Data/ }).click();
    await tab(page, 'Vault');
    await expect(page.getByText('Vault is empty')).toBeVisible();
    await expect(page.getByText('FOMO Resisted', { exact: true })).toBeVisible();
  });
});
