# DeckCheck

**A mobile-first, offline-capable PWA that acts as a behavioral guardrail for trading card game players.** It pairs a hobby budget with a 48-hour Cooldown Vault, live card prices and a "FOMO Resisted" scoreboard, so the cards you buy are the ones you planned to buy.

**Live demo:** <https://deckcheck.edcarcruz.workers.dev> (install it to your home screen for the full offline experience)

| Cooldown Vault | Budget buckets | Monthly "Wrapped" | Share card |
|:--:|:--:|:--:|:--:|
| <img src="docs/screenshots/vault.jpg" width="190" alt="Vault screen with a locked card, live price delta and a countdown"> | <img src="docs/screenshots/budget.jpg" width="190" alt="Budget screen with category buckets"> | <img src="docs/screenshots/wrapped.jpg" width="190" alt="Monthly report with FOMO resisted total and survival rate"> | <img src="docs/screenshots/share-card.jpg" width="190" alt="Shareable monthly summary image"> |

*Screenshots use demo data.*

---

## Overview

### The problem

Most hobby overspending isn't planned. It happens in the moment: a spoiler drops, someone pulls a chase card on stream, or a bad night of matches turns into "I deserve a treat." Standard budgeting apps record what you already spent. They don't help at the moment of temptation, which is where the money is actually lost.

### The solution

DeckCheck adds friction in the right place, without taking the fun out of the hobby:

| Behavior to counter | What DeckCheck does |
|---|---|
| Impulse buys under hype or tilt | **Cooldown Vault:** park the want with a trigger tag and a "why now?" note, then wait **48 hours** (**72 hours** for items over $50) before you can buy it. |
| Paying a hype-inflated price | **Live market reality check:** search the card, see its current TCGplayer market price, get a **Hype Spike Alert** when it's far above its 30-day average, and watch whether the price falls while you wait. |
| No sense of progress when you *don't* buy | **FOMO Resisted** total, a monthly cooldown survival rate, and a shareable summary image drawn on an **HTML5 Canvas**. |
| Funding wants with money you didn't plan to spend | **Trade-In / Sell Credit** wallet: log cards you sold or traded, and spend that credit first. |
| Different devices, different truths | **QR-paired sync** between phone and tablet. No account, no sign-up. |
| Standing at the counter with no signal | **Offline-first:** everything works without a connection after the first load. |

### Feature highlights

- **Cooldown Vault:** live `HH:MM:SS` countdowns, tiered 48 h / 72 h timers, a supportive grounding prompt while locked, and two outcomes once unlocked: **Resisted** (counts toward FOMO Resisted) or **Mindful Purchase** (logs the expense and can spend trade-in credit first).
- **TCGdex search and pricing:** keyword search for cards (a name plus set, rarity or type, in any order), per-finish market prices, a hype-spike alert, and `↓ $X since vaulted` / `↑ +X% while cooling down` badges that refresh at most once every 24 hours. Sealed products get a keyword set search such as "151 etb" that builds the product name for you.
- **Budget:** monthly limit, three buckets (Singles, Sealed, Events) set in dollars or percentages, and a health bar that moves from emerald to amber at 75% and rose at 90%.
- **LGS Counter Check:** a three-question pause (are you tilted, would you still want it if nobody saw, does it fit your deck?) before an impulse-tagged buy.
- **Insights and monthly report:** planned versus emotional spending, per-trigger pass and buy rates, dodged bullets with price drops, the share of purchases funded by trade-in credit, and a share card that leaves private notes out.
- **Polish:** a skippable first-run welcome tour, four dark themes plus Light and Automatic with a one-tap header toggle, JSON backup and restore, and a demo control that fast-forwards a cooldown by 48 hours.

---

## Tech stack

DeckCheck is deliberately light on dependencies. The browser bundle ships **four runtime packages**, plus a fifth (`jsqr`) that is lazy-loaded only if you open the camera scanner. Almost everything else is hand-written.

### Runtime (ships to the browser)

