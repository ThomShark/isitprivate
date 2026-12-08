# isitprivate.ai

The Private AI Landscape: 26 private AI setups scored on 11 questions about who can tie a prompt to you and who can take the service away. Made by TxnLab, which also makes ZeroSignal, one of the setups scored on the page.

It's a plain static site: no build on deploy, no dependencies and no third-party requests. Visits are counted with Vercel Web Analytics, which sets no cookies and loads from the site's own domain, so there's no cookie banner. One script, `build.mjs`, writes the data into static files so search engines and AI crawlers that don't run JavaScript still see every score. Its output is committed.

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | Page markup: hero, method, FAQ, footer. The parts between `<!-- build:… -->` markers are written by `build.mjs` |
| `data/landscape.json` | Every score, reason and source link, each column's rubric, and the `checked` date |
| `build.mjs` | Pre-renders the score table, column statements, shutdown list, JSON-LD and checked dates into `index.html`, and writes the product pages, `sitemap.xml`, `llms.txt` and `llms-full.txt` |
| `<product>.html` | One page per product, such as `duck-ai.html`, served at `/duck-ai`. Written by `build.mjs`; don't edit them |
| `assets/app.js` | Draws the map and opens the detail sheet from the data |
| `assets/theme.js` | Sets light or dark before the page paints (the saved choice, else the system setting) and runs the header toggle. Loaded on every page, before the stylesheet |
| `assets/styles.css` | Styles. Schibsted Grotesk is self-hosted from `assets/fonts/` (SIL OFL) |
| `assets/og.jpg` | Social preview image, 1200×630, used by every page |
| `favicon.svg` | Site icon. `favicon.ico` (16, 32, 48), `icon-192.png` and `apple-touch-icon.png` (180, square corners for iOS) are exports of it: re-export them if it changes |
| `robots.txt` | Allows all crawlers and points to the sitemap |
| `vercel.json` | Clean URLs and security headers, including a strict CSP |

## Run locally

The page fetches `data/landscape.json`, so serve the folder instead of opening the file directly:

```sh
npx serve .
```

## Updating scores

Everything scored lives in `data/landscape.json`:

- `products[].s` holds the scores, `products[].w` the reason shown for each, and `products[].src` the source keys behind each.
- `sources` maps each source key to `[title, url]`.
- `cols[].r` is each column's rubric. Every score in use needs a rubric entry for that column.
- `mapPref` sets which side of its dot a setup's map label tries first.
- `checked` is the date every score was last checked, as `YYYY-MM-DD`.
- `products[].checked` is the date one setup was rechecked after that, as `YYYY-MM-DD`. Its page, detail sheet, sitemap entry and llms files show it, and the index adds "with some setups rechecked since". Leave it out when the setup was last checked with everything else, and remove them all when you recheck every setup and move `checked`.
- `products[].updated` is the date a setup changed without a full recheck, such as a new note. It moves the page's sitemap `lastmod` and `dateModified`, not its "Checked" date. The build warns about a `checked` or `updated` that isn't a date after `checked`.
- `license` is the URL of the data's license (CC BY 4.0). The build puts it in the Dataset JSON-LD and the llms files; the footer's license link is written by hand in `index.html`.

After changing the data, the method or the FAQ, run the build and commit what it changes:

```sh
node build.mjs
```

Don't edit between the `build:` markers in `index.html` or the product pages by hand; the next build overwrites them.

Product pages come from the setups' names: setups that share a name share a page (both Venice modes are on `/venice`), and a row that names two products, written "A / B", gets a page for each. The product pages copy their header, footer and social image tags from `index.html`. A page whose product leaves the data is deleted on the next build. The build fills in every checked date. If you add or remove a setup or a column, update the counts in the `<title>`, the descriptions and the hero in `index.html` by hand. The build warns about any count that doesn't match the data.

Deep links open the detail sheet: `#tinfoil` for a setup, `#tinfoil.prompt` for one score, `#col.prompt` for a column.

## Corrections

Think a score is wrong? [Open a score correction](https://github.com/TxnLab/isitprivate/issues/new?template=score-correction.yml) with the product, the column, the score you'd give and a link to your source.

Or send a pull request: change the score, its reason and its sources in `data/landscape.json` (see [Updating scores](#updating-scores)), run `node build.mjs`, and commit what it changes. Every score needs a public source behind it.

## License

The data and the site's writing are CC BY 4.0; the code is MIT. See [LICENSE](LICENSE).

## Deploy

Vercel, as a static project: no framework, no build command, repo root as the output directory. Domain: isitprivate.ai. The sitemap is submitted in Google Search Console and Bing Webmaster Tools.
