// The watched trip: one exact flight Ken has to take (now Tokyo → Auckland on Fri 29 Jan 2027, landing
// by Sat 30 Jan). The other tests use a 29 Dec trip, to match four real rows Apify returned on 2026-12-15.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveWatches, watchOptions, applyWatch, watchLines, pruneWatches } from '../lib/watch.js';
import { watchFlight } from '../tools/apify.js';

const routes = JSON.parse(readFileSync(new URL('../routes.json', import.meta.url)));
// NZ98 non-stop $1,617; CX527+CX113 $1,570; CX501+CX195 $1,973 (lands 31 Dec); QF50+JQ217 $2,218 (Jetstar leg).
const rows = JSON.parse(readFileSync(new URL('./fixtures/apify-watch-rows.json', import.meta.url)));
const flights = rows.map(watchFlight);
const W = { id: 'wedding', from: 'TYO', to: 'AKL', date: '2026-12-29', arriveBy: '2026-12-30', label: 'Wedding flight' };
const RUN = '2026-12-15T05:47:00+11:00';
const RUN2 = '2026-12-16T05:47:00+11:00';

test('routes.json watches the wedding flight home', () => {
  const w = routes.watches.find(x => x.from === 'TYO' && x.to === 'AKL');
  assert.ok(w, 'a Tokyo → Auckland watch');
  assert.equal(w.date, '2027-01-29');
  assert.equal(w.arriveBy, '2027-01-30');
  assert.ok(routes.apify.watchMaxMonthlyUsd > routes.apify.maxMonthlyUsd, 'the watch keeps going after the main sweep stops');
  assert.ok(routes.apify.watchMaxMonthlyUsd < routes.apify.monthlyCreditUsd);
});

test('liveWatches keeps a watch up to and including its travel day', () => {
  const r = { watches: [W] };
  assert.equal(liveWatches(r, '2026-12-15').length, 1);
  assert.equal(liveWatches(r, '2026-12-29').length, 1);
  assert.equal(liveWatches(r, '2026-12-30').length, 0);
  assert.equal(liveWatches({}, '2026-12-15').length, 0);
});

test('watchFlight keeps the flight numbers', () => {
  assert.deepEqual(flights[0].nums, ['NZ98']);
  assert.deepEqual(flights[1].nums, ['CX527', 'CX113']);
});

test('watchOptions: lands in time, decent airlines only, cheapest first', () => {
  const opts = watchOptions(flights, W, routes.budgetAirlines);
  assert.deepEqual(opts.map(o => o.price), [1570, 1617], 'the 31 Dec arrival and the Jetstar leg are left out');
  assert.equal(opts[1].stops, 0);
  assert.equal(opts[0].arrDate, '2026-12-30');
  // a flight on another day, or a repeat of the same flight at a higher price, is left out too
  const more = [...flights, { ...flights[0], depDate: '2026-12-28' }, { ...flights[1], price: 1700 }];
  assert.deepEqual(watchOptions(more, W, routes.budgetAirlines).map(o => o.price), [1570, 1617]);
});

test('applyWatch records the options and one history point per day', () => {
  const data = { days: {} };
  applyWatch(data, W, routes, { status: 'ok', flights }, RUN);
  const w = data.watches.wedding;
  assert.equal(w.status, 'ok');
  assert.equal(w.checked, RUN);
  assert.equal(w.date, '2026-12-29');
  assert.equal(w.fromLabel, 'Tokyo');
  assert.equal(w.toLabel, 'Auckland');
  assert.deepEqual(w.options.map(o => o.price), [1570, 1617]);
  assert.deepEqual(w.hist, [{ d: '2026-12-15', low: 1570, nonstop: 1617 }]);
  applyWatch(data, W, routes, { status: 'ok', flights: flights.map(f => ({ ...f, price: f.price - 20 })) }, RUN);
  assert.deepEqual(data.watches.wedding.hist, [{ d: '2026-12-15', low: 1550, nonstop: 1597 }], 'same day: replaced');
  applyWatch(data, W, routes, { status: 'ok', flights }, RUN2);
  assert.equal(data.watches.wedding.hist.length, 2);
});

