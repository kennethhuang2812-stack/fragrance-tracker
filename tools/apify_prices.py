#!/usr/bin/env python3
"""Read Big W and Kmart listing prices through Apify Actors.

Big W drops connections from cloud servers and Kmart sits behind a bot check, so the
daily check can't read them directly. Ken chose Apify for these two stores (2026-12-05).

    python3 tools/apify_prices.py data.json [--today YYYY-MM-DD] [--dry-run] [--only bigw|kmart]

By default only Kmart is read: Big W prices are entered by hand (Ken, 2026-12-18).
                                            [--max-usd 0.50] [--save-raw DIR]

Auth: the APIFY_TOKEN environment variable if set; otherwise the request goes out with no
token and relies on the environment's network secret for api.apify.com adding it.

Updates every bigw and kmart listing it gets a confident price for: price, aud, stock,
checked, via "page", clears a "Couldn't read" note, and adds {d: today, a: aud} to hist.
Listings it can't read are left alone (the daily check sets their note). Prints one JSON
line of counts at the end: {"read": n, "failed": [...], "usd": cost}.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

API = "https://api.apify.com/v2"
ACTORS = {
    # Reads Big W's own product JSON API from product URLs; pay per result (~US$4 / 1,000).
    "bigw": "axlymxp~bigw-product-scraper",
    # Reads Kmart's own catalogue API from product URLs; US$1 / 1,000 products after the
    # first 5,000 free each month. (ecomscrape~kmart-product-details-scraper was tried on
    # 2026-12-07 and failed every page, even its own example; memo23's reads only one URL
    # per run on the free Apify plan.)
    "kmart": "omkar-cloud~kmart-scraper",
}


def actor_input(rid, urls):
    if rid == "bigw":
        return {
            "searchQueries": [],
            "categoryIds": [],
            "productUrls": urls,
            "maxItems": len(urls) + 5,
            "includeFullDetail": False,
            "includePricing": True,
            "includeReviewStats": False,
            "includeReviews": False,
            "proxyConfiguration": {"useApifyProxy": True},
        }
    return {"products": urls, "searchQueries": [], "includeDetails": False}


def call(method, path, body=None, params=None, timeout=60):
    params = dict(params or {})
    token = os.environ.get("APIFY_TOKEN")
    headers = {"Content-Type": "application/json", "User-Agent": "fragrance-tracker/1.0"}
    if token:
        headers["Authorization"] = "Bearer " + token
    url = API + path + ("?" + urllib.parse.urlencode(params) if params else "")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:300]
            if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"Apify {method} {path}: HTTP {e.code} {msg}")
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt < 3:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"Apify {method} {path}: {e}")


def run_actor(rid, urls, max_usd, wait_s=900):
    """Start the Actor, wait for it, return (items, usd)."""
    params = {"memory": 1024, "timeout": wait_s}
    if max_usd:
        params["maxTotalChargeUsd"] = max_usd
    run = call("POST", f"/acts/{ACTORS[rid]}/runs", actor_input(rid, urls), params)["data"]
    run_id = run["id"]
    end = time.time() + wait_s + 60
    while run.get("status") in ("READY", "RUNNING") and time.time() < end:
        time.sleep(10)
        run = call("GET", f"/actor-runs/{run_id}", params={"waitForFinish": 50}, timeout=90)["data"]
    if run.get("status") in ("READY", "RUNNING"):
        call("POST", f"/actor-runs/{run_id}/abort")
    items = call("GET", f"/datasets/{run['defaultDatasetId']}/items",
                 params={"clean": "true", "format": "json"}, timeout=120)
    usd = run.get("usageTotalUsd") or 0
    return items, usd, run.get("status")


# ---------- matching results to listings ----------

def key_of(rid, url):
    """Stable product id from a store URL (Big W article number, Kmart keycode)."""
    url = (url or "").split("?")[0].rstrip("/")
    if rid == "bigw":
        m = re.search(r"/p/([A-Za-z0-9]+)$", url) or re.search(r"(\d{5,})$", url)
    else:
        m = re.search(r"-(\d{6,})$", url) or re.search(r"(\d{6,})", url.split("/")[-1])
    return m.group(1).lower() if m else url.lower()


def num(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, dict):
        for k in ("value", "amount", "price", "current"):
            if k in v:
                return num(v[k])
        return None
    m = re.search(r"\d[\d,]*(?:\.\d+)?", str(v))
    return float(m.group(0).replace(",", "")) if m else None


PRICE_KEYS = ("price", "currentPrice", "current_price", "salePrice", "sale_price", "finalPrice",
              "final_price", "priceValue", "offerPrice", "promoPrice", "promo_price", "now_price")
URL_KEYS = ("source_input", "url", "productUrl", "product_url", "input_url", "inputUrl", "source_url", "link", "canonicalUrl")
CODE_KEYS = ("code", "articleId", "article_id", "id", "productId", "product_id", "sku", "keycode", "key_code")


def first(item, keys):
    for k in keys:
        if item.get(k) not in (None, ""):
            return item[k]
    return None


def item_price(item):
    """Current selling price (never the was/RRP price)."""
    p = num(first(item, PRICE_KEYS))
    if p is None and isinstance(item.get("pricing"), dict):
        p = num(first(item["pricing"], PRICE_KEYS))
    if p is None and isinstance(item.get("offers"), (dict, list)):
        offers = item["offers"] if isinstance(item["offers"], list) else [item["offers"]]
        for o in offers:
            p = num(o.get("price") or o.get("lowPrice"))
            if p:
                break
    return p if p and 1 <= p <= 5000 else None


def item_stock(item):
    if isinstance(item.get("in_stock_states"), list):
        if item["in_stock_states"]:
            return "in"
        if item.get("out_of_stock_states"):
            return "out"
    vals = []
    for k in ("inStock", "in_stock", "isInStock", "available", "availability", "stock", "stockStatus",
              "stock_status", "isAvailable", "purchasable"):
        if k in item:
            vals.append(item[k])
    for v in vals:
        if isinstance(v, bool):
            return "in" if v else "out"
        s = str(v).lower()
        if "out" in s or "unavailable" in s or "sold" in s:
            return "out"
        if "in" in s or "available" in s or "limited" in s:
            return "in"
    return "unknown"


def match(rid, items):
    """{product key: item}"""
    out = {}
    for it in items:
        if not isinstance(it, dict) or it.get("error") or it.get("#error"):
            continue
        for k in URL_KEYS:
            if it.get(k):
                out.setdefault(key_of(rid, str(it[k])), it)
        code = first(it, CODE_KEYS)
        if code:
            out.setdefault(str(code).lower(), it)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data")
    ap.add_argument("--today")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--only", choices=list(ACTORS))
    ap.add_argument("--max-usd", type=float, default=0.50, help="cap per Actor run (US$)")
    ap.add_argument("--save-raw", help="directory to save each Actor's raw results")
    a = ap.parse_args()
    today = a.today or datetime.now(ZoneInfo("Australia/Melbourne")).strftime("%Y-%m-%d")
    data = json.load(open(a.data, encoding="utf-8"))
    fx = data["meta"].get("fx", {})

    read, failed, usd, errors = 0, [], 0.0, []
    # Big W blocks every Apify connection on the free plan (and Ken's own PC), so since
    # 2026-12-18 Ken types Big W prices in by hand; it only runs when asked with --only bigw.
    for rid in ([a.only] if a.only else ["kmart"]):
        if data["retailers"].get(rid, {}).get("hand"):
            continue
        lst = {lid: l for lid, l in data["listings"].items() if l.get("rid") == rid and l.get("url")}
        if not lst:
            continue
        urls = sorted({l["url"] for l in lst.values()})
        try:
            items, cost, status = run_actor(rid, urls, a.max_usd)
        except RuntimeError as e:
            errors.append(f"{rid}: {e}")
            failed += list(lst)
            continue
        usd += cost
        if a.save_raw:
            os.makedirs(a.save_raw, exist_ok=True)
            json.dump(items, open(os.path.join(a.save_raw, rid + ".json"), "w"), indent=1)
        found = match(rid, items)
        for lid, l in lst.items():
            it = found.get(key_of(rid, l["url"]))
            p = item_price(it) if it else None
            if p is None:
                failed.append(lid)
                continue
            cur = l.get("cur") or "AUD"
            aud = round(p * (fx.get(cur, 1) if cur != "AUD" else 1), 2)
            l.update(price=round(p, 2), aud=aud, stock=item_stock(it), checked=today, via="page")
            seller = it.get("seller") if rid == "kmart" else None
            if seller and seller != "Marketplace" and (l.get("note") or "").startswith("Sold by "):
                l["note"] = re.sub(r"^Sold by [^.]*\.", f"Sold by {seller}.", l["note"])
            if l.get("note") and "Couldn't read" in l["note"]:
                l["note"] = re.sub(r"\s*Couldn't read the price on [^.]*\.?", "", l["note"]).strip() or None
            h = [x for x in (l.get("hist") or []) if x.get("d") != today]
            h.append({"d": today, "a": aud})
            l["hist"] = sorted(h, key=lambda x: x["d"])[-400:]
            read += 1
        if status != "SUCCEEDED":
            errors.append(f"{rid}: run ended {status}")

    if not a.dry_run:
        with open(a.data, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(json.dumps({"read": read, "failed": failed, "usd": round(usd, 3), "errors": errors}))


if __name__ == "__main__":
    sys.exit(main())
