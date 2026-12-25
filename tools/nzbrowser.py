#!/usr/bin/env python3
"""Refresh the fragrance stores that only open in a real browser (root data.json).

Stores, read in Claude's built-in browser on Ken's computer. Their robots.txt allows the pages used
here (checked there on 2026-12-25); from a cloud server they answer 403:
  cwnz       Chemist Warehouse NZ  men's and unisex category lists (17 reads)
  sephoranz  Sephora NZ            one long fragrance category page (1 read)
  sephora    Sephora Australia     the same page on the Australian site (1 read)
  farmersnz  Farmers               one page per tracked fragrance (about 33 slow reads; once a week at most)
Farmers refused after about 75 quick reads on 2026-12-25, so its script waits 5 seconds between pages.
If a store shows a bot check, a captcha or "access denied", stop reading it that day. Never get
around it. Adore Beauty NZ did that on the second page on 2026-12-25, so it isn't here.

Usage, for each store:
  1. python3 tools/nzbrowser.py js <store> data.json      prints the page to open and the code to run there
  2. run the code in that page; save the text it returns to a file
  3. python3 tools/nzbrowser.py apply <store> data.json out.txt      writes the prices it can match
Only bottles that already have a listing are refreshed; the rest keep their last price and date.
"""
import datetime, json, re, sys
from zoneinfo import ZoneInfo

PAGES = {
    "cwnz": "https://www.chemistwarehouse.co.nz/shop-online/600/fragrances-mens",
    "sephoranz": "https://www.sephora.nz/categories/fragrance",
    "sephora": "https://www.sephora.com.au/categories/fragrance",
    "farmersnz": "https://www.farmers.co.nz/beauty/perfume/men-s-aftershaves-cologne",
}
# Each script puts its answer in window.__out and stops at the first refusal.
CW = """window.__out='';(async()=>{const ids=new Set(%s),got={};for(const[c,n]of[[600,17],[602,1]])for(let p=0;p<n;p++){
const r=await fetch('/searchapiv2/search?&identifier=nz&fh_location=//catalog01/en_AU/categories%%3C{catalog01_chemnz}/categories%%3C{chemnz'+c+'}&fh_start_index='+p*48);
if(!r.ok){window.__out='STOP '+r.status;return}const t=await r.text();
const re=/"value":"https:\\/\\/www\\.chemistwarehouse\\.co\\.nz\\/buy\\/(\\d+)\\/[^"]+"[\\s\\S]*?"value":"([\\d.]+)","non-ml":"[\\d.]+"\\}\\],"name":"price_cw_nz"/g;let m;
while(m=re.exec(t))if(ids.has(+m[1]))got[m[1]]=m[2];await new Promise(x=>setTimeout(x,1200))}
window.__out=Object.entries(got).map(x=>x.join(' ')).join('\\n')||'NONE'})();'wait about 40 seconds, then read window.__out'"""
SEPH = """const H=%s,r=await fetch('/categories/fragrance?page=22');let out='STOP '+r.status;if(r.ok){const d=new DOMParser().parseFromString(await r.text(),'text/html'),g={};
d.querySelectorAll('a[href*="/products/"]').forEach(a=>{const t=(a.textContent||'').replace(/\\s+/g,' '),p=t.match(/\\$[\\d,]+\\.\\d\\d/g);const[h,v]=a.getAttribute('href').replace('/products/','').split('/v/');const i=H.indexOf(h);
if(p&&i>=0)g[i]=[i,parseInt(v),...p.slice(0,2).reverse().map(x=>x.replace(/[$,]/g,''))].join(' ')});out=Object.values(g).join('\\n')||'NONE'}out"""
FAR = """window.__out='';(async()=>{const U=%s,o=[];for(let i=0;i<U.length;i++){const r=await fetch(U[i]);if(r.status===403||r.status===429){window.__out='STOP '+r.status;return}
if(r.ok){const d=new DOMParser().parseFromString(await r.text(),'text/html');const s=[...d.querySelectorAll('select.variation-attribute option[value]')].map(e=>parseInt(e.value)).filter(Boolean);
const p=((d.querySelector('.current-price,.price-container')||{textContent:''}).textContent.replace(/,/g,'').match(/\\$[\\d.]+(\\s*-\\s*\\$[\\d.]+)?/)||[''])[0].match(/[\\d.]+/g)||[];
let l='';d.querySelectorAll('script[type="application/ld+json"]').forEach(e=>{const m=e.textContent.match(/"price": "([\\d.]+)"/);if(m)l=m[1]});o.push([i,s.join('/')||'-',p[0]||'-',p[1]||p[0]||'-',l||'-'].join(' '))}
await new Promise(x=>setTimeout(x,5000))}window.__out=o.join('\\n')||'NONE'})();'wait about 3 minutes, then read window.__out'"""


