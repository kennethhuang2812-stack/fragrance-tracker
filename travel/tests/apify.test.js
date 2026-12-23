// The Apify mode: Google Flights results fetched by an Apify scraper (Ken asked for Apify on
// 2026-12-07, because Google returns "No results" to cloud servers). Uses saved real rows; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apifyRowToFlight, apifyInputs, runApify, runWatchesOnly } from '../tools/apify.js';
import { isBudget } from '../lib/flights.js';
import { emptyData } from '../lib/merge.js';

const routes = JSON.parse(readFileSync(new URL('../routes.json', import.meta.url)));
// The saved watch rows are for 29 Dec 2026, so these tests watch that day whatever the app watches now.
routes.watches = [{ id: 'wedding-2026', label: 'Wedding flight', from: 'TYO', to: 'AKL', date: '2026-12-29', arriveBy: '2026-12-30' }];
// Three rows the memo23/google-flights-scraper actor returned on 2026-12-07 (MEL→AKL, 10 Dec).
const rows = JSON.parse(readFileSync(new URL('./fixtures/apify-rows.json', import.meta.url)));
const TODAY = '2026-12-07';
const mainOnly = { ...routes, watches: [] }; // the main-route tests leave the watched trip out

test('apifyRowToFlight maps a non-stop', () => {
  assert.deepEqual(apifyRowToFlight(rows[0]), {
    price: 375, roundTrip: false, stops: 0, airlines: 'Qatar Airways', operated: '',
    dep: '1:20 am', depDate: '2026-12-10', arr: '6:50 am', arrDate: '2026-12-10',
    fromAirport: 'Melbourne Airport', toAirport: 'Auckland Airport', mins: 210, via: [],
  });
});

test('apifyRowToFlight maps a one-stop and its operators', () => {
  const f = apifyRowToFlight(rows[1]);
  assert.equal(f.stops, 1);
  assert.equal(f.dep, '7:30 am');
  assert.equal(f.arr, '6:00 pm');
  assert.deepEqual(f.via, ['Gold Coast Airport']);
  assert.equal(f.airlines, 'Qantas');
  const jq = apifyRowToFlight({ ...rows[0], 'carrier-name': 'Qantas', 'segments-0-airline': 'Qantas', 'segments-0-operated-by': 'Jetstar Airways' });
  assert.equal(jq.operated, 'Jetstar Airways');
  assert.equal(isBudget(jq, routes.budgetAirlines), true);
  assert.equal(apifyRowToFlight({ ...rows[0], currency: 'NZD' }), null);
  assert.equal(apifyRowToFlight({ ...rows[0], 'record-type': 'summary' }), null);
});

test('apifyInputs: one run per direction of the main route, cheapest few decent fares per day', () => {
  const inputs = apifyInputs(routes, TODAY);
  assert.deepEqual(inputs.map(i => i.dir), ['MEL-AKL', 'AKL-MEL']);
  const i = inputs[0].input;
  assert.equal(i.origin, 'MEL');
  assert.equal(i.destination, 'AKL');
  assert.equal(i.departDate, '2026-12-08');
  assert.equal(i.departDateWindowDays, routes.apify.days - 1);
  assert.equal(i.maxItems, routes.apify.perDay);
  assert.equal(i.maxStops, 1);
  assert.equal(i.currency, 'AUD');
  assert.equal(i.market, 'AU');
  assert.equal(i.sortBy, 'price');
  assert.ok(i.excludeAirlines.includes('JQ') && i.excludeAirlines.includes('TR'));
  assert.equal(i.fillMissingPricesFromKayak, false);
});

