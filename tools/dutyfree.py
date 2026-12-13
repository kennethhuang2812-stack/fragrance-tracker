#!/usr/bin/env python3
"""Airport duty free prices for the fragrance tracker (root data.json).

Stores:
  dfmel  Melbourne Airport Duty Free: Laneway pre-order site (laneway.melbourneairport.com.au, run with
         Lotte Duty Free). robots.txt is empty and product pages carry the price in a
         product:price:amount meta tag without JavaScript. Prices in AUD. Read from the cloud.
  dfakl  Auckland Airport Duty Free: The Mall pre-order site (themall.aucklandairport.co.nz, Aelia Duty
         Free). Its CloudFront firewall refuses cloud servers (403 even for robots.txt, checked
         2026-12-09), so it is not read here. Prices go in by hand, or are read in Ken's browser if
         its robots.txt allows it. Prices in NZD (aud = price x meta.fx.NZD).
  akldf  Auckland Duty Free (www.aucklanddutyfree.co.nz, Magento, NZD). Ken shops here as well as The Mall.
         robots.txt allows it and category pages carry prices without JavaScript, so it is read from the cloud.
         Every tracked fragrance it sells is matched by name rules (ADF_RULES) and refreshed with `adf`.

The liquor tracker reads the same Melbourne store through alcohol/tools/prices.py (rid dfmel).

Usage:
  python3 tools/dutyfree.py check data.json        re-read every dfmel listing, add today's price to hist
  python3 tools/dutyfree.py adf data.json          read Auckland Duty Free's fragrance list, add/refresh akldf listings
  python3 tools/dutyfree.py catalogue out.json [CAT] list every fragrance and liquor product on Laneway
                                                   (name, price, url; about 55 page reads) to find new listings
Requests say who they are (no browser disguise), one at a time with a pause.
"""
import datetime, html, json, re, sys, time, urllib.request
from zoneinfo import ZoneInfo

UA = "Mozilla/5.0 (compatible; Claude-User; personal price tracker)"  # honest: never disguise as a browser
TODAY = datetime.datetime.now(ZoneInfo("Australia/Melbourne")).date().isoformat()
LANEWAY = "https://laneway.melbourneairport.com.au"
PAUSE = 1.2


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-AU,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=40) as r:
        t = r.read().decode("utf-8", "replace")
    time.sleep(PAUSE)
    return t


def laneway_page(url):
    """price (AUD), stock and title from a Laneway product page, or None."""
    h = get(url)
    m = re.search(r'property="product:price:amount" content="([\d.,]+)"', h)
    if not m:
        return None
    t = re.search(r'property="og:title" content="([^"]*)"', h)
    st = re.search(r'"dimension10":"([^"]+)"', h)
    return dict(price=float(m.group(1).replace(",", "")),
                stock="unknown" if not st else "in" if st.group(1).lower() == "in stock" else "out",
                title=html.unescape(t.group(1)).strip() if t else "")


def catalogue():
    out = {}
    for cat in (sys.argv[3:] or ["beauty/fragrance", "liquor"]):
        for page in range(1, 60):
            h = get(f"{LANEWAY}/{cat}.html?product_list_limit=36&p={page}")
            got = 0
            for m in re.finditer(r'<a href="([^"]+)"[^>]*data-event="productClick" data-id="([^"]+)" data-name="([^"]*)" data-price="([^"]*)" data-category="([^"]*)" data-brand="([^"]*)"', h):
                url, pid, name, price, c, brand = m.groups()
                if pid not in out:
                    got += 1
                if url.startswith("http") or pid not in out:  # each product has two links; one may be "#"
                    out[pid] = dict(url=url, name=html.unescape(name), brand=html.unescape(brand), category=html.unescape(c),
                                    price=float(price.replace(",", "")) if price else None)
            print(cat, page, got, file=sys.stderr)
            if not got:
                break
    return out


def add_hist(l, aud):
    h = [x for x in l.get("hist", []) if x.get("d") != TODAY]
    h.append({"d": TODAY, "a": round(aud, 2)})
    l["hist"] = sorted(h, key=lambda x: x["d"])[-400:]


def check(data):
    fx = data.get("meta", {}).get("fx", {})
    ok = bad = 0
    for lid, l in data["listings"].items():
        if l.get("rid") != "dfmel":
            continue
        d = datetime.date.fromisoformat(TODAY)
        try:
            r = laneway_page(l["url"])
        except urllib.error.HTTPError as e:
            r = None
            if e.code in (404, 410):
                l["stock"] = "out"
                l["note"] = f"No longer listed on the store's site ({d.day} {d.strftime('%b')})"
                bad += 1
                continue
        except Exception as e:  # noqa
            r = None
            print("  !", lid, e, file=sys.stderr)
        if not r:
            l["note"] = f"Couldn't read the price on {d.day} {d.strftime('%b')}"
            bad += 1
            continue
        aud = r["price"] if l.get("cur", "AUD") == "AUD" else round(r["price"] * fx[l["cur"]], 2)
        l.update(price=r["price"], aud=aud, stock=r["stock"], checked=TODAY, via="page")
        if str(l.get("note", "")).startswith(("Couldn't read", "No longer listed")):
            l["note"] = ""
        add_hist(l, aud)
        ok += 1
    return ok, bad


