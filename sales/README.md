# Sale Radar: NZ sales, your brands first

An installable web app (PWA), same idea as the other trackers in this repo. Shows sales that are on now and coming up at NZ stores (or stores that ship to NZ), with favourite brands ranked first.

This is now the **Sales** tab of the main app (`../app/sales.js`). `index.html` here only forwards to it; `data.json` here still feeds it.

## What it shows
- **On now / Coming up:** each sale with the store, what the deal is, max % off, categories, start and end dates (NZ time), the brands it covers, and a link.
- **Ranking:** a sale covering a favourite brand ranks highest (in bold), then "similar" brands, then the size of the discount, with a boost for big events (Boxing Day, Black Friday, Christmas) and sales starting soon.
- **Sale calendar:** Boxing Day, New Year, end of summer, mid-year, Singles Day, Black Friday, Cyber Monday.
- **Also check:** stores whose sites can't be read automatically (Hype DC, JD Sports, Rebel).

## Editing your brands
- On the phone: tap Settings, then **My brands**. Saved on that phone only.
- For everyone: edit `favourites` and `similar` at the top of `data.json`.

## Keeping sales fresh
`data.json` is a snapshot. To refresh, a Claude run reads each store's sale page (and searches for new Boxing Day / Black Friday announcements), then updates `sales`, `checked` dates and `updated`. A sale entry looks like:

```json
{"id": "diesel-fw26", "store": "Diesel NZ", "url": "...", "brands": ["Diesel"],
 "title": "FW26 Sale", "discount": "Up to 50% off", "maxPct": 50,
 "categories": ["Jeans", "Jackets"], "start": null, "end": null,
 "event": "Christmas", "nz": true, "checked": "2026-12-20", "notes": ""}
```

`start`/`end` are `YYYY-MM-DD` or `null` (unknown). A sale with a future `start` shows under Coming up; one past its `end` is hidden.