test('applyWatch always keeps the cheapest non-stop, even when many one-stops are cheaper', () => {
  // 17 Dec 2026: six Qantas one-stops under $1,580 pushed the Air NZ non-stop out of the list.
  const oneStops = [0, 1, 2, 3, 4, 5, 6].map(i => ({ ...flights[1], price: 1500 + i, nums: [`QF${80 + i}`, 'QF153'] }));
  const data = { days: {} };
  applyWatch(data, W, routes, { status: 'ok', flights: [...oneStops, flights[0]] }, RUN);
  const w = data.watches.wedding;
  assert.equal(w.options.length, 5);
  assert.deepEqual(w.options.slice(0, 4).map(o => o.price), [1500, 1501, 1502, 1503]);
  assert.equal(w.options[4].stops, 0);
  assert.equal(w.options[4].price, 1617);
  assert.equal(w.hist[0].nonstop, 1617);
  assert.match(watchLines({ days: {} }, data, [W])[0], /Non-stop: \$1617 on Air New Zealand/);
});

test('applyWatch keeps the last good prices when a check fails', () => {
  const data = { days: {} };
  applyWatch(data, W, routes, { status: 'ok', flights }, RUN);
  applyWatch(data, W, routes, { status: 'error', reason: 'Apify returned an error' }, RUN2);
  const w = data.watches.wedding;
  assert.equal(w.status, 'error');
  assert.equal(w.reason, 'Apify returned an error');
  assert.equal(w.checked, RUN2);
  assert.equal(w.lastGood, RUN);
  assert.deepEqual(w.options.map(o => o.price), [1570, 1617]);
});

test('watchLines: always a line for a live watch, saying what changed', () => {
  const before = { days: {} };
  applyWatch(before, W, routes, { status: 'ok', flights }, RUN);
  const first = watchLines({ days: {} }, before, [W]);
  assert.equal(first.length, 1);
  assert.match(first[0], /^Wedding flight \(Tokyo → Auckland, Tue 29 Dec\): \$1570 on Cathay Pacific via Hong Kong/);
  assert.match(first[0], /lands 1:25 pm Wed 30 Dec/);
  assert.match(first[0], /Non-stop: \$1617 on Air New Zealand/);

  const cheaper = structuredClone(before);
  applyWatch(cheaper, W, routes, { status: 'ok', flights: flights.map(f => (f.stops ? { ...f, price: f.price - 45 } : f)) }, RUN2);
  assert.match(watchLines(before, cheaper, [W])[0], /\$1525 .*down \$45 since the last check/);

  const dearer = structuredClone(before);
  applyWatch(dearer, W, routes, { status: 'ok', flights: flights.map(f => ({ ...f, price: f.price + 60 })) }, RUN2);
  const up = watchLines(before, dearer, [W])[0];
  assert.match(up, /\$1630 .*up \$60 since the last check/);
  assert.match(up, /Non-stop: \$1677 on Air New Zealand \(up \$60\)/);

  const same = structuredClone(before);
  applyWatch(same, W, routes, { status: 'ok', flights }, RUN2);
  assert.match(watchLines(before, same, [W])[0], /no change since the last check/);
});

test('watchLines: says plainly when nothing lands in time, or the check failed', () => {
  const before = { days: {} };
  applyWatch(before, W, routes, { status: 'ok', flights }, RUN);
  const none = structuredClone(before);
  applyWatch(none, W, routes, { status: 'ok', flights: [flights[2], flights[3]] }, RUN2);
  assert.match(watchLines(before, none, [W])[0], /no decent-airline flight landing by Wed 30 Dec/i);
  const failed = structuredClone(before);
  applyWatch(failed, W, routes, { status: 'error', reason: "this month's Apify credit is nearly used up" }, RUN2);
  const line = watchLines(before, failed, [W])[0];
  assert.match(line, /couldn't check today: this month's Apify credit is nearly used up/);
  assert.match(line, /last seen \$1570/);
});

test('pruneWatches drops a watch once its travel day has passed', () => {
  const data = { days: {} };
  applyWatch(data, W, routes, { status: 'ok', flights }, RUN);
  pruneWatches(data, '2026-12-29');
  assert.ok(data.watches.wedding);
  pruneWatches(data, '2026-12-30');
  assert.equal(data.watches.wedding, undefined);
});
