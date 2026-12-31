#!/usr/bin/env python3
"""New and second-hand prices for the watches Ken wants to buy (watches/data.json). Prices in AUD.

Australian prices include GST. Overseas prices are converted with the rates in the root data.json and have the 10%
import GST added, so they compare; shipping is not included. "price" and "cur" keep what the store shows.
A watch is matched by its reference number, never by its name alone, because one model name covers many watches.

  New:          Watch Direct, Watch Depot, Starbuy, Kennedy, Hardy Brothers, J Farren-Price, Monards
  Second-hand:  WatchCraze, Wristory, Crown Vintage, Micaaz, Above Time, Wristies (lists several dealers), Watch Vault
  Overseas:     Ookura, Tokei Medic and Regalo (Japan), The Paleh (Singapore), Atelier Victor (UAE), Bulang and Sons (Netherlands), Sabi Watches (France), and from
                the USA Belmont Watches, Craft and Tailored, Oliver and Clarke, Analog Shift and Hairspring

  One page each: Time+Tide, Wallace Bishop, Tissot, Scarce, Farer (UK), Bandiera (Canada) and, in the USA, Exquisite Timepieces, Hannoush,
                Teddy Baldassarre and Monta are read only at the
                addresses in a watch's "pages", because their whole catalogue isn't worth reading for one watch

  Marketplaces: Yahoo Auctions (buy-now only), Yahoo Flea Market and Mercari in Japan, daily, for the Japanese watches.
                A listing's own page is opened once when it is new, to leave out watches that don't run, and when it goes missing
                Once a week through Apify, which Ken asked for on 2026-12-28: Chrono24 and the Instagram seller _goldenepoch_

robots.txt of each store allows these pages (checked 2026-12-28), and it is checked again on every run.
Not read: eBay, Subdial, WatchBox and Bob's Watches (robots.txt bars AI agents), WatchCharts (bot check).

Usage:
  python3 tools/watches.py check watches/data.json     read the stores and save today's prices (about 5 min)
  python3 tools/watches.py market watches/data.json    read Chrono24 and Instagram through Apify (needs APIFY_TOKEN, at most
                                                       US$0.40 a run, skipped when the month's credit is mostly used)
  python3 tools/watches.py find "Tudor" "79030N" ...   look up a brand and its reference numbers, change nothing
  python3 tools/watches.py add watches/data.json '{"brand":"Tudor","name":"Black Bay 58","ref":"79030N"}'
                                                       put a watch on the list, then run check

Optional fields for a watch:
  refs   other ways stores write the reference
  words  for a watch with no single reference: [["drake"], ["aqua", "blue"]] = "drake" and either "aqua" or "blue"
  need   the same, but on top of the reference, such as [["meteorite"]] when one reference has several dials
  avoid  words in a title that mean a different watch (need and avoid can be Japanese)
  past   what it went for before: filled in from dealers' sold listings, plus auction results added by hand (auction: true)
  pages  the watch's own page at a store that isn't read in full, such as {"timetide": "https://shop.timeandtidewatches.com/products/..."}
  min    the lowest price in AUD to believe, for a watch that really goes for under $100
  dial   dial colours that count towards its usual second-hand price, such as ["blue", "purple"]
  spec   what the list is filtered by, needed on every watch (words in app/watches.js, FACETS); look   the version Ken wants, shown in the app; group  the heading it sits under; idea + why  a suggestion, not on the list yet; jp  look a watch that isn't Japanese up on the Japanese sites too, or the reference it has in Japan
"""
import collections, datetime, functools, html, json, os, re, sys, threading, time, unicodedata, urllib.error, urllib.parse, urllib.request, urllib.robotparser
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo

UA = "Mozilla/5.0 (compatible; Claude-User; personal price tracker)"  # honest: never disguise as a browser
AGENTS = ("Claude-User", "ClaudeBot", "anthropic-ai", "*")
TODAY = datetime.datetime.now(ZoneInfo("Australia/Melbourne")).date().isoformat()

