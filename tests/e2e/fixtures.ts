import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';
import { expect, type BrowserContext, type Page } from '@playwright/test';

export { expect };

const here = dirname(fileURLToPath(import.meta.url));
export const fixture = <T = any>(name: string): T =>
  JSON.parse(readFileSync(join(here, '../fixtures/tcgdex', `${name}.json`), 'utf8')) as T;

const CORS = { 'access-control-allow-origin': '*' };
const ART = `<svg xmlns="http://www.w3.org/2000/svg" width="63" height="88"><rect width="63" height="88" rx="5" fill="#7c3aed"/></svg>`;

export interface Prep {
  /** Which colour theme to start in. Defaults to 'holo' (the app default). */
  theme?: string;
  /** Skip the first-run welcome tour. Default true. */
  welcomeSeen?: boolean;
  /** Seed saved app data (only applied on the very first load, so reloads keep your edits). */
  state?: unknown;
}

/** Prepares a browser context before the app loads: seen-tour flag, theme and optional saved data. */
export async function prepare(context: BrowserContext, { theme = 'holo', welcomeSeen = true, state }: Prep = {}) {
  await context.addInitScript(
    ([t, seen, s]) => {
      const set = (k: string, v: string) => localStorage.getItem(k) === null && localStorage.setItem(k, v);
      if (t) set('deckcheck_v1_theme', t as string);
      if (seen) set('deckcheck_v1_welcome', '1');
      if (s) set('deckcheck_v1', JSON.stringify(s));
    },
    [theme, welcomeSeen, state] as const,
  );
}

export interface TcgdexMock {
  /** Every card/set API request the app made (decoded query strings). */
  requests: string[];
}

/**
 * Replaces the TCGdex API with saved fixtures. `cards` answers /cards searches; `detail` answers /cards/:id.
 * Pass `offline: true` to make every call fail.
 */
export async function mockTcgdex(
  page: Page,
  opts: {
    cards?: (q: URLSearchParams) => unknown[];
    detail?: (id: string) => unknown;
    offline?: boolean;
  } = {},
): Promise<TcgdexMock> {
  const mock: TcgdexMock = { requests: [] };
  await page.route('https://assets.tcgdex.net/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: ART }));
  await page.route('https://api.tcgdex.net/**', async (route) => {
    if (opts.offline) return route.abort('failed');
    const u = new URL(route.request().url());
    const vocab: Record<string, string> = { '/v2/en/sets': 'sets-all', '/v2/en/rarities': 'rarities', '/v2/en/types': 'types', '/v2/en/categories': 'categories' };
    if (vocab[u.pathname]) return route.fulfill({ json: fixture(vocab[u.pathname]), headers: CORS });
    mock.requests.push(decodeURIComponent(u.search || u.pathname));
    if (u.pathname.endsWith('/cards')) return route.fulfill({ json: (opts.cards ?? (() => fixture('search')))(u.searchParams), headers: CORS });
    const id = decodeURIComponent(u.pathname.split('/').pop()!);
    const card = opts.detail ? opts.detail(id) : { ...fixture('swsh3-20'), id };
    return route.fulfill({ json: card, headers: CORS });
  });
  return mock;
}

/** A card whose Cardmarket average is 50% above its 30-day average, so the hype-spike alert shows. */
export const spikingCard = (id: string) => {
  const card = fixture('swsh3-20');
  card.id = id;
  card.name = 'Hyped Charizard';
  card.pricing.cardmarket.avg = 60;
  card.pricing.cardmarket.avg30 = 40;
  card.pricing.tcgplayer.normal = { marketPrice: null, midPrice: 12.5 };
  return card;
};

/** Opens the app and waits for the first screen. */
export async function openApp(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.getByRole('button', { name: 'Vault', exact: true })).toBeVisible();
}

export const tab = (page: Page, name: 'Vault' | 'Budget' | 'Insights' | 'Settings') =>
  page.getByRole('button', { name, exact: true }).click();

const H = 3600e3;

