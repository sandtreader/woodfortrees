# WoodForTrees refresh: design

Agreed 2026-12-25. Goals are in [outline.md](outline.md); this is
how to build it.

## Decisions taken

- TypeScript throughout, including the engine. Python for fetching data.
- Data is fetched on the server and served as static files. Most sources send
  no CORS header, so browsers can't read them directly.
- Old `/plot/` URLs keep working and show corrected results.
- Old versioned tags stay on their own data and link to the newest version, for as
  long as that data is still published.
- We keep no snapshots. If a publisher takes a dataset down, we find a replacement
  or mark it unsupported.
- WTI is replaced by a new index, WTI2. The old `wti` is not supported.
- Lengths such as `mean:12` count samples, whatever the time unit.
- Any input takes several connections, which combine. There is no Combine node.
- Averages accept gaps if at least half the samples are present.
- The chart sits above the node graph.
- Astro wraps the app, with separate tutorial, notes and references pages.
- Left out of v1: collaboration (planned later), audio, Covid data.

## Datasets

```ts
interface Dataset {
  sourceId: string;        // catalogue id
  name: string;
  valueUnit?: string;      // "°C", "ppm"
  sourceUrl?: string;
  referenceUrl?: string;
  axis: Axis;
  values: Float64Array;    // NaN = no data
  imag?: Float64Array;     // after Fourier only
  history: Step[];         // what has been done, for the legend
}

type Axis =
  | { kind: "calendar"; start: number; step: number }  // whole months since year 0
  | { kind: "fixed"; start: number; step: number }     // ms since 1970, UTC
  | { kind: "explicit"; times: Float64Array }          // ms since 1970, UTC
  | { kind: "frequency"; start: number; step: number;  // harmonics
      total: number; time: Axis };                     // and the axis to go back to
```

- **Calendar** covers months, quarters and years, which vary in length.
- **Fixed** covers weeks down to milliseconds.
- **Explicit** is for uneven samples, such as prices that skip nights and
  weekends. `mean:12` is then 12 trading days, which is what people expect.
- A sample's time is the start of its period. All times are UTC.
- Datasets are never changed in place; each step returns a new one.
- Modules use the axis only through a few functions (`timeAt`, `slice`,
  `every`), so a new kind of axis doesn't touch them.

### Gaps

Gaps stay in place as NaN, so nothing shifts in time.

| Step | With gaps |
|---|---|
| Mean, Isolate, Compress | Average what is there; NaN if under half the samples are present |
| Trend, Normalise, Baseline | Ignore gaps |
| Derivative | NaN if either sample is missing |
| Integral | Carry the total past the gap |
| Fourier | Fill by straight line, with a warning on the node |

## Modules

| Group | Modules |
|---|---|
| Source | Dataset, Test signal |
| Select | From, To, Last, Every |
| Transform | Scale, Offset, Baseline*, Normalise, Detrend, Derivative, Integral, Log |
| Averaging | Mean, Isolate, Compress |
| Across datasets | Average* |
| Trend | Linear trend |
| Fourier | Fourier, Inverse, Low-pass, High-pass, Magnitude, Window |
| Output | Graph |

\* New. All the others apply the old steps.

- **Baseline** subtracts each dataset's own mean over a chosen period. One
  shared Offset can't line up several datasets, since each needs its own.
- **Average** turns several datasets into one, over the samples they share. They
  must have the same step. Mixed units of value get a warning.
- **Linear trend** fits against time, not sample number. It gives its slope per
  year or decade (or per hour and so on for short spans) in the legend.
- The Inspector shows the length of a sample count when it is clear, e.g.
  "12 samples = 1 year".

Each module is one file holding its definition (ports, params, description) and
a pure function `(inputs: Dataset[], params) => Dataset[]`. The palette and
Inspector are built from the definitions, as in SynFlo.

## Engine

- Works back from the Graph node and caches each node's result. A result is
  reused until the node's params or inputs change.
- Never throws. Problems become issues shown on the node, and the rest of the
  graph still draws.
- Imports nothing from the UI, so it also runs under Node for tests.

## Document

A flat map of `node` and `edge` entities, as SynFlo shares through
`@sandtreader/collab`, using that package's own change format. Each edge stores
its order, which sets the order of curves and colours. All edits go through one
store as `Change` objects, which gives undo now and collaboration later. Results
are never stored.