# The two big stores take a minute or more to read, so they are only read for brands they sell.
WD = "accutron alpina ball baume&mercier bulova casio citizen edox festina frederiqueconstant gshock luminox mondaine raymondweil roamer seiko timex victorinox"
DEPOT = "bulova casio citizen gshock lorus luminox mondaine pulsar seiko timex"
STORES = {
    "watchdirect": ("new", "shopify", "www.watchdirect.com.au", "Watch Direct", WD),
    "watchdepot": ("new", "shopify", "www.watchdepot.com.au", "Watch Depot", DEPOT),
    "starbuy": ("new", "shopify", "www.starbuy.com.au", "Starbuy", None),
    "kennedy": ("new", "shopify", "www.kennedy.com.au", "Kennedy", None),
    "hardybros": ("new", "shopify", "www.hardybrothers.com.au", "Hardy Brothers", None),
    "jfarren": ("new", "shopify", "www.jfarrenprice.com.au", "J Farren-Price", None),
    "monards": ("new", "shopify", "www.monards.com.au", "Monards", None),
    "timetide": ("new", "page", "shop.timeandtidewatches.com", "Time+Tide", None),
    "wallacebishop": ("new", "page", "wallacebishop.com.au", "Wallace Bishop", None),
    "tissot": ("new", "page", "www.tissotwatches.com", "Tissot", None),
    "exquisite": ("new", "page", "www.exquisitetimepieces.com", "Exquisite Timepieces", None),
    "bandiera": ("new", "page", "www.bandierajewellers.com", "Bandiera Jewellers", None),
    "hannoush": ("new", "page", "hannoush.com", "Hannoush Jewelers", None),
    "scarce": ("new", "page", "scarce.co", "Scarce", None),
    "farer": ("new", "page", "farer.com", "Farer", None),
    "teddy": ("new", "page", "teddybaldassarre.com", "Teddy Baldassarre", None),
    "monta": ("new", "page", "montawatch.com", "Monta", None),
    "watchcraze": ("used", "shopify", "watchcraze.com.au", "WatchCraze", None),
    "wristory": ("used", "shopify", "wristory.com.au", "Wristory", None),
    "crownvintage": ("used", "shopify", "crownvintage.com.au", "Crown Vintage", None),
    "micaaz": ("used", "shopify", "micaazwatches.com.au", "Micaaz", None),
    "abovetime": ("used", "abovetime", "abovetime.com.au", "Above Time", None),
    "wristies": ("used", "wristies", "wristies.com.au", "Wristies", None),
    "watchvault": ("used", "shopify", "www.watchvault.com.au", "Watch Vault", None),
    "ookura": ("used", "shopify", "ec.wb-ookura.com", "Ookura", None),
    "tokeimedic": ("used", "shopify", "tokeimedic.com", "Tokei Medic", None),
    "regalo": ("used", "shopify", "regalo-watch.com", "Regalo", None),
    "paleh": ("used", "shopify", "www.thepaleh.com", "The Paleh", None),
    "ateliervictor": ("used", "shopify", "ateliervictor.co", "Atelier Victor", None),
    "bulang": ("used", "shopify", "bulangandsons.com", "Bulang and Sons", None),
    "belmont": ("used", "shopify", "belmontwatches.com", "Belmont Watches", None),
    "craftandtailored": ("used", "shopify", "www.craftandtailored.com", "Craft and Tailored", None),
    "oliverclarke": ("used", "shopify", "oliverandclarke.com", "Oliver and Clarke", None),
    "sabi": ("used", "shopify", "www.sabiwatches.com", "Sabi Watches", None),
    "analogshift": ("used", "shopify", "www.analogshift.com", "Analog Shift", None),
    "hairspring": ("used", "shopify", "www.hairspring.com", "Hairspring", None),
    "exquisiteused": ("used", "page", "www.exquisitetimepieces.com", "Exquisite Timepieces pre-owned", None),
    "yahoojp": ("used", "japan", "auctions.yahoo.co.jp", "Yahoo Auctions", None),
    "yahooflea": ("used", "japan", "paypayfleamarket.yahoo.co.jp", "Yahoo Flea Market", None),
    "mercari": ("used", "japan", "jp.mercari.com", "Mercari", None),
    "chrono24": ("used", "apify", "www.chrono24.com", "Chrono24", None),
    "goldenepoch": ("used", "apify", "www.instagram.com/_goldenepoch_", "Goldenepoch on Instagram", None),
}
APIFY = "https://api.apify.com/v2"
RUN_USD, STOP_USD = 0.40, 4.00  # most a weekly run may cost; no run once the month is past this, so the flight check keeps its share of the US$5
PER_WATCH = 3  # Chrono24 listings read for each watch
JP_BRANDS = ("seiko", "credor", "citizen")  # looked up on the Japanese marketplaces, where Swiss names draw too many fakes
ABROAD = {"yahoojp": ("JP", "JPY"), "yahooflea": ("JP", "JPY"), "mercari": ("JP", "JPY"), "ookura": ("JP", "JPY"), "tokeimedic": ("JP", "JPY"), "regalo": ("JP", "JPY"), "paleh": ("SG", "SGD"), "ateliervictor": ("AE", "AED"), "bulang": ("NL", "EUR"), "sabi": ("FR", "EUR"),
          **{r: ("US", "USD") for r in ("belmont", "craftandtailored", "oliverclarke", "analogshift", "hairspring", "exquisite", "exquisiteused", "hannoush", "teddy", "monta")}, "bandiera": ("CA", "CAD"), "farer": ("GB", "GBP")}
SOLD_ONLY = {"itsabouttime": ("It's About Time", "CA", "https://itsabouttime.ca"), "secondvintage": ("Second Vintage", "DK", "https://secondvintage.com"), "kibble": ("Kibble Watches", "GB", "https://kibblewatches.co.uk"), "fivefortyfive": ("Five Forty Five", "NZ", "https://fivefortyfive.nz")}  # past sales added by hand
PAST = 3 * 365  # days back that a sold listing still says something about the price
KEEP_GONE = 90  # days a second-hand watch stays in the file after its listing goes


def fold(s):
    return unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()


def squash(s):
    return re.sub(r"[^a-z0-9&]", "", fold(s))


# ---------- matching ----------
ALIAS = {"tagheuer": ["tagheuer", "heuer"], "iwc": ["iwc"], "iwcschaffhausen": ["iwc"], "jaegerlecoultre": ["jaegerlecoultre", "jlc"], "grandseiko": ["grandseiko"],
         "baume&mercier": ["baume"], "a.lange&sohne": ["lange"], "alange&sohne": ["lange"], "gshock": ["gshock", "casio"], "casio": ["casio", "gshock"],
         "credor": ["credor", "seiko"], "orientstar": ["orient"], "kingseiko": ["kingseiko", "seiko"], "bulgari": ["bulgari", "bvlgari"], "h.moser&cie": ["moser"], "hmoser&cie": ["moser"], "parmigianifleurier": ["parmigiani"]}
# Things sold beside watches that quote the same reference.
NOT_A_WATCH = re.compile(r"\b(straps?|bracelet|band|links?|buckle|clasp|bezel|insert|crystal|winder|box|booklet|manual|card) (only|for|to suit|to fit)\b|\b(replacement|spare|aftermarket|custom|modded|replica|homage)\b", re.I)
PARTS = re.compile("(?i:holder|spacer)|部品|パーツ|ジャンク|のみ|不動|説明書|カタログ|広告|リダン|まとめ|純正文字盤|腕時計用|巻真|難あり|要修理|動作未確認|未稼働|訳あり|不良|レディース")
LOOSE = re.compile("ガラス|風防|ベルト|ブレス|バンド|リューズ|ベゼル|純正|社外|未使用")
WHOLE = re.compile("腕時計|稼働|稼動|自動巻|オートマ|automatic|手巻|クォーツ|クオーツ|動作|文字盤|デイデイト", re.I)
WARRANTY = re.compile("保証プラン|proteger", re.I)  # Ookura sells one per watch, under the watch's own reference
STATED = re.compile(r"\bref(?:erence)?\b[.\s]*(?:no\.?\s*)?[a-z]{0,3}[.\s]?\d{3}")
MIN = 100  # AUD: anything cheaper is a part, a strap or a deposit


@functools.lru_cache(maxsize=None)
def ref_pattern(ref, brand=""):
    """The reference as stores write it: any or no separators between its parts, a store prefix in front
    ("M79030N", "OMG31030..."), and the four-digit dial number Rolex and Tudor put behind it."""
    chars = [c for c in fold(ref) if c.isalnum()]
    b = squash(brand)
    tail = r"(?:[\s\-]?\d{4})?" if b in ("tudor", "rolex") else r"(?:[jkp]\d?)?" if b in ("seiko", "grandseiko") else ""
    # Japanese shops put a Seiko's movement number straight behind: SBGR321/9S65-00V0.
    end = r"(?![a-z0-9]|[.\-]\d|/\d" + (r"(?![a-z]\d\d-)" if b in ("seiko", "grandseiko", "kingseiko") else "") + ")"
    return re.compile(r"(?<![a-z0-9.])[a-z]{0,4}" + r"[\s.\-/]?".join(map(re.escape, chars)) + tail + end)


