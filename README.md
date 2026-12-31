# Dip: one iPhone app for prices

Fragrance, drinks, watch and flight prices, brand sales and a price converter in one installable web app (PWA). No App Store needed and no build step.

| Tab | Shows | Prices come from |
|---|---|---|
| Today | The watched flight, the big sales, what you're watching, the best buy, deals from each tab | all the files below |
| Fragrance | Deals, all fragrances, dupes | `data.json` |
| Drinks | Deals, all drinks, duty free | `alcohol/data.json` |
| Watches | Each watch on the list, new and second-hand, with a price history for both | `watches/data.json` |
| Flights | The watched trip, Melbourne and Auckland fares by day, cheapest trips | `travel/data.json`, `travel/routes.json` |
| Sales | On now, coming up, offers at the fragrance stores, Travel (Melbourne and Japan) | `sales/data.json`, `data.json`, `sales/overseas/data.json` |
| Convert | What a price costs in 12 countries with Wise and card fees | open.er-api.com, api.wise.com, with saved rates in `app/convert.js` |
| Saved (bookmark at the top) | Watching (with favourite watches), owned, want, tried | saved on the phone |

Files: `index.html` (the shell), `app/core.js` (tabs, tiles, charts, loading), `app/fragrance.js`, `app/drinks.js`, `app/watches.js`, `app/flights.js` (uses `travel/lib/`), `app/sales.js`, `app/convert.js`, `app/move.js` (copies saved things to another icon), `app/today.js` (Today, Saved and Search), `app/style.css`, `sw.js` (offline), `icon.svg` (the icon the three PNGs are rendered from). When a file in `app/` changes, bump `CACHE` in `sw.js`.

Design rules, and where each one comes from: `docs/design.md`.

Addresses: `#fragrance`, `#drinks`, `#watches`, `#flights`, `#sales`, `#convert` open a tab, `#<id>` a fragrance, `#d/<id>` a drink, `#w/<id>` a watch and `#f/MEL-AKL` a flight route.

Sephora, Sephora NZ, Chemist Warehouse NZ and Farmers only open in a real browser, so their prices come from `tools/nzbrowser.py`, run through Claude's browser on Ken's computer.

Watches are matched by reference number, in `tools/watches.py`. It reads 7 Australian stores for new prices, and 7 Australian and 12 overseas dealers for second-hand ones (converted, with 10% GST added, shipping left out), and searches Yahoo Auctions, Yahoo Flea Market and Mercari in Japan for the Japanese ones. `watches.py market` reads Chrono24 and one Instagram seller through Apify (needs `APIFY_TOKEN`), meant for once a week: it spends at most US$0.40 a run and skips once US$4 of the month's credit is used. Japan shows the best offer there for each watch in yen, against `past`. `past` on each watch is what it has gone for: dealers' sold listings, sold Mercari ones, plus auction results. `spec` on each watch is what the list can be filtered and sorted by (type, movement, dial colour, complications, size in mm, decade, case material and shape), in the words listed under `FACETS` in `app/watches.js`. Every new watch needs one, and a test checks it; leave `size` as `[]` when it isn't known. My list holds watches that usually go for $10,000 or less and have past sales. A watch with `idea` is a suggestion, shown under Ideas until it is added on the phone. Limited shows every limited edition from both lists: those under the `Limited editions` heading, and any other watch with `limited`. `watches.py add` puts a watch on the list, `check` saves today's prices and finds a photo for any watch without one (set `img` by hand when the dial colour matters). Tests: `python3 -m unittest discover -s tests`.

Past purchases (`fpt-bought`: `{id: [{d, ml, store, p}]}`) are saved on the phone and shown on the fragrance page. This site is public, so never put them in `data.json`; bring them in through Settings, Move saved things.

## Install on iPhone
1. Put this folder on any HTTPS host (GitHub Pages, Netlify Drop, Cloudflare Pages).
2. Open the URL in Safari, tap Share, then Add to Home Screen.
3. It opens full screen with its own icon and works offline with the last prices it saw.

## Keeping prices fresh
The scheduled checks edit the data files on `main`; the app reads them each time it opens. A price is treated as old when its store was last read more than 10 days before the newest check (21 days for fragrances, which are checked on Mondays and Thursdays), and is then only used if nothing newer exists.

Stars, alerts, prices added by hand and notes are saved on the phone only, separately for each Home Screen icon. Settings, Move saved things copies them from one icon to another. A new saved setting has to be added to the lists at the top of `app/move.js`. Test: `node --test tests/*.test.mjs`.

## Other apps in this repo
- `alcohol/`: drinks data and price checker. Its page forwards to the Drinks tab on GitHub Pages; the same page is still published to Claude, so keep it working.
- `sales/`: sales data. Its page forwards to the Sales tab. `sales/overseas/data.json` feeds Travel. It is separate so the scheduled sales check, which rewrites `sales/data.json`, can't drop it, and nothing refreshes it on a schedule.
- `travel/`: flight data, routes, shared code and the flight check. Its page forwards to the Flights tab.
- `jobs/`: Job Radar, one search across job boards and company career pages, with an application tracker.