// A stand-in for Apify's API: runs finish at once; each run's dataset holds the rows `rowsFor` gives.
function fakeApify(rowsFor) {
  const runs = [];
  const fetchFn = async (url, opts = {}) => {
    const reply = body => ({ ok: true, status: 200, json: async () => body });
    if (url.includes('/runs') && opts.method === 'POST') {
      const input = JSON.parse(opts.body);
      const id = `run${runs.length}`;
      runs.push({ id, input, auth: opts.headers.Authorization, url });
      return reply({ data: { id, status: 'RUNNING', defaultDatasetId: `ds-${id}` } });
    }
    if (url.includes('/actor-runs/')) {
      const id = url.split('/actor-runs/')[1].split('?')[0];
      return reply({ data: { id, status: 'SUCCEEDED', defaultDatasetId: `ds-${id}` } });
    }
    if (url.includes('/datasets/')) {
      const id = url.split('/datasets/ds-')[1].split('/')[0];
      return reply(rowsFor(runs.find(r => r.id === id).input));
    }
    throw new Error(`unexpected ${url}`);
  };
  return { runs, fetchFn };
}
const redated = (row, d) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' ? v.replaceAll('2026-12-10', d) : v]));

test('runApify starts one run per direction, retries the missing dates once, and merges everything', async () => {
  const { runs, fetchFn } = fakeApify(input => {
    if (input.origin !== 'MEL') return [];
    // First pass: only 10 Dec comes back. Retry: 11 Dec comes back too.
    return input.departDateWindowDays ? rows : [redated(rows[0], '2026-12-11')];
  });
  const { data, summary } = await runApify({
    data: emptyData(), routes: mainOnly, today: TODAY, token: 'test-token', fetchFn, pollMs: 0,
    usageFn: async () => 0.5, salesFn: async () => [],
  });
  assert.equal(runs.length, 4, 'two first runs and two retries');
  assert.ok(runs[0].url.includes('memo23~google-flights-scraper/runs'));
  assert.equal(runs[0].auth, 'Bearer test-token');
  const retry = runs.find(r => r.input.origin === 'MEL' && !r.input.departDateWindowDays);
  assert.equal(1 + retry.input.searches.length, routes.apify.days - 1, 'every missing date is retried');
  assert.ok(retry.input.searches.every(x => x.origin === 'MEL' && x.destination === 'AKL' && x.departDate));
  assert.equal(data.days['MEL-AKL']['2026-12-10'].nonstop.price, 375);
  assert.equal(data.days['MEL-AKL']['2026-12-10'].onestop.price, 563);
  assert.equal(data.days['MEL-AKL']['2026-12-11'].nonstop.price, 375);
  assert.equal(data.days['MEL-AKL']['2026-12-10'].nonstop.fromQ, 'MEL');
  assert.ok(summary.some(l => /Apify: US\$0\.50 of US\$5 used this month/.test(l)), summary.join('\n'));
});

test('runApify skips Apify when the month is nearly used up', async () => {
  let called = 0;
  const fetchFn = async () => { called++; return { ok: true, json: async () => ({ data: {} }) }; };
  const { data, summary } = await runApify({
    data: emptyData(), routes: mainOnly, today: TODAY, token: 't', fetchFn,
    usageFn: async () => routes.apify.maxMonthlyUsd + 0.01, salesFn: async () => [],
  });
  assert.equal(called, 0);
  assert.equal(data.meta.stoppedBy, 'apify-budget');
  assert.ok(summary.some(l => /skipped Apify/.test(l)));
});

// The watched trip (Tokyo → Auckland, 29 Dec) is checked in the same run, and keeps being checked
// after the main sweep stops for the month.
const watchRows = JSON.parse(readFileSync(new URL('./fixtures/apify-watch-rows.json', import.meta.url)));
const WATCH_TODAY = '2026-12-15';

