// Moving saved things between two Home Screen icons. Each browser context stands in for one icon, since both have their own storage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json' };
let server, base, browser;
test.before(async () => {
  server = createServer(async (q, r) => {
    const p = new URL(q.url, 'http://x').pathname;
    try { const f = await readFile(ROOT + (p === '/' ? 'index.html' : p.slice(1))); r.writeHead(200, { 'content-type': TYPE[extname(p)] || (p === '/' ? 'text/html' : 'application/octet-stream') }); r.end(f); }
    catch { r.writeHead(404); r.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.close(); });

async function icon(saved = {}, clipboard = true) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: clipboard ? ['clipboard-read', 'clipboard-write'] : [] });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  if (!clipboard) await ctx.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  await page.goto(base);
  await page.evaluate(o => { for (const k in o) localStorage.setItem(k, typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k])); }, saved);
  await page.reload();
  await page.click('[data-sheet=settings]');
  await page.click('[data-sheet=move]');
  return page;
}
const all = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).map(([k, v]) => { try { return [k, JSON.parse(v)]; } catch { return [k, v]; } })));
const arrived = page => page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Your saved things are here'));

const OLD = {
  'fpt-local': { 'le-male-elixir': { fav: true, target: 120 } }, 'lpt-local': { 'four-pillars-rare-dry': { fav: true } },
  'fpt-notes': { 'le-male-elixir': { v: 'own', r: 5, txt: 'Crème brûlée 😍 “lovely”', upd: 2000 } },
  'fpt-custom': { 'u-test-scent': { name: 'Scent', brand: 'Test', ml: 50 } },
  'fpt-manual': [{ pid: 'le-male-elixir', ml: 125, store: 'Myer', date: '2026-12-01', price: 150 }],
  'lpt-manual': [{ pid: 'four-pillars-rare-dry', size: '700ml', store: 'Local', date: '2026-12-02', price: 60 }],
  'fpt-bought': { 'le-male-elixir': [{ d: '2026-01-02', ml: 125, store: 'Myer', p: 150 }] }, 'fpt-seen': { 'le-male-elixir': 5 }, 'fpt-order': ['le-male-elixir'], 'sr-fav': ['Nike'], 'fpt-cur': 'NZD', 'tvl-nights': { min: 4, max: 9 },
};

test('everything saved in the old icon arrives in a new, empty one', async () => {
  const a = await icon(OLD);
  assert.equal(await a.isVisible('#mv-text'), false, 'the text box only shows when it is needed');
  assert.match(await a.textContent('dialog'), /2 bookmarks and alerts, 1 rating or note, 1 fragrance bought, 2 prices you added, 1 fragrance you added/);
  await a.click('#mv-copy');
  await a.waitForFunction(() => document.querySelector('#mv-msg').textContent.startsWith('Copied'));
  const code = await a.evaluate(() => navigator.clipboard.readText());
  const b = await icon();
  await b.evaluate(t => navigator.clipboard.writeText(t), code);
  await b.click('#mv-paste');
  await arrived(b);
  const got = await all(b);
  for (const k in OLD) assert.deepEqual(got[k], OLD[k], k);
  assert.deepEqual([...a.errors, ...b.errors], []);
  await a.context().close(); await b.context().close();
});

test('pasting adds to what is already there, and twice is the same as once', async () => {
  const a = await icon(OLD, false);
  await a.click('#mv-copy');
  const code = await a.inputValue('#mv-text');
  const b = await icon({
    'fpt-local': { 'le-male-elixir': { fav: false }, other: { fav: true } }, 'fpt-notes': { 'le-male-elixir': { r: 3, upd: 9000 }, other: { r: 1, upd: 1 } },
    'fpt-manual': [{ pid: 'le-male-elixir', ml: 125, store: 'myer ', date: '2026-12-01', price: 149 }, { pid: 'other', ml: 50, store: 'Mecca', date: '2026-12-01', price: 90 }],
  }, false);
  let first;
  for (let i = 0; i < 2; i++) {
    if (i) { await b.click('[data-sheet=settings]'); await b.click('[data-sheet=move]'); }
    await b.click('#mv-paste');
    await b.fill('#mv-text', code.replace(/(.{60})/g, '$1\n'));
    await b.click('#mv-paste');
    await arrived(b);
    const got = await all(b);
    assert.deepEqual(got['fpt-local'], { 'le-male-elixir': { fav: true, target: 120 }, other: { fav: true } });
    assert.equal(got['fpt-notes']['le-male-elixir'].r, 3, 'the newer note is kept');
    assert.equal(got['fpt-notes'].other.r, 1);
    assert.deepEqual(got['fpt-manual'].map(m => m.price), [149, 90]);
    if (i) assert.deepEqual(got, first); first = got;
  }
  await a.context().close(); await b.context().close();
});

