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

The liquor tracker reads the same Melbourne store through alcohol/tools/prices.py (rid dfmel).

Usage:
  python3 tools/dutyfree.py check data.json        re-read every dfmel listing, add today's price to hist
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


if __name__ == "__main__":
    cmd, path = sys.argv[1], sys.argv[2]
    if cmd == "catalogue":
        json.dump(catalogue(), open(path, "w"), ensure_ascii=False, indent=0)
    elif cmd == "check":
        data = json.load(open(path))
        ok, bad = check(data)
        json.dump(data, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"duty free: {ok} read, {bad} couldn't be read")
