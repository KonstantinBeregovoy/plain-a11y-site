# Plain A11y website

The static website of Plain A11y, an extension for Chrome and Firefox that checks a page for accessibility problems and explains them in plain language. The extension itself lives in its own repository.

The site is built with [Bereg DS](https://github.com/KonstantinBeregovoy/bereg-ds), the design system of [bereg.dev](https://bereg.dev) (dark "Engineering Blueprint", IBM Plex), but it is plain HTML and CSS: no framework, no build step, no scripts of its own, no cookies and no external resources. The one exception is Cloudflare Web Analytics, which Cloudflare adds to the pages to count visits (visits from the EU are not measured). The Content Security Policy allows exactly that and nothing else.

## Files

Only the `public/` folder is published. Everything else (tests, README, config) is never served.

| File | What it is |
| --- | --- |
| `public/index.html` | The landing page |
| `public/privacy.html` | The privacy policy (the public address the Chrome Web Store and addons.mozilla.org ask for) |
| `public/license.html` | The MIT License text, the third-party notices and the font license |
| `public/changelog.html` | What changed in each version of the extension |
| `public/laws.html` | The main web accessibility laws in the EU, the US, Canada, the UK and Israel, with their sources. Dated: check the sources again when you change it |
| `public/rules.html` | Every rule of the extension in plain words, each with its own link (`/rules#image-alt`). Made by `npm run rules`. Do not edit by hand |
| `data/rules.json` | The rules and their texts, written by the extension repository (`npm run site-rules`). Not published |
| `public/accessibility.html` | The accessibility statement of this site, with the results of Plain A11y for every page. Dated: run the check again when a page changes |
| `public/404.html` | The page for unknown addresses |
| `public/style.css` | The styles of this site on top of Bereg DS, every value a DS token |
| `public/ds/` | Bereg DS styles, fonts and license, copied from the `bereg-ds` package by `npm run ds`. Do not edit by hand |
| `public/assets/` | Screenshots (WebP in two sizes) and the logo |
| `public/_headers` | Security headers (a strict Content Security Policy) |
| `public/robots.txt`, `public/sitemap.xml`, `public/llms.txt` | Lets search engines in, lists the indexable pages, and gives AI assistants a short summary with links |
| `public/.well-known/security.txt` | Where to report a security problem. Renew the `Expires` date once a year |
| `public/favicon.ico`, `public/apple-touch-icon.png`, `public/assets/og.png` | Icons and the 1200×630 sharing image |
| `wrangler.jsonc` | Cloudflare Workers config: publish `public/`, unknown addresses get `404.html` |
| `.nvmrc` | The Node.js version for the checks and for Cloudflare Workers Builds |
| `.github/workflows/test.yml` | Runs `npm test` on every pull request and every push to `main` |
| `LICENSE` | MIT License of this repository |
| `tests/` | Checks that keep the site correct (see below) |

All links are relative, so the `public/` folder also works inside a subfolder of another site.

## Design

The design system is [Bereg DS](https://github.com/KonstantinBeregovoy/bereg-ds), the `bereg-ds` package, with its version pinned in `package.json`. The site has no build step and its Content Security Policy allows only its own files, so `npm run ds` (`scripts/copy-ds.mjs`) copies the styles and fonts of the package into `public/ds/`, and the copy is committed. Every page links `ds/css/fonts.css`, `tokens.css`, `base.css` and `components.css`, then `style.css`. A test checks that the copy matches the pinned package.

To update the design system:

```sh
npm install --save-dev --save-exact bereg-ds@<version>
npm run ds
npm test
```

`public/style.css` has only what the system does not have (steps, screenshots, permissions, tables, the before-and-after block, the WCAG coverage squares), every value from a DS token. Exceptions to the system are marked "Exception" there:

- The blueprint grid is drawn in the side margins only, by two empty `.margin-grid` elements, not under the content as `.blueprint` does. Nothing is drawn behind text, so a contrast check such as axe-core can measure every text color. A pseudo-element would not do: axe-core sends all text to manual review when an ancestor has a large `::before` or `::after`.
- The heading of the hero is smaller than the DS `h1`, which is too large for half of the hero.

Cards and section heads of the system still draw their corner ticks and dimension lines with pseudo-elements, so on the home page the text in them goes to manual review in a contrast check. The accessibility statement (`public/accessibility.html`) says so.

The theme is dark only, like bereg.dev. The carousel of the system is not used: it needs JavaScript, and the screenshots are better seen all at once.

## Preview locally

```bash
python3 -m http.server 8080 --directory public
```

Then open http://localhost:8080.

## Checks

```bash
npm install
npm test
```

The tests check that every local link and image exists, every in-page anchor has a target, every image has an alternative text and a size, each page has one `h1` and no skipped heading levels, there are no scripts and no inline styles (the Content Security Policy forbids them), the license page contains the same text as `LICENSE`, the Bereg DS copy matches the pinned package and every page links it, the site styles use only DS tokens, the main navigation has five links, the grid is drawn outside the content, the WCAG coverage squares match their lists, every law on the laws page has its own section with a source, the rules page is what the script makes from the data and has every rule once, the accessibility statement has a result for every page, the fonts come from the site itself with their license, and the project language stays English.

GitHub Actions runs the same checks (`.github/workflows/test.yml`) on every pull request and on every push to `main`. The Node.js version is in `.nvmrc`; the checks and Cloudflare both read it.

## Deploy to Cloudflare (Workers with static assets, the same way as bereg.dev)

1. In the Cloudflare dashboard open **Workers & Pages**, then **Create**, then import this repository from GitHub (Workers Builds). The project name must be `plain-a11y-site`, the same as `name` in `wrangler.jsonc`.
2. Build settings: **build command empty**, deploy command `npx wrangler deploy` (the default). There is nothing to build: `wrangler.jsonc` publishes the `public/` folder as it is.
3. Save and deploy. After that every push to `main` is published automatically (about a minute). For other branches Cloudflare runs `npx wrangler preview`, which needs the `previews` block in `wrangler.jsonc` (it can be empty); without it the Cloudflare check of every pull request fails. Preview addresses stay off (`preview_urls: false`), and the tests of a pull request run in GitHub Actions. To roll back, open the Worker, then Deployments, and choose a previous version.
4. The domain is in `wrangler.jsonc`: `routes` sets the custom domain `a11y-ext.bereg.dev`, and the deploy attaches it to the Worker. The `bereg.dev` zone is on Cloudflare, so the DNS record is created for you. To check it, open the Worker, then **Settings**, then **Domains & Routes**.
5. `wrangler.jsonc` also keeps the `workers.dev` address off (`workers_dev: false`), so that the site does not exist at two addresses.

The names of the buttons in the dashboard change from time to time; the idea stays the same. The `_headers` file inside `public/` is read by Cloudflare when this repository is its own project.

## Keeping it in sync with the extension

- `public/privacy.html` repeats `PRIVACY.md` from the extension repository. Change both together.
- `public/license.html` repeats the `LICENSE` of the extension. They are the same MIT text, and a test fails if `LICENSE` and `license.html` differ.
- `public/rules.html` repeats the dictionary of the extension. When the rules or their texts change, run `npm run site-rules -- <path to this repository>/data/rules.json` in the extension repository, then `npm run rules` here, and commit both files. The names of the WCAG criteria are in `scripts/make-rules.mjs`; the script stops when a rule has a criterion that is not there.
- The screenshots in `public/assets/` come from the extension repository (`store/screenshots`). The extension repository has a script that makes the WebP files: `npm run site-assets -- <path to this repository>/public/assets`.
- Before publishing, replace the two marked places: the Chrome Web Store link (the text “coming soon” on the home page) and the GitHub link (the comment in the “Open source” section).

## License

MIT, see `LICENSE`. Bereg DS is MIT too (`public/ds/LICENSE`). The fonts keep their own license, see `public/ds/fonts/OFL.txt`.
