# Price Tracker: one iPhone app

Fragrance prices, drinks prices and brand sales in one installable web app (PWA). No App Store needed and no build step.

| Tab | Shows | Prices come from |
|---|---|---|
| Today | The best deal, Boxing Day countdown, deals from each tab | all three files |
| Fragrance | Deals, all fragrances, dupes | `data.json` |
| Drinks | Deals, all drinks, duty free | `alcohol/data.json` |
| Sales | On now, coming up, offers at the fragrance stores | `sales/data.json`, `data.json` |
| Saved | Watching, owned, want, tried | saved on the phone |

Files: `index.html` (the shell), `app/core.js` (tabs, tiles, charts, loading), `app/fragrance.js`, `app/drinks.js`, `app/sales.js`, `app/today.js` (Today, Saved and Search), `app/style.css`, `sw.js` (offline). When a file in `app/` changes, bump `CACHE` in `sw.js`.

Addresses: `#fragrance`, `#drinks`, `#sales` open a tab, `#<id>` a fragrance and `#d/<id>` a drink.

## Install on iPhone
1. Put this folder on any HTTPS host (GitHub Pages, Netlify Drop, Cloudflare Pages).
2. Open the URL in Safari, tap Share, then Add to Home Screen.
3. It opens full screen with its own icon and works offline with the last prices it saw.

## Keeping prices fresh
The scheduled checks edit the three data files on `main`; the app reads them each time it opens. A price is treated as old when its store was last read more than 10 days before the newest check, and is then only used if nothing newer exists.

Stars, alerts, prices added by hand and notes are saved on the phone only.

## Other apps in this repo
- `alcohol/`: drinks data and price checker. Its page forwards to the Drinks tab on GitHub Pages; the same page is still published to Claude, so keep it working.
- `sales/`: sales data. Its page forwards to the Sales tab.
- `jobs/`: Job Radar, one search across job boards and company career pages, with an application tracker.