test('a list of past purchases marks them owned without touching what is already saved', async () => {
  const list = { own: ['le-male-elixir', 'hero', 'tamdao', 'jmcg'], 'fpt-bought': { 'le-male-elixir': [{ d: '2025-03-04', ml: 125, store: 'Test Store', p: 49.95 }, { d: '2025-03-04', ml: 125, store: 'Test Store', p: 49.95 }], hero: [{ d: '2025-03-04', ml: 50, store: 'Test Store', p: 49.95 }], tamdao: [{ d: '2025-03-04', ml: 50, store: 'Test Store' }] } };
  const code = 'DIP1:' + Buffer.from(JSON.stringify(list)).toString('base64');
  const b = await icon({ 'fpt-notes': { 'le-male-elixir': { r: 4, upd: 5 }, jmcg: { v: 'want', upd: 5 } } }, false);
  let first;
  for (let i = 0; i < 2; i++) {
    if (i) { await b.click('[data-sheet=settings]'); await b.click('[data-sheet=move]'); }
    await b.click('#mv-paste'); await b.fill('#mv-text', code); await b.click('#mv-paste'); await arrived(b);
    const got = await all(b);
    assert.deepEqual(got['fpt-notes']['le-male-elixir'], { r: 4, upd: 5, v: 'own', oat: Date.parse('2025-03-04') });
    assert.equal(got['fpt-notes'].hero.v, 'own');
    assert.equal(got['fpt-notes'].jmcg.v, 'want', 'a status chosen here stays');
    assert.equal(got['fpt-bought']['le-male-elixir'].length, 2);
    if (i) assert.deepEqual(got, first); first = got;
  }
  await b.goto(base + '#hero');
  await b.waitForFunction(() => /What you bought/.test(document.body.innerText));
  assert.match(await b.evaluate(() => document.body.innerText), /March 2025\s+50ml, Test Store\s+\$49\.95/);
  await b.goto(base + '#tamdao');
  await b.waitForFunction(() => /Price not saved/.test(document.body.innerText));
  assert.deepEqual(b.errors, []);
  await b.context().close();
});

test('text that is not from the app changes nothing', async () => {
  const b = await icon({ 'fpt-local': { other: { fav: true } } }, false);
  const before = await all(b);
  await b.click('#mv-paste');
  for (const t of ['hello', 'DIP1:', 'DIP1:!!!', 'DIP1:' + btoa('[]'), 'DIP1:' + btoa('{"fpt-lo')]) {
    await b.fill('#mv-text', t); await b.click('#mv-paste');
    assert.match(await b.textContent('#mv-msg'), /isn’t a copy from this app/, t);
  }
  assert.deepEqual(await all(b), before);
  await b.context().close();
});

test('a full phone leaves everything as it was', async () => {
  const a = await icon(OLD, false); await a.click('#mv-copy'); const code = await a.inputValue('#mv-text');
  const b = await icon({ 'fpt-local': { other: { fav: true } } }, false);
  const before = await all(b);
  await b.evaluate(() => { const real = Storage.prototype.setItem; let n = 0; Storage.prototype.setItem = function (...x) { if (++n === 4) throw new DOMException('full', 'QuotaExceededError'); return real.apply(this, x); }; });
  await b.click('#mv-paste'); await b.fill('#mv-text', code); await b.click('#mv-paste');
  assert.match(await b.textContent('#mv-msg'), /out of space/);
  assert.deepEqual(await all(b), before);
  await a.context().close(); await b.context().close();
});

test('every setting the app saves is either copied or left out on purpose', async () => {
  const { readdir } = await import('node:fs/promises');
  const src = (await Promise.all((await readdir(ROOT + 'app')).filter(f => f.endsWith('.js') && f !== 'move.js').map(f => readFile(ROOT + 'app/' + f, 'utf8')))).join('\n');
  const move = await readFile(ROOT + 'app/move.js', 'utf8');
  const skip = /^(app-tab|(fpt|lpt|wt)-(data|sec|tab|dtab|mtab|dkind|dcat|dsort|msort|sort|sort-.*)|sr-sec|rpc-(rates|fees))$/; // which tab or order was open, and prices that reload
  const keys = [...new Set([...src.matchAll(/(?:ls\$?|jget|set)\(['"]((?:app|fpt|lpt|wt|sr|rpc|tvl)-[a-z-]+)['"]/g)].map(m => m[1]))];
  assert.ok(keys.length > 20);
  assert.deepEqual(keys.filter(k => !skip.test(k) && !move.includes(`'${k}'`)), []);
});