def cw_id(url):
    return int(re.search(r"/buy/(\d+)/", url)[1])


def handle(url):
    return re.search(r"/products/([^/]+)/", url)[1]


def keys(L, rid):
    f = {"cwnz": cw_id, "farmersnz": lambda u: u}.get(rid, handle)
    return f, sorted({f(l["url"]) for l in L.values() if l["rid"] == rid})


def farmers_sizes(sizes, lo, hi, ld):
    """Farmers shows one price range for all sizes, plus one bottle's price. The smallest bottle has the
    lowest price and the largest the highest; a middle size counts only when that one price is in between."""
    if not sizes:
        return {None: lo} if lo == hi else {}
    if len(sizes) == 1:
        return {sizes[0]: hi}
    out = {sizes[0]: lo, sizes[-1]: hi}
    if len(sizes) == 3 and ld and lo < ld < hi:
        out[sizes[1]] = ld
    return out


def prices(rid, ks, text):
    """(key, ml or None) -> (price, was)"""
    out = {}
    for row in text.strip().splitlines():
        x = row.split()
        if not x or not re.fullmatch(r"\d+", x[0]):
            raise SystemExit(f"{rid}: the page answered {row[:60]!r}; nothing was changed")
        if rid == "cwnz":
            out[int(x[0]), None] = (float(x[1]), None)
        elif rid == "farmersnz":
            sizes = sorted(int(s) for s in x[1].split("/") if s != "-")
            if x[2] != "-":
                for ml, p in farmers_sizes(sizes, float(x[2]), float(x[3]), None if x[4] == "-" else float(x[4])).items():
                    out[ks[int(x[0])], ml] = (p, None)
        else:
            out[ks[int(x[0])], int(x[1])] = (float(x[2]), float(x[3]) if len(x) > 3 else None)
    return out


def apply(d, rid, text, today):
    L, R = d["listings"], d["retailers"]
    f, ks = keys(L, rid)
    got = prices(rid, ks, text)
    rate = 1 if R[rid]["cur"] == "AUD" else d["meta"]["fx"][R[rid]["cur"]]
    done = moved = 0
    for l in L.values():
        if l["rid"] != rid:
            continue
        hit = got.get((f(l["url"]), l["ml"])) or got.get((f(l["url"]), None))
        if not hit:
            continue
        price, was = hit
        aud = round(price * rate, 2)
        moved += l.get("price") != price
        l.update(price=price, aud=aud, checked=today, via="page", note="")
        l.pop("rrp", None)
        if was and was > price:
            l["rrp"] = was
        l["hist"] = sorted([h for h in l["hist"] if h["d"] != today] + [{"d": today, "a": aud}], key=lambda h: h["d"])[-400:]
        done += 1
    return done, moved, sum(l["rid"] == rid for l in L.values())


def main():
    if len(sys.argv) < 4 or sys.argv[2] not in PAGES:
        raise SystemExit(__doc__)
    cmd, rid, path = sys.argv[1:4]
    d = json.load(open(path))
    if cmd == "js":
        ks = keys(d["listings"], rid)[1]
        code = {"cwnz": CW, "farmersnz": FAR}.get(rid, SEPH) % json.dumps(
            [k.replace("https://www.farmers.co.nz", "") if isinstance(k, str) else k for k in ks], separators=(",", ":"))
        print("Open:", PAGES[rid], "\n\n" + code)
        return
    today = datetime.datetime.now(ZoneInfo("Australia/Melbourne")).date().isoformat()
    done, moved, n = apply(d, rid, open(sys.argv[4]).read(), today)
    json.dump(d, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"{rid}: {done} of {n} prices read, {moved} changed")


if __name__ == "__main__":
    main()
