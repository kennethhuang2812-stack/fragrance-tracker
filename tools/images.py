#!/usr/bin/env python3
"""Find a product photo for each fragrance and save its URL in data.json.

For each product it looks at the store pages already tracked for it (listings), in a
preferred store order, and takes the page's own product image: the Shopify product JSON
for Shopify stores, otherwise the og:image or JSON-LD image the page publishes for
sharing. It checks robots.txt first (as Claude-User and ClaudeBot) and skips any store that
bars AI agents, any store marked hand:true, and anything behind a bot check.

Writes products[pid].img (absolute https URL) and products[pid].imgFrom (store id). When the
photo isn't on plain white it also writes imgBg (its edge colour, hex), so the app can fill the
whole tile with the photo instead of showing a tinted box inside a white tile.
Products that already have img are left alone unless --all is given.

Works on alcohol/data.json too (the drinks).

    python3 tools/images.py data.json [--all] [--only pid,pid] [--dry] [--bg]
"""
import json, re, sys, html, time, threading, urllib.request, urllib.parse, urllib.robotparser
from concurrent.futures import ThreadPoolExecutor

UA = "Mozilla/5.0 (compatible; Claude-User; personal price tracker)"  # honest: never disguise as a browser

# Stores with clean product shots on white first. Dupe houses come first for their own dupes.
PREF = ["mecca", "meccanz", "pcc", "myer", "dj", "adore", "akldf", "dfmel", "harveynorman", "hnnz",
        "cw", "healthylife", "twc", "ozhb", "myperfumeshop", "europa", "noah", "cosmeticsonline",
        "strawberrynet", "fnau", "feelingsexy", "bigw", "kmart", "armani", "burberry"]
DRINKS = ["whiskymorenz", "ourcellar", "bottlestop", "boccaccio", "liquorloot", "dfmel", "thirstynz", "blackbullnz", "bhs", "purvis"]
HOUSES = ["bujairami", "palermo", "altfrag", "aerre"]

_robots, _rlock = {}, threading.Lock()
_host_lock = {}


