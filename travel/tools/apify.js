// Google Flights results through Apify (Ken asked for Apify on 2026-12-07: Google returns
// "No results" to cloud servers). One run per direction of the main route covers the next few
// weeks; each day keeps the cheapest few decent-airline fares. Apify's pay-per-result pricing is
// about US$0.9 per 1,000 fares, so the run is capped and skipped when the month's credit is nearly used.
import { windowDates } from '../lib/plan.js';
import { googleUrl } from '../lib/links.js';
import { applyResults } from './check.js';

const API = 'https://api.apify.com/v2';

// "01:20" → "1:20 am", "18:00" → "6:00 pm"
function clock(hhmm) {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** One Apify result row → the app's flight shape, or null if it isn't an AUD flight row. */
export function apifyRowToFlight(row) {
  if (!row || (row['record-type'] && row['record-type'] !== 'flight')) return null;
  if (row.currency !== 'AUD' || typeof row.price !== 'number') return null;
  const segs = [];
  for (let i = 0; row[`segments-${i}-from-code`] || row[`segments-${i}-airline`]; i++) {
    segs.push({
      airline: row[`segments-${i}-airline`] || '', operated: row[`segments-${i}-operated-by`] || '',
      from: row[`segments-${i}-from-name`] || '', to: row[`segments-${i}-to-name`] || '',
    });
  }
  if (!segs.length) return null;
  const uniq = xs => [...new Set(xs.filter(Boolean))];
  return {
    price: row.price,
    roundTrip: false,
    stops: typeof row.stops === 'number' ? row.stops : segs.length - 1,
    airlines: uniq(segs.map(s => s.airline)).join(' and ') || row['carrier-name'] || '',
    operated: uniq(segs.map(s => s.operated)).join(', '),
    dep: clock(row['depart-time']), depDate: row['depart-date'],
    arr: clock(row['arrive-time']), arrDate: row['arrive-date'],
    fromAirport: segs[0].from, toAirport: segs[segs.length - 1].to,
    mins: typeof row['duration-minutes'] === 'number' ? row['duration-minutes'] : null,
    via: segs.slice(0, -1).map(s => s.to),
  };
}

/** The Apify runs for today: one per direction of the main route. */
export function apifyInputs(routes, today) {
  const cfg = routes.apify;
  const dates = windowDates(today, cfg.days);
  const [a, b] = routes.main;
  return [[a, b], [b, a]].map(([from, to]) => ({
    dir: `${from}-${to}`, fromQ: routes.places[from].q, toQ: routes.places[to].q, dates,
    input: {
      origin: routes.places[from].q, destination: routes.places[to].q,
      departDate: dates[0], departDateWindowDays: cfg.days - 1,
      currency: 'AUD', market: 'AU', language: 'en', adults: 1, cabinClass: 'economy',
      maxStops: 1, excludeAirlines: cfg.excludeCodes, sortBy: 'price', maxItems: cfg.perDay,
      kayakWhenGoogleEmpty: false, fillMissingPricesFromKayak: false, resolveBookingOptions: false,
    },
  }));
}

async function monthlyUsage(token, fetchFn) {
  const r = await fetchFn(`${API}/users/me/limits`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Apify limits returned ${r.status}`);
  return (await r.json()).data.current.monthlyUsageUsd;
}

const TERMINAL = ['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'];

// Start an actor run, wait for it (up to `maxMinutes`), and return its dataset rows.
async function actorRows({ actor, input, token, fetchFn, pollMs, maxMinutes = 20 }) {
  const auth = { Authorization: `Bearer ${token}` };
  const r = await fetchFn(`${API}/acts/${actor}/runs`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  if (!r.ok) throw new Error(`starting the run returned HTTP ${r.status}`);
  let run = (await r.json()).data;
  const until = Date.now() + maxMinutes * 60000;
  while (!TERMINAL.includes(run.status)) {
    if (Date.now() > until) throw new Error(`run ${run.id} was still going after ${maxMinutes} minutes`);
    if (pollMs) await new Promise(res => setTimeout(res, pollMs));
    const p = await fetchFn(`${API}/actor-runs/${run.id}?waitForFinish=60`, { headers: auth });
    if (!p.ok) throw new Error(`checking the run returned HTTP ${p.status}`);
    run = (await p.json()).data;
  }
  const items = await fetchFn(`${API}/datasets/${run.defaultDatasetId}/items?clean=true&format=json`, { headers: auth });
  if (!items.ok) throw new Error(`reading the results returned HTTP ${items.status}`);
  const rows = await items.json();
  if (!Array.isArray(rows)) throw new Error('unexpected reply');
  return rows;
}

/** Run the Apify searches, then merge them like any other results. Both directions run at once;
 * dates Google answered with an error are retried once in a single run per direction (failed dates
 * aren't charged, so a retry costs only the run start and the fares it finds). */
export async function runApify({ data, routes, today, token, fetchFn = fetch, usageFn = null, salesFn, pollMs = 5000 }) {
  const cfg = routes.apify;
  let usage = null;
  try { usage = await (usageFn ? usageFn() : monthlyUsage(token, fetchFn)); } catch (e) { usage = null; }
  const results = [];
  const notes = [];
  let stoppedHint = null;
  const label = dir => dir.replace('-', ' → ');
  if (usage !== null && usage >= cfg.maxMonthlyUsd) {
    stoppedHint = 'apify-budget';
  } else {
    const runs = apifyInputs(routes, today);
    const fetchRows = async input => actorRows({ actor: cfg.actor, input, token, fetchFn, pollMs });
    const first = await Promise.all(runs.map(run => fetchRows(run.input).catch(e => e)));
    const retryInputs = runs.map((run, i) => {
      const got = Array.isArray(first[i]) ? new Set(first[i].map(x => x['depart-date'])) : new Set();
      const missing = run.dates.filter(d => !got.has(d));
      if (!missing.length) return null;
      const one = d => ({ origin: run.input.origin, destination: run.input.destination, departDate: d });
      return { ...run.input, ...one(missing[0]), departDateWindowDays: 0, searches: missing.slice(1).map(one) };
    });
    const second = await Promise.all(retryInputs.map(input => (input ? fetchRows(input).catch(e => e) : [])));
    runs.forEach((run, i) => {
      const rows = [first[i], second[i]].filter(Array.isArray).flat();
      for (const e of [first[i], second[i]].filter(x => x instanceof Error)) {
        notes.push(`Apify ${label(run.dir)} failed: ${String(e.message || e).slice(0, 80)}.`);
        stoppedHint = 'apify-error';
      }
      for (const date of run.dates) {
        const flights = rows.filter(x => x['depart-date'] === date).map(apifyRowToFlight).filter(Boolean);
        results.push({ fromQ: run.fromQ, toQ: run.toQ, date, url: googleUrl(run.fromQ, run.toQ, date),
          status: flights.length ? 'ok' : 'blank', flights });
      }
    });
  }
  const out = await applyResults({ data, routes, today, results, planned: results.length, salesFn, stoppedHint });
  const cost = usage === null ? 'Apify: couldn\'t read this month\'s usage.'
    : `Apify: US$${usage.toFixed(2)} of US$${cfg.monthlyCreditUsd} used this month before this run.`;
  out.summary.splice(out.summary.length - 1, 0, ...notes, cost);
  return out;
}