def refs_of(p):
    return [r for r in dict.fromkeys([p.get("ref"), *(p.get("refs") or [])]) if r]


def has(word, text, raw):
    """text is folded, raw is as the store wrote it: Japanese words are only found there."""
    w = fold(word).strip()
    same = lambda s: s.replace("ォ", "オ")  # quartz is written both クォーツ and クオーツ
    return bool(re.search(r"(?<![a-z0-9])" + re.escape(w) + r"(?![a-z0-9])", text)) if w else same(word) in same(raw)


def says(groups, text, raw=""):
    """Every group has at least one of its words in the text."""
    return all(any(has(w, text, raw) for w in g) for g in groups)


def plain(item):
    """The item's words folded, kept on the item because every watch on the list looks at every item."""
    if "_" not in item:
        item["_"] = (fold(item["title"]), fold(item.get("extra")), squash(" ".join([item["title"], item.get("brand") or "", item.get("extra") or ""])))
    return item["_"]


def matches(p, item):
    """item: {title, brand, extra} where extra is the item number, tags, web address and stated reference."""
    title, extra, where = plain(item)
    b = squash(p["brand"])
    if not any(a in where for a in ALIAS.get(b, [b])):
        return False
    if not p.get("words") and not any(squash(r) in where for r in refs_of(p)):  # quick no, before the careful look
        return False
    if NOT_A_WATCH.search(title):
        return False
    if b == "seiko" and "grandseiko" in where:
        return False
    # A whole reference to avoid also counts in the web address and tags, where stores put it when versions share a title.
    if any(has(w, title, item["title"]) or (len(w) > 9 and re.search(r"\d-\d|[a-z]-\d", w.lower()) and has(w, extra, "")) for w in p.get("avoid") or []):
        return False
    if not says(p.get("need") or [], " | ".join([title, extra, fold(item.get("body"))]), item["title"]):
        return False
    if p.get("words"):
        return says(p["words"], title + " | " + extra)
    pats = [ref_pattern(r, p["brand"]) for r in refs_of(p)]
    if any(x.search(title) for x in pats):
        return True
    # A title that states a reference is about that one, whatever its stock number or tags happen to contain.
    return not STATED.search(title) and any(x.search(extra) for x in pats)


def details(text):
    """What a second-hand listing says about the watch: its year, condition, and box and papers."""
    t = fold(text).replace("_", " ").replace("&amp;", "&")
    out = {}
    m = re.search(r"(?<![\d.\-/])(19[4-9]\d|20[0-4]\d)(?![\d.\-/])", t)
    m = re.search(r"(19[4-9]\d|20[0-4]\d)年", text) or m
    if m and int(m.group(1)) <= int(TODAY[:4]) + 1:
        out["year"] = int(m.group(1))
    if "現状" in text:
        out["cond"] = "Sold as is"
    elif re.search("未使用|新品(?!ガラス|風防|ベルト|バンド|仕上|同様)", text) or re.search(r"\b(unworn|bnib|lnib|brand new)\b", t):
        out["cond"] = "Unworn"
    elif re.search(r"\b(near mint|mint|like new)\b", t):
        out["cond"] = "Like new"
    elif re.search(r"\bexcellent\b", t):
        out["cond"] = "Excellent"
    elif re.search(r"\bvery good\b", t):
        out["cond"] = "Very good"
    if re.search(r"\b(watch only|no box|no papers)\b", t):
        out["set"] = "Watch only" if "watch only" in t or ("no box" in t and "paper" in t) else "No box" if "no box" in t else "No papers"
    elif re.search(r"\bfull set\b|\bbox\s*(?:&|and|\+|/)\s*papers\b|\bb\s?&\s?p\b", t):
        out["set"] = "Box and papers"
    return out


COLOURS = "silver white blue green brown purple red gold black grey teal orange".split()


JP_COLOURS = {"シルバー": "silver", "ホワイト": "white", "白": "white", "ブルー": "blue", "青": "blue", "グリーン": "green", "緑": "green", "ブラウン": "brown", "茶": "brown", "パープル": "purple", "紫": "purple",
              "ボルドー": "red", "レッド": "red", "赤": "red", "ゴールド": "gold", "ブラック": "black", "黒": "black", "グレー": "grey", "オレンジ": "orange", "ネイビー": "blue", "アイボリー": "cream", "クリーム": "cream"}


def dial(text):
    """The dial colour a listing gives, such as "Purple and blue"."""
    jp = re.search("(" + "|".join(JP_COLOURS) + ")(?:色|系|グラデーション|/| )*文字盤", text)
    if jp:
        return JP_COLOURS[jp.group(1)].capitalize()
    s = next((s for s in re.split(r"[.!;\n]", fold(text)) if re.search(r"\bdials?\b", s)), "")
    return " and ".join([c for c in COLOURS if re.search(r"\b" + c, s)][:2]).capitalize()


def page_dial(about):
    """The dial colour from a Japanese listing's own page, where shops give it on a line of its own."""
    m = re.search("文字盤(?:色|カラー)?[ 　]*[:：][ 　]*(" + "|".join(JP_COLOURS) + ")", about)
    return JP_COLOURS[m.group(1)].capitalize() if m else ""


# ---------- reading the stores ----------
def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=45) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404):
                raise
            err = e
        except Exception as e:
            err = e
        time.sleep(4 * (i + 1))
    raise err


def allowed(host, path):
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(get(f"https://{host}/robots.txt").splitlines())
    return all(rp.can_fetch(a, f"https://{host}{path}") for a in AGENTS)


def shopify_items(prods, host):
    out = []
    for p in prods:
        if WARRANTY.search(p["title"]):
            continue
        tags = p.get("tags") or []
        tags = tags if isinstance(tags, list) else tags.split(",")
        body = re.sub(r"<[^>]+>", " ", html.unescape(p.get("body_html") or ""))
        stated = re.search(r"\bref(?:erence)?(?: number| no)?\b[.:\s]*([A-Za-z0-9][\w.\-/]{3,30})", body, re.I)
        photo = ((p.get("images") or [{}])[0].get("src") or "").split("?")[0]
        for v in p.get("variants") or []:
            vt = "" if v.get("title") in (None, "Default Title", "Default") else v["title"]
            was = float(v.get("compare_at_price") or 0)
            price = float(v.get("price") or 0)
            out.append({"title": html.unescape(f"{p['title']} {vt}".strip()), "brand": p.get("vendor"),
                        "extra": " | ".join([str(v.get("sku") or ""), *map(str, tags), p["handle"], stated.group(1).rstrip(".") if stated else ""]),
                        "body": body[:1500], "photo": photo + "?width=900" if photo else None,
                        "price": price, "was": was if was > price else None, "in": bool(v.get("available")), "listed": (p.get("published_at") or "")[:10],
                        "url": f"https://{host}/products/{p['handle']}" + (f"?variant={v['id']}" if len(p["variants"]) > 1 else "")})
    return out


