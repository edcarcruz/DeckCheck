import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { demoState, openApp, prepare, tab } from './fixtures';

test.describe('monthly report ("Wrapped") and share card', () => {
  test.beforeEach(async ({ context }) => prepare(context, { state: demoState() }));

  test('summarises this month: resisted total, survival rate, milestones, triggers, dodged bullets, trade-in share', async ({ page }) => {
    await openApp(page);
    await tab(page, 'Insights');
    await expect(page.getByRole('heading', { name: 'Mindset' })).toBeVisible(); // Overview is the default view
    await page.getByRole('tab', { name: 'Monthly report' }).click();
    const report = page.locator('main');
    await expect(report.getByText('$306.99')).toBeVisible(); // 139.99 + 129 + 38 (last month's $55 excluded)
    await expect(report.getByText('75%').first()).toBeVisible(); // 3 passed of 4 decided
    await expect(report.getByText(/≈ 2\.6 booster boxes or 20 tournament entries/)).toBeVisible();
    await expect(report.getByText('2 passed · 0 bought')).toBeVisible(); // Hype / FOMO
    await expect(report.getByText(/price fell \$21\.50/)).toBeVisible();
    await expect(report.getByText(/35%\s*funded by trade-ins/)).toBeVisible(); // $35 credit of $100
    await expect(report.getByText(/You added \$60\.00 in sell\/trade-in credit/)).toBeVisible();
  });

  test('the month picker shows past months with their own numbers', async ({ page }) => {
    await openApp(page);
    await tab(page, 'Insights');
    await page.getByRole('tab', { name: 'Monthly report' }).click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    const report = page.locator('main');
    await expect(report.getByText('$55', { exact: true }).first()).toBeVisible();
    await expect(report.getByText('$306.99')).toHaveCount(0);
    await page.getByRole('button', { name: 'Next month' }).click();
    await expect(report.getByText('$306.99')).toBeVisible();
  });

  test('a month with no activity shows an empty state', async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem('deckcheck_v1', JSON.stringify({ version: 1, vault: [], expenses: [], budget: { monthlyLimit: 200, categoryLimits: { singles: 100, sealed: 60, events: 40 }, tradeInBalance: 0 }, tradeIns: [], sampleIds: [] })));
    await page.goto('/');
    await tab(page, 'Insights');
    await page.getByRole('tab', { name: 'Monthly report' }).click();
    await expect(page.getByText(/Nothing logged for/)).toBeVisible();
  });

  test('the report never shows private journal notes', async ({ page }) => {
    await openApp(page);
    await tab(page, 'Insights');
    await page.getByRole('tab', { name: 'Monthly report' }).click();
    await page.getByRole('button', { name: /Share Monthly Report/ }).click();
    expect(await page.locator('body').innerText()).not.toContain('SECRET JOURNAL TEXT');
  });

  test('the share card is a 1080×1350 image that can be saved as a PNG', async ({ page }) => {
    await openApp(page);
    await tab(page, 'Insights');
    await page.getByRole('tab', { name: 'Monthly report' }).click();
    await page.getByRole('button', { name: /Share Monthly Report/ }).click();
    const canvas = page.getByRole('img', { name: /Preview of your shareable monthly report card/ });
    await expect(canvas).toBeVisible();
    expect(await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([1080, 1350]);
    // It is actually drawn (not blank): count noticeably bright pixels.
    const bright = await canvas.evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4 * 997) if (d[i] > 120 || d[i + 1] > 120) n++;
      return n;
    });
    expect(bright).toBeGreaterThan(50);

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Save image/ }).click()]);
    expect(download.suggestedFilename()).toMatch(/^deckcheck-wrapped-\d{4}-\d{2}\.png$/);
    const bytes = readFileSync(await download.path());
    expect(bytes.subarray(1, 4).toString()).toBe('PNG');
    expect(bytes.length).toBeGreaterThan(20_000);
  });

  test('card names can be left off the share card', async ({ page }) => {
    await openApp(page);
    await tab(page, 'Insights');
    await page.getByRole('tab', { name: 'Monthly report' }).click();
    await page.getByRole('button', { name: /Share Monthly Report/ }).click();
    const toggle = page.getByRole('switch', { name: /Show card names/ });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  test('Insights overview shows planned vs impulse spending and the vault pass rate', async ({ page }) => {
    await openApp(page);
    await tab(page, 'Insights');
    await expect(page.getByText('Spending by trigger')).toBeVisible();
    await expect(page.getByText('Vault performance')).toBeVisible();
    await expect(page.getByText(/85% of spending was emotional/)).toBeVisible(); // $85 of $100 this month was Hype/FOMO
  });
});
