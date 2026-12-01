import { test, expect, type Browser } from '@playwright/test';
import { installFakeCamera, liveCameraTracks, prepare, tab } from './fixtures';

const CODE_INPUT = 'XXXX-XXXX-XXXX-XXXX-XXXX';
const SCANNER = { name: 'Scan sync QR code' };

async function startSyncOnDevice(browser: Browser, baseURL: string) {
  const context = await browser.newContext();
  await prepare(context);
  const page = await context.newPage();
  await page.goto(baseURL);
  await tab(page, 'Settings');
  await page.getByRole('button', { name: /Clear Sample Data/ }).click();
  await tab(page, 'Budget');
  await page.getByRole('button', { name: /Log planned purchase/ }).click();
  await page.getByPlaceholder(/Friday Night/).fill('Scanned in from device A');
  await page.getByPlaceholder('0.00').fill('12');
  await page.getByRole('button', { name: 'Log purchase' }).click();
  await tab(page, 'Settings');
  await page.getByRole('button', { name: 'Turn on sync' }).click();
  await expect(page.getByText(/Sync is on\. Now join/)).toBeVisible();
  const code = (await page.locator('code.select-all').innerText()).replace(/-/g, '');
  return { context, code };
}

test.describe('QR scanner for joining sync', () => {
  test('scanning the other device\'s QR code fills in the code, and joining pulls its data across', async ({ browser, baseURL }) => {
    const A = await startSyncOnDevice(browser, baseURL!);
    const context = await browser.newContext();
    await prepare(context);
    await installFakeCamera(context, { qrText: `${baseURL}/#sync=${A.code}` });
    const page = await context.newPage();
    const chunks: string[] = [];
    page.on('request', (r) => /jsQR-.*\.js/.test(r.url()) && chunks.push(r.url()));
    await page.goto('/');
    await tab(page, 'Settings');

    await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
    await expect(page.getByRole('dialog', SCANNER)).toHaveCount(0, { timeout: 20_000 }); // closes itself on a good scan
    await expect(page.getByPlaceholder(CODE_INPUT)).toHaveValue(A.code.match(/.{4}/g)!.join('-'));
    await expect(page.getByText(/Code scanned/)).toBeVisible();
    expect(await liveCameraTracks(page)).toBe(0); // camera released
    expect(chunks.length).toBeGreaterThan(0); // decoder fallback was loaded on demand

    await page.getByRole('button', { name: 'Join sync' }).click();
    await expect(page.getByText('Joined!')).toBeVisible();
    const state = await page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!));
    expect(state.expenses.map((e: any) => e.name)).toContain('Scanned in from device A');
    await context.close();
    await A.context.close();
  });

  test('a QR code that contains just the code also works', async ({ browser }) => {
    const context = await browser.newContext();
    await prepare(context);
    await installFakeCamera(context, { qrText: 'ABCDEFGHJKMNPQRSTUVW' });
    const page = await context.newPage();
    await page.goto('/');
    await tab(page, 'Settings');
    await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
    await expect(page.getByPlaceholder(CODE_INPUT)).toHaveValue('ABCD-EFGH-JKMN-PQRS-TUVW', { timeout: 20_000 });
    await context.close();
  });

  test('someone else\'s QR code is ignored with a hint, and cancelling releases the camera', async ({ browser }) => {
    const context = await browser.newContext();
    await prepare(context);
    await installFakeCamera(context, { qrText: 'https://example.com/not-a-deckcheck-code' });
    const page = await context.newPage();
    await page.goto('/');
    await tab(page, 'Settings');
    await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
    await expect(page.getByText(/isn’t a DeckCheck sync code/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('dialog', SCANNER)).toBeVisible(); // stays open
    await expect(page.getByPlaceholder(CODE_INPUT)).toHaveValue('');
    expect(await liveCameraTracks(page)).toBe(1); // camera is on while scanning
    await page.getByRole('button', { name: 'Type the code instead' }).click();
    await expect(page.getByRole('dialog', SCANNER)).toHaveCount(0);
    expect(await liveCameraTracks(page)).toBe(0);
    await context.close();
  });

  test('Escape and the X button close the scanner and release the camera', async ({ browser }) => {
    const context = await browser.newContext();
    await prepare(context);
    await installFakeCamera(context, { qrText: 'https://example.com/x' });
    const page = await context.newPage();
    await page.goto('/');
    await tab(page, 'Settings');
    await page.getByRole('button', { name: 'Join with a code' }).click();
    await page.getByRole('button', { name: 'Scan QR code' }).click();
    await expect(page.getByRole('dialog', SCANNER)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', SCANNER)).toHaveCount(0);
    expect(await liveCameraTracks(page)).toBe(0);
    await page.getByRole('button', { name: 'Scan QR code' }).click();
    await page.getByRole('button', { name: 'Close camera' }).click();
    await expect(page.getByRole('dialog', SCANNER)).toHaveCount(0);
    expect(await liveCameraTracks(page)).toBe(0);
    await context.close();
  });

  test('blocked camera: explains how to fix it, and Try again works once access is allowed', async ({ browser }) => {
    const context = await browser.newContext();
    await prepare(context);
    await installFakeCamera(context, { qrText: 'ABCDEFGHJKMNPQRSTUVW', rejectWith: 'NotAllowedError', rejectTimes: 1 });
    const page = await context.newPage();
    await page.goto('/');
    await tab(page, 'Settings');
    await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
    await expect(page.getByText('Camera access is blocked')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Type the code instead' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByPlaceholder(CODE_INPUT)).toHaveValue('ABCD-EFGH-JKMN-PQRS-TUVW', { timeout: 20_000 });
    await context.close();
  });

  for (const [error, title, canRetry] of [
    ['NotFoundError', 'No camera found', false],
    ['NotReadableError', 'Camera is in use', true],
  ] as const) {
    test(`${error}: shows "${title}"${canRetry ? ' with Try again' : ''}`, async ({ browser }) => {
      const context = await browser.newContext();
      await prepare(context);
      await installFakeCamera(context, { rejectWith: error });
      const page = await context.newPage();
      await page.goto('/');
      await tab(page, 'Settings');
      await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
      await expect(page.getByText(title)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(canRetry ? 1 : 0);
      await context.close();
    });
  }

  test('a browser without camera support gets a clear message and manual entry', async ({ browser }) => {
    const context = await browser.newContext();
    await prepare(context);
    await installFakeCamera(context, { noMediaDevices: true });
    const page = await context.newPage();
    await page.goto('/');
    await tab(page, 'Settings');
    await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
    await expect(page.getByText('Camera isn’t available here')).toBeVisible();
    await page.getByRole('button', { name: 'Type the code instead' }).click();
    await expect(page.getByPlaceholder(CODE_INPUT)).toBeVisible();
    await context.close();
  });

  test('uses the browser\'s built-in QR detector when it has one, without downloading the fallback', async ({ browser }) => {
    const context = await browser.newContext();
    await prepare(context);
    await installFakeCamera(context, { qrText: 'unused', builtInDetector: 'https://x.dev/#sync=ABCDEFGHJKMNPQRSTUVW' });
    const page = await context.newPage();
    const chunks: string[] = [];
    page.on('request', (r) => /jsQR-.*\.js/.test(r.url()) && chunks.push(r.url()));
    await page.goto('/');
    await tab(page, 'Settings');
    await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
    await expect(page.getByPlaceholder(CODE_INPUT)).toHaveValue('ABCD-EFGH-JKMN-PQRS-TUVW', { timeout: 20_000 });
    expect(chunks).toHaveLength(0);
    await context.close();
  });

  test('controls fit on a 320px screen', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
    await prepare(context);
    await installFakeCamera(context, { qrText: 'https://example.com/x' });
    const page = await context.newPage();
    await page.goto('/');
    await tab(page, 'Settings');
    await page.getByRole('button', { name: /Scan a QR code to join/ }).click();
    await expect(page.getByText(/Point the camera at the QR code/)).toBeVisible({ timeout: 20_000 });
    const close = await page.getByRole('button', { name: 'Close camera' }).boundingBox();
    const type = await page.getByRole('button', { name: 'Type the code instead' }).boundingBox();
    expect(close!.x + close!.width).toBeLessThanOrEqual(320);
    expect(close!.width).toBeGreaterThanOrEqual(44);
    expect(type!.y + type!.height).toBeLessThanOrEqual(568);
    await context.close();
  });
});