def currency(host):
    """The currency a store is showing us. Some stores change it with the visitor's country."""
    m = re.search(r'Shopify\.currency\s*=\s*\{"active":"([A-Z]{3})"', get(f"https://{host}/"))
    return m and m.group(1)


def read_shopify(host, brands):
    prods, page = [], 1
    while page <= 80:
        got = json.loads(get(f"https://{host}/products.json?limit=250&page={page}"))["products"]
        prods += got
        if len(got) < 250:
            break
        page += 1
        time.sleep(0.8)
    items, cur = shopify_items(prods, host), currency(host)
    bulk = {d for d, n in collections.Counter(p.get("published_at", "")[:10] if p.get("published_at") else "" for p in prods).items() if n > 300}
    for it in items:
        if cur:
            it["cur"] = cur
        if it["listed"] in bulk:  # the day the store moved its catalogue across, not the day it was listed
            it["listed"] = ""
    return items


def abovetime_items(page):
    out = []
    for a in re.findall(r'<article class="card.*?</article>', page, re.S):
        g = lambda pat: html.unescape(re.sub(r"<[^>]+>", " ", (re.search(pat, a, re.S) or ["", ""])[1])).strip()
        price = g(r'card__price">(.*?)</p>')
        cost = re.search(r"\$([\d,]+)", re.sub(r"\bwas\b.*", "", price, flags=re.I | re.S))
        full = g(r'<img[^>]* title="([^"]*)"')
        out.append({"title": " ".join([g(r'card__brand">(.*?)</p>'), g(r'card__title">(.*?)</h3>'), g(r'card__meta">(.*?)</p>')]),
                    "brand": g(r'card__brand">(.*?)</p>'), "extra": full, "price": float(cost.group(1).replace(",", "")) if cost else 0,
                    "was": None, "in": "card--sold" not in a and "Sold" not in price, "set": "Box and papers" if re.search("box.*papers", g(r'card__set">(.*?)</span>'), re.I) else None,
                    "url": "https://abovetime.com.au" + g(r'href="(/watches/[^"]+)"')})
    return out


def read_abovetime(host, brands):
    first = get(f"https://{host}/watches")
    last = max([int(n) for n in re.findall(r"/watches\?page=(\d+)", first)] or [1])
    out = abovetime_items(first)
    for n in range(2, min(last, 30) + 1):
        time.sleep(0.8)
        out += abovetime_items(get(f"https://{host}/watches?page={n}"))
    return out


def wristies_items(page, brand):
    out = []
    for c in page.split('<a href="/listing/')[1:]:
        t, p = re.search(r"<h3[^>]*>([^<]*)", c), re.search(r"AU\$([\d,]+)", c)
        if t and p:
            out.append({"title": html.unescape(t.group(1)), "brand": brand, "extra": "", "price": float(p.group(1).replace(",", "")), "was": None, "in": True,
                        "url": "https://wristies.com.au/listing/" + c.split('"', 1)[0]})
    return out


def read_wristies(host, brands):
    out = []
    for b in brands:
        for n in range(1, 11):
            try:
                got = wristies_items(get(f"https://{host}/shop/{squash(b).replace('&', '')}" + (f"?page={n}" if n > 1 else "")), b)
            except urllib.error.HTTPError as e:
                if e.code == 404:  # no watches of this brand
                    break
                raise
            out += got
            time.sleep(0.8)
            if len(got) < 60:
                break
    return out


def page_items(page, url):
    """The watch on a store's own page, from the product data the page publishes for search engines."""
    out = []

    def walk(x, brand=None):
        if isinstance(x, list):
            for y in x:
                walk(y, brand)
        elif isinstance(x, dict):
            offers = x.get("offers")
            if offers and x.get("name"):
                o = offers[0] if isinstance(offers, list) else offers
                spec = o.get("priceSpecification")
                spec = spec[0] if isinstance(spec, list) and spec else spec
                o = {**spec, **o} if isinstance(spec, dict) else o
                price, brand, img = o.get("price") or o.get("lowPrice"), x.get("brand") or brand, x.get("image")
                brand = brand[0] if isinstance(brand, list) and brand else brand
                img = img[0] if isinstance(img, list) and img else img
                img = img.get("url") or img.get("contentUrl") if isinstance(img, dict) else img
                if price:
                    out.append({"title": html.unescape(x["name"]), "brand": brand.get("name") if isinstance(brand, dict) else brand,
                                "extra": " | ".join(str(v) for v in (x.get("sku"), x.get("mpn"), o.get("sku")) if v), "photo": img or None, "price": float(str(price).replace(",", "")),
                                "cur": o.get("priceCurrency"), "was": None, "in": str(o.get("availability") or "InStock").rsplit("/", 1)[-1] in ("InStock", "LimitedAvailability"), "url": url})
            else:
                for y in x.values():
                    walk(y, x.get("brand") or brand)
    for b in re.findall(r"<script[^>]*ld\+json[^>]*>(.*?)</script>", page, re.S):
        try:
            walk(json.loads(b, strict=False))
        except ValueError:
            pass
    return out[:1]


def read_pages(host, urls):
    out = []
    for u in urls:
        if not allowed(host, urllib.parse.urlsplit(u).path):
            raise RuntimeError("robots.txt doesn't allow it")
        out += page_items(get(u), u)
        time.sleep(0.6)
    return out


def next_data(page):
    return json.loads(re.search(r'__NEXT_DATA__"[^>]*>(.*?)</script>', page, re.S).group(1))["props"]


