// The Flights tab of the main app (app/flights.js). Loads it in headless Chromium against a fixture data file, with "today" frozen at
// 2026-11-27 in Melbourne, and checks what Ken would see on his phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url));

// The fixture's watched trip is on 29 Dec 2026, so the app gets that watch whatever routes.json watches now.
const routes = JSON.parse(readFileSync(new URL('../routes.json', import.meta.url)));
routes.watches = [{ id: 'wedding-2026', label: 'Wedding flight', from: 'TYO', to: 'AKL', date: '2026-12-29', arriveBy: '2026-12-30' }];

const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

async function serve() {
  const port = await freePort();
  const proc = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/travel/`); if (r.ok) break; } catch (e) { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  return { base: `http://127.0.0.1:${port}`, stop: () => proc.kill() };
}

async function openApp(base, data = 'app-data.json') {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Australia/Melbourne', serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    const T = Date.parse('2026-11-27T10:00:00+11:00');
    const D = Date;
    class Frozen extends D { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } }
    window.Date = Frozen;
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/travel/data.json*', r => r.fulfill({ path: fileURLToPath(new URL('fixtures/' + data, import.meta.url)) }));
  await page.route('**/travel/routes.json*', r => r.fulfill({ json: routes }));
  await page.goto(base + '/#flights');
  return { browser, page, errors };
}

test('the app shows Melbourne ⇄ Auckland, pairs, a day sheet and other routes', async () => {
  const srv = await serve();
  const { browser, page, errors } = await openApp(srv.base);
  try {
    await page.waitForSelector('.cal');
    const app = await page.locator('#app').innerText();
    assert.match(app, /Melbourne and Auckland/);
    assert.match(await page.locator('.airsales').innerText(), /\$305/);
    const row = page.locator('.pairs .row').first();
    const pair = await row.innerText();
    assert.match(pair, /\$672/);
    assert.match(pair, /7 nights/);
    assert.match(pair, /Qatar Airways return ticket/);
    assert.match(decodeURIComponent(await row.getAttribute('href')), /Flights to AKL from MEL on 2026-12-10 through 2026-12-17/);
    await page.click('[data-dir="MEL-AKL"][data-date="2026-12-10"]');
    const sheet = page.locator('dialog.sheet[open]');
    await sheet.waitFor();
    const text = await sheet.innerText();
    assert.match(text, /Qatar Airways/);
    assert.match(text, /1:20 am/);
    assert.match(text, /Melbourne to Auckland/);
    assert.match(text, /Down \$40 since Thu 26 Nov/);
    assert.match(text, /Lowest seen \$414/);
    assert.ok(await sheet.locator('a[href^="https://www.google.com/travel/flights?q="]').first().getAttribute('href'));
    await page.keyboard.press('Escape');
    const syd = page.locator('.others .row', { hasText: 'Sydney and Auckland' });
    assert.equal(await syd.count(), 1);
    assert.match(await syd.innerText(), /7 days ago/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('a route row opens that route, and Back returns home', async () => {
  const srv = await serve();
  const { browser, page, errors } = await openApp(srv.base);
  try {
    await page.waitForSelector('.cal');
    await page.locator('.others .row', { hasText: 'Sydney and Auckland' }).click();
    await page.waitForFunction(() => location.hash === '#f/SYD-AKL' && /Sydney/.test(document.querySelector('h1')?.textContent || ''), null, { timeout: 5000 });
    await page.click('[data-dir="SYD-AKL"][data-date="2026-12-14"]');
    const sheet = page.locator('dialog.sheet[open]');
    const g = await sheet.locator('a[href^="https://www.google.com/travel/flights?q="]').first().getAttribute('href');
    assert.match(decodeURIComponent(g), /from WSI on 2026-12-14/);
    assert.match(await sheet.innerText(), /Western Sydney/);
    await page.keyboard.press('Escape');
    await page.click('.nav [data-back]');
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Flights', null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => location.hash), '');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('the main app, the drinks page and Job Radar still load, and old flight links forward', async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const [path, name] of [['/', /Today/], ['/alcohol/', /Liquor/], ['/jobs/', /Job Radar/], ['/travel/', /Flights/], ['/travel/#SYD-AKL', /Sydney and Auckland/]]) {
      await page.goto('about:blank');
      await page.goto(srv.base + path);
      await page.waitForFunction(re => new RegExp(re).test(document.querySelector('h1')?.innerText || ''), name.source, { timeout: 8000 });
    }
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('the offline worker keeps the flight code and routes, and never keeps prices or other sites', async () => {
  const { readFileSync } = await import('node:fs');
  const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  for (const f of ['travel/lib/flights.js', 'travel/lib/pairs.js', 'travel/lib/links.js', 'travel/routes.json', 'app/flights.js']) assert.ok(sw.includes(`'${f}'`), f);
  assert.match(sw, /endsWith\('data\.json'\)\) return;/);
  assert.match(sw, /url\.origin !== location\.origin && url\.hostname !== 'cdn\.jsdelivr\.net'\) return;/);
  assert.match(sw, /const CACHE = 'fpt-v\d+';/);
  assert.doesNotMatch(sw, /<<<<<<<|>>>>>>>/);
});

test('a day with only budget-airline flights says so', async () => {
  const srv = await serve();
  const { browser, page } = await openApp(srv.base);
  try {
    await page.waitForSelector('.cal');
    const cell = page.locator('.cal [aria-label^="Sat 12 Dec"]');
    assert.match(await cell.getAttribute('aria-label'), /no flight on a full-service airline/);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('the watched trip sits at the top: price, change, flights that land in time, Google link', async () => {
  const srv = await serve();
  const { browser, page, errors } = await openApp(srv.base, 'app-data-watch.json');
  try {
    await page.locator('.pass').waitFor();
    const text = await page.locator('#app').innerText();
    assert.match(text, /Wedding flight/);
    assert.match(text, /TYO[\s\S]*Tokyo[\s\S]*AKL[\s\S]*Auckland/);
    assert.match(text, /In 32 days/);
    assert.match(text, /Tue 29 Dec\s+Land by Wed 30 Dec/);
    assert.match(await page.locator('.pass').innerText(), /\$1,570/);
    assert.match(text, /Down \$45 since Thu 26 Nov/);
    assert.match(text, /Cathay Pacific CX527 \+ CX113/);
    assert.match(text, /1 stop in Hong Kong/);
    assert.match(text, /Air New Zealand NZ98/);
    assert.match(text, /\$1,617/);
    assert.doesNotMatch(text, /\$1,973|Jetstar/, 'the 31 Dec arrival and the Jetstar leg are left out');
    const link = decodeURIComponent(await page.locator('.wrap > a.btn').first().getAttribute('href'));
    assert.match(link, /Flights to AKL from Tokyo on 2026-12-29/);
    // it comes before the main route
    assert.ok(text.indexOf('Wedding flight') < text.indexOf('Melbourne and Auckland'));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('the header says when the latest check found no prices', async () => {
  const srv = await serve();
  const { browser, page } = await openApp(srv.base, 'app-data-no-prices.json');
  try {
    await page.waitForSelector('.cal');
    assert.match(await page.locator('.hdr p').first().innerText(), /found no new prices/);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test("the flights app's offline worker caches each file once, not once per load", async () => {
  const { readFileSync } = await import('node:fs');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /const key = url\.origin \+ url\.pathname;/);
  assert.match(sw, /const CACHE = 'tvl-v2';/);
});
