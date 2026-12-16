#!/usr/bin/env python3
"""New Zealand fragrance stores on Shopify, for the fragrance tracker (root data.json). Prices in NZD.

Stores (all Auckland-relevant; robots.txt allows product pages and /products.json, checked 2026-12-16):
  bargainnz  Bargain Chemist (www.bargainchemist.co.nz), NZ discount pharmacy chain; price-matches + 10%.
  lifenz     Life Pharmacy (www.lifepharmacy.co.nz), pharmacy chain in most Auckland malls.
  mpsnz      My Perfume Shop NZ (www.myperfumeshop.co.nz), online perfume discounter.
  perfumenz  Perfume NZ (www.perfumenz.co.nz), Auckland-based online perfume discounter.

Each store's catalogue is read in pages of 250 from /products.json (one collection where the store
sells more than fragrance), so every price comes from a few dozen reads instead of one per listing.

Usage:
  python3 tools/nzshops.py add data.json        read all four catalogues, add any tracked fragrance
                                                (name, concentration and size must match) as a listing
                                                and refresh existing ones (~125 reads, ~3 min)
  python3 tools/nzshops.py res data.json out.json  refresh only: write {listing id: {price, stock}} for
                                                the daily check (same reads, no new listings)
Requests say who they are, with a pause between pages.
"""
import json, re, sys, time, threading, unicodedata, urllib.request, datetime
from zoneinfo import ZoneInfo

UA = "Mozilla/5.0 (compatible; Claude-User; personal price tracker)"
TODAY = datetime.datetime.now(ZoneInfo("Australia/Melbourne")).date().isoformat()
STORES = {
    "bargainnz": ("www.bargainchemist.co.nz", "/collections/fragrance", "Bargain Chemist",
                  "NZ discount pharmacy chain (many Auckland stores), prices in NZ dollars. Price-matches other NZ stores and takes 10% off."),
    "lifenz": ("www.lifepharmacy.co.nz", "/collections/fragrance", "Life Pharmacy",
               "NZ pharmacy chain in most Auckland malls, prices in NZ dollars."),
    "mpsnz": ("www.myperfumeshop.co.nz", "", "My Perfume Shop NZ",
              "NZ online perfume discounter, prices in NZ dollars."),
    "perfumenz": ("www.perfumenz.co.nz", "", "Perfume NZ",
                  "Auckland-based online perfume discounter, prices in NZ dollars."),
}
STOP=set('by for men man him pour homme spray vaporisateur vapo natural the de di du la le et and eau parfum toilette cologne edt edp edc perfume fragrance new nz of a'.split())
# words that are allowed leftovers (descriptive, not flanker)
OK_EXTRA=set('ml mens unisex boxed bottle uomo uomini pour'.split())
BAD=re.compile(r'\b(tester|sample|vial|gift ?set|set|refill|deo|deodorant|aftershave|after shave|balm|body|shower|lotion|hair|mist|travel|mini|minis|coffret|discovery|candle|soap|stick|roll|unboxed|damaged|pack|duo|trio|kit|wash|gel|cream|oil|refillable|two|twin|bottles|2x|x2)\b',re.I)
CONC={'edt':'edt','eau de toilette':'edt','toilette':'edt','edp':'edp','eau de parfum':'edp','parfum':'parfum','extrait':'parfum','extrait de parfum':'parfum','elixir':None,'cologne':'cologne','edc':'cologne','eau de cologne':'cologne','cologne intense':'cologne'}
def fold(s): return unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
def toks(s):
    s=fold(s).replace('&',' and ').replace("'",'').replace('’','')
    s=re.sub(r'(\d+(?:\.\d+)?)\s*ml',' ',s)
    return [t for t in re.findall(r'[a-z0-9]+',s)]
def conc_of(s):
    s=fold(s)
    if re.search(r'\bextrait\b',s): return 'parfum'
    if re.search(r'\b(edp|eau de parfum)\b',s): return 'edp'
    if re.search(r'\b(edt|eau de toilette)\b',s): return 'edt'
    if re.search(r'\b(edc|cologne)\b',s): return 'cologne'
    if re.search(r'\bparfum\b',s): return 'parfum'
    return None
def pconc(c):
    c=fold(c or '')
    if 'cologne' in c: return 'cologne'
    if 'toilette' in c: return 'edt'
    if 'eau de parfum' in c: return 'edp'
    if 'parfum' in c or 'extrait' in c: return 'parfum'
    return None
def ml_of(s):
    m=re.search(r'(\d+(?:\.\d+)?)\s*ml',s or '',re.I)
    return round(float(m.group(1))) if m else None