/** A ready-made saved state: one cooling-down card, one resisted card, trade-in credit and a few expenses. */
export function demoState(now = Date.now()) {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = d.getMonth();
  const at = (mo: number, day: number) => new Date(y, mo, day, 12).getTime();
  const iso = (mo: number, day: number) => {
    const x = new Date(y, mo, day);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  const resisted = (id: string, name: string, price: number, trigger: string, mo: number, day: number, extra = {}) => ({
    id, name, price, category: 'singles', trigger, reason: 'SECRET JOURNAL TEXT', createdAt: at(mo, day) - 3e8, unlockAt: at(mo, day) - 1e8, status: 'resisted', resolvedAt: at(mo, day), ...extra,
  });
  return {
    version: 1,
    vault: [
      { id: 'locked1', name: 'Chase Single', game: 'Demo Game', price: 42, category: 'singles', trigger: 'fomo', reason: 'Saw it on stream', createdAt: now - 14 * H, unlockAt: now + 34 * H, status: 'locked' },
      resisted('r1', 'Charizard VMAX', 139.99, 'fomo', m, 1, { tcgdexId: 'demo-1', variant: 'holofoil', initialPrice: 140, currentPrice: 118.5, lastPriceCheckAt: now }),
      resisted('r2', 'Collector Booster Box', 129, 'fomo', m, 1),
      resisted('r3', 'Limited Playmat', 38, 'tilt', m, 1),
      resisted('p1', 'Playset of staples', 60, 'planned', m, 1, { status: 'purchased' }),
      resisted('old1', 'Last month pass', 55, 'deal', m - 1, 20),
    ],
    expenses: [
      { id: 'x1', name: 'Friday Night entry', price: 15, category: 'events', trigger: 'planned', date: iso(m, 1) },
      { id: 'x2', name: 'Booster box', price: 85, category: 'sealed', trigger: 'fomo', date: iso(m, 1), creditUsed: 35 },
      { id: 'x3', name: 'Old buy', price: 50, category: 'singles', trigger: 'planned', date: iso(m - 1, 4) },
    ],
    budget: { monthlyLimit: 300, categoryLimits: { singles: 150, sealed: 100, events: 50 }, tradeInBalance: 25 },
    tradeIns: [
      { id: 't1', note: 'sold binder', amount: 60, createdAt: at(m, 1), kind: 'credit' },
      { id: 't2', note: 'Applied to Booster box', amount: -35, createdAt: at(m, 1), kind: 'spent' },
    ],
    sampleIds: [],
  };
}

/**
 * Fake camera for QR-scanner tests: `getUserMedia` returns a live stream of a canvas showing `qrText` as a QR
 * code (or a blank frame). Every stream it hands out is recorded so tests can check the camera gets released.
 */
export async function installFakeCamera(
  context: BrowserContext,
  opts: { qrText?: string; rejectWith?: string; rejectTimes?: number; noMediaDevices?: boolean; builtInDetector?: string } = {},
) {
  let modules: boolean[][] = [];
  if (opts.qrText) {
    const qr = qrcode(0, 'M');
    qr.addData(opts.qrText);
    qr.make();
    const n = qr.getModuleCount();
    modules = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
  }
  await context.addInitScript(
    ({ modules, rejectWith, rejectTimes, noMediaDevices, builtInDetector }) => {
      (window as any).__streams = [];
      let rejected = 0;
      if (noMediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
      else if (navigator.mediaDevices) {
        navigator.mediaDevices.getUserMedia = async () => {
          if (rejectWith && rejected++ < rejectTimes) throw new DOMException('fake', rejectWith);
          const canvas = document.createElement('canvas');
          canvas.width = 640;
          canvas.height = 480;
          const ctx = canvas.getContext('2d')!;
          const n = modules.length;
          const draw = () => {
            ctx.fillStyle = '#9aa';
            ctx.fillRect(0, 0, 640, 480);
            if (!n) return;
            const cell = Math.floor(360 / (n + 8));
            const size = cell * (n + 8);
            const x0 = (640 - size) / 2;
            const y0 = (480 - size) / 2;
            ctx.fillStyle = '#fff';
            ctx.fillRect(x0, y0, size, size);
            ctx.fillStyle = '#000';
            for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (modules[r][c]) ctx.fillRect(x0 + (c + 4) * cell, y0 + (r + 4) * cell, cell, cell);
          };
          draw();
          setInterval(draw, 100); // keep producing frames
          const stream = canvas.captureStream(15);
          (window as any).__streams.push(stream);
          return stream;
        };
      }
      if (builtInDetector) {
        (window as any).BarcodeDetector = class {
          static async getSupportedFormats() {
            return ['qr_code'];
          }
          async detect() {
            return [{ rawValue: builtInDetector }];
          }
        };
      }
    },
    // (a finite default: Infinity would not survive being passed into the page)
    { modules, rejectWith: opts.rejectWith, rejectTimes: opts.rejectTimes ?? 1_000_000, noMediaDevices: opts.noMediaDevices, builtInDetector: opts.builtInDetector },
  );
}

/** Number of camera tracks still running (should be 0 once the scanner closes). */
export const liveCameraTracks = (page: Page) =>
  page.evaluate(() => ((window as any).__streams as MediaStream[]).flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length);
