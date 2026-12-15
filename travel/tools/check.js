// The daily flight price check: works down today's search plan, records what it finds in
// travel/data.json and prints a short summary for the scheduled task's notification.
//
// Two ways to run it:
// - In Ken's browser (normal): Google Flights returns "No results" to cloud servers, so the daily
//   task reads the pages in Claude's browser on Ken's computer, the way his other trackers read shops
//   that block cloud servers.
//     node travel/tools/check.js plan travel/data.json [--budget 90] > plan.json   (the searches, with URLs)
//     node travel/tools/check.js script                                            (the page script to run on each)
//     node travel/tools/check.js apply travel/data.json results.jsonl --planned N  (merge, save, summary)
// - In this container's headless browser (fallback):
//     node travel/tools/check.js travel/data.json [--budget N] [--minutes M]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { planSearches } from '../lib/plan.js';
import { emptyData, applyDay, applyRoundTrip, prune } from '../lib/merge.js';
import { bestPairs } from '../lib/pairs.js';
import { notable } from '../lib/notable.js';
import { googleUrl } from '../lib/links.js';
import { robotsAllowsFlights, pageResult, checkFlights } from './google.js';

const MAX_BLANKS_IN_A_ROW = 6;

export function melbourneToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(now);
}

export function melbourneIso(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(p => [p.type, p.value]));
  const local = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
  const off = Math.round((Date.parse(local + 'Z') - Math.floor(now.getTime() / 1000) * 1000) / 60000);
  const sign = off >= 0 ? '+' : '-', a = Math.abs(off);
  return `${local}${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

const STOPPED = {
  budget: 'stopped at the search budget',
  time: 'stopped at the time limit',
  bot: "stopped by Google's bot check",
  blanks: `stopped after ${MAX_BLANKS_IN_A_ROW} blank searches in a row`,
  robots: "Google's robots.txt no longer allows these pages, so nothing was searched",
  'robots-unreadable': "couldn't read Google's robots.txt, so nothing was searched",
  browser: "Ken's browser stopped before every planned search",
  'apify-budget': "skipped Apify's Melbourne ⇄ Auckland sweep: this month's credit is nearly used up",
  'apify-error': 'Apify returned an error',
  null: 'finished every planned search',
};

/** The airport words a search's results must show (guards against a stale page for other airports). */
export const expectFor = (routes, fromQ, toQ) => ({ from: (routes.airportWords || {})[fromQ], to: (routes.airportWords || {})[toQ] });

/** One key per search, used to match browser results to the plan. */
export const resultKey = s => [s.fromQ, s.toQ, s.date, s.back || ''].join('|');

/** Run one daily check. Returns the updated data and the summary lines. */
export async function runCheck({ data, routes, today, budget = 140, minutes = 70, searchFn, salesFn, sleepFn,
  robotsFn = robotsAllowsFlights, maxBlanks = MAX_BLANKS_IN_A_ROW, roundTripSearches = null, run = null, stoppedHint = null }) {
  const before = structuredClone(data);
  prune(before, today);
  prune(data, today);
  const runId = run || melbourneIso();
  const started = Date.now();
  const [a, b] = routes.main;
  const mainDirs = [`${a}-${b}`, `${b}-${a}`];
  let searches = 0, blanks = 0, inARow = 0, stoppedBy = null;
  const SKIP = 'skip';

  const search = async (fromQ, toQ, date, backDate) => {
    if (searches >= budget) { stoppedBy = 'budget'; return null; }
    if (Date.now() - started > minutes * 60000) { stoppedBy = 'time'; return null; }
    const r = await searchFn(fromQ, toQ, date, backDate, searches > 0 ? sleepFn : null);
    if (r.status === SKIP) return SKIP; // not part of this run (browser mode)
    searches++;
    if (r.status === 'bot') { stoppedBy = 'bot'; return null; }
    if (r.status !== 'ok') {
      blanks++; inARow++;
      if (inARow >= maxBlanks) stoppedBy = 'blanks';
      return [];
    }
    inARow = 0;
    return r.flights;
  };

  const robots = await robotsFn();
  if (!robots.ok) stoppedBy = /disallows/.test(robots.why || '') ? 'robots' : 'robots-unreadable';
  const plan = stoppedBy ? [] : planSearches(routes, data, today);
  const firstBlock = plan.filter(s => s.block === 'main' || s.block === 'main2');
  const later = plan.filter(s => s.block !== 'main' && s.block !== 'main2');

  // Each stored flight remembers which airport search found it (Sydney vs Western Sydney), so the
  // app's links open the search that has it.
  const apply = (s, flights) => applyDay(data, s.dir, s.date,
    flights && flights.map(f => ({ ...f, fromQ: s.fromQ, toQ: s.toQ })), today, routes.budgetAirlines, runId);

  for (const s of firstBlock) {
    const flights = await search(s.fromQ, s.toQ, s.date);
    if (flights === SKIP) continue;
    if (flights === null || stoppedBy) { if (flights) apply(s, flights); break; }
    apply(s, flights);
  }
  if (!stoppedBy) {
    const pairs = roundTripSearches || bestPairs(data.days[mainDirs[0]], data.days[mainDirs[1]],
      { limit: 3, after: today, roundTrips: data.roundTrips[mainDirs[0]] || [] })
      .map(p => ({ fromQ: routes.places[a].q, toQ: routes.places[b].q, date: p.out, back: p.back }));
    for (const p of pairs) {
      const flights = await search(p.fromQ, p.toQ, p.date, p.back);
      if (flights === SKIP) continue;
      if (flights === null || stoppedBy) break;
      applyRoundTrip(data, mainDirs[0], p.date, p.back, flights, today, routes.budgetAirlines, routes.roundTripUnsafe || []);
    }
  }
  if (!stoppedBy) {
    for (const s of later) {
      const flights = await search(s.fromQ, s.toQ, s.date);
      if (flights === SKIP) continue;
      if (flights === null) break;
      apply(s, flights);
      if (stoppedBy) break;
    }
  }
  if (!stoppedBy && stoppedHint) stoppedBy = stoppedHint;

  try {
    const items = await salesFn(routes, today);
    data.sales = { checked: today, items };
  } catch (e) { /* keep the last sales seen */ }
  prune(data, today);

  const fresh = dirs => dirs.reduce((n, dir) => n + Object.values(data.days[dir] || {}).filter(d => d.checked === today).length, 0);
  const mainDaysFresh = fresh(mainDirs);
  const otherDaysFresh = fresh(Object.keys(data.days).filter(d => !mainDirs.includes(d)));
  const mainTotal = 2 * routes.windowDays;
  const mainText = mainDaysFresh >= mainTotal ? 'Melbourne ⇄ Auckland fully up to date'
    : `Melbourne ⇄ Auckland ${mainDaysFresh} of ${mainTotal} days up to date`;
  const note = `Checked ${searches} searches (${blanks} blank); ${mainText}; ${STOPPED[stoppedBy]}.`;
  data.meta = { lastRun: melbourneIso(), note, searches, blanks, stoppedBy, coverage: { mainDaysFresh, otherDaysFresh } };

  let lines = [];
  try { lines = notable(before, data, routes, today); } catch (e) { lines = [`Couldn't work out today's changes: ${String(e).slice(0, 120)}`]; }
  const summary = [...(lines.length ? lines : ['No big changes on Melbourne ⇄ Auckland today.']), note];
  return { data, summary };
}

/** Today's searches for Ken's browser, most important first: Melbourne ⇄ Auckland, then up to 3
 * return tickets for the best pairs so far, then the other routes. */
export function planRun(routes, data, today, budget = 90) {
  const copy = structuredClone(data);
  prune(copy, today);
  const plan = planSearches(routes, copy, today);
  const first = plan.filter(s => s.block === 'main' || s.block === 'main2');
  const rest = plan.filter(s => s.block !== 'main' && s.block !== 'main2');
  const [a, b] = routes.main;
  const o = `${a}-${b}`, r = `${b}-${a}`;
  const rts = bestPairs(copy.days[o], copy.days[r], { limit: 3, after: today, roundTrips: copy.roundTrips[o] || [] })
    .map(p => ({ dir: o, fromQ: routes.places[a].q, toQ: routes.places[b].q, date: p.out, back: p.back }));
  return [...first, ...rts, ...rest].slice(0, budget).map(s => ({
    dir: s.dir, fromQ: s.fromQ, toQ: s.toQ, date: s.date, ...(s.back ? { back: s.back } : {}),
    url: googleUrl(s.fromQ, s.toQ, s.date, s.back),
  }));
}

/** Merge collected results: {fromQ, toQ, date, back?, url, status, labels} from Ken's browser, or
 * {..., status, flights} already parsed (Apify). */
export async function applyResults({ data, routes, today, results, planned, salesFn, stoppedHint = null }) {
  const byKey = new Map(results.map(r => [resultKey(r), r]));
  const searchFn = async (fromQ, toQ, date, back) => {
    const r = byKey.get(resultKey({ fromQ, toQ, date, back }));
    if (!r) return { status: 'skip', flights: [] };
    if (r.status === 'bot') return { status: 'bot', flights: [] };
    if (r.status !== 'ok') return { status: 'blank', flights: [] };
    if (r.flights) return checkFlights(r.flights, date, back, expectFor(routes, fromQ, toQ));
    return pageResult(r.labels || [], date, back, r.url || googleUrl(fromQ, toQ, date, back), expectFor(routes, fromQ, toQ));
  };
  const roundTripSearches = results.filter(r => r.back).map(r => ({ fromQ: r.fromQ, toQ: r.toQ, date: r.date, back: r.back }));
  return runCheck({
    data, routes, today, budget: Infinity, minutes: Infinity, searchFn, salesFn, sleepFn: async () => {},
    robotsFn: async () => ({ ok: true }), maxBlanks: Infinity, roundTripSearches,
    stoppedHint: stoppedHint || (results.length < (planned || 0) ? 'browser' : null),
  });
}

/** The script Ken's browser runs on each Google Flights page. It waits for the results, then
 * returns the cheapest 3 non-stop and 3 one-stop fares on decent airlines (labels only), so the
 * task's context stays small. An async expression, so it can be awaited. */
export function pageScript(budgetAirlines) {
  return `(async () => {
  const BUDGET = ${JSON.stringify(budgetAirlines)};
  const norm = s => String(s).toLowerCase().replace(/[\\u2018\\u2019\`]/g, "'");
  let status = '', labels = [];
  for (let i = 0; i < 40; i++) {
    const t = document.body ? document.body.innerText : '';
    if (/unusual traffic|not a robot|recaptcha/i.test(t.slice(0, 3000)) || location.pathname.startsWith('/sorry')) { status = 'bot'; break; }
    if (/No results returned/i.test(t)) { status = 'blank'; break; }
    const all = [...new Set([...document.querySelectorAll('[aria-label^="From "]')].map(e => e.getAttribute('aria-label')))];
    if (all.length && /results returned/.test(t)) { labels = all; status = 'ok'; break; }
    await new Promise(r => setTimeout(r, 500));
  }
  const price = l => +((l.match(/^From ([\\d,]+)/) || [0, '0'])[1].replace(/,/g, ''));
  const stops = l => (/Non-stop/.test(l) ? 0 : +((l.match(/(\\d+) stops? flight/) || [0, 9])[1]));
  const who = l => norm(((l.match(/flight with ([^.]+)\\./) || [])[1] || '') + ' ' + [...l.matchAll(/Operated by ([^.]+)\\./g)].map(m => m[1]).join(' '));
  const ok = labels.filter(l => stops(l) <= 1 && !BUDGET.some(b => who(l).includes(norm(b)))).sort((a, b) => price(a) - price(b));
  const pick = [...ok.filter(l => stops(l) === 0).slice(0, 3), ...ok.filter(l => stops(l) === 1).slice(0, 3)];
  return { url: location.href, status: status || 'blank', labels: pick };
})()`;
}

/** Command-line arguments; throws on a bad number rather than running without limits. */
export function parseArgs(argv) {
  const cmd = ['plan', 'apply', 'script', 'apify', 'watch'].includes(argv[0]) ? argv[0] : 'run';
  const args = cmd === 'run' ? argv : argv.slice(1);
  const out = { cmd, file: undefined, budget: undefined, minutes: undefined, planned: undefined, rest: [] };
  for (let i = 0; i < args.length; i++) {
    const m = args[i].match(/^--(budget|minutes|planned)$/);
    if (m) {
      const v = args[i + 1];
      if (v === undefined || !/^\d+$/.test(v)) throw new Error(`--${m[1]} needs a number`);
      out[m[1]] = +v; i++;
    } else if (args[i].startsWith('--')) throw new Error(`unknown option ${args[i]}`);
    else if (!out.file) out.file = args[i];
    else out.rest.push(args[i]);
  }
  return out;
}

const USAGE = `Usage:
  node travel/tools/check.js apify travel/data.json        (Google Flights via Apify; needs APIFY_TOKEN)
  node travel/tools/check.js watch travel/data.json        (only the watched trips, via Apify)
  node travel/tools/check.js plan travel/data.json [--budget 90]
  node travel/tools/check.js script
  node travel/tools/check.js apply travel/data.json results.jsonl --planned N
  node travel/tools/check.js travel/data.json [--budget N] [--minutes M]`;

async function main(argv) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { console.error(`${e.message}\n${USAGE}`); process.exit(2); }
  const routes = JSON.parse(readFileSync(new URL('../routes.json', import.meta.url), 'utf8'));
  if (opts.cmd === 'script') { console.log('await ' + pageScript(routes.budgetAirlines)); return; }
  if (!opts.file) { console.error(USAGE); process.exit(2); }
  const data = existsSync(opts.file) ? JSON.parse(readFileSync(opts.file, 'utf8')) : emptyData();
  const today = melbourneToday();
  const { fetchSales } = await import('./sales.js');

  if (opts.cmd === 'plan') {
    const searches = planRun(routes, data, today, opts.budget ?? 90);
    console.log(JSON.stringify({ today, planned: searches.length, searches }, null, 1));
    return;
  }
  if (opts.cmd === 'apify') {
    const token = process.env.APIFY_TOKEN;
    if (!token) { console.error('APIFY_TOKEN is not set.'); process.exit(2); }
    const { runApify } = await import('./apify.js');
    const { data: out, summary } = await runApify({ data, routes, today, token, salesFn: fetchSales });
    writeFileSync(opts.file, JSON.stringify(out), 'utf8');
    console.log(summary.join('\n'));
    return;
  }
  if (opts.cmd === 'watch') {
    const token = process.env.APIFY_TOKEN;
    if (!token) { console.error('APIFY_TOKEN is not set.'); process.exit(2); }
    const { runWatchesOnly } = await import('./apify.js');
    const { data: out, summary } = await runWatchesOnly({ data, routes, today, token, run: melbourneIso() });
    writeFileSync(opts.file, JSON.stringify(out), 'utf8');
    console.log(summary.join('\n'));
    return;
  }
  if (opts.cmd === 'apply') {
    if (!opts.rest[0]) { console.error(USAGE); process.exit(2); }
    const results = readFileSync(opts.rest[0], 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
    const { data: out, summary } = await applyResults({ data, routes, today, results, planned: opts.planned, salesFn: fetchSales });
    writeFileSync(opts.file, JSON.stringify(out), 'utf8');
    console.log(summary.join('\n'));
    return;
  }

  const { openBrowser, search } = await import('./google.js');
  const { browser, ctx } = await openBrowser();
  try {
    const { data: out, summary } = await runCheck({
      data, routes, today,
      budget: opts.budget, minutes: opts.minutes,
      searchFn: async (f, t, d, back, pause) => {
        if (pause) await pause(4000 + Math.random() * 4000);
        return search(ctx, f, t, d, back, expectFor(routes, f, t));
      },
      salesFn: fetchSales,
      sleepFn: ms => new Promise(r => setTimeout(r, ms)),
    });
    writeFileSync(opts.file, JSON.stringify(out), 'utf8');
    console.log(summary.join('\n'));
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(e => { console.error(e); process.exit(1); });
}
