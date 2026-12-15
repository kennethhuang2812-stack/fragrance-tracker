// Loads the app in headless Chromium against a fixture data file, with "today" frozen at
// 2026-11-27 in Melbourne, and checks what Ken would see on his phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = fileURLToPath(new URL('../../', import.meta.url));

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

async function openApp(base, path = '/travel/?data=tests/fixtures/app-data.json') {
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
  await page.goto(base + path);
  return { browser, page, errors };
}

test('the app shows Melbourne ⇄ Auckland, pairs, a day sheet and other routes', async () => {
  const srv = await serve();
  const { browser, page, errors } = await openApp(srv.base);
  try {
    await page.waitForSelector('.cal');
    assert.match(await page.locator('h2.route').first().innerText(), /Melbourne ⇄ Auckland/);
    assert.match(await page.locator('.sale').innerText(), /\$305/);
    const pair = await page.locator('.pairs .row').first().innerText();
    assert.match(pair, /\$672/);
    assert.match(pair, /7 nights/);
    assert.match(pair, /Qatar Airways return ticket/);
    const pairLink = await page.locator('.pairs .row').first().locator('a').getAttribute('href');
    assert.match(decodeURIComponent(pairLink), /Flights to AKL from MEL on 2026-12-10 through 2026-12-17/);
    await page.click('[data-dir="MEL-AKL"][data-date="2026-12-10"]');
    const sheet = page.locator('#sheet');
    await sheet.waitFor();
    const text = await sheet.innerText();
    assert.match(text, /Qatar Airways/);
    assert.match(text, /1:20 am/);
    assert.match(text, /Melbourne Airport → Auckland Airport/);
    assert.match(text, /Down \$40 since yesterday/);
    assert.match(text, /Lowest seen \$414/);
    const href = await sheet.locator('a[href^="https://www.google.com/travel/flights?q="]').first().getAttribute('href');
    assert.ok(href);
    await page.keyboard.press('Escape');
    const syd = page.locator('.others .row', { hasText: 'Sydney ⇄ Auckland' });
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
    await page.locator('.others .row', { hasText: 'Sydney ⇄ Auckland' }).click();
    await page.waitForFunction(() => location.hash === '#SYD-AKL');
    // hashchange renders after the hash updates, so wait for the new heading.
    await page.waitForFunction(() => /Sydney/.test(document.querySelector('h2.route')?.textContent || ''), null, { timeout: 5000 });
    assert.match(await page.locator('h2.route').first().innerText(), /Sydney ⇄ Auckland/);
    await page.click('[data-dir="SYD-AKL"][data-date="2026-12-14"]');
    const g = await page.locator('#sheet a[href^="https://www.google.com/travel/flights?q="]').first().getAttribute('href');
    assert.match(decodeURIComponent(g), /from WSI on 2026-12-14/);
    assert.match(await page.locator('#sheet').innerText(), /Western Sydney International Airport/);
    await page.keyboard.press('Escape');
    await page.click('.nav button');
    await page.waitForFunction(() => /Melbourne/.test(document.querySelector('h2.route')?.textContent || ''), null, { timeout: 5000 });
    assert.match(await page.locator('h2.route').first().innerText(), /Melbourne ⇄ Auckland/);
    assert.equal(await page.evaluate(() => location.hash), '');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('the fragrance and liquor apps still load', async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const [path, name] of [['/', /Fragrance|Prices|Best deals|Sales/i], ['/alcohol/', /Liquor/], ['/jobs/', /Job Radar/]]) {
      await page.goto(srv.base + path);
      await page.waitForSelector('h1');
      assert.match(await page.locator('h1').first().innerText(), name, path);
    }
  } finally {
    await browser.close();
    srv.stop();
  }
});

test("the fragrance app's offline worker leaves /travel/ to its own worker", async () => {
  const { readFileSync } = await import('node:fs');
  const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  // One skip rule for every app with its own worker (liquor, jobs, flights).
  assert.match(sw, /\/\\\/\(alcohol\|jobs\|travel\)\\\/\/\.test\(url\.pathname\)\) return;/);
  // The fragrance app bumps its own cache version as it changes; any version will do here.
  assert.match(sw, /const CACHE = 'fpt-v\d+';/);
  assert.doesNotMatch(sw, /<<<<<<<|>>>>>>>/);
});

test('a day with only budget-airline flights says so', async () => {
  const srv = await serve();
  const { browser, page } = await openApp(srv.base);
  try {
    await page.waitForSelector('.cal');
    const cell = page.locator('.cal [aria-label^="Sat 12 Dec"]');
    assert.match(await cell.getAttribute('aria-label'), /no decent-airline flight/);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('the watched trip sits at the top: price, change, flights that land in time, Google link', async () => {
  const srv = await serve();
  const { browser, page, errors } = await openApp(srv.base, '/travel/?data=tests/fixtures/app-data-watch.json');
  try {
    const card = page.locator('.watch');
    await card.waitFor();
    const text = await card.innerText();
    assert.match(text, /Wedding flight/);
    assert.match(text, /Tokyo → Auckland/);
    assert.match(text, /Tue 29 Dec · must land by Wed 30 Dec · 32 days to go/);
    assert.match(text, /\$1,570/);
    assert.match(text, /▼ \$45 since yesterday/);
    assert.match(text, /Cathay Pacific CX527 \+ CX113 via Hong Kong/);
    assert.match(text, /\$1,617 · Non-stop/);
    assert.match(text, /Air New Zealand NZ98/);
    assert.doesNotMatch(text, /\$1,973|Jetstar/, 'the 31 Dec arrival and the Jetstar leg are left out');
    const link = decodeURIComponent(await card.locator('a.cta').getAttribute('href'));
    assert.match(link, /Flights to AKL from Tokyo on 2026-12-29/);
    // it comes before the main route
    const order = await page.evaluate(() => [...document.querySelectorAll('.watch, h2.route')].map(e => e.className));
    assert.equal(order[0], 'watch');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    srv.stop();
  }
});

test('the header says when the latest check found no prices', async () => {
  const srv = await serve();
  const { browser, page } = await openApp(srv.base, '/travel/?data=tests/fixtures/app-data-no-prices.json');
  try {
    await page.waitForSelector('.cal');
    assert.match(await page.locator('.sub').first().innerText(), /found no new prices/);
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