There are no files to save or open: the address holds the whole graph.

## Server data

What we know about each dataset is kept by hand in `fetch/sources.json`: name,
group, units, source and reference URLs, citation, terms of use, successor and
old tags. The app and the References page both use it.

A Python cron job, standard library only, writes:

- `/datasets/catalogue.json`: the above, plus each dataset's span, when it was
  last fetched and last changed, and its status: live, late, retired (published
  but no longer updated) or unavailable (never fetched successfully).
- `/datasets/<id>.json`: the axis and values.

These sit in their own directory on the server, outside the site's, because
publishing with `rsync --delete` would otherwise remove them. They aren't under
`/data/`, which is an old path that is going away.

Rules for the fetcher:

- One small parser per source format, tested on saved samples.
- If a fetch fails, or the data gets shorter or ends earlier, keep the last good
  file and report it.
- Check the column headings, and take no data if they have changed. NOAA has
  changed its CO2 file since March 2020, and the old site now shows seasonally
  adjusted CO2 as the monthly mean.
- Judge lateness by the last sample, not the file date. HadCRUT 5.0.2.0 was
  rewritten this month but ends in February 2025.

- The Met Office puts the version number in the address, and leaves old versions up
  after they stop. So read the current version from each dataset's main page.
- The last good file is only to ride out a fault. If a source has gone for good,
  someone decides on a replacement or marks it unsupported.

### Sources

All checked on 2026-12-25.

| Data | Old tags | Plan |
|---|---|---|
| GISTEMP, RSS, SIDC sunspots | `gistemp`, `gistemp-dts`, `rss`, `rss-land`, `sidc-ssn` | Live, same source |
| CO2 | `esrl-co2` | Live, new NOAA address |
| Sea ice | `nsidc-seaice-n`, `-s` | Live, now v4 over https |
| UAH 6.1 | `uah`, `uah-land` | Live. Unversioned tags follow the newest |
| HadCRUT 5.2, CRUTEM 5.2, HadSST 4.2 | none | New, live |
| PDO (NOAA NCEI) | none | New, live |
| Solar (community composite, G. Kopp) | none | New. Measured, daily from 1978, updated about once a year; ends March 2025 |
| BEST | `best`, `best-upper`, `best-lower` | New address. Still ends in December 2024, so shows as late |
| WTI2 | none | New, live (see below) |
| HadCRUT3, 4 | `hadcrut3*`, `hadcrut4*` | Retired, offers HadCRUT 5, except for `hadcrut4tr` as there is no tropical HadCRUT 5 |
| CRUTEM3, 4 | `crutem3*`, `crutem4*` | Retired, offers CRUTEM5 |
| HadSST2, 3 | `hadsst2*`, `hadsst3*` | Retired, offers HadSST4 |
| UAH 5.6, 6.0 | `uah5`, `uah6`, `uah5-land`, `uah6-land` | Retired, offers 6.1 |
| AMO | `esrl-amo` | Retired; ends January 2023 |
| PDO (JISAO) | `jisao-pdo` | Unsupported: no longer published. Offers the NOAA PDO |
| PMOD solar | `pmod` | Unsupported: no longer found. Offers the new solar data |
| WTI | `wti` | Unsupported, offers WTI2 |

An unsupported tag is not drawn. A notice says why and offers the replacement, and
the rest of the graph still draws. We don't swap one in silently, because they
differ: the NOAA PDO has sat about 0.5 below JISAO's since 1990, and their
correlation before 1950 is only 0.74.

### WTI2

The mean of HadCRUT 5, GISTEMP, RSS and UAH 6.1, each first shifted to average
zero over 1981–2010. It covers only the months all four have, so it starts in
January 1979 and ends with the slowest source.

The old WTI used fixed offsets that assumed UAH averaged zero over 1981–2010. UAH
now averages −0.14 there, because its own baseline moved to 1991–2020. HadCRUT4,
another of its sources, ended in December 2021, and the old WTI has been stuck
there since.

The fetcher calculates WTI2 and publishes it as a dataset. A sample graph builds
the same thing from Baseline and Average, and a test checks that the two agree.
WTI2 is also the default dataset, as WTI was.

## URLs

One format for every graph: the old site's, with a few additions. Old addresses keep
working, new ones can be read and edited by hand, and there is only one format to
support for ever.