test('runApify checks the watched trip and leads the summary with it', async () => {
  const { runs, fetchFn } = fakeApify(input => (input.origin === 'Tokyo' ? watchRows : input.origin === 'MEL' ? rows : []));
  const { data, summary } = await runApify({
    data: emptyData(), routes, today: WATCH_TODAY, token: 't', fetchFn, pollMs: 0,
    usageFn: async () => 1, salesFn: async () => [],
  });
  const w = runs.find(r => r.input.origin === 'Tokyo');
  assert.ok(w, 'a run for the watch');
  assert.equal(w.input.destination, 'AKL');
  assert.equal(w.input.departDate, '2026-12-29');
  assert.equal(w.input.departDateWindowDays, 0);
  assert.equal(w.input.currency, 'AUD');
  assert.ok(w.input.excludeAirlines.includes('JQ'));
  assert.equal(runs.filter(r => r.input.origin === 'Tokyo').length, 1, 'no retry when it worked');
  assert.deepEqual(Object.values(data.watches)[0].options.map(o => o.price), [1570, 1617]);
  assert.match(summary[0], /^Wedding flight \(Tokyo → Auckland, Tue 29 Dec\): \$1570/);
});

test('runApify keeps checking the watched trip after the main sweep stops for the month', async () => {
  const { runs, fetchFn } = fakeApify(input => (input.origin === 'Tokyo' ? watchRows : rows));
  const { data, summary } = await runApify({
    data: emptyData(), routes, today: WATCH_TODAY, token: 't', fetchFn, pollMs: 0,
    usageFn: async () => routes.apify.maxMonthlyUsd + 0.2, salesFn: async () => [],
  });
  assert.deepEqual(runs.map(r => r.input.origin), ['Tokyo'], 'only the watch ran');
  assert.equal(data.meta.stoppedBy, 'apify-budget');
  assert.equal(Object.values(data.watches)[0].status, 'ok');
  assert.match(summary[0], /^Wedding flight/);
});

test('runApify retries the watched trip once, then reports it could not check', async () => {
  let tokyo = 0;
  const { fetchFn } = fakeApify(input => (input.origin === 'Tokyo' ? (tokyo++, []) : rows));
  const { data, summary } = await runApify({
    data: emptyData(), routes, today: WATCH_TODAY, token: 't', fetchFn, pollMs: 0,
    usageFn: async () => 1, salesFn: async () => [],
  });
  assert.equal(tokyo, 2);
  assert.equal(Object.values(data.watches)[0].status, 'error');
  assert.match(summary[0], /couldn't check today/);
});

test('runApify stops the watch too just short of the monthly credit', async () => {
  const { runs, fetchFn } = fakeApify(() => watchRows);
  const { data, summary } = await runApify({
    data: emptyData(), routes, today: WATCH_TODAY, token: 't', fetchFn, pollMs: 0,
    usageFn: async () => routes.apify.watchMaxMonthlyUsd + 0.01, salesFn: async () => [],
  });
  assert.equal(runs.length, 0);
  assert.equal(Object.values(data.watches)[0].status, 'error');
  assert.match(summary[0], /couldn't check today: this month's Apify credit is nearly used up/);
});

test('runWatchesOnly checks just the watched trip and leaves the rest of the data alone', async () => {
  const { runs, fetchFn } = fakeApify(() => watchRows);
  const start = emptyData();
  start.meta.lastRun = '2026-12-15T05:47:00+11:00';
  start.days['MEL-AKL'] = { '2026-12-20': { checked: '2026-12-15', nonstop: { price: 400 }, onestop: null, hist: [] } };
  const { data, summary } = await runWatchesOnly({
    data: start, routes, today: WATCH_TODAY, token: 't', fetchFn, pollMs: 0,
    usageFn: async () => 3.5, run: '2026-12-15T13:10:00+11:00',
  });
  assert.deepEqual(runs.map(r => r.input.origin), ['Tokyo']);
  assert.equal(data.meta.lastRun, '2026-12-15T05:47:00+11:00', 'the main check time is untouched');
  assert.equal(data.days['MEL-AKL']['2026-12-20'].nonstop.price, 400);
  assert.equal(data.watches['wedding-2026'].checked, '2026-12-15T13:10:00+11:00');
  assert.match(summary[0], /^Wedding flight .*\$1570/);
  assert.ok(summary.some(l => /Apify: US\$3\.50 of US\$5/.test(l)));
});