def get(url, timeout=25, accept="text/html,application/json;q=0.9,*/*;q=0.5"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept, "Accept-Language": "en-AU,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.headers.get("Content-Type", ""), r.read(3_000_000)


def allowed(url):
    u = urllib.parse.urlsplit(url)
    host = u.scheme + "://" + u.netloc
    with _rlock:
        if host not in _robots:
            rp = urllib.robotparser.RobotFileParser()
            try:
                st, _, body = get(host + "/robots.txt", timeout=15)
                rp.parse(body.decode("utf-8", "replace").splitlines())
            except urllib.error.HTTPError as e:
                rp = None if e.code in (401, 403) else "open"  # 401/403 = can't tell, so don't read
            except Exception:
                rp = None
            _robots[host] = rp
            _host_lock[host] = threading.Lock()
        rp = _robots[host]
    if rp is None:
        return False
    if rp == "open":
        return True
    return all(rp.can_fetch(a, url) for a in ("Claude-User", "ClaudeBot", "anthropic-ai", "*"))


def absolute(base, src):
    src = html.unescape(src.strip())
    if src.startswith("//"):
        src = "https:" + src
    src = urllib.parse.urljoin(base, src)
    if src.startswith("http://"):
        src = "https://" + src[7:]
    return src if src.startswith("https://") else None


def from_shopify(url):
    u = urllib.parse.urlsplit(url)
    if "/products/" not in u.path:
        return None
    try:
        _, _, body = get(u.scheme + "://" + u.netloc + u.path.rstrip("/") + ".js", accept="application/json")
        j = json.loads(body)
    except Exception:
        return None
    src = j.get("featured_image") or (j.get("images") or [None])[0]
    if not src:
        return None
    src = absolute(url, src)
    if src and ("cdn.shopify.com" in src or "/cdn/shop/" in src):
        src = re.sub(r"\?.*$", "", src) + "?width=900"
    return src


def from_page(url):
    try:
        st, ct, body = get(url)
    except Exception:
        return None
    t = body.decode("utf-8", "replace")
    if re.search(r"Just a moment|cf-chl|captcha-delivery|Incapsula|px-captcha", t[:20000]):
        return None
    for pat in (r'<meta[^>]+property=["\']og:image(?::secure_url)?["\'][^>]+content=["\']([^"\']+)',
                r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image',
                r'<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\']([^"\']+)'):
        m = re.search(pat, t, re.I)
        if m:
            src = absolute(url, m.group(1))
            if src and not re.search(r"logo|placeholder|default|share-image|social", src, re.I):
                return src
    for m in re.finditer(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', t, re.S | re.I):
        try:
            j = json.loads(m.group(1).strip())
        except Exception:
            continue
        for node in (j if isinstance(j, list) else j.get("@graph", [j]) if isinstance(j, dict) else []):
            if isinstance(node, dict) and "Product" in str(node.get("@type")):
                im = node.get("image")
                if isinstance(im, list):
                    im = im[0] if im else None
                if isinstance(im, dict):
                    im = im.get("url")
                if isinstance(im, str):
                    src = absolute(url, im)
                    if src:
                        return src
    return None


def is_image(src):
    try:
        st, ct, body = get(src, accept="image/avif,image/webp,image/*")
        return st == 200 and ct.startswith("image/") and len(body) > 2500
    except Exception:
        return False


def edge_colour(src):
    """Average colour of the photo's border, as hex, or None when it is (near) white."""
    try:
        import io
        from PIL import Image
        _, _, body = get(src, accept="image/avif,image/webp,image/*")
        im = Image.open(io.BytesIO(body)).convert("RGBA")
        im = Image.alpha_composite(Image.new("RGBA", im.size, "white"), im).convert("RGB")  # cut-outs sit on white
        im.thumbnail((120, 120))
        w, h = im.size
        px = [im.getpixel((x, y)) for x in range(w) for y in (0, 1, h - 2, h - 1)] + \
             [im.getpixel((x, y)) for y in range(h) for x in (0, 1, w - 2, w - 1)]
        r, g, b = (sum(c[i] for c in px) / len(px) for i in range(3))
        if min(r, g, b) >= 252:
            return None
        return "#%02x%02x%02x" % (round(r), round(g), round(b))
    except Exception:
        return None


def candidates(pid, p, listings, retailers):
    ls = [l for l in listings if l.get("pid") == pid and str(l.get("url", "")).startswith("http")
          and not retailers.get(l.get("rid"), {}).get("hand")
          and urllib.parse.urlsplit(l["url"]).path.strip("/")]  # skip bare home pages
    if p.get("main"):  # a drink (alcohol/data.json): the photo of its usual bottle or pack first
        ls = [l for l in ls if l["rid"] != "legends"]  # its share image is a promo card, not a bottle
        rank = lambda l: (l.get("size") != p["main"], DRINKS.index(l["rid"]) if l["rid"] in DRINKS else 99)
    else:
        order = HOUSES + PREF if p.get("kind") == "dupe" else PREF + HOUSES
        rank = lambda l: (order.index(l["rid"]) if l["rid"] in order else 99, abs((l.get("ml") or 0) - (p.get("mainMl") or 0)))
    seen, out = set(), []
    for l in sorted(ls, key=rank):
        if l["url"] not in seen:
            seen.add(l["url"])
            out.append(l)
    return out[:4]


def find(pid, p, listings, retailers):
    for l in candidates(pid, p, listings, retailers):
        url = l["url"]
        if not allowed(url):
            continue
        host = urllib.parse.urlsplit(url).netloc
        with _host_lock.get(urllib.parse.urlsplit(url).scheme + "://" + host, threading.Lock()):
            src = from_shopify(url) or from_page(url)
            time.sleep(0.4)  # polite: one request at a time per store, with a pause
        if src and is_image(src):
            return pid, src, l["rid"], edge_colour(src)
    return pid, None, None, None


def main():
    args = sys.argv[1:]
    path = args[0]
    d = json.load(open(path))
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    todo = [(pid, p) for pid, p in d["products"].items()
            if (only is None or pid in only) and ("--all" in args or not p.get("img"))]
    if "--bg" in args:  # only (re)measure the background of photos already found
        items = [(pid, p) for pid, p in d["products"].items() if p.get("img") and (only is None or pid in only)]
        with ThreadPoolExecutor(8) as ex:
            for (pid, p), bg in zip(items, ex.map(lambda x: edge_colour(x[1]["img"]), items)):
                if bg:
                    p["imgBg"] = bg
                else:
                    p.pop("imgBg", None)
        cur = json.load(open(path))
        for pid, p in items:
            if pid in cur["products"]:
                cur["products"][pid].pop("imgBg", None)
                if p.get("imgBg"):
                    cur["products"][pid]["imgBg"] = p["imgBg"]
        with open(path, "w") as f:
            json.dump(cur, f, ensure_ascii=False, separators=(",", ":"))
        print(sum(1 for _, p in items if p.get("imgBg")), "of", len(items), "photos have a tinted background", file=sys.stderr)
        return
    listings = list(d["listings"].values())
    found = 0
    with ThreadPoolExecutor(8) as ex:
        for pid, src, rid, bg in ex.map(lambda x: find(x[0], x[1], listings, d["retailers"]), todo):
            if src:
                found += 1
                d["products"][pid]["img"] = src
                d["products"][pid]["imgFrom"] = rid
                if bg and not d["products"][pid].get("main"):  # drinks are cut-outs that touch the edge, so no tint
                    d["products"][pid]["imgBg"] = bg
                else:
                    d["products"][pid].pop("imgBg", None)
            print(("ok  " if src else "--  ") + pid + ("  " + src if src else ""), flush=True)
    print(f"{found} of {len(todo)} products got a photo", file=sys.stderr)
    if "--dry" not in args:
        # Re-read just before writing, so a price check that ran meanwhile isn't lost.
        cur = json.load(open(path))
        for pid, p in d["products"].items():
            if p.get("img") and pid in cur["products"]:
                cur["products"][pid]["img"] = p["img"]
                cur["products"][pid]["imgFrom"] = p["imgFrom"]
                if p.get("imgBg"):
                    cur["products"][pid]["imgBg"] = p["imgBg"]
                else:
                    cur["products"][pid].pop("imgBg", None)
        with open(path, "w") as f:
            json.dump(cur, f, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