```
/plot/gistemp/from:1979/mean:12/plot/rss/mean:12
/plot/hadcrut5gl,gistemp,rss,uah/baseline:1981:2011/average/mean:12
/plot/gistemp/from:1979/as:a/plot/rss/offset:-0.14/as:b/plot/a,b/average
```

As before, `plot` starts a curve, which is a source and then the steps it goes
through. The additions:

- **Commas** wire several sources into the first step, in that order. So
  `gistemp,rss/mean:12` is one Mean for both, and `gistemp/mean:12/plot/rss/mean:12`
  is a Mean each. With no step, each is a curve of its own.
- **`as:name`** names a point, to use as a source further along. A curve that ends in
  one isn't drawn there. After several sources, it names them all. A name is letters,
  digits and hyphens, starting with a letter, and comes before a dataset of the same
  name.
- **`~`** before a source means that its wire is switched off.
- **`none`** is a source with nothing in it, for a step that has no input yet.
- **`baseline:from:to`** and **`average`** are new steps. Either time can be blank, as can
  that of a `from` or a `to`.
- **Dates** work as well as years: `from:1979-06`, `from:2026-12-25T0930`. A time of day
  has no colons, since those separate values.

How it becomes a graph:

- Curves that start the same share those nodes, as before. That is also how a curve
  splits: `gistemp,rss/average/plot/gistemp,rss/average/trend` has one Average.
- A point with a name is only shared by that name, which keeps two nodes apart that are
  otherwise the same, such as a copy just made.
- `gistemp-land` still means `gistemp-dts`.
- `from` and `to` are a node each, in the order they are given. Decimal years still work.
- `range:from:to` was once a step, so it is still read, as a From and then a To without
  whichever is blank. It is never written.
- `wti`, `jisao-pdo` and `pmod` are not drawn; a notice offers their replacements.
- Retired datasets are drawn, with a notice that says when they end and links to
  the same graph with the successor.
- Covid tags, and any unknown source or step, give a notice, and the rest of the
  graph still draws.

How a graph becomes an address:

- It says every value, even one that is the default, in case the default changes.
- Two nodes that are the same become one, unless that would change the chart or lose a
  node that isn't wired in yet.
- Only the layout is lost, so someone else sees the graph tidied. The browser keeps the
  layout with the page, for a reload or Back.

In the app:

- Apache serves the app for everything under `/plot/`, and it reads the path itself.
- The address follows every edit, so it can be shared, bookmarked or reloaded at any
  time. Undoing everything brings back the address it was opened from.
- Back goes to the page before, not through the edits, which have Undo.
- Reloading keeps the editor open. Someone else following the link sees the chart.
- An address can come from anyone, so the engine has limits: 100 curves into a node, and
  20 million samples in the whole graph.
- `/graph/` is one small picture, whatever graph was asked for: "No longer supported, see
  woodfortrees.org". Many other sites still show the old pictures. It is a 200, as some
  forums only pass on pictures that are.
- `/data/` and `/audio/` are 410 Gone. The app has Export instead. So is `/downloads/`,
  which had the C++ `analyse`.

### Where results will differ from the old site

| Old behaviour | Now |
|---|---|
| Missing months dropped, so later data moved earlier (CRUTEM3v-sh by 4.25 years) | Gaps kept |
| `mean`, `isolate` and `trend` assumed months, so were wrong after `compress` or `every` | Use the real step |
| `mean` and `isolate` with an even count lost the last value | Kept |
| `log` of zero or less gave 0 | A gap |
| `trend` was two points, the second one sample past the end | A point for every sample, ending at the last |
| `low-pass` and `high-pass` ran on data over time, giving nonsense | An error asks for Fourier first |
| `inverse-fourier` ran after `from` or `to` had cut harmonics out, giving nonsense | An error suggests Low-pass or High-pass |
| `wti`, `jisao-pdo`, `pmod` | Not drawn; replacements offered |
| `noise` came from the C library | A different fixed sequence |

The References page will list these. The app links to it from every graph, as an old
address looks no different from a new one.

## UI

- React and ReactFlow, taking SynFlo's graph patterns. SynFlo's store and editor
  are tied to audio, so this means adapting parts, not forking.
- The store owns the graph and ReactFlow only draws it, as Delinya does. SynFlo has
  it the other way round. The store is small, so there is no Zustand.