BRAND_ALIAS={'jo malone london':['jo malone'],'yves saint laurent':['ysl','yves saint laurent'],'maison francis kurkdjian':['maison francis kurkdjian','mfk'],'dior':['dior','christian dior'],'rabanne':['rabanne','paco rabanne'],'kilian paris':['kilian'],'giorgio armani':['giorgio armani','armani'],'emporio armani':['emporio armani','armani','giorgio armani'],'calvin klein':['calvin klein','ck'],'dolce & gabbana':['dolce gabbana','dolce and gabbana','d g'],'carolina herrera':['carolina herrera'],'hermes':['hermes'],'maison margiela':['maison margiela','margiela'],'hugo boss':['hugo boss','boss'],'escentric molecules':['escentric molecules']}
NAME_ALIAS={'acqua di gio':['acqua di gio','aqua di gio'],'y':['y'],'sauvage elixir':['sauvage elixir'],'le male':['le male'],'man eau fraiche':['man eau fraiche','eau fraiche'],'boss bottled':['bottled','boss bottled'],'replica lazy sunday morning':['lazy sunday morning'],'replica by the fireplace':['by the fireplace'],'replica jazz club':['jazz club'],'xj 1861 naxos':['naxos'],'the noir 29':['the noir 29'],'k by dolce and gabbana':['k'],'uomo born in roma':['born in roma uomo','uomo born in roma','born in roma']}
def phrase_in(ph,tl):
    p=ph.split(); n=len(p)
    for i in range(len(tl)-n+1):
        if tl[i:i+n]==p: return (i,i+n)
    return None
def product_specs(P):
    out={}
    for pid,p in P.items():
        if p.get('kind')=='dupe' and not p.get('clone'): continue
        if p.get('clone'):
            brands=[fold(p['house'])]; names=[' '.join(toks(p['dupeName']))]; conc=None
        else:
            b=fold(p['brand']).replace('&','and'); b=' '.join(toks(p['brand']))
            brands=[' '.join(toks(x)) for x in BRAND_ALIAS.get(fold(p['brand']),[p['brand']])]+[b]
            nm=' '.join(toks(p['name']))
            names=[' '.join(toks(x)) for x in NAME_ALIAS.get(nm,[nm])]
            conc=pconc(p.get('conc'))
        cextra=set(toks(p.get('conc') or ''))-STOP
        out[pid]=(list(dict.fromkeys(brands)),names,conc,p.get('sizes') or [],p.get('cat'),cextra)
    return out
FEM=set('women woman her femme ladies elle donna'.split())
def match_title(title,vendor,spec):
    brands,names,conc,_,cat,cextra=spec
    tl=toks(title)
    vt=' '.join(toks(vendor or ''))
    used=set()
    bhit=None
    for b in brands:
        r=phrase_in(b,tl)
        if r: bhit=r;break
    if not bhit and not any(vt==b or vt.startswith(b) or b.startswith(vt) and vt for b in brands): return False
    if bhit: used|=set(range(*bhit))
    nhit=None
    for nm in names:
        r=phrase_in(nm,[t if i not in used else '#' for i,t in enumerate(tl)])
        if r: nhit=r;break
    if not nhit: return False
    used|=set(range(*nhit))
    # vendor brand tokens appearing anyway
    left=[t for i,t in enumerate(tl) if i not in used and t not in STOP and t not in OK_EXTRA and not t.isdigit() and t not in set(' '.join(brands).split()) and t not in vt.split()]
    left=[t for t in left if t not in cextra]
    if cat=='women' or any(t in FEM for n in names for t in n.split()): left=[t for t in left if t not in FEM]
    if nhit[0]>0 and tl[nhit[0]-1]=='eau' and not names[0].startswith('eau'): return False
    if conc and conc!='cologne' and 'cologne' in tl and not any('cologne' in n for n in names): return False
    left=[t for t in left if t not in ('christian','paco','giorgio','london','paris','maison','extrait','oz','fl','ml')]
    if left: return False
    return True


def get_json(url):
    for t in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            print("retry", url, e, file=sys.stderr)
            time.sleep(10 * (t + 1))
    return None


def catalogue(rid):
    host, coll, *_ = STORES[rid]
    out, page = [], 1
    while page < 120:
        j = get_json(f"https://{host}{coll}/products.json?limit=250&page={page}")
        if j is None:
            return None
        if not j.get("products"):
            break
        out += j["products"]
        page += 1
        time.sleep(2.5)
    return out


