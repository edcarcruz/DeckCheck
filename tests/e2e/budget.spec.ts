import { test, expect } from '@playwright/test';
import { demoState, openApp, prepare, tab } from './fixtures';

const budget = (page: import('@playwright/test').Page) => page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!).budget);

test.describe('budget buckets and limits', () => {
  test('net remaining and the health bar follow spending, shifting colour at 75% and 90%', async ({ page, context }) => {
    await prepare(context, { state: { ...demoState(), vault: [], expenses: [], tradeIns: [], budget: { monthlyLimit: 100, categoryLimits: { singles: 50, sealed: 30, events: 20 }, tradeInBalance: 0 } } });
    await openApp(page);
    const bar = page.getByRole('progressbar', { name: 'Budget used' });
    await expect(page.getByText('$100').first()).toBeVisible();
    const log = async (name: string, price: string) => {
      await tab(page, 'Budget');
      await page.getByRole('button', { name: /Log planned purchase/ }).click();
      await page.getByPlaceholder(/Friday Night/).fill(name);
      await page.getByPlaceholder('0.00').fill(price);
      await page.getByRole('button', { name: 'Log purchase' }).click();
    };
    const fill = () => bar.locator('div').evaluate((el) => (el as HTMLElement).style.backgroundColor);
    await log('first', '50');
    await expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(await fill()).toBe('rgb(16, 185, 129)'); // emerald under 75%
    await log('second', '30');
    await expect(bar).toHaveAttribute('aria-valuenow', '80');
    await expect.poll(fill).toBe('rgb(245, 158, 11)'); // amber from 75%
    await log('third', '12');
    await expect(bar).toHaveAttribute('aria-valuenow', '92');
    await expect.poll(fill).toBe('rgb(244, 63, 94)'); // rose from 90%
    await expect(page.getByText('$8', { exact: true })).toBeVisible(); // $8 net remaining
  });

  test('can switch bucket limits to percentages and they follow the monthly limit', async ({ page, context }) => {
    await prepare(context, { state: { ...demoState(), vault: [], expenses: [], tradeIns: [], budget: { monthlyLimit: 200, categoryLimits: { singles: 100, sealed: 60, events: 40 }, tradeInBalance: 0 } } });
    await openApp(page);
    await tab(page, 'Budget');
    await page.getByRole('radio', { name: '% of monthly' }).click();
    expect(await budget(page)).toMatchObject({ limitMode: 'percent', categoryPercents: { singles: 50, sealed: 30, events: 20 } });

    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: /Deck builder/ }).click(); // 60 / 15 / 25
    await page.getByRole('button', { name: 'Save limits' }).click();
    await page.getByRole('button', { name: 'Edit monthly limit' }).click();
    await page.getByRole('textbox', { name: 'monthly limit' }).fill('300');
    await page.keyboard.press('Enter');
    expect((await budget(page)).categoryLimits).toEqual({ singles: 180, sealed: 45, events: 75 });
  });

  test('the limits sheet warns when buckets do not add up', async ({ page, context }) => {
    await prepare(context, { state: { ...demoState(), vault: [], expenses: [], tradeIns: [] } });
    await openApp(page);
    await tab(page, 'Budget');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('Buckets match your monthly limit')).toBeVisible(); // 150 + 100 + 50 = 300
    await sheet.getByRole('textbox').nth(1).fill('200'); // Singles bucket: 200 + 100 + 50 = 350 vs 300
    await expect(sheet.getByText(/\$50 more than your monthly limit/)).toBeVisible();
    await sheet.getByRole('textbox').nth(1).fill('100'); // 100 + 100 + 50 = 250
    await expect(sheet.getByText(/\$50 not assigned to a bucket/)).toBeVisible();
    await sheet.getByRole('button', { name: /Set monthly to \$250/ }).click();
    await expect(sheet.getByText('Buckets match your monthly limit')).toBeVisible();
  });

  test('trade-in credit adds to the budget and can be removed', async ({ page, context }) => {
    await prepare(context, { state: { ...demoState(), vault: [], expenses: [], tradeIns: [], budget: { monthlyLimit: 200, categoryLimits: { singles: 100, sealed: 60, events: 40 }, tradeInBalance: 0 } } });
    await openApp(page);
    await page.getByRole('button', { name: /Trade-In \/ Sell Credit/ }).click();
    await page.getByPlaceholder('0.00').fill('50');
    await page.getByPlaceholder(/bulk rares/).fill('sold a binder page');
    await page.getByRole('button', { name: 'Add credit' }).click();
    expect((await budget(page)).tradeInBalance).toBe(50);
    await expect(page.getByText('sold a binder page', { exact: true })).toBeVisible();
    await page.getByPlaceholder('0.00').fill('20');
    await page.getByRole('button', { name: 'Remove credit' }).click();
    expect((await budget(page)).tradeInBalance).toBe(30);
  });

  test('deleting an expense refunds the trade-in credit it used', async ({ page, context }) => {
    await prepare(context, { state: demoState() });
    await openApp(page);
    await tab(page, 'Budget');
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Delete Booster box' }).click();
    expect((await budget(page)).tradeInBalance).toBe(60); // 25 + the 35 that expense had used
  });

  test('the Trade-In helper text stays on one line down to 320px', async ({ page, context }) => {
    await prepare(context);
    for (const width of [430, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await openApp(page);
      const line = page.getByText('Offset spending with cards you sell or trade');
      const box = await line.boundingBox();
      const fits = await line.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
      expect(fits, `fits at ${width}px`).toBe(true);
      expect(box!.height, `single line at ${width}px`).toBeLessThan(22);
    }
  });
});
