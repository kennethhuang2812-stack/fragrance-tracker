"""Matching and saving in tools/watches.py. No network: python3 -m unittest discover -s tests"""
import json
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import watches as W


def item(title, brand="", extra="", price=5000, **k):
    return {"title": title, "brand": brand, "extra": extra, "price": price, "was": None, "in": True, "url": "https://x.com/products/" + W.re.sub(r"\W+", "-", title.lower()), **k}


TUDOR = {"brand": "Tudor", "name": "Black Bay 58", "ref": "79030N"}
OMEGA = {"brand": "Omega", "name": "Seamaster", "ref": "210.30.42.20.03.001"}


class Matching(unittest.TestCase):
    def yes(self, p, *a, **k): self.assertTrue(W.matches(p, item(*a, **k)), a)
    def no(self, p, *a, **k): self.assertFalse(W.matches(p, item(*a, **k)), a)

    def test_ways_stores_write_a_reference(self):
        self.yes(TUDOR, "2021 TUDOR BLACK BAY 58 39MM 79030N")
        self.yes(TUDOR, "Black Bay 58", "TUDOR", "M79030N-0001")
        self.yes(TUDOR, "Black Bay 58", "TUDOR", "TDRM79030N0001 | black-bay")
        self.yes(OMEGA, "Omega 300M Blue 210.30.42.20.03.001 Box & Papers")
        self.yes(OMEGA, "Seamaster Diver", "OMEGA", "OMG21030422003001")
        self.yes({"brand": "Longines", "name": "Spirit", "ref": "L3.810.4.53.6"}, "Longines Spirit L38104536")
        self.yes({"brand": "Seiko", "name": "Alpinist", "ref": "SPB121"}, "Seiko Prospex SPB121J Automatic")

    def test_a_seiko_reference_with_its_movement_number_behind(self):
        p = {"brand": "Grand Seiko", "ref": "SBGR321"}
        self.yes(p, "Grand Seiko SBGR321/9S65-00V0", "Grand Seiko")
        self.no(p, "Grand Seiko SBGR321/2", "Grand Seiko")

    def test_near_misses(self):
        self.no(TUDOR, "Tudor Black Bay 58 Blue 79030B")
        self.no(TUDOR, "Tudor Black Bay 58")
        self.no(TUDOR, "Omega 79030N")
        self.no(OMEGA, "Omega Seamaster 210.30.42.20.03.002")
        self.no(OMEGA, "Omega Seamaster 210.30.42.20.06.001")
        self.no({"brand": "Rolex", "name": "Sub", "ref": "12661"}, "Rolex Submariner 126610LN")
        self.no({"brand": "Seiko", "name": "x", "ref": "SPB12"}, "Seiko SPB121J")
        self.no({"brand": "Seiko", "name": "x", "ref": "SBGA211"}, "Snowflake SBGA211", "Grand Seiko")
        self.no(TUDOR, "Replacement strap for Tudor 79030N")
        self.no({**TUDOR, "avoid": ["bronze"]}, "Tudor 79030N Bronze")

    def test_details(self):
        self.assertEqual(W.details("2023 Omega 210.30 | NEAR_MINT | Box & Papers"), {"year": 2023, "cond": "Like new", "set": "Box and papers"})
        self.assertEqual(W.details("Omega 2024.50.00 watch only"), {"set": "Watch only"})


    def test_a_title_that_states_another_reference_is_that_watch(self):
        p = {"brand": "IWC", "name": "Ingenieur SL", "ref": "1832"}
        self.no(p, "IWC Yacht Club II ref 3212", "", "watch | 1832")
        self.yes(p, "IWC Ingenieur SL Jumbo", "", "watch | 1832")

    def test_words_need_and_avoid_also_in_japanese(self):
        p = {"brand": "Czapek", "name": "x", "words": [["drake"], ["aqua", "blue"]]}
        self.yes(p, "Czapek Passage de Drake Aqua Blue")
        self.no(p, "Czapek Passage de Drake Viridian")
        b = {"brand": "Bulgari", "name": "x", "ref": "BB33SS", "avoid": ["クオーツ"]}
        self.yes(b, "ブルガリ BVLGARI BB33SS ブラック 自動巻き")
        self.no(b, "ブルガリ BVLGARI BB33SS ブラック クオーツ")
        self.no({**TUDOR, "need": [["linen"]]}, "Tudor 79030N")
        self.yes({**TUDOR, "need": [["linen"]]}, "Tudor 79030N", body="Rare linen dial")

    def test_another_version_named_only_in_the_address_is_left_out(self):
        p = {"brand": "Tudor", "ref": "M7939G1A0NRU-0003", "refs": ["7939G1A0NRU"], "avoid": ["M7939G1A0NRU-0002"]}
        self.assertFalse(W.matches(p, item("Tudor Black Bay 58 GMT", extra="tudor-black-bay-58-gmt-m7939g1a0nru-0002")))
        self.assertTrue(W.matches(p, item("Tudor Black Bay 58 GMT", extra="tudor-black-bay-58-gmt-m7939g1a0nru-0003")))
        self.assertTrue(W.matches(p, item("Tudor 7939G1A0NRU")))

    def test_warranty_plans_are_not_watches(self):
        v = {"title": "Default Title", "price": "30800", "available": True, "id": 1}
        mk = lambda t: {"title": t, "vendor": "x", "handle": "h", "variants": [v]}
        self.assertEqual(len(W.shopify_items([mk("proteger保証プラン ROLEX 1601 1年保証"), mk("ROLEX 1601")], "x.jp")), 1)

    def test_dial_colour(self):
        self.assertEqual(W.dial("Serviced watch. Amazing, purple blue dial is flawless. Red strap."), "Blue and purple")
        self.assertEqual(W.dial("Red strap."), "")


