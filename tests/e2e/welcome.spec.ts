import { test, expect } from '@playwright/test';
import { demoState, openApp, prepare, tab } from './fixtures';

test.describe('first-run welcome tour', () => {
  test('a brand-new device sees the six-step tour, and finishing keeps the demo data', async ({ page, context }) => {
    await prepare(context, { welcomeSeen: false });
    await page.goto('/');
    const tour = page.getByRole('dialog');
    await expect(page.getByRole('heading', { name: 'Welcome to DeckCheck' })).toBeVisible();
    await expect(page.getByText('Step 1 of 6')).toBeVisible();
    for (let n = 2; n <= 6; n++) {
      await page.getByRole('button', { name: /^Next/ }).click();
      await expect(page.getByText(`Step ${n} of 6`)).toBeVisible();
    }
    await expect(page.getByRole('button', { name: /Clear the demo data/ })).toBeVisible();
    await page.getByRole('button', { name: /Let’s go/ }).click();
    await expect(tour).toHaveCount(0);
    await expect(page.getByText('Alt-Art Secret Rare')).toBeVisible();
    await page.reload();
    await expect(tour).toHaveCount(0); // shown once only
  });

  test('the tour never names a specific game', async ({ page, context }) => {
    await prepare(context, { welcomeSeen: false });
    await page.goto('/');
    let all = '';
    for (let n = 0; n < 6; n++) {
      all += await page.getByRole('dialog').innerText();
      if (n < 5) await page.getByRole('button', { name: /^Next/ }).click();
    }
    expect(all).not.toMatch(/pok[eé]mon|charizard/i);
  });

  test('can be navigated with dots, arrow keys and Back, and skipped with Escape', async ({ page, context }) => {
    await prepare(context, { welcomeSeen: false });
    await page.goto('/');
    await page.getByRole('tab', { name: /Go to step 3/ }).click();
    await expect(page.getByText('Step 3 of 6')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByText('Step 4 of 6')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await page.getByRole('button', { name: 'Previous step' }).click();
    await expect(page.getByText('Step 2 of 6')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('deckcheck_v1_welcome'))).toBe('1');
  });

  test('"Clear the demo data" starts fresh', async ({ page, context }) => {
    await prepare(context, { welcomeSeen: false });
    await page.goto('/');
    await page.getByRole('tab', { name: /Go to step 6/ }).click();
    await page.getByRole('button', { name: /Clear the demo data/ }).click();
    await expect(page.getByText('Vault is empty')).toBeVisible();
  });

  test('is not shown to someone who already has saved data', async ({ page, context }) => {
    await prepare(context, { welcomeSeen: false, state: demoState() });
    await openApp(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Chase Single')).toBeVisible();
  });

  test('is skipped when opening a sync join link', async ({ page, context }) => {
    await prepare(context, { welcomeSeen: false });
    await page.goto('/#sync=ABCDEFGHJKMNPQRSTUVW');
    await expect(page.getByPlaceholder('XXXX-XXXX-XXXX-XXXX-XXXX')).toHaveValue('ABCD-EFGH-JKMN-PQRS-TUVW');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(page.url()).not.toContain('#sync'); // the code is removed from the address bar
  });

  test('can be replayed from Settings without touching data', async ({ page, context }) => {
    await prepare(context);
    await openApp(page);
    await tab(page, 'Settings');
    const before = await page.evaluate(() => localStorage.getItem('deckcheck_v1'));
    await page.getByRole('button', { name: /Welcome tour & guide/ }).click();
    await expect(page.getByRole('heading', { name: 'Welcome to DeckCheck' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('deckcheck_v1'))).toBe(before);
  });

  test('buttons stay on screen on a very small phone', async ({ page, context }) => {
    await prepare(context, { welcomeSeen: false });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    for (let n = 0; n < 6; n++) {
      const box = await page.locator('button', { hasText: /^(Next|Let’s go)/ }).boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(568);
      if (n < 5) await page.getByRole('button', { name: /^Next/ }).click();
    }
  });
});
