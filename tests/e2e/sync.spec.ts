import { test, expect, type Browser, type Page } from '@playwright/test';
import { prepare, tab } from './fixtures';

const store = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('deckcheck_v1')!));

async function newDevice(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await prepare(context);
  const page = await context.newPage();
  await page.goto('/');
  await tab(page, 'Settings');
  return { context, page };
}

/** Device A: clears the demo data, logs one expense, and turns on sync. Returns the sync code. */
async function startSync(page: Page) {
  await page.getByRole('button', { name: /Clear Sample Data/ }).click();
  await tab(page, 'Budget');
  await page.getByRole('button', { name: /Log planned purchase/ }).click();
  await page.getByPlaceholder(/Friday Night/).fill('Sync test purchase');
  await page.getByPlaceholder('0.00').fill('12');
  await page.getByRole('button', { name: 'Log purchase' }).click();
  await tab(page, 'Settings');
  await page.getByRole('button', { name: 'Turn on sync' }).click();
  await expect(page.getByText(/Sync is on\. Now join/)).toBeVisible();
  return (await page.locator('code.select-all').innerText()).replace(/-/g, '');
}

async function joinWithCode(page: Page, code: string) {
  await page.getByRole('button', { name: 'Join with a code' }).click();
  await page.getByPlaceholder('XXXX-XXXX-XXXX-XXXX-XXXX').fill(code.toLowerCase()); // case-insensitive
  await page.getByRole('button', { name: 'Join sync' }).click();
  await expect(page.getByText('Joined!')).toBeVisible();
}

const isSyncPost = (r: import('@playwright/test').Response) => r.url().includes('/api/sync/') && r.request().method() === 'POST' && r.ok();

/** Taps the header sync button and waits for the round trip to the server to complete. */
const syncNow = async (page: Page) => {
  await Promise.all([page.waitForResponse(isSyncPost), page.getByRole('button', { name: 'Sync now' }).first().click()]);
};

test.describe('device sync (real Worker + Durable Object)', () => {
  test('two devices pair with a code and see each other\'s changes, including credit and deletions', async ({ browser }) => {
    const A = await newDevice(browser);
    const code = await startSync(A.page);
    expect(code).toMatch(/^[A-Z2-9]{20}$/);

    const B = await newDevice(browser);
    await joinWithCode(B.page, code);
    expect((await store(B.page)).expenses.map((e: any) => e.name)).toContain('Sync test purchase');
    expect((await store(B.page)).vault).toHaveLength(0); // demo items are left out when joining

    // B adds a vault item and trade-in credit...
    await tab(B.page, 'Vault');
    await B.page.getByRole('button', { name: /Tempted\? Vault it/ }).click();
    await B.page.getByPlaceholder(/Borderless mythic/).fill('Tablet chase card');
    await B.page.getByPlaceholder('0.00').fill('25');
    await B.page.getByRole('button', { name: /Hype \/ FOMO/ }).click();
    await B.page.getByPlaceholder(/I just saw it/).fill('Saw it in a video');
    await B.page.getByRole('button', { name: /^Lock for/ }).click();
    await B.page.getByRole('button', { name: /Trade-In \/ Sell Credit/ }).click();
    await B.page.getByPlaceholder('0.00').fill('15');
    await B.page.getByRole('button', { name: 'Add credit' }).click();
    await B.page.keyboard.press('Escape');
    await B.page.waitForResponse(isSyncPost); // the background sync fires a moment after the last change

    // ...and A picks them up.
    await syncNow(A.page);
    await expect.poll(async () => (await store(A.page)).vault.map((v: any) => v.name)).toContain('Tablet chase card');
    expect((await store(A.page)).budget.tradeInBalance).toBe(15);

    // A deletes the expense: the deletion reaches B instead of the item coming back.
    await tab(A.page, 'Budget');
    A.page.once('dialog', (d) => d.accept());
    await Promise.all([A.page.waitForResponse(isSyncPost), A.page.getByRole('button', { name: 'Delete Sync test purchase' }).click()]);
    await syncNow(B.page);
    await expect.poll(async () => (await store(B.page)).expenses.length).toBe(0);
    await A.context.close();
    await B.context.close();
  });

  test('edits made offline on both devices merge when they reconnect', async ({ browser }) => {
    const A = await newDevice(browser);
    const code = await startSync(A.page);
    const B = await newDevice(browser);
    await joinWithCode(B.page, code);

    await B.context.setOffline(true);
    await tab(B.page, 'Budget');
    await B.page.getByRole('button', { name: /Log planned purchase/ }).click();
    await B.page.getByPlaceholder(/Friday Night/).fill('Logged offline on B');
    await B.page.getByPlaceholder('0.00').fill('7');
    await B.page.getByRole('button', { name: 'Log purchase' }).click();
    await tab(A.page, 'Budget');
    await A.page.getByRole('button', { name: /Log planned purchase/ }).click();
    await A.page.getByPlaceholder(/Friday Night/).fill('Logged on A meanwhile');
    await A.page.getByPlaceholder('0.00').fill('9');
    await Promise.all([A.page.waitForResponse(isSyncPost), A.page.getByRole('button', { name: 'Log purchase' }).click()]);

    await B.context.setOffline(false);
    await syncNow(B.page);
    await syncNow(A.page);
    for (const dev of [A, B]) {
      await expect.poll(async () => (await store(dev.page)).expenses.map((e: any) => e.name).sort()).toEqual(['Logged offline on B', 'Logged on A meanwhile', 'Sync test purchase']);
    }
    await A.context.close();
    await B.context.close();
  });

  test('a wrong code explains itself and an invalid one cannot be submitted', async ({ browser }) => {
    const { context, page } = await newDevice(browser);
    await page.getByRole('button', { name: 'Join with a code' }).click();
    const input = page.getByPlaceholder('XXXX-XXXX-XXXX-XXXX-XXXX');
    await input.fill('ABCD-EFGH');
    await expect(page.getByRole('button', { name: 'Join sync' })).toBeDisabled();
    await input.fill('ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ'); // valid format, nobody has synced to it
    await page.getByRole('button', { name: 'Join sync' }).click();
    await expect(page.getByText(/No synced data found for that code/)).toBeVisible();
    await context.close();
  });

  test('turning sync off keeps the data on the device', async ({ browser }) => {
    const { context, page } = await newDevice(browser);
    await startSync(page);
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: /Turn off sync on this device/ }).click();
    await expect(page.getByText('Sync your phone and tablet')).toBeVisible();
    expect((await store(page)).expenses).toHaveLength(1);
    await context.close();
  });
});

