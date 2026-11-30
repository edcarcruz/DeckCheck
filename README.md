# DeckCheck

A mobile-first Progressive Web App (PWA) for Trading Card Game players. It combines hobby budgeting with behavioral tools that help prevent FOMO and tilt-driven impulse spending.

## Features

- **Budget dashboard:** shows the net remaining hobby budget (`monthlyLimit + tradeInBalance − spent`). The health bar is emerald below 75%, amber from 75% to 89%, and rose at 90% and above. A **FOMO Resisted** badge totals what you've passed on, and a **Trade-In / Sell Credit** wallet tracks credit from cards you sold or traded in.
- **48-hour Cooldown Vault:** park tempting cards or boxes here with a trigger tag and a short note on why you want them. Each item gets a live `HH:MM:SS` countdown, with an optional 72-hour cooldown for items over $50. When it unlocks, choose **Resisted (Pass)** or **Mindful Purchase**. Purchases can use trade-in credit first. A *Dev / Demo: Fast-Forward +48h* button skips ahead for testing.
- **Category buckets:** Singles & Upgrades, Sealed & Ripping, and Events & Supplies, each with a limit you can edit inline, plus an expense log.
- **Mindset insights:** compares planned and impulse spending, breaks spending down by trigger, and shows how often you pass on vaulted items. All charts are plain SVG/CSS.
- **LGS Counter Check:** a 3-question pause before any buy tagged Hype/FOMO or Tilt/Stress.
- **Device sync:** keeps your phone and tablet in sync using a private 20-character code, which you can type in or scan as a QR code. No account is needed. Each device saves every change locally first and syncs in the background. Edits made offline on both devices are merged record by record, and deletions carry over to the other devices.
- **Offline and installable:** a service worker from `vite-plugin-pwa` caches the app. Data is stored in `localStorage` under `deckcheck_v1`, and you can export or import a JSON backup from Settings.

## Stack

Vite · React 18 · TypeScript · Tailwind CSS 4 · lucide-react · vite-plugin-pwa

## Development

```bash
npm install
npm run dev       # local dev server
npm run build     # type-check + production build (includes service worker)
npm run preview   # serve the production build to test install/offline
npm run dev:full  # build + run the Cloudflare Worker locally (includes the sync API)
```

## Hosting

DeckCheck is deployed as a Cloudflare Worker. See `wrangler.jsonc`.

- Workers Static Assets serves the PWA from `dist/`.
- `worker/index.ts` handles `/api/sync/:code`. Each sync code has its own SQLite-backed Durable Object (`SyncSpace`), which stores the merged state. Durable Objects are created automatically on deploy, so you don't need to set anything up in the dashboard.
- Cloudflare build settings are build command `npm run build` and deploy command `npx wrangler deploy`.

## Structure

```
src/
  components/   UI screens, sheets and primitives
  hooks/        useDeckCheckStore (state + persistence), useNow (ticking clock)
  types/        deckcheck.ts data models
  utils/        storage, schema, sync merge, budget math, formatting, constants
worker/         Cloudflare Worker + sync Durable Object
```
