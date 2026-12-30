# Price tools

Helpers the fragrance price check can run in its cloud session.

- `render_page.js` reads a store page with Playwright (a real headless browser), for stores
  whose prices only appear after JavaScript runs. It checks robots.txt first and stops on a
  bot check instead of trying to get past it. `node tools/render_page.js <url> ...`
- `cc_history.py` finds past prices for tracked listings in Common Crawl's public web archive
  (data.commoncrawl.org). It prints `{listing id: {date: AUD price}}`.
  `python3 tools/cc_history.py data.json out.json CC-MAIN-2026-43 [more crawls]`
- `apify_prices.py` reads Big W and Kmart prices through Apify, since Big W drops cloud
  connections and Kmart has a bot check. Big W uses `axlymxp/bigw-product-scraper` (about
  US$4 per 1,000 products) and Kmart uses `omkar-cloud/kmart-scraper` (first 5,000 products a
  month free). Needs `APIFY_TOKEN` in the environment. A full run costs about US$0.03.
  `python3 tools/apify_prices.py data.json [--only bigw|kmart] [--dry-run] [--save-raw DIR]`
- `dutyfree.py` reads airport duty free prices. Melbourne Airport Duty Free (rid `dfmel`, the
  Laneway pre-order site) is read from its product pages: `python3 tools/dutyfree.py check data.json`.
  `catalogue out.json` lists every fragrance and liquor product there, for finding new listings.
  Auckland Airport Duty Free (rid `dfakl`, The Mall, NZD) refuses cloud servers, so its prices are
  added by hand for now.
- `nzshops.py` reads four New Zealand stores on Shopify, in NZD: Bargain Chemist (`bargainnz`),
  Life Pharmacy (`lifenz`), My Perfume Shop NZ (`mpsnz`) and Perfume NZ (`perfumenz`). It reads each
  store's whole fragrance catalogue from `/products.json` (about 125 page reads, 3 minutes) and matches
  tracked fragrances by brand, name, concentration and size, skipping testers, sets and flankers.
  `python3 tools/nzshops.py add data.json` adds new matches and refreshes prices;
  `python3 tools/nzshops.py res data.json out.json` only reads today's prices (the price check uses this).
  Farmers, Chemist Warehouse NZ, The Warehouse, Adore Beauty NZ and Sephora NZ refuse cloud servers,
  so they need Ken's browser or hand prices. Smith & Caughey's closed in 2025.
- `watches.py` reads new and second-hand prices for the watches in `watches/data.json`, matched by
  reference number (about three minutes). It also keeps what each watch has gone for and finds missing photos. `python3 tools/watches.py check watches/data.json` saves
  today's prices, `find "Tudor" "79030N"` looks a reference up, and `add` puts a watch on the list.
  `market` reads Chrono24 and Instagram through Apify, once a week at most.
- `images.py` finds a product photo for each fragrance from the store pages it is already
  tracked at (Shopify product JSON, or the page's og:image / JSON-LD image), checking robots.txt
  first and skipping hand-only stores and bot checks. It saves `img`, `imgFrom` (store id) and,
  for photos not on plain white, `imgBg` (edge colour) on each product. New fragrances only:
  `python3 tools/images.py data.json`; redo all: `--all`; one: `--only <pid>`.

Puppeteer and Selenium do the same job as Playwright, and Scrapy is a crawler framework, so
they are not added. Chrome DevTools is a browser panel rather than something to install.

## Where the prices live

`data.json` in this repository is the main copy of every price. The morning price check and the
sales check edit it directly and push to `main`. The Claude artifact page (`artifact/index.html`,
published at https://claude.ai/artifact/Aqi71ZEHxZbp3hpH4xMBpc) is republished with `data.json`
alongside it, and only keeps the watchlist and price targets in the artifact's own database.
