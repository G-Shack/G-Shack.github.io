/* Makes the Hindi pages in /hi from the English pages in the root folder.
   The English text is the i18next key. The Hindi text is in locales/hi/<page>.json.
   Text that more than one page uses is in locales/hi/common.json.

     npm run extract   add new English text to the locale files, with an empty value
     npm run build     write /hi/*.html (stops if a translation is missing or wrong)
     npm run check     the same checks, and fail if /hi is not up to date
     npm run draft     write /hi with English text where a translation is missing (do not publish)

   Tags inside a sentence become numbers: "Read <0>our guide</0>." The Hindi text must
   have the same numbers, but it can put them in a different order.
   An element with translate="no" stays in English (app screens and sample bills). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import i18next from 'i18next';
import * as cheerio from 'cheerio';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const LOCALES = path.join(HERE, 'locales/hi');
const OUT = path.join(ROOT, 'hi');
const SITE = 'https://kanch.app/';
const MODE = process.argv[2] || '--build';

const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).sort();
const ns = f => path.basename(f, '.html');
const localeFile = n => path.join(LOCALES, n + '.json');
const readLocale = n => fs.existsSync(localeFile(n)) ? JSON.parse(fs.readFileSync(localeFile(n), 'utf8')) : {};
const writeLocale = (n, o) => fs.writeFileSync(localeFile(n), JSON.stringify(o, null, 2) + '\n');

const LETTERS = /\p{L}/u;
const SKIP = new Set(['script', 'style', 'svg', 'noscript']);
/* These elements keep their own text segments when they are inside a sentence. */
const OWN = new Set(['select', 'input', 'button', 'textarea', 'ul', 'ol', 'table', 'details', 'div', 'p', 'section', 'svg']);
const ATTRS = ['aria-label', 'alt', 'title', 'placeholder'];
const META = 'meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[property="og:image:alt"]';
const LD_TEXT = new Set(['description', 'featureList']);
const JS_STRINGS = /\/\*i18n\*\/([\s\S]*?)\/\*end\*\//g;

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const squash = s => s.replace(/[ \t\r\n]+/g, ' ');
const frozen = el => el.attribs?.translate === 'no';

/* Element -> "text with <0>numbers</0>" and the list of the original tags. */
function toKey(el) {
  const tags = [];
  const walk = nodes => nodes.map(n => {
    if (n.type === 'text') return squash(n.data);
    if (n.type !== 'tag') return '';
    const i = tags.push(n) - 1;
    const whole = !n.children.length || OWN.has(n.name) || frozen(n);
    return whole ? `<${i}/>` : `<${i}>${walk(n.children)}</${i}>`;
  }).join('');
  return { key: walk(el.children).trim(), tags };
}