| Package | Version | Role |
|---|---|---|
| `react` + `react-dom` | 18.3 | UI framework (one library, two packages) |
| `lucide-react` | 0.460 | Icons |
| `qrcode-generator` | 1.4 | Renders the sync-pairing QR code as SVG |
| `jsqr` | 1.4 | Decodes QR codes from the camera on browsers without a built-in detector (e.g. Safari). It lives in its own chunk that downloads only when the scanner opens, and is precached for offline use. Apache-2.0 licensed. |

### Styling and build tooling (build time only)

| Tool | Version | Role |
|---|---|---|
| `tailwindcss` (+ `@tailwindcss/vite`) | 4.1 | Utility-first styling. It compiles to a static stylesheet, so nothing from Tailwind ships as JavaScript. The color themes are CSS variables layered on top. |
| `typescript` | 5.6 | Strict typing across the app and the Worker |
| `vite` (+ `@vitejs/plugin-react`) | 6.3 | Dev server and production bundler |
| `vite-plugin-pwa` | 1.0 | Web app manifest and a Workbox-generated service worker for installability and offline use |
| `vitest` / `@playwright/test` | 3.2 / 1.63 | Unit tests and browser end-to-end tests (see [Testing](#testing)) |

### Edge hosting and sync

| Piece | Role |
|---|---|
| **Cloudflare Workers** (`worker/index.ts`) | Serves the built PWA as static assets and handles the `/api/sync/:code` endpoint |
| **Durable Objects** (SQLite-backed `SyncSpace`) | One object per sync code holds the merged state and serializes concurrent writes |
| `wrangler` | Local Worker runtime and deploys |

### External data

| Service | Role |
|---|---|
| **TCGdex API** (`api.tcgdex.net`, free, no API key) | Card search, set and rarity vocabularies, and TCGplayer / Cardmarket price data. Called directly from the browser. |

### Hand-written internals (instead of libraries)

- **State and persistence:** React hooks plus `localStorage` under a versioned key (`deckcheck_v1`), with validated JSON export and import. No state-management library.
- **Charts:** custom SVG and CSS. No charting library.
- **Share cards:** drawn with the browser's HTML5 Canvas API and shared through the Web Share API, with a PNG download fallback.
- **In-app QR scanner:** `getUserMedia` plus the browser's `BarcodeDetector` where available, falling back to jsQR. Frames are decoded in memory and never recorded or uploaded, and the camera is released as soon as the scan ends or is cancelled.
- **Cross-device state merging:** `src/utils/sync.ts`, a small pure-function merge shared by the app and the Worker.
- **Keyword search layer:** `src/utils/tcgdexSearch.ts` turns free-form keywords into TCGdex filters.
- **Theming, onboarding and the monthly report engine:** plain TypeScript modules.

**Bundle size (uncompressed):** about **350 KB of JavaScript** and **50 KB of CSS** for the app itself (about 107 KB and 9 KB gzipped), plus a separate **131 KB** jsQR chunk (47 KB gzipped) that loads only when someone scans a QR code.

---

## Architecture

```mermaid
flowchart LR
  subgraph Device["Phone / tablet: the PWA"]
    UI["React UI"] --> Store["useDeckCheckStore<br/>(hooks)"]
    Store <--> LS[("localStorage<br/>deckcheck_v1")]
    SW["Service worker<br/>(offline cache)"]
  end
  subgraph Edge["Cloudflare Worker"]
    Assets["Static assets (dist/)"]
    API["/api/sync/:code"] --> DO[("Durable Object<br/>one per sync code")]
  end
  Store <-->|"merge on sync"| API
  UI -->|"card search and prices"| TCG["TCGdex API"]
  SW -.->|"precache"| Assets
```

**Local-first by design.** Every change is written to `localStorage` first, so the app is fully usable offline. Sync is an optional layer that exchanges whole-state snapshots and merges them. If the network, the Worker or TCGdex is unavailable, nothing in the core experience breaks.

```
src/
  components/   Screens, sheets and UI primitives (Vault, Budget, Insights, Settings, Welcome…)
  hooks/        useDeckCheckStore (state + persistence), useSync, useNow
  types/        deckcheck.ts: the data models (VaultItem, ExpenseItem, BudgetConfig…)
  utils/        schema validation, sync merge, TCGdex client + keyword search, report engine,
                share-card renderer, theming, budget math
worker/         Cloudflare Worker and the SyncSpace Durable Object
```

---

## Key UX and engineering decisions

### Accountless, QR-paired sync on Durable Objects

Most budgeting apps need an account. DeckCheck's data is small and personal, so the sync design avoids accounts entirely:

- A device creates a random **20-character code** (31-letter alphabet, about 99 bits, generated with `crypto.getRandomValues` and rejection sampling). The second device joins by typing the code or **scanning the QR code with the app's built-in camera scanner**. Scans are validated, so an unrelated QR code is ignored instead of being treated as a code.
- The code names a **Durable Object**. All devices that share it read and write the same object, and the object serializes writes, which removes the need for locking.
- **Merging is record by record, not "last device wins".** `mergeStates` is a pure function that is commutative, so either side can run it and the result is the same:
  - Vault items and expenses use last-edit-wins per record (`updatedAt`), with a status-rank tie-break so an auto-unlocked item beats a stale locked copy.
  - Deletions are kept as tombstones, so a deleted item can't come back from a stale device.
  - Trade-in entries are an append-only log, and the credit balance is recomputed from them, so two devices adding credit offline both count.
  - Budget limits use last-writer-wins.
  - Background price checks aren't stamped as edits, so an automated refresh can never overrule a decision you made on another device.
- Each device **merges** the server's response instead of replacing its own data, so edits made during a request survive. It syncs on launch, shortly after changes, on reconnect and when the app returns to the foreground, and every minute while open.

### Tiered cooldowns: 48 hours by default, 72 hours for big-ticket items

A flat 48-hour wait treats a $4 pack and a $300 box the same. The default is **48 hours** (`COOLDOWN_DEFAULT_HOURS`). Items over **$50** (`HIGH_COST_THRESHOLD`) unlock an optional **72-hour** cooldown, which is highlighted as the recommended choice for expensive wants. While an item is locked, the buy button is disabled and a rotating grounding prompt is shown. The thresholds are named constants in `src/utils/constants.ts`.

### An interactive demo mode: `+48h`

A 48-hour feature is hard to evaluate in a five-minute review. Every locked card has a **Demo: Fast-Forward +48h** control. It doesn't fake the clock: it shifts that item's `createdAt` and `unlockAt` back by 48 hours, so the real countdown, unlock transition, Resist / Purchase flow and sync logic all run for real. The seeded sample card lets a first-time visitor see the whole loop in seconds.

### Other decisions worth noting

- **A keyword layer over TCGdex.** TCGdex's name filter only matches one contiguous string, so "charizard 151 holo" returns nothing. `tcgdexSearch.ts` reads the keywords against TCGdex's own set, rarity, type and category lists and builds the right filters. If nothing matches, it retries without the filter that blocked it, then with looser name matching, and tells the user what it did.
- **Privacy in the share card.** The monthly image is drawn client-side from aggregate numbers only. The "why do I want this?" journal notes are never included, and card names can be turned off.
- **Validated I/O.** Imported backups and synced payloads pass through a strict sanitizer (`schema.ts`). Image URLs are restricted to TCGdex's asset host, and IDs are pattern-checked.
- **Themes via CSS variables.** Remapping Tailwind's color scale re-skins the whole app with no per-component logic, which is how Light, Automatic and four dark palettes share one codebase.

---

## Limitations and trade-offs

- **The sync code is the secret.** Anyone with the code can read and change the synced data. It is high-entropy and never shown in the address bar after a join link is opened, but the data isn't end-to-end encrypted. Treat the code like a password.
- **Card-price coverage is partial.** TCGdex returned a TCGplayer price for roughly 70% of the cards I sampled. Promos, digital-only sets and some older cards often have none, and sealed products aren't covered at all, so those prices are entered by hand. Live search is Pokémon-only today.
- **Prices are estimates.** The hype-spike check compares Cardmarket's current average with its 30-day average (Cardmarket reports in euros, but only the ratio is used).
- **The scanner needs HTTPS and camera permission.** If the camera is blocked, missing or in use, the app explains why and falls back to typing the code. Scanning has been tested with a simulated camera feed, not yet on a range of real phones.
- **Single-user, whole-state sync.** Snapshots are small and merged per record, which suits one person on two or three devices. It isn't designed for many collaborators.

## Roadmap

- Cover more games for live pricing.
- Optional end-to-end encryption of synced data.
- Multi-month trend views.

---

## Testing

Two suites run against the real code with no network access needed. TCGdex is replaced by saved real API responses (`tests/fixtures/`).

| Suite | Tests | What it covers |
|---|---|---|
| **Unit** (Vitest) | 125 | Pure logic: sync merging (offline edits, deletions, credit), backup and sync-payload validation, budget math and health thresholds, TCGdex parsing and spike detection, keyword-search interpretation and fallbacks (with a stubbed network), the monthly report, and sync-code extraction from scanned QR codes |
| **End-to-end** (Playwright) | 58 | The built app on the Cloudflare Workers runtime: cooldown vault and the +48h demo, market search and price badges, budget buckets, the monthly report and share-card PNG, the welcome tour, themes, **two-device sync against the real Worker and Durable Object**, and the QR scanner using a simulated camera |

```bash
npm test            # unit tests (about a second)
npm run test:e2e    # builds the app, starts it on the Workers runtime, runs the browser tests (about 30 seconds)
npm run typecheck   # app, Worker and test code
npm run test:all    # everything
```

The end-to-end tests need a Chromium for Playwright (`npx playwright install chromium`). GitHub Actions runs the type checks and both suites on every pull request and push to `main` (`.github/workflows/ci.yml`).

The tests were checked by deliberately breaking the code in key places (budget thresholds, the spike threshold, sync deletions, QR parsing, the report's month filter, import validation, the demo fast-forward, theme memory and camera release) and confirming that each break fails a test.

## Local development and deployment

Requires Node.js **22.12 or newer** (Wrangler 4's minimum; the app itself builds on Node 20+).

```bash
# 1. Install dependencies
npm install

# 2. Run the app with hot reload (UI only; the sync API needs the Worker, see step 3)
npm run dev

# 3. Build and run the whole thing locally on the Cloudflare Workers runtime,
#    including /api/sync and the Durable Object
npm run build && npx wrangler dev

# 4. Deploy to Cloudflare (log in once with `npx wrangler login`)
npm run build && npx wrangler deploy
```

Other useful commands:

```bash
npm run build     # type-check the app and the Worker, then build the PWA
npm run preview   # serve the production build (good for testing install and offline)
npm test          # unit tests; see Testing above for the browser suite
```

**Deployment notes**

- `wrangler.jsonc` serves `dist/` as static assets and routes `/api/*` through the Worker. The `SyncSpace` Durable Object is declared in the config, so it is created automatically on deploy and needs no dashboard setup.
- **Git-connected deploys:** connect the repository in the Cloudflare dashboard (Workers Builds) with build command `npm run build` and deploy command `npx wrangler deploy`. Every push to `main` then redeploys.
- Using the app without sync needs no backend at all. `dist/` is a static site that any static host can serve.

---

## Disclaimer

DeckCheck is an independent, unofficial fan project. It is not affiliated with, endorsed by, or sponsored by Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, or any other trading card game publisher. Pokémon and all related names, card names and images are trademarks or copyrights of their respective owners and are used here only to identify products.

Card data and prices come from the free [TCGdex](https://tcgdex.dev) API, which in turn sources prices from TCGplayer and Cardmarket. Prices are estimates, can be out of date or missing, and are not financial advice. DeckCheck is a budgeting aid and makes no guarantee of accuracy, so check a price at the counter before you buy.

## License

Released under the [MIT License](LICENSE). The license covers the DeckCheck code only. It does not cover card art, names or other third-party content shown through TCGdex. Third-party packages keep their own licenses (for example, `jsqr` is Apache-2.0).