KANA = {"グランドセイコー": "Grand Seiko", "セイコー": "Seiko", "クレドール": "Credor", "シチズン": "Citizen", "オメガ": "Omega", "ロレックス": "Rolex", "オリス": "Oris", "ゼニス": "Zenith", "ティソ": "Tissot", "カルティエ": "Cartier", "ジャガー": "Jaeger-LeCoultre", "オリエントスター": "Orient Star", "オリエント": "Orient", "カシオ": "Casio",
        "ハミルトン": "Hamilton", "ブローバ": "Bulova", "ラドー": "Rado", "ピアジェ": "Piaget", "モーリスラクロア": "Maurice Lacroix", "モーリス・ラクロア": "Maurice Lacroix",
        "フレデリックコンスタント": "Frederique Constant", "フレデリック・コンスタント": "Frederique Constant", "ボーム": "Baume & Mercier", "ユリスナルダン": "Ulysse Nardin", "ユリス・ナルダン": "Ulysse Nardin", "ロンジン": "Longines", "チューダー": "Tudor", "チュードル": "Tudor", "ブルガリ": "Bulgari",
        "パルミジャーニ": "Parmigiani Fleurier", "モンブラン": "Montblanc", "ヴァシュロン": "Vacheron Constantin", "ノモス": "Nomos", "ミドー": "Mido", "ブヘラ": "Carl F. Bucherer", "ミナセ": "Minase", "大塚ローテック": "Otsuka Lotec", "スウォッチ": "Swatch", "キワメ": "Kiwame Tokyo"}


def kana_brand(title):
    """The brand in our letters, for the many titles that only write it in Japanese."""
    return next((b for k, b in KANA.items() if k in unicodedata.normalize("NFKC", title)), "")


def a_watch(title):
    """False for the parts, broken watches and lone crystals sold beside them under the same reference."""
    return not PARTS.search(title) and not (LOOSE.search(title) and not WHOLE.search(title))


def yahoo_items(page):
    """Buy-now listings only: a running auction's bid isn't a price anyone can pay yet."""
    got = next_data(page)["pageProps"]["initialState"]["search"]["items"]["listing"]["items"]
    return [{"title": x["title"], "price": float(x["buyNowPrice"]), "in": True, "photo": x.get("imageUrl"), "url": "https://auctions.yahoo.co.jp/jp/auction/" + x["auctionId"]}
            for x in got if x.get("buyNowPrice") and not x.get("isFleamarketItem") and any(c["name"] == "ブランド腕時計" for c in x.get("categoryPath") or [])]


def flea_items(page):
    got = next_data(page)["initialState"]["searchState"]["search"]["result"]["items"]
    return [{"title": x["title"], "price": float(x["price"]), "in": True, "photo": x.get("thumbnailImageUrl"), "url": "https://paypayfleamarket.yahoo.co.jp/item/" + x["id"]}
            for x in got if x.get("itemStatus") == "OPEN" and "腕時計" in str(x.get("category"))]


def mercari_items(page):
    """Fixed prices only: an auction's price is the current bid (現在), which nobody can pay yet."""
    out = []
    for c in page.split('data-testid="item-cell"')[1:]:
        c = c.partition("</li>")[0]  # what follows the last one is the rest of the page, whose filters say 売り切れ (sold)
        url, name, price = re.search(r'href="(/(?:item|shops/product)/[^"?]+)', c), re.search(r'thumbnail-item-name"[^>]*>([^<]*)', c), re.search(r">([\d,]+)</span>", c)
        live = "売り切れ" not in c
        if url and name and price and not (live and re.search(r">\s*現在[\s¥<]", c)):
            out.append({"title": html.unescape(name.group(1)), "price": float(price.group(1).replace(",", "")), "in": live, "url": "https://jp.mercari.com" + url.group(1)})
    return out


JAPAN = {"auctions.yahoo.co.jp": ("/search/search?p=", yahoo_items), "paypayfleamarket.yahoo.co.jp": ("/search/", flea_items), "jp.mercari.com": ("/search?keyword=", mercari_items)}


def read_japan(host, products):
    """Look each Japanese watch up by its reference."""
    path, items = JAPAN[host]

    def look(ref):
        try:
            page = get(f"https://{host}{path}{urllib.parse.quote(ref)}")
        except urllib.error.HTTPError as e:
            if e.code == 404:  # Yahoo Flea Market answers this when nothing matches
                return []
            raise
        time.sleep(0.6)
        return items(page)

    refs = sorted({p["jp"] if isinstance(p.get("jp"), str) else p["ref"] for p in products if (squash(p["brand"]) in JP_BRANDS or p.get("jp")) and p.get("ref")})
    with ThreadPoolExecutor(3) as pool:
        out = {it["url"]: {**it, "brand": kana_brand(it["title"]), "extra": "", "was": None, "cur": "JPY"} for got in pool.map(look, refs) for it in got if a_watch(it["title"])}
    return list(out.values())


# What sellers write about a watch that doesn't run. Many also explain their grades (【F】ジャンク品 不動), which says nothing about this watch.
GRADES = re.compile(r"(?:【[A-FSN][+＋]?】|(?<![A-Za-z0-9])[A-FS] ?[:：=＝])[^【※]{0,45}")
BROKEN = re.compile("動いていません|動いておりません|動いてません|動きません|稼働していません|稼働しておりません|稼働しません|不動品|不動です|止まってい(?:ます|る状態)|部品取り(?:等|など|用|として|の)|ジャンク(?:品)?(?:です|として|扱い|での出品)")


def doesnt_run(about):
    return bool(BROKEN.search(GRADES.sub(" ", about)))


def words_of(markup):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<(script|style)\b.*?</\1>|<[^>]+>", " ", markup or "", flags=re.S)))


def yahoo_page(page):
    x = next_data(page)["pageProps"]["initialState"]["item"]["detail"]["item"]
    buy = x.get("taxinBidorbuy") or x.get("bidorbuy")
    return {"in": x["status"] == "open" and bool(buy), "price": buy, "about": words_of(x.get("descriptionHtml"))}


def flea_page(page):
    x = next_data(page)["initialState"]["itemsState"]["items"]["item"]
    return {"in": x["status"] == "OPEN", "price": x["price"], "about": x.get("description") or ""}


def mercari_page(page):
    top, _, rest = words_of(page).partition("商品の説明")
    if not rest or not re.search("購入手続きへ|売り切れ|入札", top):
        raise ValueError("the page has changed")
    price = re.search(r"¥ ?([\d,]+)", top)
    return {"in": "購入手続きへ" in top and "売り切れ" not in top, "price": price and float(price.group(1).replace(",", "")), "about": rest.partition("商品の情報")[0]}


PAGE = {"yahoojp": yahoo_page, "yahooflea": flea_page, "mercari": mercari_page}