function fromKey($, text, tags) {
  const attrs = n => Object.entries(n.attribs).map(([k, v]) => ` ${k}="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).join('');
  return text.split(/(<\/?\d+\/?>)/).map(part => {
    const m = part.match(/^<(\/?)(\d+)(\/?)>$/);
    if (!m) return esc(part);
    const n = tags[+m[2]];
    if (m[3]) return $.html(n);
    return m[1] ? `</${n.name}>` : `<${n.name}${attrs(n)}>`;
  }).join('');
}

/* Calls t(english) for each translatable string of the page and stores the result. */
function translatePage(file, t) {
  const $ = cheerio.load(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  $('title').text(t($('title').text()));
  $(META).each((_, m) => { m.attribs.content = t(m.attribs.content); });

  const attrsOf = el => { for (const a of ATTRS) if (LETTERS.test(el.attribs[a] || '')) el.attribs[a] = t(el.attribs[a]); };
  const walk = el => {
    if (el.type !== 'tag' || SKIP.has(el.name) || frozen(el)) return;
    attrsOf(el);
    if (el.children.some(n => n.type === 'text' && LETTERS.test(n.data))) {
      const own = el.children.filter(n => n.type === 'tag');
      own.forEach(function deep(n) { if (OWN.has(n.name)) return walk(n); if (frozen(n) || SKIP.has(n.name)) return; attrsOf(n); n.children.filter(c => c.type === 'tag').forEach(deep); });
      const { key, tags } = toKey(el);
      $(el).html(fromKey($, t(key), tags));
    } else el.children.forEach(walk);
  };
  walk($('body')[0]);

  $('script').each((_, s) => {
    const code = $(s).html() || '';
    if (s.attribs.type === 'application/ld+json') {
      const visit = (v, k, parent) => {
        if (Array.isArray(v)) return v.map(x => visit(x, k, parent));
        if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, visit(x, kk, v)]));
        if (typeof v !== 'string') return v;
        if (LD_TEXT.has(k) || (k === 'name' && (parent['@type'] === 'Offer' || parent.position > 1))) return t(v);
        if (k === 'item') return hindiUrl(v);
        return v;
      };
      $(s).text(JSON.stringify(visit(JSON.parse(code))));
    } else if (code.includes('/*i18n*/')) {
      s.children[0].data = code.replace(JS_STRINGS, (_m, json) => {
        const tr = v => typeof v === 'string' ? (LETTERS.test(v) ? t(v) : v) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tr(x)]));
        return '/*i18n*/' + JSON.stringify(tr(JSON.parse(json))) + '/*end*/';
      });
    }
  });
  return $;
}

const hindiUrl = u => u.startsWith(SITE) ? SITE + 'hi/' + u.slice(SITE.length) : u;

/* Changes the links so that a Hindi page opens other Hindi pages, but uses the shared files. */
function localizeLinks($) {
  $('[href],[src]').each((_, el) => {
    if ($(el).closest('.lang').length || el.attribs.rel === 'alternate') return;
    for (const a of ['href', 'src']) {
      const v = el.attribs[a];
      if (!v || /^([a-z]+:|#|\/\/)/i.test(v)) continue;
      const abs = v.startsWith('/') ? v : '/' + v;
      const p = abs.split(/[?#]/)[0];
      el.attribs[a] = p === '/' || p.endsWith('.html') ? '/hi' + abs : abs;
    }
  });
  $('html').attr('lang', 'hi-IN');
  for (const s of ['link[rel="canonical"]', 'meta[property="og:url"]']) {
    const e = $(s)[0]; if (!e) continue;
    const a = e.name === 'link' ? 'href' : 'content'; e.attribs[a] = hindiUrl(e.attribs[a]);
  }
  $('meta[property="og:locale"]').attr('content', 'hi_IN');
  $('meta[property="og:locale:alternate"]').attr('content', 'en_IN');
  $('.lang a').each((_, a) => { a.attribs.hreflang.startsWith('hi') ? $(a).attr('aria-current', 'true') : $(a).removeAttr('aria-current'); });
  const fonts = $('link[href*="fonts.googleapis.com/css2"]');
  fonts.attr('href', fonts.attr('href').replace('&display=', '&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Tiro+Devanagari+Hindi&display='));
}

/* The Hindi legal pages say which language is binding. The English pages do not need this note. */
const LEGAL = new Set(['privacy.html', 'terms.html']);
const legalNote = f => `
    <div class="note"><span class="note-mono">ध्यान दें</span>यह हिंदी अनुवाद आपकी सुविधा के लिए है। अगर हिंदी और अंग्रेज़ी में कोई फर्क हो, तो <a href="/${f}" hreflang="en-IN">अंग्रेज़ी पेज</a> ही मान्य होगा।</div>
`;

/* ---- extract ---- */
function extract() {
  const seen = new Map();
  for (const f of pages) translatePage(f, k => { k = squash(k).trim(); (seen.get(k) || seen.set(k, new Set()).get(k)).add(ns(f)); return k; });
  const common = readLocale('common');
  const files = Object.fromEntries(pages.map(f => [ns(f), {}])), next = {};
  let empty = 0;
  for (const [k, where] of seen) {
    if (k in common || where.size > 1) next[k] = common[k] || [...where].map(n => readLocale(n)[k]).find(Boolean) || '';
    for (const n of where) { const old = readLocale(n)[k]; if (old && old !== next[k]) files[n][k] = old; else if (!(k in next)) files[n][k] = ''; }
  }
  writeLocale('common', next);
  for (const [n, o] of Object.entries(files)) writeLocale(n, o);
  for (const o of [next, ...Object.values(files)]) empty += Object.values(o).filter(v => !v).length;
  console.log(`${seen.size} strings, ${empty} without a translation`);
}

/* ---- checks on one translation ---- */
const BANNED = /संगणक|अनुप्रयोग|बीजक|अंतरजाल|निःशुल्क|नि:शुल्क|उपयोगकर्ता|मुद्रण|प्राक्कलन|प्रभार्य|वर्गफुट|वर्ग फुट|काँच|पाँच|यहाँ|फ़|साइज(?!़)|ब्राउजर|ऐप|विंडोज|सॉफ़्टवेयर/;
const marks = s => (s.match(/<\/?\d+\/?>/g) || []).sort().join('');
const numbers = s => (s.replace(/<\/?\d+\/?>/g, ' ').match(/\d[\d,.]*\d|\d/g) || []).sort().join(' ');
function problems(en, hi) {
  const p = [];
  if (marks(en) !== marks(hi)) p.push('different tags');
  let open = []; for (const m of hi.matchAll(/<(\/?)(\d+)(\/?)>/g)) { if (m[3]) continue; if (!m[1]) open.push(m[2]); else if (open.pop() !== m[2]) { p.push('tags cross'); break; } }
  if (numbers(en) !== numbers(hi)) p.push(`numbers: ${numbers(en)} / ${numbers(hi)}`);
  if ((en.match(/<\/?[a-z]+>/g) || []).sort().join() !== (hi.match(/<\/?[a-z]+>/g) || []).sort().join()) p.push('different HTML tags');
  if (/[०-९]/.test(hi)) p.push('Hindi digits');
  const bad = hi.match(BANNED); if (bad) p.push(`word not in the style guide: ${bad[0]}`);
  if (/[—–;]/.test(hi)) p.push('dash or semicolon');
  if (/[\u200b\ufeff]/.test(hi)) p.push('invisible character');
  return p;
}

/* ---- the menu bar and the footer must be the same on all pages ---- */
function frameProblems() {
  const p = [], first = {};
  for (const f of pages) {
    const $ = cheerio.load(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    $('.nav [aria-current="page"]').removeAttr('aria-current');
    $('.nav .lang a').removeAttr('href');
    const same = (what, sel) => {
      const html = squash($.html($(sel))); first[what] ??= { f, html };
      if (!html) p.push(`${f}: no ${what}`); else if (html !== first[what].html) p.push(`${f}: the ${what} is different from ${first[what].f}`);
    };
    same('footer', 'footer'); same('logo', '.nav .brand-mark'); same('language switch', '.nav .lang'); same('bar button', '.nav .nav-end .nav-cta');
    if (f !== 'index.html') same('menu bar', '.nav'); // the landing page has links to its own sections
  }
  return p;
}

/* ---- build ---- */
async function build(check, draft) {
  const resources = { hi: Object.fromEntries(['common', ...pages.map(ns)].map(n => [n, readLocale(n)])) };
  await i18next.init({
    lng: 'hi', fallbackLng: false, resources, ns: Object.keys(resources.hi), defaultNS: 'common',
    keySeparator: false, nsSeparator: false, returnEmptyString: false, interpolation: { prefix: '{{{{', suffix: '}}}}', escapeValue: false },
  });
  const errors = frameProblems(); const out = {};
  for (const f of pages) {
    const $ = translatePage(f, raw => {
      const k = squash(raw).trim();
      if (!i18next.exists(k, { ns: [ns(f), 'common'] }) || !(resources.hi[ns(f)][k] || resources.hi.common[k])) { errors.push(`${f}: no translation: ${k.slice(0, 90)}`); return k; }
      const hi = i18next.t(k, { ns: [ns(f), 'common'] });
      problems(k, hi).forEach(p => errors.push(`${f}: ${p}: ${k.slice(0, 80)}`));
      return hi.replace(/ →/g, '\u00a0→'); // an arrow stays with its word
    });
    localizeLinks($);
    if (LEGAL.has(f)) $('article.article').prepend(legalNote(f));
    out[f] = $.html().replace(/^<!doctype html>/i, '<!doctype html>\n<!-- Generated file. Change the English page or i18n/locales/hi, then run "npm run build" in i18n. -->');
  }
  if (errors.length && !draft) { console.error([...new Set(errors)].join('\n')); console.error(`\n${new Set(errors).size} problems. No file was written.`); process.exit(1); }
  const stale = pages.filter(f => { const p = path.join(OUT, f); return !fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== out[f]; });
  if (check) { if (stale.length) { console.error('Not up to date: ' + stale.join(', ')); process.exit(1); } console.log('OK: /hi is up to date'); return; }
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of pages) fs.writeFileSync(path.join(OUT, f), out[f]);
  console.log(`${pages.length} Hindi pages written, ${stale.length} changed`);
}

/* ---- lint one or more locale files, for a translator ---- */
function lint(names) {
  let bad = 0;
  for (const n of names) for (const [k, v] of Object.entries(readLocale(n))) for (const p of v ? problems(k, v) : ['empty']) { bad++; console.log(`${n}: ${p}\n   EN ${k}\n   HI ${v}`); }
  console.log(bad ? `${bad} problems` : 'OK');
}

if (MODE === '--extract') extract();
else if (MODE === '--lint') lint(process.argv.slice(3)); else await build(MODE === '--check', MODE === '--draft');
