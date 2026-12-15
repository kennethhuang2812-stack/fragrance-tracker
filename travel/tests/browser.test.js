// The browser mode: the daily run plans its searches, reads them in Ken's browser with a small
// page script, then applies the results. Google returns "No results" to cloud servers, so the
// cloud browser can't be relied on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { planRun, applyResults, pageScript, parseArgs, resultKey } from '../tools/check.js';
import { emptyData, applyDay } from '../lib/merge.js';
import { parseLabel } from '../lib/flights.js';
import { L1, L2, L3, L4 } from './fixtures/labels.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const routes = JSON.parse(readFileSync(new URL('../routes.json', import.meta.url)));
const TODAY = '2026-11-27';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// L1 leaves and arrives on Thursday, December 10; move both to date d (weekday names aren't checked).
const redate = (label, d) => label.replace(/December 10/g, `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`);

function dataWithMainDays() {
  const data = emptyData();
  for (const d of ['2026-12-10', '2026-12-17']) {
    applyDay(data, 'MEL-AKL', d, [parseLabel(redate(L1, d), d)], '2026-11-26', routes.budgetAirlines);
    applyDay(data, 'AKL-MEL', d, [parseLabel(redate(L1, d), d)].map(f => ({ ...f, price: 279 })), '2026-11-26', routes.budgetAirlines);
  }
  return data;
}

test('planRun lists the main route first, then up to 3 return tickets, then the rest, within the budget', () => {
  const plan = planRun(routes, dataWithMainDays(), TODAY, 90);
  assert.equal(plan.length, 90);
  assert.ok(plan.slice(0, 84).every(s => ['MEL-AKL', 'AKL-MEL'].includes(s.dir) && !s.back));
  assert.ok(plan.slice(84, 85).every(s => s.back), 'a return-ticket search follows the main block');
  assert.ok(plan.every(s => s.url.startsWith('https://www.google.com/travel/flights?q=')));
  assert.equal(new Set(plan.map(resultKey)).size, plan.length, 'every search has its own key');
});

test('applyResults merges browser results, return tickets and sales, and says how far it got', async () => {
  const plan = planRun(routes, emptyData(), TODAY, 10);
  // Auckland → Melbourne searches get a label with the airports swapped.
  const swap = l => l.replace('Leaves Melbourne Airport', 'Leaves @').replace('arrives at Auckland Airport', 'arrives at Melbourne Airport').replace('Leaves @', 'Leaves Auckland Airport');
  const labelFor = s => (s.fromQ === 'AKL' ? swap(redate(L1, s.date)) : redate(L1, s.date));
  const results = plan.slice(0, 3).map(s => ({ ...s, status: 'ok', url: s.url, labels: [labelFor(s)] }));
  results.push({ fromQ: 'MEL', toQ: 'AKL', date: '2026-12-10', back: '2026-12-17', status: 'ok', url: 'https://www.google.com/travel/flights?q=x', labels: [L4] });
  const { data, summary } = await applyResults({ data: emptyData(), routes, today: TODAY, results, planned: 10, salesFn: async () => [] });
  assert.equal(data.days['MEL-AKL']['2026-11-28'].nonstop.price, 414);
  assert.equal(data.days['MEL-AKL']['2026-11-28'].nonstop.fromQ, 'MEL');
  assert.equal(data.days['AKL-MEL']['2026-11-28'].nonstop.fromAirport, 'Auckland Airport');
  assert.equal(data.roundTrips['MEL-AKL'][0].price, 672);
  assert.equal(data.meta.searches, 4);
  assert.equal(data.meta.stoppedBy, 'browser');
  assert.match(summary.at(-1), /^Checked 4 searches \(0 blank\); .*stopped before every planned search/);
});

test('applyResults stops at a bot check and ignores later results', async () => {
  const plan = planRun(routes, emptyData(), TODAY, 4);
  const results = plan.map((s, i) => ({ ...s, status: i === 1 ? 'bot' : 'ok', labels: i === 1 ? [] : [s.fromQ === 'AKL' ? '' : redate(L1, s.date)] }));
  const { data } = await applyResults({ data: emptyData(), routes, today: TODAY, results, planned: 4, salesFn: async () => [] });
  assert.equal(data.meta.stoppedBy, 'bot');
  assert.equal(data.meta.searches, 2);
});

test('the page script returns only decent-airline fares, cheapest first, and spots "No results"', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const el = l => `<li><div aria-label="${l.replace(/"/g, '&quot;')}">x</div></li>`;
    await page.setContent(`<body><p>13 results returned.</p><ul>${[L2, L3, L1, L1].map(el).join('')}</ul></body>`);
    const ok = await page.evaluate(pageScript(routes.budgetAirlines));
    assert.equal(ok.status, 'ok');
    assert.deepEqual(ok.labels, [L1]);
    await page.setContent('<body><p>No results returned.</p></body>');
    const none = await page.evaluate(pageScript(routes.budgetAirlines));
    assert.equal(none.status, 'blank');
  } finally {
    await browser.close();
  }
});

test('parseArgs refuses a budget or time limit that is not a number', () => {
  assert.deepEqual(parseArgs(['travel/data.json', '--budget', '90']), { cmd: 'run', file: 'travel/data.json', budget: 90, minutes: undefined, planned: undefined, rest: [] });
  assert.equal(parseArgs(['plan', 'travel/data.json', '--budget', '90']).cmd, 'plan');
  assert.equal(parseArgs(['watch', 'travel/data.json']).cmd, 'watch');
  assert.equal(parseArgs(['watch', 'travel/data.json']).file, 'travel/data.json');
  assert.deepEqual(parseArgs(['apply', 'travel/data.json', 'r.jsonl', '--planned', '90']),
    { cmd: 'apply', file: 'travel/data.json', budget: undefined, minutes: undefined, planned: 90, rest: ['r.jsonl'] });
  assert.throws(() => parseArgs(['travel/data.json', '--budget']), /--budget needs a number/);
  assert.throws(() => parseArgs(['travel/data.json', '--minutes', 'soon']), /--minutes needs a number/);
});
