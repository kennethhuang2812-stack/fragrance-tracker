# Flight prices: iPhone app

Ken's flight price tracker. It shows the cheapest fare on a decent airline for each day over the
next 8 weeks, led by Melbourne ⇄ Auckland, plus his other routes to Sydney, Japan and China.
It's an installable web app (PWA), so no App Store is needed.

Files: index.html (the app), data.json (prices, written by the daily check), routes.json (the
routes and the budget-airline list), lib/ (code shared by the app and the check), tools/ (the
daily check), tests/, manifest.webmanifest, the icons, and sw.js (offline support).

## Install on iPhone
1. Once this folder is on GitHub Pages, open `<pages-url>/travel/` in Safari.
2. Tap Share, then Add to Home Screen. It opens full screen as "Flights" and works offline with
   the last prices it saw.

## What it shows
- **Melbourne ⇄ Auckland** first: a calendar for each direction, coloured from cheapest (green)
  to dearest (orange). Faded days are more than 2 days old. Tap a day to see the flights and
  links to Google Flights, Skyscanner and the airline.
- **Best pairs**: the cheapest out-and-back pairs for a range of nights (3–30 to start with).
  "Return ticket" means a round-trip fare beat the two one-ways.
- **Other routes**: each route's cheapest fare out and back, and how old its prices are.
- **Sales**: airline sales on these routes, shown at the top.

Prices are for one adult in economy, in AUD, and are the cheapest fare. That fare may not
include a checked bag (Air NZ's "seat" fares don't). Confirm on the airline's site before booking.

## Where prices come from
| Source | How | Notes |
|---|---|---|
| Google Flights | `https://www.google.com/travel/flights?q=...` pages, read one at a time with headless Chromium | Ken approved Google Flights for this app. robots.txt allows these pages. The check never loads `/travel/flights/search` (disallowed), never clicks Google's filters, never changes the browser's user agent, and stops for the day at a bot check. |
| Air New Zealand AU sale page | `airnewzealand.com.au/best-fares`, plain HTML | per-route sale fares and end dates |
| Air New Zealand NZ deals page | `airnewzealand.com/en-nz/book/flight-deals-best-fares` | the sale headline and end date |
| Qantas, Virgin Australia sale pages | not read | their prices load with JavaScript; the plain page has no route or price |
| Qatar Airways offers | not read | the site returns 403 to automated requests |

**Budget airlines are left out**, including when they fly a flight sold under another airline's
number (Google names the airline that flies the plane): Jetstar, Scoot, AirAsia, Zipair, Peach,
Spring Airlines, Spring Japan, Cebu Pacific, Tigerair, Bonza, Lion Air, Batik Air, VietJet, Jeju
Air, T'way, Jin Air, HK Express, Air Busan, Lucky Air, 9 Air, West Air and China United. The list
is in `routes.json`.

**Return tickets:** Google's result only describes the outbound flight of a return ticket, so a
return fare could hide a budget-airline flight home. Return-ticket totals are therefore not kept
for airlines that also run a budget airline (Qantas, Singapore Airlines, JAL, ANA, Cathay Pacific;
`roundTripUnsafe` in `routes.json`). A return-ticket total is only shown when it was checked at
least as recently as the one-way prices it beats.

## The daily check
**Current setup (from 2026-12-07, Ken's choice): Apify.** Google Flights answers cloud servers with
"No results", so the daily task fetches Google Flights results through Apify's
`memo23/google-flights-scraper` (Ken's `APIFY_TOKEN`), which reads the pages through Apify's proxies:

    node travel/tools/check.js apify travel/data.json

It makes one run per direction of Melbourne ⇄ Auckland for the next 28 days, keeping the 2 cheapest
fares per day after leaving out budget airlines (Google's filter, then the app's own check of who
flies each leg). Days Google answered with an error are retried once. Failed days aren't charged,
so a day's check costs about US$0.10 (about US$0.9 per 1,000 fares). It skips Apify when the month's
usage has reached `apify.maxMonthlyUsd` in `routes.json` (US$4 of the free plan's US$5). Other routes
aren't checked by Apify, to stay within the free credit.

**Watched trips** (`watches` in `routes.json`): one exact journey Ken has to make, checked first in
every daily run until its travel day. The first is Ken's flight home for a wedding: Tokyo → Auckland
on Tue 29 Dec 2026, landing by Wed 30 Dec. Each check is one Apify run (about 2 US cents) for every
decent-airline fare on the day with up to one stop; fares that land after `arriveBy` are left out.
The app shows it at the top, and the daily summary always leads with its price and the change since
the last check. It keeps going after the main sweep stops for the month, up to
`apify.watchMaxMonthlyUsd` (US$4.85). To check only the watched trips, for an extra check during the day:

    node travel/tools/check.js watch travel/data.json

The other modes below still work (Ken's browser, or this container's headless browser).

A scheduled Claude task ("Flight price check", in Ken's "Price tracker" project) runs each morning
Melbourne time. Google Flights returns "No results" to most searches from cloud servers, so the task
reads the pages in Claude's browser on Ken's computer, the way his fragrance and liquor checks read
shops that block cloud servers:

    node travel/tools/check.js plan travel/data.json --budget 90 > plan.json   # today's searches, with URLs
    node travel/tools/check.js script > script.js                              # the page script
    # in Ken's browser: open each URL, run the script, save one JSON line per search to results.jsonl
    node travel/tools/check.js apply travel/data.json results.jsonl --planned N

The page script waits for the results and returns only the cheapest 3 non-stop and 3 one-stop fares
on decent airlines. If Ken's browser isn't reachable, the task falls back to this container's
headless browser (`node travel/tools/check.js travel/data.json --budget 40`), which Google mostly
answers with "No results".

Either way it works down a priority list until it reaches the search budget or time limit, or Google
shows a bot check (or 6 blank results in a row):
1. Melbourne ⇄ Auckland, every day for the next 4 weeks, both ways;
2. weeks 5–8 every other day;
3. return-ticket prices for the 3 best pairs;
4. a second focus route, if one is set;
5. the other routes on fixed weekly dates, oldest first;
6. the rest of weeks 5–8, then more dates on other routes.

Then it reads the sale pages, saves `data.json` and prints a summary for the phone notification.
The summary leads with sales, a cheaper best pair, new lows, and drops of $40 or 10% on
Melbourne ⇄ Auckland.

## Changing routes
- **A second focus for a trip** (for example Auckland ⇄ Tokyo): set `"focus2": ["AKL", "TYO"]`
  in `routes.json`, or ask Claude to. It only uses searches left over after Melbourne ⇄ Auckland.
  Set it back to `null` afterwards.
- **Another route:** add a pair to `routes.json` (and a place if it's a new city).

## Tests

    node --test travel/tests/*.test.js

The app test serves the repository with `python3 -m http.server` and drives the page in
headless Chromium against `tests/fixtures/app-data.json`.