# ---------- Auckland Duty Free (akldf) ----------
ADF = "https://www.aucklanddutyfree.co.nz"
ADF_SKIP = re.compile(r'(gift|set|duo|coffret|candle|body|lotion|shower|deodor|deo |balm|soap|travel|refill|diffuser|pre pack|mini|miniature|discovery|after ?shave|hair|wash|cream|soap|kit|\+)', re.I)
ADF_RULES = {
 'tobacco':(r'tom ford.*tobacco vanill?e',r'oud'),
 'oudwood':(r'tom ford.*\boud wood\b',r'intense|eau de oud'),
 'neroli':(r'tom ford.*neroli portofino',r'acqua|forte|eau de neroli'),
 'lostcherry':(r'tom ford.*lost cherry',r''),
 'ombre':(r'tom ford.*ombr[eé] leather',r'eau de ombr|parfum \d|\bparfum$'),
 'jmcg':(r'cypress (&|and) grapevine',r''),
 'woodsage':(r'wood sage (&|and) sea salt',r'intense'),
 'pear':(r'english pear (&|and) freesia',r'intense|sweet'),
 'limebasil':(r'lime basil (&|and) mandarin',r'intense'),
 'lebeau':(r'gaultier.*le beau\b',r'eau de parfum|narcisse|paradise|le parfum|parfum intense|flower|elixir'),
 'lemale':(r'gaultier.*le male\b',r'ultra|elixir|le parfum|parfum|lover|pride|essence'),
 'lmelixir':(r'gaultier.*le male elixir',r'absolu'),
 'invictus':(r'invictus',r're 20|victory|platinum|parfum|aqua|legend|intense|elixir|absolu'),
 'legend':(r'montblanc legend',r'red|spirit|night|blue|parfum|elixir|intense|signature'),
 'explorer':(r'montblanc explorer',r'platinum|ultra|extreme|parfum'),
 'bottled':(r'boss bottled',r'parfum|elixir|intense|night|united|tonic|absolute|infinite|beyond|marine'),
 'eros':(r'versace eros',r'flame|energy|parfum|najim|pour femme|intense'),
 'dylanblue':(r'versace.*dylan blue',r'femme|parfum'),
 'vef':(r'versace.*eau fra[iî]che',r''),
 'bornroma':(r'valentino.*uomo born in roma',r'intense|coral|gold|yellow|green|purple|extradose|parfum'),
 'adg':(r'(giorgio )?armani.*acqua di gi[oò]',r'profumo|profondo|parfum|elixir|absolu|femme|donna|eau de parfum'),
 'swyi':(r'stronger with you intensely',r''),
 'fireplace':(r'by the fireplace',r''),
 'jazzclub':(r'jazz club',r''),
 'lazysunday':(r'lazy sunday morning',r''),
 'ckone':(r'calvin klein ck one\b',r'essence|reflection|summer|shock|gold|platinum|collector'),
 'ysly':(r'(saint laurent|ysl) y eau de parfum',r'intense|elixir|le parfum|men'),
 'sauvage':(r'dior sauvage eau de toilette',r''),
 'sauvelix':(r'dior sauvage elixir',r''),
 'bleuchanel':(r'bleu de chanel eau de parfum',r''),
 'allure':(r'allure homme sport\b',r'eau extr|cologne|superleggera'),
 'terre':(r"terre d.herm[eè]s eau de toilette",r'givr|intense|parfum|fra[iî]che'),
 'onemillion':(r'(paco )?rabanne.*1 million (for men )?(eau de toilette|edt)',r'lucky|prive|royal|elixir|parfum|golden'),
 'lightblue':(r'light blue pour homme',r'intense|forever|summer|eau intense'),
 'badboy':(r'bad boy eau de toilette',r'cobalt|extreme|le parfum|elixir'),
 'mostwanted':(r'most wanted (eau de parfum )?intense',r''),
 'lunarossa':(r'luna rossa carbon',r''),
 'coach':(r'coach (man )?green',r''),
 'hero':(r'burberry hero eau de toilette',r''),
 'lanuit':(r"la nuit de l.homme eau de toilette",r'bleu|electrique|parfum'),
 'diorhomme':(r'dior homme intense',r''),
 'aventus':(r'creed aventus',r'her|cologne|absolu'),
 'smw':(r'silver mountain water',r''),
 'layton':(r'marly layton',r'exclusif'),
 'br540':(r'baccarat rouge 540 eau de parfum',r'extrait'),
 'tamdao':(r'diptyque tam dao eau de toilette',r''),
 'philosykos':(r'diptyque philosykos eau de toilette',r''),
 'santal33':(r'santal 33',r''),
 'thenoir':(r'th[eé] noir 29',r''),
 'another13':(r'another 13',r''),
 'gypsy':(r'gypsy water',r''),
 'mojave':(r'mojave ghost',r''),
 'angels':(r"angels.? share",r''),
 'molecule01':(r'molecule 01',r'\+|patchouli|mandarin|iris|ginger|lemon'),
 'colonia':(r'acqua di parma colonia\b',r'essenza|intensa|pura|club|futura|ebano|quercia|sandalo|leather'),
 'naxos':(r'naxos',r''),
 'dg-k-by-dolce-and-gabbana':(r'dolce.*\bk eau de parfum',r'intense'),
 'dg-k-by-dolce-and-gabbana-intense':(r'dolce.*\bk (pour homme )?eau de parfum intense',r''),
}


