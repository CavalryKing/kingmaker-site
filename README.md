# thekingmakerstudio.com

The KingMaker website. Plain HTML, CSS and JavaScript, with no build step.
Whatever is on the `main` branch is the live site (GitHub Pages).

## Structure

```
index.html            Home
packages/index.html   /packages/
work/index.html       /work/
book/index.html       /book/
terms/ privacy/ cookies/ corporate/   legal pages (see below)
404.html
assets/css/site.css   all styles
assets/js/site.js     config (WhatsApp, email, form key), PRICES, menu, booking form
assets/fonts/         Geist + Geist Mono (woff2, OFL), served from here: no Google Fonts requests
assets/brand/         logo, icon, favicon and OG image (final, do not edit)
_design/              brief and approved draft (local only, git-ignored)
_tools/               optional helper scripts (not published)
```

## Preview locally

From this folder, run one of these, then open http://localhost:8000:

```
python -m http.server 8000
npx serve .
```

Paths are root-relative (`/assets/...`), so opening the HTML file directly
(file://) will not load styles. Use a local server.

## Common edits

- **Prices** (shown on /packages only): change `KM_PRICES` at the top of `assets/js/site.js`, then search the
  HTML for `data-price="<name>"` and update the number there too (that copy is what
  Google and no-JS visitors see).
- **Contact details:** `KM_CONFIG` at the top of `assets/js/site.js`.
- **Header / footer:** copied into every page. Edit them in `index.html`, then run
  `python _tools/sync_partials.py` to copy them to the other pages
  (`--check` just reports pages that are out of sync).
- **Logos:** every occurrence is marked `<!-- KM-LOGO -->`.
- **Contact details:** the email and WhatsApp number also appear written out on the four legal pages.
  If they change, search for `hello@thekingmakerstudio.com` and `27794210966` across the HTML.

## Legal pages

`/terms/`, `/privacy/`, `/cookies/` and `/corporate/` share one layout: `<body class="page-legal">`, an
`<article class="legal">`, and the "Legal pages" block in `site.css` (reading column, tables that
scroll sideways, print stylesheet). To reuse them on another site, copy that CSS block and the page
markup, and change `--legal-host`. When the wording changes, update "Last updated" at the top.

The Cookie Policy says the site sets no cookies and loads nothing from other sites. Adding analytics,
an embed or a third-party script makes that untrue: update the policy first (and ask for consent if
the new thing sets non-essential cookies).

The Book form sends `privacy_consent` (always Yes, the box is required) and `marketing_opt_in`
(Yes or No) with every enquiry.

## Deploy

```
git add -A
git commit -m "describe the change"
git push
```

GitHub Pages republishes within a minute or two of each push to `main`.