def look_closer(d, got, fx, read=None):
    """Open the pages of Japanese listings where the search results aren't enough, and correct got to match:
    a listing seen for the first time may say in its description that the watch doesn't run, and one missing from
    the results may still be for sale, because a search doesn't show everything. Returns the ids that were read and are fine."""
    L, read = d.setdefault("listings", {}), read or get
    now = {k: l for k, l in found(d["products"], got, fx).items() if l["rid"] in PAGE}
    new = {k: l for k, l in now.items() if l["stock"] == "in" and not (L.get(k) or {}).get("ok")}
    lost = {k: l for k, l in L.items() if l["rid"] in PAGE and l["pid"] in d["products"] and k not in now and l["stock"] == "in" and got.get(l["rid"]) is not None}

    def look(rid):
        def one(url):
            try:
                x = PAGE[rid](read(url))
                time.sleep(0.3 if read is get else 0)
                return url, x
            except urllib.error.HTTPError as e:
                return url, {"in": False, "price": None, "about": ""} if e.code in (404, 410) else None
            except Exception:
                return url, None  # unknown: leave the listing as it was
        with ThreadPoolExecutor(3) as pool:
            return dict(pool.map(one, sorted({l["url"] for l in [*new.values(), *lost.values()] if l["rid"] == rid})))
    with ThreadPoolExecutor(len(PAGE)) as pool:
        pages = {u: x for part in pool.map(look, PAGE) for u, x in part.items()}
    failed = sum(x is None for x in pages.values())
    if failed:
        print(f"{failed} of {len(pages)} listing pages in Japan couldn't be read", file=sys.stderr)
    broken = {u for u, x in pages.items() if x and doesnt_run(x["about"])}
    for rid in PAGE:
        if got.get(rid):
            got[rid] = [it for it in got[rid] if it["url"] not in broken]
            for it in got[rid]:  # titles seldom say which dial it has
                c = pages.get(it["url"]) and not dial(it["title"]) and page_dial(pages[it["url"]]["about"])
                if c:
                    it["dial"] = c
    for k in [k for k, l in L.items() if l["url"] in broken]:
        del L[k]  # it was never a price for a working watch, so it isn't a sale either
    back = {}
    for l in lost.values():
        x = pages[l["url"]]
        if l["url"] not in broken and (x is None or x["in"]):
            back[l["url"]] = {"title": l["title"], "brand": next(p["brand"] for i, p in d["products"].items() if i == l["pid"]), "extra": "", "was": None, "cur": l["cur"], "in": True,
                              "price": float((x or {}).get("price") or l["price"]), "url": l["url"], "rid": l["rid"]}
    for it in back.values():
        got[it.pop("rid")].append(it)
    return {k for k, l in {**new, **lost}.items() if pages[l["url"]] and l["url"] not in broken}


