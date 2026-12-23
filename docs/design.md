# How the app is designed

Rules for every section, and where each one comes from. When a change breaks one of these, change the design, not the rule.

1. **Answer first.** A page opens with the answer to the question that brought you there, not with controls. Product page: "Great price, $50 under the usual". Convert: "Buy it in New Zealand, save $19.87". Duty free: "Save up to $82". *From Flighty (information "front and center", so clear it feels "almost boringly obvious") and Apple's Purpose principle.*
2. **One line per thing.** Lists are for comparing, so each item is one row with the price in the same place. Photo tiles are only for browsing deals. *From Flighty's departures boards ("one line per flight") and Apple's Simplicity principle.*
3. **Colour always means something.** Green is a good price. Amber is take care: old prices, sales about to end. Red is the app's own line: the price history line, the selected tab, the next sale date. Everything else is black, white or grey. *From Things, Linear and Google Flights, which shows good fares in green.*
4. **Show where a price sits.** The gauge runs from the lowest to the highest best price seen since tracking began. The dot is today, the notch is the usual price. *From Tide Guide (patterns you can see at a glance), Vivino's value meter and Hopper's colour-coded calendar.*
5. **Say only what's different.** A row doesn't repeat what is true of every row. "Checked 14 Dec" appears only on stores that weren't read with the rest. *From Linear ("don't compete for attention you haven't earned").*
6. **Detail when asked.** Sale notes, fee breakdowns, shipping and tax open on a tap, in a sheet or in place. *From Family's trays, Things and Tide Guide.*
7. **Be straight about it.** Old prices say how old they are. Fees are listed one by one. Delivery that isn't included says so. "Lowest yet" means since tracking began, and the date is shown. *From Wise, and Rams: good design is honest.*
8. **Compare like with like.** Drinks show the price per standard drink, bottles per ml, and duty free the same amount from each shop. *From Baymard: 86% of shops leave out the price per unit, and people then misjudge value.*
9. **Motion explains.** A photo grows into its page, and tabs slide the way you moved. Nothing takes longer than about a third of a second, and all of it stops when Reduce Motion is on. *From Family and Emil Kowalski.*
10. **Feel at home on iPhone.** System font, bold left-aligned titles, 44 pt targets, nested corners, a floating tab bar that shrinks while you scroll. *From Apple's Human Interface Guidelines, 2026.*

## Shared parts

| Part | In `app/core.js` | Use it for |
|---|---|---|
| Row | `App.board`, `App.line` | Comparing products |
| Tile | `App.grid`, `App.rail` | Browsing deals |
| Gauge | `App.gauge`, `App.gaugeBig` | Is this price good? Takes `{now, lo, hi, usual, since}` |
| Chart | `App.chart` | Price history: one bold line for the best price, grey lines for the stores, drag to read a day |
| Buy bar | `App.buyBar` | The one action on a product page |
| Bars | `.vs` in `app/style.css` | Two or three totals side by side |

Colours, corners and type sizes are set at the top of `app/style.css`, with a light and a dark value for each.

## Sources

[Apple design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles), [tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [typography](https://developer.apple.com/design/human-interface-guidelines/typography) and [the 2025 design system talk](https://developer.apple.com/videos/play/wwdc2025/356/); [2026 Apple Design Awards](https://www.apple.com/newsroom/2026/06/apple-reveals-winners-of-the-2026-apple-design-awards/); [Behind the Design: Flighty](https://developer.apple.com/news/?id=970ncww4); [Tide Guide](https://developer.apple.com/news/?id=4r9b23wx); [Airbnb's redesign](https://www.wallpaper.com/travel/airbnb-launches-experiences-services-brian-chesky-interview); [Family Values](https://benji.org/family-values); [Linear's refresh](https://linear.app/now/behind-the-latest-design-refresh); [a study of Things](https://blakecrosley.com/blog/design-study-things); [Wise](https://wise.com/gb/blog/serious-products-dont-have-to-be-serious); [Hopper](https://techcrunch.com/2015/01/28/hoppers-new-travel-app-tells-you-the-best-time-to-fly); [Google Flights](https://support.google.com/travel/answer/7664728?hl=en); [Vivino](https://screensdesign.com/showcase/vivino-buy-the-right-wine); [Baymard on price per unit](https://baymard.com/research-articles/price-per-unit) and [product lists](https://baymard.com/research-articles/current-state-product-list-and-filtering); [animation](https://emilkowal.ski/ui/great-animations); [Rams](https://www.vitsoe.com/gb/about/good-design).
