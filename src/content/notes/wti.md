---
id: wti
title: "WTI2: the WoodForTrees Temperature Index, revised"
date: 2026-12-25
---

The WoodForTrees Temperature Index (WTI) is the average of the four global temperature
series most often quoted: two from surface measurements and two from satellites. I made it
to avoid having to choose between them. It has now been replaced by **WTI2**.

### Why it had to change

- **It had stopped.** WTI only covers months that all four sources have. One of them,
  HadCRUT4, ended in December 2021, so WTI has been stuck there ever since. Another,
  UAH 6.0, ended in September 2024. Both have successors: HadCRUT5 and UAH 6.1.
- **Its offsets were out of date.** The sources measure from different baselines, so each
  was shifted by a fixed amount to average zero over 1981–2010. UAH wasn't shifted at all,
  because that was its own baseline. It has since moved to 1991–2020, and now averages
  −0.14°C over 1981–2010. That made the whole index about 0.035°C too low.

### The formula

The old one was:

`WTI = mean(GISTEMP − 0.43, HadCRUT4 − 0.29, RSS − 0.13, UAH 6.0)`

The new one has no fixed numbers in it:

`WTI2 = mean(GISTEMP − g, HadCRUT5 − h, RSS − r, UAH 6.1 − u)`

where *g*, *h*, *r* and *u* are each source's own average over January 1981 to
December 2010. They are worked out again at every update, so if a source is revised or
changes its baseline, WTI2 follows. At the time of writing they are:

| Source | Average over 1981–2010 |
|---|---|
| GISTEMP | +0.423°C |
| HadCRUT5 | +0.353°C |
| RSS | +0.139°C |
| UAH 6.1 | −0.137°C |

As before, WTI2 covers only the months all four have. It starts in January 1979 and ends
with whichever source is slowest to report.

You can build it yourself: take the four datasets, pass them through **Baseline** (from
1981 to 2011, which stops at the end of 2010) and then **Average**.

### What difference it makes

Over the 43 years they share, 1979 to 2021:

| | WTI | WTI2 |
|---|---|---|
| Average over 1981–2010 | −0.034°C | 0 |
| Trend | +0.178°C per decade | +0.182°C per decade |

- **Level:** WTI2 is 0.037°C higher on average, nearly all of it from the UAH baseline.
- **Trend:** slightly steeper. HadCRUT5 warms faster than HadCRUT4 over this period (0.192
  against 0.171°C per decade), and UAH 6.1 slightly slower than 6.0 (0.134 against 0.138).

The bigger change is that WTI2 carries on past 2021. From January 1979 to October 2026 its
trend is +0.204°C per decade.

### Old links

WTI is no longer available, and links that use it will say so and offer WTI2. I haven't
swapped it in silently, because the numbers aren't the same.