# ---------- marketplaces, through Apify ----------
def apify(path, body=None):
    req = urllib.request.Request(APIFY + path, json.dumps(body).encode() if body else None,
                                 {"Authorization": "Bearer " + os.environ["APIFY_TOKEN"], "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=150) as r:
        return json.load(r)


def actor(name, body, usd):
    return apify(f"/acts/{name}/run-sync-get-dataset-items?timeout=120&maxTotalChargeUsd={usd}", body)


def chrono24_items(rows):
    out = []
    for x in rows:
        d = x.get("detail") or {}
        title = f"{x.get('brand') or ''} {x.get('subtitle') or x.get('title') or ''}".strip()
        body = re.sub(r"<[^>]+>", " ", html.unescape(d.get("description") or ""))
        if not x.get("price") or not x.get("listingUrl") or d.get("sold") or d.get("reserved") or re.search(r"only ships? (in|to) (the )?us", title, re.I):
            continue
        year = re.match(r"(19|20)\d\d$", str(d.get("yearOfProduction") or ""))
        cond = "Unworn" if d.get("conditionNew") else (re.search(r"\((.+)\)", d.get("condition") or "") or ["", ""])[1].capitalize()
        out.append({"title": title, "brand": x.get("brand"), "extra": d.get("referenceNumber") or "", "body": body[:1500], "price": float(x["price"]), "cur": x["currency"],
                    "was": None, "in": True, "url": x["listingUrl"], "country": (x.get("location") or {}).get("countryCode") or "",
                    "dial": dial(title + ". " + body) or (d.get("dialColor") or ""), "year": year and int(year.group(0)), "cond": cond})
    return out


def instagram_items(posts):
    """Posts with a price in US dollars, which this seller gives with shipping, tax and duty included. Sold ones lose their price."""
    out = []
    for x in posts:
        text = x.get("caption") or ""
        m = re.search(r"\$\s?([\d,]+)(?:\.\d\d)?\s*USD", text)
        if m and x.get("url") and not re.search(r"sold\s*out", text, re.I):
            out.append({"title": " ".join(text.split("\n\n")[0].split()), "brand": "", "extra": "", "body": text[:1500], "price": float(m.group(1).replace(",", "")),
                        "cur": "USD", "was": None, "in": True, "landed": True, "url": x["url"]})
    return out


def read_market(products, usd=RUN_USD):
    """(items per store, ids of the watches looked up in each). Ken's own list goes first, then the ideas, until the money is spent."""
    posts = actor("apify~instagram-scraper", {"directUrls": ["https://www.instagram.com/_goldenepoch_/"], "resultsType": "posts", "resultsLimit": 12}, 0.04)
    rows, done, left = [], [], usd - 0.04
    for p in sorted(products.values(), key=lambda p: (bool(p.get("idea")), p.get("order", 99))):
        if left < PER_WATCH * 0.0025:
            break
        known = [x["a"] for x in p.get("market", {}).get("used", [])[-1:]] + sorted(x["aud"] for x in p.get("past") or [])[:1]
        # With a known price the cheapest come first, from half of it up, which leaves out parts and straps.
        body = {"searchQueries": [p["brand"] + " " + (p.get("ref") or p["name"])], "maxResults": PER_WATCH, "enrichDetails": True, "currency": "AUD",
                **({"sortOrder": "1", "priceFrom": round(min(known) / 2)} if known else {"sortOrder": "0"})}
        try:
            got = actor("epicscrapers~chrono24-scraper", body, 0.01)
        except Exception as e:
            print(f"Chrono24, {p['name']}: couldn't read ({e})", file=sys.stderr)
            continue
        rows, left = rows + got, left - len(got) * 0.0025
        done.append(p["id"])
    return {"chrono24": chrono24_items(rows), "goldenepoch": instagram_items(posts)}, {"chrono24": set(done), "goldenepoch": set()}


READ = {"page": (read_pages, "/"), "japan": (read_japan, "/search/seiko"), "shopify": (read_shopify, "/products.json"), "abovetime": (read_abovetime, "/watches"), "wristies": (read_wristies, "/shop/omega")}


def read_all(products):
    """{store: items}. None means the store couldn't be read, [] or a missing store means it had nothing to read."""
    got, brands = {}, list(dict.fromkeys(p["brand"] for p in products))

    def one(rid):
        kind, how, host, name, only = STORES[rid]
        fn, path = READ[how]
        try:
            if not allowed(host, path):
                raise RuntimeError("robots.txt doesn't allow it")
            got[rid] = fn(host, products if how == "japan" else sorted({p["pages"][rid] for p in products if rid in (p.get("pages") or {})}) if how == "page" else brands)
            if not got[rid] and how not in ("wristies", "japan"):
                raise RuntimeError("no products came back")
        except Exception as e:
            print(f"{name}: couldn't read ({e})", file=sys.stderr)
            got[rid] = None
    paged = {r for p in products for r in p.get("pages") or {}}
    want = [r for r, s in STORES.items() if s[1] != "apify" and (s[1] != "page" or r in paged) and (s[4] is None or {squash(b).replace("-", "") for b in brands} & set(s[4].split()))]
    ts = [threading.Thread(target=one, args=(r,)) for r in want]
    [t.start() for t in ts]
    [t.join() for t in ts]
    return got


# ---------- saving ----------
def found(products, got, fx=None):
    """{listing id: listing} for everything matching a watch on the list, today."""
    fx = fx or {}
    out = {}
    for rid, items in got.items():
        kind = STORES[rid][0]
        for it in items or []:
            cur = it.get("cur") or ABROAD.get(rid, ("AU", "AUD"))[1]
            abroad = not it.get("landed") and (rid in ABROAD or it.get("country", "AU") != "AU")
            if cur != "AUD" and not fx.get(cur):
                continue
            aud = lambda v: v if not abroad and cur == "AUD" else round(v * (fx[cur] if cur != "AUD" else 1) * (1.1 if abroad else 1))  # 1.1: GST on import
            for pid, p in products.items():
                if aud(it["price"]) < p.get("min", MIN) or not matches(p, it):
                    continue
                key = re.sub(r"[^a-z0-9]+", "-", fold(urllib.parse.urlsplit(it["url"]).path.rstrip("/").rsplit("/", 1)[-1] + (it["url"].split("variant=")[1] if "variant=" in it["url"] else ""))).strip("-")
                l = {"pid": pid, "rid": rid, "kind": kind, "title": it["title"][:120], "price": it["price"], "cur": cur, "aud": aud(it["price"]),
                     "stock": "in" if it["in"] else "out", "url": it["url"]}
                if it["was"]:
                    l["was"] = aud(it["was"])
                if kind == "used":
                    if dial(it["title"] + ". " + (it.get("body") or "")):
                        l["dial"] = dial(it["title"] + ". " + (it.get("body") or ""))
                    l.update(details(it["title"] + " | " + it.get("extra", "")))
                    l.update({k: it[k] for k in ("set", "dial", "year", "cond", "country", "landed") if it.get(k)})
                out[f"{pid}-{rid}-{key}"] = l
    # Wristies lists other dealers' watches, so the same one can turn up at the dealer too.
    direct = {(l["pid"], l["price"]) for l in out.values() if l["kind"] == "used" and l["rid"] != "wristies" and l["stock"] == "in"}
    return {k: l for k, l in out.items() if not (l["rid"] == "wristies" and (l["pid"], l["price"]) in direct)}


def days(a, b):
    return (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days


def photos(products, got, measure=None):
    """Give each watch without a photo one from a store that has, or once had, that exact watch. New-watch stores first: theirs are clean shots."""
    for pid, p in products.items():
        if p.get("img"):
            live = [i["photo"] for i in got.get(p.get("imgFrom")) or [] if i["in"] and i.get("photo") and matches(p, i)] if STORES.get(p.get("imgFrom"), ("", ""))[1] == "japan" else []
            if live and p["img"] not in live:  # a marketplace drops its photo some time after the sale
                p["img"] = live[0]
            if measure and "imgBg" not in p:
                p["imgBg"] = measure(p["img"])
            continue
        for rid in sorted(got, key=lambda r: list(STORES).index(r)):
            it = next((i for i in got[rid] or [] if i.get("photo") and matches(p, i)), None)
            if it:
                p.update(img=it["photo"], imgFrom=rid)
                bg = measure and measure(it["photo"])
                if bg:
                    p["imgBg"] = bg
                break


def past(products, got, fx, today=TODAY):
    """What each watch was last priced at in listings that have since sold: the best guide to the price of a rare one."""
    for pid, p in products.items():
        seen = {x["url"]: x for x in p.get("past") or [] if x.get("auction") or x.get("seen") or got.get(x["rid"]) is None}
        for rid, items in got.items():
            if STORES[rid][0] != "used":
                continue
            for it in items or []:
                cur = it.get("cur") or ABROAD.get(rid, ("AU", "AUD"))[1]
                if cur != "AUD" and not fx.get(cur):
                    continue
                if STORES[rid][1] == "japan" and it["in"] and (seen.get(it["url"]) or {}).get("seen"):  # it was taken for sold, but it's for sale
                    del seen[it["url"]]
                if STORES[rid][1] == "japan" and not it["in"] and it["url"] not in seen and matches(p, it):  # the day it sold isn't given
                    seen[it["url"]] = {"d": today, "aud": round(it["price"] * fx[cur] * 1.1), "price": it["price"], "cur": cur, "rid": rid, "url": it["url"], "seen": True,
                                       **({"dial": dial(it["title"])} if dial(it["title"]) else {}), **({"year": details(it["title"])["year"]} if details(it["title"]).get("year") else {})}
                    continue
                if it["in"] or not it.get("listed") or not it["price"] or not matches(p, it) or not 0 <= days(it["listed"], today) <= PAST:
                    continue
                a = it["price"] if rid not in ABROAD else round(it["price"] * (fx[cur] if cur != "AUD" else 1) * 1.1)
                if a >= p.get("min", MIN):
                    y, c = details(it["title"]).get("year"), dial(it["title"] + ". " + (it.get("body") or ""))
                    seen[it["url"]] = {"d": it["listed"], "aud": a, "price": it["price"], "cur": cur, "rid": rid, "url": it["url"], **({"year": y} if y else {}), **({"dial": c} if c else {})}
        seen = {u: x for u, x in seen.items() if x["aud"] >= p.get("min", MIN)}
        for x in seen.values():  # auction results were entered in their own currency
            if x.get("auction") and fx.get(x["cur"]):
                x["aud"] = round(x["price"] * fx[x["cur"]] * 1.1)
        if seen:
            mid = sorted(x["aud"] for x in seen.values())[len(seen) // 2]
            p["past"] = sorted((x for x in seen.values() if x.get("auction") or x["aud"] > mid * 0.5), key=lambda x: x["d"], reverse=True)[:16]  # under half is a deposit
        else:
            p.pop("past", None)


def save(d, got, today=TODAY, fx=None, looked=None, ok=None):
    """looked: {store: watches it was asked about}, for a marketplace that was only searched for some of them.
    ok: listings whose own page was read and is fine, so it isn't opened again."""
    P, L = d["products"], d.setdefault("listings", {})
    past(P, got, fx or {}, today)
    now = found(P, got, fx)
    for k, l in list(now.items()):  # a deposit or a typing slip, not the price of the watch
        usual = sorted(x["aud"] for x in P[l["pid"]].get("past") or [])
        if l["kind"] == "used" and usual and l["aud"] < usual[len(usual) // 2] * (0.3 if len(usual) > 2 else 0.2):
            del now[k]
    d["retailers"] = {r: {"name": s[3], "kind": s[0], "country": ABROAD.get(r, ("AU",))[0], "site": "https://" + s[2]} for r, s in STORES.items()}
    d["retailers"].update({r: {"name": n, "kind": "past", "country": c, "site": u} for r, (n, c, u) in SOLD_ONLY.items()})
    for k, l in now.items():
        old = L.get(k)
        if not old and l["kind"] == "used" and l["stock"] == "out":
            continue  # sold before it was ever seen for sale
        h = [x for x in (old or {}).get("hist", []) if x["d"] != today]
        if l["stock"] == "in":
            if not h or h[-1]["a"] != l["aud"] or l["kind"] == "new":
                h.append({"d": today, "a": l["aud"]})
        l.update(first=(old or {}).get("first", today), checked=today, hist=h[-400:])
        if l["rid"] in PAGE and not l.get("dial") and (old or {}).get("dial"):
            l["dial"] = old["dial"]  # read from its page the first time
        if (old or {}).get("ok") or k in (ok or ()):
            l["ok"] = True
        if l["kind"] == "used" and l["stock"] == "out":
            l["gone"] = (old or {}).get("gone") or today
        L[k] = l
    for k, l in list(L.items()):
        if l["pid"] not in P:
            del L[k]
        elif k not in now and got.get(l["rid"]) is not None and l["stock"] != "out" and l["pid"] in (looked or {}).get(l["rid"], P):
            l["stock"] = "out"
            l["gone"] = today
        if l.get("gone") and l["kind"] == "used" and days(l["gone"], today) > KEEP_GONE:
            L.pop(k, None)
    # One point a day per market, so the price lines survive second-hand watches coming and going.
    for pid, p in P.items():
        m = p.setdefault("market", {"new": [], "used": []})
        for kind in ("new", "used"):
            live = sorted((l for l in L.values() if l["pid"] == pid and l["kind"] == kind and l["stock"] == "in" and days(l["checked"], today) <= 10), key=lambda l: l["aud"])
            pts = [x for x in m[kind] if x["d"] != today]
            if live and any(l["checked"] == today for l in live):
                pts.append({"d": today, "a": live[0]["aud"], "at": live[0]["rid"], "n": len(live)})
            m[kind] = pts[-800:]
    if (fx or {}).get("JPY"):
        d.setdefault("meta", {})["jpy"] = fx["JPY"]
    if looked:
        return now
    d.setdefault("meta", {}).update(lastRun=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                                    unread=[STORES[r][3] for r, v in got.items() if v is None])
    return now


def rates():
    """AUD per unit of each currency, kept fresh by the daily fragrance check."""
    fx = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data.json")))["meta"]["fx"]
    return {**fx, "AED": fx["USD"] / 3.6725}  # the dirham is fixed to the US dollar


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "find" and len(sys.argv) > 3:
        p = {"brand": sys.argv[2], "ref": sys.argv[3], "refs": sys.argv[4:]}
        for l in sorted(found({"x": p}, read_all([p]), rates()).values(), key=lambda l: (l["kind"], l["stock"] != "in", l["price"])):
            print(f"{l['kind']:5}{'' if l['stock'] == 'in' else 'sold ':5}${l['aud']:>9,.0f}  {STORES[l['rid']][3]:15} {l['title']}  {l['url']}")
        return
    if cmd not in ("check", "add", "market") or len(sys.argv) < 3:
        sys.exit(__doc__)
    path = sys.argv[2]
    d = json.load(open(path))
    if cmd == "add":
        p = json.loads(sys.argv[3])
        pid = re.sub(r"[^a-z0-9]+", "-", fold(f"{p['brand']} {p['name']} {p.get('ref', '')}")).strip("-")[:60]
        d["products"][pid] = {**d["products"].get(pid, {}), "order": len(d["products"]), **p, "id": pid}
        print("added", pid)
    elif cmd == "market":
        used = apify("/users/me/limits")["data"]["current"]["monthlyUsageUsd"]
        if used > STOP_USD:
            return print(f"Skipped: US${used:.2f} of this month's US$5 Apify credit is used, and the rest is kept for the flight check.")
        got, looked = read_market(d["products"])
        now = save(d, got, fx=rates(), looked=looked)
        d["meta"]["market"] = TODAY
        print(f"Looked up {len(looked['chrono24'])} watches on Chrono24. Matched {len(now)} listings.")
        for l in sorted(now.values(), key=lambda l: (l["pid"], l["aud"])):
            print(f"{l['pid']}: ${l['aud']:,.0f} {STORES[l['rid']][3]} {l['title']}")
    else:
        if not d["products"]:
            return print("No watches on the list yet.")
        got = read_all(list(d["products"].values()))
        if not any(v is not None for v in got.values()):
            sys.exit("No store could be read, so nothing was saved.")
        fx = rates()
        save(d, got, fx=fx, ok=look_closer(d, got, fx))
        import images
        photos(d["products"], got, images.edge_colour)
        for pid, p in d["products"].items():
            last = lambda k: next((f"${x['a']:,.0f} ({x['n']})" for x in p["market"][k][-1:] if x["d"] == TODAY), "none")
            print(f"{p['brand']} {p['name']} {p.get('ref', '')}: new {last('new')}, second-hand {last('used')}")
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


if __name__ == "__main__":
    main()