- Delinya's plain CSS, colours and floating palettes. No MUI in v1.
- Chart above and graph below, with a movable divider. Shared links open with
  the chart filling the window and an Edit button.
- The chart is our own SVG, with `d3-scale` for axes from seconds to centuries.
  Long series are thinned to the lowest and highest value per pixel column.
- The legend comes from each dataset's history, e.g. "GISTEMP · from 1979 ·
  mean 12".
- Time and frequency data can't share a chart; the Graph node says so.
- Eight curve colours, chosen to stay distinct for colour-blind readers, in light
  and dark. From the ninth curve they repeat with dashes; some of the old site's
  graphs have ten.
- The pointer, a finger or the arrow keys read every curve's value at once. A
  Table button shows the same numbers as text. Every page has an empty touch listener,
  as without one Safari on iPads sends the chart no pointer events.
- A line under the chart credits each provider and links to its terms.
- The editor loads only when it is opened, so links to a graph stay light. `/plot/`
  with no graph opens it at once.

### Export

An Export button offers PNG, SVG and CSV. The browser makes them, and nothing goes to
the server. Each has the graph's address and the date in it, as the data changes from
month to month, and says where the data came from. The menu's first entry, Copy link,
copies the graph's address.

- **SVG and PNG** are a picture to put on a page: the chart at 1200 × 600, the legend
  above it and the credits below, always in the light colours and at the same size
  whatever the window. A PNG has twice the pixels, to stay sharp. An address too long for
  one line gives way to the site's name, though an SVG still has it in its description.
- **CSV** has a row for each time and a column for each curve, to 12 figures, blank where
  there is no sample. Times are as in ISO 8601, such as `1979-01`. Lines at the top that
  start with `#` give each dataset's source, terms and citation, as the old site's did.

### Editing

- There is always exactly one Graph, which can't be deleted or copied.
- Clicking a module in the palette puts it after the selected node and takes over
  its wires. With nothing selected it goes just before the Graph, so it works on
  every curve. A source feeds the selected node instead.
- Dragging a module puts it anywhere. Dropped on a wire, it goes into that wire.
- Deleting a step joins up what was either side of it.
- A copy has the same wires as the original, so it is another curve like it.
- Wires can't make a loop. Each can be switched off, which hides what it carries.
- Any node with several inputs lists them in the Inspector, to change their order.
- All of a drag, or holding down an arrow key, is one step to undo.
- ReactFlow's small credit stays in the corner, as its authors ask of anyone who
  doesn't subscribe.

### Old style

For those used to the old site's form, a button beside Fit and Tidy shows the same graph as
a table instead, and Graphical goes back. The browser remembers which was used last.

- Each curve is a column: its data, its steps, and a blank step that adds another. A node
  that several curves go through is in all of their columns.
- Just looking changes nothing. A change to the table makes the nodes again from the columns:
  neighbours with the same steps share them, and columns share nodes as far as they start
  the same. Only neighbours, as anything else would change the order of the curves, and so
  their colours.
- If the wiring is as before, only the setting changes and no node moves. Otherwise the
  graph is tidied.
- An Average makes one curve of several, so it can't be a step in a column. It is there as
  its column's data, "Average of GISTEMP, RSS", and what feeds it stays as it is.
- Nodes that aren't wired to the Graph aren't in the table. It says so, and keeps them.
- A new column isn't in the graph until something is chosen in it.
- More than 100 curves are too many for a table, as they are for the chart.

## Site

Astro wraps the app. It is one package, one build and one domain, and the app is
the page at `/plot/`:

| Page | Contents |
|---|---|
| `/` | What the site is, a WTI2 chart, a button to open the app, the old "Beware sharp tools" warning, Paul's personal note, and a link to the Woodland Trust tip jar |
| `/tutorial/` | The old Help and Examples, rewritten for the node graph |
| `/notes/` | Paul's notes, one file each, so new ones are easy to add |
| `/references/` | Dataset citations, how WTI2 and each module are calculated, differences from the old site, and the "not peer reviewed" note |
| `/plot/` | The app |

- The app is an ordinary React component that knows nothing about Astro.
- Charts in the tutorial and notes are the app's own chart and engine, drawn live
  in the page, each with a link that opens it in the app.
  They load as the reader gets near them, and each file is fetched once.