def scan(prods, host, specs):
    hits = []
    for p in prods:
        title, vendor = p["title"], p.get("vendor", "")
        if BAD.search(title) or (p.get("product_type") or "").lower() in ("gift set", "gift sets", "deodorant", "body lotion", "candle"):
            continue
        tt = set(toks(title)) | set(toks(vendor))
        cands = [pid for pid, sp in specs.items() if any(b.split()[0] in tt for b in sp[0] if b) and match_title(title, vendor, sp)]
        for v in p["variants"] if cands else []:
            vt = "" if v.get("title") == "Default Title" else (v.get("title") or "")
            if BAD.search(vt):
                continue
            full = (title + " " + vt).strip()
            ml = ml_of(vt) or ml_of(title)
            tc = conc_of(full)
            for pid in cands:
                sp = specs[pid]
                if (sp[2] and tc != sp[2]) or not ml or ml not in sp[3]:
                    continue
                price = float(v["price"])
                cmp = float(v["compare_at_price"]) if v.get("compare_at_price") else None
                hits.append(dict(pid=pid, ml=ml, price=price, rrp=cmp if cmp and cmp > price else None,
                                 stock="in" if v.get("available") else "out",
                                 url=f"https://{host}/products/{p['handle']}" + (f"?variant={v['id']}" if len(p["variants"]) > 1 else ""),
                                 title=full))
    return hits


def best(hits):
    """One hit per (pid, ml): cheapest in stock, else cheapest."""
    b = {}
    for h in hits:
        k = (h["pid"], h["ml"])
        if k not in b or (h["stock"] == "in", -h["price"]) > (b[k]["stock"] == "in", -b[k]["price"]):
            b[k] = h
    return b


def by_url(prods, host):
    """url -> (price, stock, rrp) for every variant, for refreshing existing listings."""
    m = {}
    for p in prods:
        for v in p["variants"]:
            cmp = float(v["compare_at_price"]) if v.get("compare_at_price") else None
            val = (float(v["price"]), "in" if v.get("available") else "out", cmp)
            m[f"https://{host}/products/{p['handle']}?variant={v['id']}"] = val
            if len(p["variants"]) == 1:
                m[f"https://{host}/products/{p['handle']}"] = val
    return m


def read_all():
    cats = {}
    def w(rid):
        cats[rid] = catalogue(rid)
        print(rid, "products", len(cats[rid] or []), file=sys.stderr)
    ts = [threading.Thread(target=w, args=(r,)) for r in STORES]
    [t.start() for t in ts]; [t.join() for t in ts]
    return cats


def refresh(d, cats):
    maps = {rid: by_url(p, STORES[rid][0]) for rid, p in cats.items() if p is not None}
    res = {}
    for lid, l in d["listings"].items():
        if l["rid"] not in STORES:
            continue
        if l["rid"] not in maps:
            res[lid] = {"price": None, "why": "store unreadable"}
            continue
        v = maps[l["rid"]].get(l["url"])
        res[lid] = ({"price": v[0], "stock": v[1], "rrp": v[2], "via": "page"} if v
                    else {"price": None, "why": "not on the store's site today"})
    return res


def main():
    cmd, data = sys.argv[1], sys.argv[2]
    d = json.load(open(data))
    cats = read_all()
    res = refresh(d, cats)
    if cmd == "res":
        json.dump(res, open(sys.argv[3], "w"))
        print("priced", sum(1 for v in res.values() if v["price"] is not None), "of", len(res))
        return
    L, R, M = d["listings"], d["retailers"], d["meta"]
    fx = M["fx"]["NZD"]
    for rid, (host, coll, name, note) in STORES.items():
        R.setdefault(rid, {"country": "NZ", "cur": "NZD", "freeOver": None, "gstExtra": False, "name": name, "note": note, "shipFee": None})
    specs = product_specs(d["products"])
    added = 0
    for rid, prods in cats.items():
        if prods is None:
            continue
        for (pid, ml), h in best(scan(prods, STORES[rid][0], specs)).items():
            lid = f"{pid}-{rid}-{ml}"
            if lid in L:
                continue
            L[lid] = {"aud": None, "checked": None, "cur": "NZD", "hist": [], "ml": ml, "pid": pid, "price": None,
                      "rid": rid, "stock": h["stock"], "url": h["url"], "via": "page", "note": ""}
            res[lid] = {"price": h["price"], "stock": h["stock"], "rrp": h["rrp"], "via": "page"}
            added += 1
    ok = 0
    for lid, v in res.items():
        l = L[lid]
        if v["price"] is None:
            if v["why"] != "store unreadable":
                l["stock"] = "out"; l["note"] = "Not on the store's site today"
            continue
        ok += 1
        aud = round(v["price"] * fx, 2)
        l.update(price=v["price"], aud=aud, stock=v["stock"], checked=TODAY, via="page", note="")
        if v.get("rrp") and v["rrp"] > v["price"]:
            l["rrp"] = v["rrp"]
        else:
            l.pop("rrp", None)
        l["hist"] = sorted([x for x in l["hist"] if x["d"] != TODAY] + [{"d": TODAY, "a": aud}], key=lambda x: x["d"])[-400:]
    json.dump(d, open(data, "w"), ensure_ascii=False, separators=(",", ":"))
    print("added", added, "priced", ok)


if __name__ == "__main__":
    main()
