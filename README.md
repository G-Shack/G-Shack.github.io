# kanch.app: Kanch marketing site

Static site for Kanch. GitHub Pages serves it at https://kanch.app/. The host
`www.kanch.app` redirects to `kanch.app`, so all canonical URLs use `kanch.app`.
The web app is at https://app.kanch.app.

## Structure
- `index.html`: landing page.
- `glass-area-calculator.html`: free calculator.
- `glass-cutting-software.html`, `cutting-plan-preview.css`: preview of the Cutting Plan screen. The markup and styles are an export of the real `CuttingPlanEditor` in `kanch-react`. Export them again when that screen changes. Do not draw a different screen here.
- `glass-shop-bill-format.html`, `glass-hsn-code-gst-rate.html`: guides.
- `privacy.html`, `terms.html`, `support.html`: legal and support pages.
- `site.css`: the menu bar, the footer, the page width, the small labels and the FAQ list of all pages. Change these styles only here.
- `kanch-shared.css`: styles for the content of all pages except the landing page.
- `design-system/`: brand tokens and logos.
- `assets/`: PNG icons, the social image and the Excel bill format.
- `robots.txt`, `sitemap.xml`, `404.html`: files for search engines.
- `<32 hex characters>.txt`: IndexNow key (Bing). The file must stay public.

## Hindi pages
The English pages in the root folder are the source. `i18n/` makes the Hindi pages in `hi/` with
[i18next](https://www.i18next.com/). Do not edit the files in `hi/`: the build writes them again.

When you change an English page:

1. Run `cd i18n && npm install` (only the first time).
2. Run `npm run extract`. This adds the new English text to `i18n/locales/hi/`, with an empty value.
3. Write the Hindi text in the empty values. Follow `i18n/GLOSSARY.md`: it lists the words that stay in English.
4. Run `npm run build`. The build stops if a translation is missing, or if its numbers or tags are different.
5. Commit the English page, the locale files and `hi/` together.

- An element with `translate="no"` stays in English. Use it for app screens and sample bills, because the app is in English.
- A script can have translatable text in `/*i18n*/{ JSON }/*end*/`.
- `lang.js` and `lang.css`: the language switch and the styles for Hindi text.

## Menu bar and footer
- All pages have the same footer. All pages except the landing page have the same menu bar: `← Home`, the four tool pages, the language switch and `Try Kanch free →`. The landing page has links to its own sections in the same bar.
- Copy the bar and the footer from `glass-cutting-software.html`. Only `aria-current="page"` and the two addresses of the language switch are different on each page.
- `npm run build` stops if the bar or the footer of one page is different.
- When you change a CSS file, increase its `?v=` number in all pages, because browsers keep the old file for a short time.

## Rules
- When you add a page, add the English and Hindi URLs to `sitemap.xml` and link to it from a page. Copy the language switch and the `hreflang` tags from another page.
- Give each page a unique title, description and `kanch.app` canonical URL.
- Do not claim a feature that the live app does not have.
- When you check the GST rates again, change the date on the HSN page.

## Deploy
Push to `main`. GitHub Pages publishes the site automatically.
