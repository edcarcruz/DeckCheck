# DeckCheck

A mobile-first Progressive Web App (PWA) for Trading Card Game players. It combines hobby budgeting with behavioral tools that help prevent FOMO and tilt-driven impulse spending.

## Features

- **Budget dashboard:** shows the net remaining hobby budget (`monthlyLimit + tradeInBalance − spent`). The health bar is emerald below 75%, amber from 75% to 89%, and rose at 90% and above. A **FOMO Resisted** badge totals what you've passed on, and a **Trade-In / Sell Credit** wallet tracks credit from cards you sold or traded in.
- **48-hour Cooldown Vault:** park tempting cards or boxes here with a trigger tag and a short note on why you want them. Each item gets a live `HH:MM:SS` countdown, with an optional 72-hour cooldown for items over $50. When it unlocks, choose **Resisted (Pass)** or **Mindful Purchase**. Purchases can use trade-in credit first. A *Dev / Demo: Fast-Forward +48h* button skips ahead for testing.
- **Category buckets:** Singles & Upgrades, Sealed & Ripping, and Events & Supplies, each with a limit you can edit inline, plus an expense log.
- **Mindset insights:** compares planned and impulse spending, breaks spending down by trigger, and shows how often you pass on vaulted items. All charts are plain SVG/CSS.
- **LGS Counter Check:** a 3-question pause before any buy tagged Hype/FOMO or Tilt/Stress.
- **Live market reality checks (Pokémon):** the vault modal can search cards through the free, keyless [TCGdex](https://tcgdex.dev) API, which is called straight from the browser with nothing proxied or stored on a server. Picking a card fills in the name, set, finish and current TCGplayer market price, and shows a **Hype Spike Alert** when the Cardmarket average is more than 20% above its 30-day average. Vaulted cards re-check their price at most once every 24 hours, and the card shows `↓ $X since vaulted` or `↑ +X% while cooling down`. Search takes keywords rather than exact names. TCGdex can't match words out of order, so `src/utils/tcgdexSearch.ts` reads the keywords itself. "charizard 151 holo" becomes name + set + rarity, and "water energy" becomes type + category. If nothing matches, it retries without the filter that blocked it, then with looser name matching, and says what it did. The same card search is available when logging a Singles purchase. For Sealed purchases, a keyword set search such as "151 etb" or "crown zenith booster bundle" builds the name for you and picks the product type from your words. TCGdex has no sealed-product prices, so you enter those yourself. Manual entry still works for any product, other games, or when you're offline.
- **Monthly report ("Wrapped"):** *Insights → Monthly report* summarises any month with a month picker. It shows FOMO resisted, cooldown survival rate, a booster-box and tournament-entry equivalent, pass/buy rates per trigger, dodged bullets with any price drops, and the share of purchases funded by trade-in credit. **Share Monthly Report** draws a 1080×1350 image on a canvas, either shared through the system share sheet or saved as a PNG. It never includes your journal notes, and card names can be turned off.
- **Themes:** four dark palettes plus Light and Automatic (follows the phone), chosen in *Settings → Appearance*. A sun/moon button in the header flips between light and dark from any screen, and remembers which dark theme to return to.
- **Welcome tour:** new devices get a skippable six-step intro covering purpose, the vault, live prices, budgeting, insights and privacy. It's shown once, never to anyone who already has saved data, and can be replayed from *Settings → Welcome tour & guide*. The "seen" flag is stored per device and isn't synced or backed up.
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

## Disclaimer

DeckCheck is an independent, unofficial fan project. It is not affiliated with, endorsed by, or sponsored by Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, or any other trading card game publisher. Pokémon and all related names, card names and images are trademarks or copyrights of their respective owners and are used here only to identify products.

Card data and prices come from the free [TCGdex](https://tcgdex.dev) API, which in turn sources prices from TCGplayer and Cardmarket. Prices are estimates, can be out of date or missing, and are not financial advice. DeckCheck is a budgeting aid and makes no guarantee of accuracy, so check a price at the counter before you buy.

## License

Released under the [MIT License](LICENSE). The license covers the DeckCheck code only. It does not cover card art, names or other third-party content shown through TCGdex.