class Marketplaces(unittest.TestCase):
    def test_parts_are_not_watches(self):
        for t in ("セイコー LMスペシャル カットガラス 5216-6020 未使用 187", "KING SEIKO 純正部品 5626-5050 文字盤パーツ", "SEIKO 5216-6010 不動", "ケース付 セイコー 5606 5140 純正文字盤 AT/自動巻"):
            self.assertFalse(W.a_watch(t), t)
        for t in ("SEIKO LM SPECIAL 5216-6020 自動巻き", "セイコー アドバン 6106-7660 カットガラス 自動巻き"):
            self.assertTrue(W.a_watch(t), t)

    def test_a_brand_written_only_in_japanese_counts(self):
        it = lambda t: {"title": t, "brand": W.kana_brand(t), "extra": ""}
        p = {"brand": "Seiko", "ref": "6117-6400"}
        self.assertTrue(W.matches(p, it("セイコー ワールドタイム 6117-6400 自動巻き")))
        self.assertFalse(W.matches(p, it("グランドセイコー 6117-6400")))
        self.assertFalse(W.matches(p, it("オリエント 6117-6400 自動巻き")))

    def test_a_store_page_gives_its_own_watch(self):
        ld = lambda o: '<script type="application/ld+json">' + json.dumps({"@graph": [{"@type": "Store", "name": "x"}, {"@type": "Product", "name": "Christopher Ward Twelve X (Ti)", "sku": "C12", "brand": {"name": "Christopher Ward"}, "offers": o}]}) + "</script>"
        o = {"price": 7930.0, "priceCurrency": "AUD", "availability": "http://schema.org/InStock"}
        i, = W.page_items("<html>" + ld([o, {**o, "price": 7230}]), "https://s/twelve-x-ti")
        self.assertEqual((i["price"], i["cur"], i["in"]), (7930.0, "AUD", True))
        self.assertTrue(W.matches({"brand": "Christopher Ward", "words": [["twelve x"]]}, i))
        self.assertFalse(W.page_items(ld({**o, "availability": "https://schema.org/OutOfStock"}), "u")[0]["in"])
        self.assertEqual(W.page_items("<html>", "u"), [])

    def test_a_store_page_with_variants_uses_their_price_and_the_brand_above(self):
        v = {"@type": "Product", "name": "Decompression", "sku": "M0268291704100", "offers": {"availability": "https://schema.org/InStock", "priceSpecification": [{"price": 1490.0, "priceCurrency": "USD"}]}}
        i, = W.page_items('<script type="application/ld+json">' + json.dumps({"@type": "ProductGroup", "name": "Decompression", "brand": [{"name": "MIDO"}], "hasVariant": [v]}) + "</script>", "u")
        self.assertEqual((i["brand"], i["price"], i["cur"]), ("MIDO", 1490.0, "USD"))
        self.assertTrue(W.matches({"brand": "Mido", "ref": "M026.829.17.041.00"}, i))

    def test_mercari_page(self):
        cell = lambda i, n, p, sold="": f'<li data-testid="item-cell"><a href="/item/{i}">{sold}<span>¥</span><span class="a">{p}</span><p data-testid="thumbnail-item-name" class="b">{n}</p></a></li>'
        got = W.mercari_items(cell("m1", "SEIKO 5216-6020", "25,000") + cell("m2", "SEIKO 5216-6020 自動巻き", "20,000", "売り切れ"))
        self.assertEqual([(x["price"], x["in"], x["url"]) for x in got], [(25000, True, "https://jp.mercari.com/item/m1"), (20000, False, "https://jp.mercari.com/item/m2")])

    def test_a_mercari_auction_bid_is_not_a_price(self):
        cell = lambda i, before: f'<li data-testid="item-cell"><a href="/item/{i}">{before}<span>¥</span><span>50,000</span><p data-testid="thumbnail-item-name">キングセイコー 5626-5050</p></a></li>'
        got = W.mercari_items(cell("m1", "<span>現在 ¥</span>") + cell("m2", "") + "<label>売り切れ</label>")
        self.assertEqual([(x["url"][-2:], x["in"]) for x in got], [("m2", True)], "the word for sold after the last listing is a search filter")

    def test_both_spellings_of_quartz_are_avoided(self):
        p = {"brand": "Bulgari", "name": "x", "ref": "BB33SS", "avoid": ["クオーツ"]}
        for word, ok in (("クォーツ", False), ("クオーツ", False), ("自動巻き", True)):
            self.assertEqual(W.matches(p, item(f"BVLGARI ブルガリ BB33SS {word}", "Bulgari")), ok, word)

    def test_a_description_that_says_it_does_not_run(self):
        for text, broken in (("現状、動いていません。部品取り等の前提でお願いします。", True), ("不動品です", True), ("ジャンク品として出品します", True),
                             ("問題なく稼働しています。【E】動作未確認 【F】ジャンク品・使用不可", False), ("稼働品 / Working well", False),
                             ("【D】難あり 【F】ジャンク品 不動・動作未確認・部品取り等、現状渡しの商品", False), ("D :難アリ(ジャンク品・不動品)", False), ("【ランク】C ※現状不動品。", True)):
            self.assertEqual(bool(W.doesnt_run(text)), broken, text)

    def test_instagram_price_already_includes_tax_and_sold_posts_are_skipped(self):
        post = lambda price: {"url": "https://www.instagram.com/p/A/", "caption": f"Tudor Ref. 79030N\n\nPrice:\n\n{price} shipped (Tax & Duty Covered)"}
        self.assertEqual(W.instagram_items([post("SOLDOUT $900 USD")]), [])
        l = next(iter(W.found({"bb": {**TUDOR}}, {"goldenepoch": W.instagram_items([post("$1,100 USD")])}, {"USD": 1.5}).values()))
        self.assertEqual((l["aud"], l["landed"]), (1650, True))

    def test_chrono24_adds_gst_from_overseas_only(self):
        row = lambda c: {"brand": "Tudor", "subtitle": "Black Bay 79030N", "price": 1000, "currency": "AUD", "listingUrl": f"https://www.chrono24.com/x--id{c}.htm", "location": {"countryCode": c}}
        got = W.found({"bb": {**TUDOR}}, {"chrono24": W.chrono24_items([row("JP"), row("AU")])}, {})
        self.assertEqual(sorted(l["aud"] for l in got.values()), [1000, 1100])

    def test_japanese_dial_and_year(self):
        self.assertEqual(W.dial("1973年製 グリーングラデーション文字盤"), "Green")
        self.assertEqual(W.details("1973年製/自動巻き 新品ガラス"), {"year": 1973})

    def test_a_watch_not_looked_up_keeps_its_listings(self):
        d = {"products": {"bb": {**TUDOR, "id": "bb", "market": {"new": [], "used": []}}}, "listings": {"k": {"pid": "bb", "rid": "chrono24", "kind": "used", "stock": "in", "aud": 5, "checked": "2026-12-01", "hist": []}}}
        W.save(d, {"chrono24": []}, "2026-12-02", {}, looked={"chrono24": set()})
        self.assertEqual(d["listings"]["k"]["stock"], "in")
        W.save(d, {"chrono24": []}, "2026-12-02", {}, looked={"chrono24": {"bb"}})
        self.assertEqual(d["listings"]["k"]["stock"], "out")


