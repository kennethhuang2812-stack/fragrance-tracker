// Watched trips: one exact journey Ken has to make, checked every day until it happens. The first
// one is Tokyo → Auckland on Tue 29 Dec 2026, landing by Wed 30 Dec for a wedding on the 31st
// (Ken, 2026-12-15: "That's the most important one").
import { isBudget } from './flights.js';
import { fmtDate } from './pairs.js';

const OPTIONS_KEPT = 5; // the app shows all of them
const HIST_MAX = 40;

/** The watches still to fly (up to and including the travel day, Melbourne time). */
export const liveWatches = (routes, today) => (routes.watches || []).filter(w => w.date >= today);

/** Flights that leave on the day, land in time and are all decent airlines; cheapest first, one per flight. */
export function watchOptions(flights, w, budgetAirlines) {
  const ok = (flights || []).filter(f => f && f.depDate === w.date && f.arrDate && f.arrDate <= w.arriveBy
    && !isBudget(f, budgetAirlines));
  const best = new Map();
  for (const f of ok) {
    const key = [(f.nums || []).join('+') || f.airlines, f.dep, f.arr].join('|');
    if (!best.has(key) || f.price < best.get(key).price) best.set(key, f);
  }
  return [...best.values()].sort((a, b) => a.price - b.price || (a.mins ?? 1e9) - (b.mins ?? 1e9));
}

const keep = f => ({
  price: f.price, airlines: f.airlines, operated: f.operated || '', nums: f.nums || [], stops: f.stops,
  dep: f.dep, depDate: f.depDate, arr: f.arr, arrDate: f.arrDate, fromAirport: f.fromAirport,
  toAirport: f.toAirport, mins: f.mins ?? null, via: f.via || [],
});

/** Record one check of a watch. `result` is {status: 'ok', flights} or {status: 'error', reason}.
 * A failed check keeps the last good options, so the app still shows them. */
export function applyWatch(data, w, routes, result, run) {
  const all = (data.watches ||= {});
  const old = all[w.id] || {};
  const place = code => ((routes.places || {})[code] || {}).label || code;
  const rec = {
    id: w.id, label: w.label, from: w.from, to: w.to, fromLabel: place(w.from), toLabel: place(w.to),
    date: w.date, arriveBy: w.arriveBy, checked: run,
    options: old.options || [], hist: old.hist || [], lastGood: old.lastGood || null,
  };
  if (result.status === 'ok') {
    // The cheapest few, and always the cheapest non-stop (it can be the best trip even when
    // several one-stops are a little cheaper).
    const all = watchOptions(result.flights, w, routes.budgetAirlines);
    let top = all.slice(0, OPTIONS_KEPT);
    const nonstop = all.find(o => o.stops === 0);
    if (nonstop && !top.includes(nonstop)) top = [...top.slice(0, OPTIONS_KEPT - 1), nonstop];
    rec.options = top.map(keep);
    rec.status = rec.options.length ? 'ok' : 'none';
    rec.lastGood = run;
    const d = run.slice(0, 10);
    const low = rec.options[0] ? rec.options[0].price : null;
    const ns = rec.options.find(o => o.stops === 0);
    rec.hist = [...rec.hist.filter(h => h.d !== d), { d, low, nonstop: ns ? ns.price : null }].slice(-HIST_MAX);
  } else {
    rec.status = 'error';
    rec.reason = result.reason || 'the search failed';
  }
  all[w.id] = rec;
  return rec;
}

const via = o => (o.via && o.via.length ? ` via ${o.via.map(a => a.replace(/ International| Airport/g, '')).join(' and ')}` : '');
const change = (now, was, long) => {
  if (was == null || now == null) return '';
  if (now === was) return long ? ' (no change since the last check)' : '';
  const d = Math.abs(now - was);
  return now < was ? (long ? ` (down $${d} since the last check)` : ` (down $${d})`)
    : (long ? ` (up $${d} since the last check)` : ` (up $${d})`);
};

/** One summary line per live watch in `ws`: always present, so the daily notification says the price. */
export function watchLines(before, after, ws) {
  const lines = [];
  for (const w of ws) {
    const b = ((before && before.watches) || {})[w.id];
    const a = ((after && after.watches) || {})[w.id];
    if (!a) continue;
    const head = `${a.label} (${a.fromLabel} → ${a.toLabel}, ${fmtDate(a.date)})`;
    if (a.status === 'error') {
      const last = a.options[0] && a.lastGood
        ? ` (last seen $${a.options[0].price} on ${a.options[0].airlines}, ${fmtDate(a.lastGood.slice(0, 10))})` : '';
      lines.push(`${head}: couldn't check today: ${a.reason}${last}.`);
      continue;
    }
    if (a.status === 'none') {
      lines.push(`${head}: no decent-airline flight landing by ${fmtDate(a.arriveBy)} found today. Check Google Flights.`);
      continue;
    }
    const low = a.options[0];
    const bLow = b && b.status === 'ok' && b.options[0] ? b.options[0].price : null;
    let line = `${head}: $${low.price} on ${low.airlines}${via(low)}, lands ${low.arr} ${fmtDate(low.arrDate)}${change(low.price, bLow, true)}.`;
    if (low.stops !== 0) {
      const ns = a.options.find(o => o.stops === 0);
      const bNs = b && b.status === 'ok' ? (b.options.find(o => o.stops === 0) || {}).price ?? null : null;
      if (ns) line += ` Non-stop: $${ns.price} on ${ns.airlines}${change(ns.price, bNs, false)}, lands ${ns.arr}.`;
    }
    lines.push(line);
  }
  return lines;
}

/** Forget watches whose travel day has passed. */
export function pruneWatches(data, today) {
  for (const [id, w] of Object.entries(data.watches || {})) if (w.date < today) delete data.watches[id];
}