test.describe('sync API', () => {
  const code = 'ABCDEFGHJKMNPQRSTUVW';

  test('rejects malformed codes and unknown routes', async ({ request }) => {
    expect((await request.get('/api/sync/bad')).status()).toBe(400);
    expect((await request.get('/api/nope')).status()).toBe(404);
    expect((await request.delete(`/api/sync/${code}`)).status()).toBe(405);
  });

  test('returns null for an unused code, validates payloads, and merges what it is sent', async ({ request }) => {
    const fresh = Array.from({ length: 20 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
    expect(await (await request.get(`/api/sync/${fresh}`)).json()).toEqual({ state: null });
    expect((await request.post(`/api/sync/${fresh}`, { data: { version: 1 } })).status()).toBe(400);
    expect((await request.post(`/api/sync/${fresh}`, { data: 'not json', headers: { 'content-type': 'text/plain' } })).status()).toBe(400);

    const base = { version: 1, vault: [], expenses: [], budget: { monthlyLimit: 200, categoryLimits: { singles: 100, sealed: 60, events: 40 }, tradeInBalance: 0 }, tradeIns: [], sampleIds: [] };
    const one = { ...base, expenses: [{ id: 'a', name: 'From device 1', price: 5, category: 'events', trigger: 'planned', date: '2026-11-01', updatedAt: 1 }] };
    const two = { ...base, expenses: [{ id: 'b', name: 'From device 2', price: 6, category: 'events', trigger: 'planned', date: '2026-11-02', updatedAt: 2 }] };
    await request.post(`/api/sync/${fresh}`, { data: one });
    const merged = await (await request.post(`/api/sync/${fresh}`, { data: two })).json();
    expect(merged.state.expenses.map((e: any) => e.id).sort()).toEqual(['a', 'b']);
    const stored = await (await request.get(`/api/sync/${fresh}`)).json();
    expect(stored.state.expenses).toHaveLength(2);
  });

  test('refuses oversized payloads', async ({ request }) => {
    const big = JSON.stringify({ version: 1, vault: [], expenses: [], budget: {}, tradeIns: [], pad: 'x'.repeat(1_100_000) });
    const res = await request.post(`/api/sync/${code}`, { data: big, headers: { 'content-type': 'application/json' } });
    expect(res.status()).toBe(413);
  });
});