class Saving(unittest.TestCase):
    def setUp(self):
        self.d = {"products": {"bb": dict(TUDOR)}, "listings": {}, "meta": {}}

    def run_day(self, day, new=None, used=None, **more):
        W.save(self.d, {"kennedy": new, "wristory": used, **more}, day)
        return self.d["products"]["bb"]["market"]

    def test_markets_stay_apart_and_sold_watches_stop_counting(self):
        a, b = item("Tudor 79030N a", price=4000), item("Tudor 79030N b", price=4500)
        n = item("Black Bay", "TUDOR", "M79030N-0001", price=6000)
        m = self.run_day("2026-12-01", [n], [a, b])
        self.assertEqual((m["new"][-1]["a"], m["used"][-1]["a"], m["used"][-1]["n"]), (6000, 4000, 2))
        m = self.run_day("2026-12-02", [n], [b])
        self.assertEqual((m["used"][-1]["a"], m["used"][-1]["n"]), (4500, 1))
        gone = [l for l in self.d["listings"].values() if l.get("gone")]
        self.assertEqual([(l["aud"], l["gone"]) for l in gone], [(4000, "2026-12-02")])
        self.run_day("2027-04-01", [n], [b])
        self.assertFalse([l for l in self.d["listings"].values() if l.get("gone")])

    def japan_day(self, day, items, pages):
        """pages: {address: page}. A page that is an error is raised."""
        def read(url):
            self.opened.append(url[-2:])
            if isinstance(pages[url[-2:]], Exception):
                raise pages[url[-2:]]
            return pages[url[-2:]]
        got, self.opened = {"mercari": [{"title": f"Tudor 79030N {i}", "price": 100000.0, "in": True, "url": f"https://jp.mercari.com/item/{i}", "brand": "Tudor", "extra": "", "was": None, "cur": "JPY"} for i in items]}, []
        W.save(self.d, got, day, {"JPY": 0.01}, ok=W.look_closer(self.d, got, {"JPY": 0.01}, read))
        return {l["url"][-2:]: (l["stock"], l["price"]) for l in self.d["listings"].values()}

    def test_a_listing_missing_from_the_search_is_sold_only_if_its_page_says_so(self):
        page = lambda state, price="100,000", about="稼働品": f"<h1>Tudor</h1> ¥ {price} {state} 商品の説明 {about} 商品の情報"
        fine, gone = page("購入手続きへ"), W.urllib.error.HTTPError("", 404, "", {}, None)
        self.japan_day("2026-12-01", ["m1", "m2", "m3", "m4", "m5"], dict.fromkeys(["m1", "m2", "m3", "m4", "m5"], fine))
        got = self.japan_day("2026-12-02", ["m5"], {"m1": page("購入手続きへ", "90,000"), "m2": page("売り切れ 購入手続きへ"), "m3": gone, "m4": "a new design"})
        self.assertEqual(got, {"m1": ("in", 90000), "m2": ("out", 100000), "m3": ("out", 100000), "m4": ("in", 100000), "m5": ("in", 100000)})
        self.assertNotIn("m5", self.opened, "a page that was read once isn't opened again while the search shows it")

    def test_a_listing_taken_for_sold_but_still_for_sale_is_no_past_sale(self):
        self.d["products"]["bb"]["past"] = [{"d": "2026-12-01", "aud": 1100, "price": 100000.0, "cur": "JPY", "rid": "mercari", "url": "https://jp.mercari.com/item/m1", "seen": True}]
        self.japan_day("2026-12-02", ["m1"], {"m1": "¥ 100,000 購入手続きへ 商品の説明 稼働品"})
        self.assertFalse(self.d["products"]["bb"].get("past"))

    def test_a_watch_that_does_not_run_is_left_out(self):
        page = "¥ 100,000 購入手続きへ 商品の説明 現状、動いていません 商品の情報"
        self.assertEqual(self.japan_day("2026-12-01", ["m1"], {"m1": page}), {})
        self.assertEqual(self.japan_day("2026-12-02", ["m1"], {"m1": page}), {})

    def test_the_dial_colour_on_a_listings_page_is_kept(self):
        page = "¥ 100,000 購入手続きへ 商品の説明 文字盤色：ブルー 稼働品 商品の情報"
        self.japan_day("2026-12-01", ["m1"], {"m1": page})
        self.japan_day("2026-12-02", ["m1"], {})
        self.assertEqual([l["dial"] for l in self.d["listings"].values()], ["Blue"])

    def test_a_store_that_cannot_be_read_keeps_its_listings(self):
        self.run_day("2026-12-01", [], [item("Tudor 79030N a", price=4000)])
        m = self.run_day("2026-12-02", [], None)
        self.assertEqual(len(m["used"]), 1, "no made-up point for a day it wasn't read")
        self.assertEqual([l["stock"] for l in self.d["listings"].values()], ["in"])
        self.assertEqual(self.d["meta"]["unread"], ["Wristory"])

    def test_same_day_twice_is_one_point_and_zero_prices_are_ignored(self):
        x = [item("Tudor 79030N a", price=4000), item("Tudor 79030N poa", price=0)]
        self.run_day("2026-12-01", [], x)
        m = self.run_day("2026-12-01", [], x)
        self.assertEqual((len(m["used"]), len(self.d["listings"])), (1, 1))

    def test_overseas_prices_are_converted_with_gst_and_past_ones_kept(self):
        W.save(self.d, {"tokeimedic": [item("Tudor 79030N", price=400000), item("Tudor 79030N old", price=500000, **{"listed": "2026-10-01"})]}, "2026-12-01", {"JPY": 0.01})
        self.assertEqual(self.d["products"]["bb"]["market"]["used"][-1]["a"], 4400)
        self.d["listings"].clear()
        sold = lambda n, price: {**item(f"Tudor 79030N s{n}", price=price, listed="2026-10-01"), "in": False}
        got = {"tokeimedic": [sold(1, 500000), sold(2, 520000), sold(3, 540000), sold(4, 60000), {**item("Tudor 79030N slip", price=9000), "cur": "XXX"}, item("Tudor 79030N deposit", price=50000)]}
        W.save(self.d, got, "2026-12-02", {"JPY": 0.01})
        self.assertEqual(sorted(x["aud"] for x in self.d["products"]["bb"]["past"]), [5500, 5720, 5940])
        self.assertEqual(self.d["listings"], {}, "a deposit or an unknown currency is not a price")

    def test_wristies_copy_of_a_dealers_own_listing_counts_once(self):
        m = self.run_day("2026-12-01", [], [item("Tudor 79030N a", price=4000)], wristies=[item("Tudor Black Bay 79030N", price=4000), item("Tudor 79030N other", price=4100)])
        self.assertEqual(m["used"][-1]["n"], 2)

    def test_a_watch_can_go_for_less_than_the_lowest_believed_price(self):
        got = {"tokeimedic": [item("Seiko 5J21-0A10", price=8000), {**item("Seiko 5J21-0A10 sold", price=7000, listed="2026-10-01"), "in": False}]}
        for low, n in ((None, 0), (60, 1)):
            p = {"brand": "Seiko", "name": "Auto Relay", "ref": "5J21-0A10", **({"min": low} if low else {})}
            self.assertEqual(len([l for l in W.found({"r": p}, got, {"JPY": 0.01}).values() if l["stock"] == "in"]), n)
            W.past({"r": p}, got, {"JPY": 0.01}, "2026-12-01")
            self.assertEqual(len(p.get("past") or []), n)

    def test_every_watch_says_what_it_can_be_filtered_by(self):
        root = os.path.join(os.path.dirname(__file__), "..")
        app = open(os.path.join(root, "app", "watches.js"), encoding="utf8").read()
        words = {k: W.re.findall(r"'([^']+)'", o) for k, o in W.re.findall(r"\{k:'(\w+)'[^\n]*?o:\[([^\]]+)\]", app)}
        products = json.load(open(os.path.join(root, "watches", "data.json"), encoding="utf8"))["products"]
        for p in products.values():
            s = p.get("spec") or {}
            for k in ("type", "move", "dial", "extra", "age", "metal", "shape"):
                self.assertIn(k, s, p["id"])
                self.assertLessEqual(set(s[k]), set(words[k]), (p["id"], k))
                self.assertTrue(s[k] or k == "extra", (p["id"], k))
            self.assertTrue(all(20 < n < 60 for n in s["size"]), p["id"])


if __name__ == "__main__":
    unittest.main()
