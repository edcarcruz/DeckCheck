import { test, expect } from '@playwright/test';
import { openApp, prepare, tab } from './fixtures';

const theme = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.dataset.theme);

test.describe('light / dark toggle and themes', () => {
  test('one tap flips to light and back, and the choice is remembered', async ({ page, context }) => {
    await prepare(context);
    await openApp(page);
    expect(await theme(page)).toBe('holo');
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    expect(await theme(page)).toBe('light');
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(245, 243, 251)');
    expect(await page.evaluate(() => document.querySelector('meta[name="theme-color"]')!.getAttribute('content'))).toBe('#f5f3fb');
    await page.reload();
    expect(await theme(page)).toBe('light');
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    expect(await theme(page)).toBe('holo');
  });

  test('returns to the dark theme you were using, even one chosen before the toggle existed', async ({ page, context }) => {
    await prepare(context, { theme: 'midnight' });
    await openApp(page);
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    expect(await theme(page)).toBe('midnight');
  });

  test('stays in sync with the Settings picker in both directions', async ({ page, context }) => {
    await prepare(context, { theme: 'gold' });
    await openApp(page);
    await tab(page, 'Settings');
    await expect(page.getByRole('radio', { name: /Mythic Gold/ })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.getByRole('radio', { name: /^Light/ })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: /Classic Slate/ }).click();
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible(); // icon flipped back to the sun
    expect(await theme(page)).toBe('classic');
  });

  test.describe('Automatic', () => {
    test.use({ colorScheme: 'dark' });
    test('follows the phone live and the toggle picks an explicit theme', async ({ page, context }) => {
      await prepare(context, { theme: 'auto' });
      await openApp(page);
      expect(await theme(page)).toBe('holo');
      await page.emulateMedia({ colorScheme: 'light' });
      await expect.poll(() => theme(page)).toBe('light');
      await page.getByRole('button', { name: 'Switch to dark mode' }).click();
      expect(await theme(page)).toBe('holo');
      expect(await page.evaluate(() => localStorage.getItem('deckcheck_v1_theme'))).toBe('holo');
    });
  });

  test('header controls fit a 320px screen with the offline badge and sync icon showing', async ({ page, context }) => {
    await prepare(context);
    await page.setViewportSize({ width: 320, height: 568 });
    await context.addInitScript(() => localStorage.setItem('deckcheck_v1_sync', JSON.stringify({ code: 'ABCDEFGHJKMNPQRSTUVW' })));
    await openApp(page);
    await context.setOffline(true);
    await expect(page.getByLabel('Offline')).toBeVisible();
    const box = await page.getByRole('button', { name: 'Switch to light mode' }).boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
});