def adf_catalogue():
    """every fragrance on aucklanddutyfree.co.nz: name, url, final price and old price (NZD)."""
    out = {}
    for page in range(1, 80):
        h = get(f"{ADF}/beauty/fragrance.html?product_list_limit=36&p={page}")
        got = 0
        for blk in h.split('class="item product product-item"')[1:]:
            a = re.search(r'class="product-item-link"[^>]*href="([^"]+)"[^>]*>\s*([^<]+)<', blk) or \
                re.search(r'href="([^"]+)"[^>]*class="product-item-link"[^>]*>\s*([^<]+)<', blk)
            fp = re.search(r'data-price-amount="([\d.]+)"\s+data-price-type="finalPrice"', blk)
            op = re.search(r'data-price-amount="([\d.]+)"\s+data-price-type="oldPrice"', blk)
            if a and fp and a.group(1) not in out:
                got += 1
                out[a.group(1)] = dict(url=a.group(1), name=html.unescape(a.group(2)).strip(), price=float(fp.group(1)),
                                       was=float(op.group(1)) if op else None)
        print("akldf page", page, got, file=sys.stderr)
        if not got:
            break
    return list(out.values())


def adf_match(items):
    """(pid, ml, item) for each item that is one of Ken's fragrances in a plain bottle (no sets, minis, refills)."""
    for i in items:
        n = i["name"]
        m = re.search(r"(\d+)\s?ml", n, re.I)
        if ADF_SKIP.search(n) or not m:
            continue
        for pid, (inc, exc) in ADF_RULES.items():
            if re.search(inc, n, re.I) and not (exc and re.search(exc, n, re.I)):
                yield pid, int(m.group(1)), i
                break


def adf(data):
    fx = data["meta"]["fx"]["NZD"]
    items = adf_catalogue()
    if len(items) < 200:
        raise SystemExit(f"akldf: only {len(items)} products read, not touching data")
    seen = set()
    for pid, ml, i in adf_match(items):
        lid = f"{pid}-akldf-{ml}"
        if lid in seen or pid not in data["products"]:
            continue
        seen.add(lid)
        p = data["products"][pid]
        if ml not in p.get("sizes", []):
            p["sizes"] = sorted(set(p.get("sizes", [])) | {ml})
        l = data["listings"].setdefault(lid, dict(pid=pid, rid="akldf", ml=ml, cur="NZD", hist=[]))
        aud = round(i["price"] * fx, 2)
        was = i["was"] if i["was"] and i["was"] > i["price"] else None
        l.update(url=i["url"], price=i["price"], aud=aud, stock="in", checked=TODAY, via="page",
                 note=f"On sale, was NZ${was:g}" if was else "")
        add_hist(l, aud)
    # listings added another way (e.g. from Ken's screenshots) have no name rule: refresh them by their url
    by_url = {i["url"].split("?")[0].rstrip("/"): i for i in items}
    for lid, l in data["listings"].items():
        if l.get("rid") != "akldf" or lid in seen:
            continue
        i = by_url.get(str(l.get("url") or "").split("?")[0].rstrip("/"))
        if i:
            seen.add(lid)
            aud = round(i["price"] * fx, 2)
            was = i["was"] if i["was"] and i["was"] > i["price"] else None
            l.update(price=i["price"], aud=aud, stock="in", checked=TODAY, via="page",
                     note=f"On sale, was NZ${was:g}" if was else "")
            add_hist(l, aud)
        else:  # gone from the site
            l.update(stock="out", note="Not on the store's site today")
    return len(seen)


if __name__ == "__main__":
    cmd, path = sys.argv[1], sys.argv[2]
    if cmd == "catalogue":
        json.dump(catalogue(), open(path, "w"), ensure_ascii=False, indent=0)
    elif cmd == "check":
        data = json.load(open(path))
        ok, bad = check(data)
        json.dump(data, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"duty free: {ok} read, {bad} couldn't be read")
    elif cmd == "adf":
        data = json.load(open(path))
        n = adf(data)
        json.dump(data, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"Auckland Duty Free: {n} listings")