- Some have a picture of their node graph as well, drawn from the same address when
  the site is built.
- The References page is built from `fetch/sources.json` and the module
  definitions, so it can't disagree with the app. How each module works things out is
  in `src/site/methods.ts`.
- The app itself holds only short help: module descriptions and each dataset's
  citation in the Inspector. Links under the graph lead to the tutorial and
  References. Sample graphs are on the home page.
- A test checks that every graph in the pages can be drawn, and that links between
  pages go to a section that is there.
- Astro, MDX and React only, with the app's CSS. No blog theme, Starlight or
  Tailwind for so few pages.
- Citations need looking up again. The old ones are out of date, and HadCRUT5,
  CRUTEM5, HadSST4, NCEI PDO and the solar composite are new. Check each one's terms
  too: Berkeley Earth's is non-commercial (CC BY-NC).

Notes carried over: trends, baselines, BEST, and UAH 6.0 against 5.6. The WTI note
is rewritten for WTI2 (`src/content/notes/wti.mdx`) and keeps its id, `#wti`. The
2011 satellite update is only news, so it goes. Each note shows when it was first
written, from the old website's git history, and when it was last updated.

Dropped: news, Software (a GitHub link instead), Covid and the audio help.

`/notes` keeps its address and its section ids, so links such as `/notes#trends`
still work. `/help` and `/examples` redirect to the tutorial, `/credits` and
`/software` to References.

## On the server

`pnpm run deploy` builds the site and copies it to `/var/www/<host>` on st1, and the
fetcher to `/usr/local/lib/woodfortrees`. The fetcher's data is in
`/var/lib/woodfortrees/datasets`. All of these belong to `prc`.

`server/` has the Apache config and the fetcher's cron job, which are copied by hand
as they seldom change:

- `woodfortrees.conf` has the rules for every host: `/plot/`, the redirects, 410s,
  `/datasets/` and caching. Each virtual host Includes it. The rules aren't in a
  `.htaccess` file because Apache then refuses any step in an address that is longer
  than 255 characters.
- `staging.woodfortrees.org.conf` and `-le-ssl.conf` are the virtual hosts for
  staging, which also asks search engines to stay away.
- `woodfortrees.org.conf` and `-le-ssl.conf` are the same for the live site.
  `www` redirects to the plain name.
- `woodfortrees-fetch.cron` runs the fetcher every night at 4:20. It sends mail only if
  something is wrong.

certbot gets the certificate through the site's own directory, so it never edits the
config. `SITE=https://staging.woodfortrees.org pnpm test:server` checks that a server
does all it should.

## Realtime data later

The time axis, sample counts and thinned chart are designed to suit it. Still to
add then: sources that push new samples, limits on how often the graph is
recalculated, and a Resample module to match different time steps. None of that
is in v1.

## Layout

```
src/engine/    datasets, axes, modules, evaluation
src/model/     document, store, addresses
src/graph/     node editor
src/columns/   the old style of editor, a table
src/chart/     chart and export
src/panels/    palette, Inspector, toolbar
src/app/       startup, catalogue loading
src/pages/     Astro pages: home, tutorial, notes, references, plot
src/content/   Paul's notes
src/site/      what the pages are made from: graphs, dataset list, methods
src/layouts/   the header, menu and footer round each page
scripts/       deploying, and a dev server that serves /plot/ and /datasets/ as Apache does
server/        Apache config and the fetcher's cron job
fetch/         Python fetcher and its tests
tests/
```

## Testing

- **Engine:** results from the old `analyse` program, saved as fixtures, for
  every step it gets right. It prints six digits, so compare to that. Hand-worked
  cases for everything in the differences table.
- **Old URLs:** the 69 `/plot/` links in the old site's own pages must all
  open, with a notice for unsupported tags.
- **Fetcher:** saved samples of each source, including broken and shortened ones.

## Build order

Each step starts with failing tests, and stops for review before any commit.

1. **Engine:** axes, datasets, modules, evaluation. Plain TypeScript, no Astro yet.
2. **Data:** the fetcher and catalogue.
3. **Viewer:** the Astro shell, and old URLs to a chart. This already does the main
   job of the old site.
4. **Editor:** node graph, palette, Inspector, undo.
5. **Release:** new URLs, export, the home, tutorial, notes and References pages,
   redirects, then the switch on the server.
