import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { renderRules } from '../scripts/make-rules.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
// The folder that is published: nothing outside it is served.
const ROOT = join(REPO, 'public');
const PAGES = ['index.html', 'privacy.html', 'license.html', 'changelog.html', 'laws.html', 'rules.html', 'accessibility.html', '404.html'];

function load(page) {
  return new JSDOM(readFileSync(join(ROOT, page), 'utf8')).window.document;
}

const isExternal = (value) => /^(https?:|mailto:|tel:)/.test(value);

describe.each(PAGES)('%s', (page) => {
  const doc = load(page);

  it('has a language, a title, a description and a skip link first', () => {
    expect(doc.documentElement.getAttribute('lang')).toBe('en');
    expect(doc.title.trim().length).toBeGreaterThan(5);
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')?.length).toBeGreaterThan(20);
    const firstLink = doc.querySelector('a');
    expect(firstLink?.getAttribute('class')).toContain('skip');
    expect(firstLink?.getAttribute('href')).toBe('#main');
    expect(doc.getElementById('main')).not.toBeNull();
  });

  it('follows the title pattern and the author tag of bereg.dev', () => {
    expect(doc.title.endsWith(' | Konstantin Beregovoy'), doc.title).toBe(true);
    expect(doc.querySelector('meta[name="author"]')?.getAttribute('content')).toBe('Konstantin Beregovoy');
    expect(doc.querySelector('meta[name="robots"]')).not.toBeNull();
  });

  it('has the footer of bereg.dev: copyright, LinkedIn and GitHub of the author, and a link to the main site', () => {
    const footer = doc.querySelector('footer.site-footer');
    expect(footer?.textContent).toContain('© 2026 Konstantin Beregovoy');
    const links = Object.fromEntries([...footer.querySelectorAll('a')].map((a) => [a.textContent.trim(), a]));
    expect(links['LinkedIn']?.getAttribute('href')).toBe('https://www.linkedin.com/in/konstantin-beregovoy/');
    expect(links['GitHub']?.getAttribute('href')).toBe('https://github.com/KonstantinBeregovoy');
    expect(links['LinkedIn']?.getAttribute('rel')?.split(' ')).toContain('me');
    expect(links['GitHub']?.getAttribute('rel')?.split(' ')).toContain('me');
    expect(links['bereg.dev']?.getAttribute('href')).toBe('https://bereg.dev');
  });

  it('has exactly one h1 and no skipped heading levels', () => {
    const levels = [...doc.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => Number(h.tagName[1]));
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    levels.reduce((previous, level) => {
      expect(level, `heading level jumps from ${previous} to ${level}`).toBeLessThanOrEqual(previous + 1);
      return level;
    }, 1);
  });

  it('points every local link, image and stylesheet at an existing file', () => {
    const values = [
      ...[...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
      ...[...doc.querySelectorAll('link[href]')].map((l) => l.getAttribute('href')),
      ...[...doc.querySelectorAll('img[src]')].map((i) => i.getAttribute('src')),
      ...[...doc.querySelectorAll('img[srcset]')].flatMap((i) =>
        i.getAttribute('srcset').split(',').map((part) => part.trim().split(/\s+/)[0])),
    ];
    for (const value of values) {
      if (isExternal(value) || value.startsWith('#')) continue;
      const file = (value.split('#')[0] || 'index.html').replace(/^\//, '');
      const target = file === './' || file === '' ? 'index.html' : file;
      expect(existsSync(join(ROOT, target)), `${page}: ${value}`).toBe(true);
    }
  });

  it('has a target for every in-page anchor', () => {
    for (const a of doc.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1);
      expect(doc.getElementById(id), `${page}: #${id}`).not.toBeNull();
    }
  });

  it('gives every image an alt attribute, and real images a size', () => {
    for (const img of doc.querySelectorAll('img')) {
      expect(img.hasAttribute('alt'), img.getAttribute('src')).toBe(true);
      expect(img.getAttribute('width'), img.getAttribute('src')).toBeTruthy();
      expect(img.getAttribute('height'), img.getAttribute('src')).toBeTruthy();
      if (img.getAttribute('alt') !== '') {
        expect(img.getAttribute('alt').length, img.getAttribute('src')).toBeGreaterThan(20);
      }
    }
  });

  it('has no scripts, no inline styles and no external resources (the Content Security Policy forbids them)', () => {
    // The only allowed script is a JSON-LD data block: the browser never runs it.
    const scripts = [...doc.querySelectorAll('script')];
    expect(scripts.every((script) => script.getAttribute('type') === 'application/ld+json' && !script.hasAttribute('src'))).toBe(true);
    expect(doc.querySelectorAll('style')).toHaveLength(0);
    expect(doc.querySelectorAll('[style]')).toHaveLength(0);
    for (const el of doc.querySelectorAll('link[href], img[src]')) {
      if (el.getAttribute('rel') === 'canonical') continue;
      expect(isExternal(el.getAttribute('href') ?? el.getAttribute('src') ?? ''), page).toBe(false);
    }
  });

  it('opens every link to another site in a new tab, without giving the new page a handle on this one', () => {
    const external = [...doc.querySelectorAll('a[href]')].filter((a) => /^https?:/.test(a.getAttribute('href')));
    expect(external.length).toBeGreaterThan(0);
    for (const a of external) {
      expect(a.getAttribute('target'), a.outerHTML).toBe('_blank');
      expect(a.getAttribute('rel').split(/\s+/), a.outerHTML).toContain('noopener');
    }
  });

  it('keeps links on the same site and in-page anchors in the same tab', () => {
    const local = [...doc.querySelectorAll('a[href]')].filter((a) => !isExternal(a.getAttribute('href')));
    for (const a of local) expect(a.hasAttribute('target'), a.outerHTML).toBe(false);
  });

  it('keeps the project language English', () => {
    expect(readFileSync(join(ROOT, page), 'utf8')).not.toMatch(/[Ѐ-ӿ]/);
  });
});

describe('license and privacy pages', () => {
  it('shows the same text as LICENSE on the license page', () => {
    const license = readFileSync(join(REPO, 'LICENSE'), 'utf8').trim();
    const shown = load('license.html').querySelector('.legal pre')?.textContent?.trim();
    expect(shown).toBe(license);
    expect(license).toContain('MIT License');
    expect(license).toContain('Copyright (c) 2026 Konstantin Beregovoy');
  });

  it('links the license page from the home page', () => {
    const hrefs = [...load('index.html').querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('license.html');
    expect(hrefs).toContain('privacy.html');
  });

  it('names the three permissions and the saved settings in the privacy policy', () => {
    const text = load('privacy.html').body.textContent;
    for (const word of ['activeTab', 'scripting', 'storage', 'role filter', 'AAA']) {
      expect(text, word).toContain(word);
    }
    expect(text).toContain('collects nothing and sends nothing');
  });

  it('says what happens to the number of issues on the icon, and when the policy was updated', () => {
    const text = load('privacy.html').body.textContent.replace(/\s+/g, ' ');
    expect(text).toContain('Number on the icon. After a check, the extension shows on its icon for that tab the number of elements with issues');
    expect(text).toContain('The extension does not save it and does not send it anywhere.');
    expect(text).toContain('Last updated: 25 December 2026');
  });

  it('tells what is kept: the last result of a tab in memory, and the number or mark on the icon', () => {
    const text = load('privacy.html').querySelector('main')?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Last result of a tab.');
    expect(text).toContain('storage.session');
    expect(text).not.toContain('chrome.storage');
    expect(text).toMatch(/removed when the tab loads another page, when the tab is closed and when the browser is closed/);
    expect(text).toContain('Previous check of a tab.');
    expect(text).toMatch(/It is removed when the tab is closed and when the browser is closed/);
    expect(text).toContain('Number on the icon.');
    expect(text).toMatch(/yellow mark/);
    expect(text).toContain('Ticks of “Check by hand”.');
    expect(text).toContain('Saved files.');
    expect(text).not.toMatch(/are not sent anywhere and\s+are not stored/);
  });

  it('says on the home page that the last result of a tab is kept in memory only', () => {
    const text = load('index.html').querySelector('#privacy')?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('the last result of a tab is kept in memory only, until the page changes or the tab is closed');
    expect(text).toContain('keeps the last result of a tab in memory until the page changes');
    expect(text).toContain('and the last check and the ticks of your manual checklist until the tab is closed');
  });

  it('covers both stores in the privacy policy', () => {
    const text = load('privacy.html').querySelector('main')?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Plain A11y for Chrome (Chrome Web Store) and Plain A11y for Firefox (addons.mozilla.org)');
    expect(text).toContain('data_collection_permissions is none');
  });

  it('gives a contact address in the privacy policy', () => {
    const mail = load('privacy.html').querySelector('a[href^="mailto:"]');
    expect(mail?.getAttribute('href')).toBe('mailto:contact@bereg.dev');
  });
});

describe('site files', () => {
  it('has a strict Content Security Policy that allows only the site itself', () => {
    const headers = readFileSync(join(ROOT, '_headers'), 'utf8');
    expect(headers).toContain("default-src 'none'");
    expect(headers).toContain("style-src 'self'");
    expect(headers).toContain("font-src 'self'");
    expect(headers).not.toContain('unsafe-inline');
    expect(headers).not.toContain('unsafe-eval');
    expect(headers).toContain('Strict-Transport-Security');
  });

  it('ships the images the pages use', () => {
    expect(readdirSync(join(ROOT, 'assets')).filter((name) => name.endsWith('.webp')).length).toBeGreaterThanOrEqual(12);
  });

  it('uses Bereg DS: the pinned version, copied from the package, and linked before the site styles on every page', () => {
    const pinned = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')).devDependencies['bereg-ds'];
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readFileSync(join(ROOT, 'ds', 'VERSION'), 'utf8').trim()).toBe(pinned);
    const files = ['fonts', 'tokens', 'base', 'components'];
    for (const file of files) {
      const copy = readFileSync(join(ROOT, 'ds', 'css', `${file}.css`), 'utf8');
      const original = join(REPO, 'node_modules', 'bereg-ds', 'dist', 'css', `${file}.css`);
      if (existsSync(original)) expect(copy, `${file}.css is not the copy of the package; run npm run ds`).toBe(readFileSync(original, 'utf8'));
    }
    for (const page of PAGES) {
      const prefix = page === '404.html' ? '/' : '';
      const sheets = [...load(page).querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href'));
      expect(sheets, page).toEqual([...files.map((file) => `${prefix}ds/css/${file}.css`), `${prefix}style.css`]);
      expect(load(page).body.classList.contains('page'), page).toBe(true);
    }
  });

  it('keeps every color and size of the site styles in DS tokens, and keeps focus, reduced motion and forced colors', () => {
    const css = readFileSync(join(ROOT, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css.match(/#[0-9a-f]{3,8}\b/gi) ?? [], 'hex colors').toEqual(['#000', '#000']);
    expect(css).not.toMatch(/--prim-/);
    expect(css).not.toMatch(/font-size:\s*\d+px/);
    const tokens = readFileSync(join(ROOT, 'ds', 'css', 'tokens.css'), 'utf8');
    for (const token of ['--bg:', '--surface:', '--text:', '--muted:', '--line-strong:', '--accent:', '--focus:']) expect(tokens, token).toContain(token);
    const base = readFileSync(join(ROOT, 'ds', 'css', 'base.css'), 'utf8');
    expect(base).toContain(':focus-visible');
    expect(base).toContain('prefers-reduced-motion');
    expect(css).toContain('forced-colors');
  });

  it('serves the fonts from the site itself, with the license next to them', () => {
    const css = readFileSync(join(ROOT, 'ds', 'css', 'fonts.css'), 'utf8');
    for (const url of css.matchAll(/url\('([^']+)'\)/g)) {
      expect(url[1].startsWith('http'), url[1]).toBe(false);
      expect(existsSync(join(ROOT, 'ds', 'css', url[1])), url[1]).toBe(true);
    }
    expect(readFileSync(join(ROOT, 'ds', 'fonts', 'OFL.txt'), 'utf8')).toContain('SIL OPEN FONT LICENSE');
    expect(readFileSync(join(ROOT, 'ds', 'LICENSE'), 'utf8')).toContain('MIT License');
  });

  it('publishes only the public folder on Cloudflare', () => {
    const config = readFileSync(join(REPO, 'wrangler.jsonc'), 'utf8');
    expect(config).toContain('"directory": "./public"');
    expect(config).toContain('"not_found_handling": "404-page"');
    expect(existsSync(join(ROOT, '404.html'))).toBe(true);
  });
});

const STORE = 'https://chromewebstore.google.com/detail/plain-a11y/cnldihaficjignkhpgodanceilllbjfb';
const FIREFOX_STORE = 'https://addons.mozilla.org/en-US/firefox/addon/plain-a11y/';

describe('changelog page', () => {
  const doc = load('changelog.html');
  const versions = [...doc.querySelectorAll('article h2')].map((h) => ({
    title: h.textContent.trim(),
    // The date line is the paragraph right after the heading.
    meta: h.nextElementSibling,
  }));

  it('lists the versions newest first, each with its number in the heading', () => {
    const numbers = versions.map((v) => v.title.match(/^Version (\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number));
    expect(numbers.every(Boolean), versions.map((v) => v.title).join(' | ')).toBe(true);
    expect(numbers.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < numbers.length; i += 1) {
      const [a, b] = [numbers[i - 1], numbers[i]];
      const newer = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
      expect(newer, `${versions[i - 1].title} must come before ${versions[i].title}`).toBeGreaterThan(0);
    }
  });

  it('dates every released version with a real date, and marks a version that is not released yet', () => {
    for (const { title, meta } of versions) {
      const time = meta?.querySelector('time');
      if (time) {
        const date = time.getAttribute('datetime') ?? '';
        expect(date, title).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10), title).toBe(date);
        expect(new Date(date).getTime(), title).toBeLessThanOrEqual(Date.now());
      } else {
        expect(meta?.textContent, title).toMatch(/^\s*Under review\s*$/);
      }
    }
  });

  it('records the launch of the base version as 0.1.0, on 30 October 2026', () => {
    const first = versions.at(-1);
    expect(first.title).toBe('Version 0.1.0: launch of the base version');
    expect(first.meta.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-30');
  });

  it('groups the changes under Added, Changed and Privacy and links the privacy policy and the full list', () => {
    const groups = [...doc.querySelectorAll('article h3')].map((h) => h.textContent.trim());
    expect(groups.every((g) => ['Added', 'Changed', 'Privacy'].includes(g)), groups.join(', ')).toBe(true);
    const hrefs = [...doc.querySelectorAll('article a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('privacy.html');
    expect(hrefs).toContain('https://github.com/KonstantinBeregovoy/plain-a11y/blob/main/CHANGELOG.md');
  });

  it('is linked from the navigation and the footer of every page', () => {
    for (const page of PAGES) {
      const links = [...load(page).querySelectorAll('nav a, footer a')].filter((a) => a.textContent.trim() === 'Changelog');
      expect(links, page).toHaveLength(2);
    }
  });
});

describe('visit counting is disclosed and the policy allows only that', () => {
  it('allows only the Cloudflare Web Analytics script and reports to the site itself, on top of the strict policy', () => {
    const csp = /Content-Security-Policy: (.+)/.exec(readFileSync(join(ROOT, '_headers'), 'utf8'))[1];
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('script-src https://static.cloudflareinsights.com;');
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
    expect(csp.match(/https:\/\/[a-z.]+/g)).toEqual(['https://static.cloudflareinsights.com']);
  });

  it('tells the visitor about the counting on every page and in the privacy policy', () => {
    for (const page of PAGES) {
      const text = load(page).querySelector('.site-note')?.textContent ?? '';
      expect(text, page).toContain('Cloudflare Web Analytics');
      expect(text, page).not.toMatch(/no analytics/i);
    }
    const policy = load('privacy.html').body.textContent.replace(/\s+/g, ' ');
    expect(policy).toContain('counts visits with Cloudflare Web Analytics');
    expect(policy).toContain('The extension itself collects nothing and sends nothing');
  });
});

describe('Claude Code plugin section', () => {
  const doc = load('index.html');
  const section = doc.querySelector('#claude-code');

  it('comes after the Install section, with the two install commands of the plugin', () => {
    expect(section).not.toBeNull();
    expect(doc.querySelector('#install ~ #claude-code')).toBe(section);
    expect(section?.querySelector('pre code')?.textContent).toBe(
      'claude plugin marketplace add KonstantinBeregovoy/plain-a11y\nclaude plugin install plain-a11y@plain-a11y',
    );
  });

  it('says what the plugin needs and that it sends nothing, and links its folder in the repository', () => {
    const text = section?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('npx playwright install chromium');
    expect(text).toContain('sends the results nowhere');
    expect(text).toContain('/plain-a11y:check-accessibility');
    const hrefs = [...(section?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://github.com/KonstantinBeregovoy/plain-a11y/tree/main/plugin/plain-a11y');
  });

  it('is named for AI assistants in llms.txt', () => {
    const llms = readFileSync(join(ROOT, 'llms.txt'), 'utf8');
    expect(llms).toContain('claude plugin install plain-a11y@plain-a11y');
  });
});

describe('install section', () => {
  const doc = load('index.html');

  it('tells how to get the source: a clone command and a link to the public repository', () => {
    const code = doc.querySelector('#install pre code')?.textContent ?? '';
    expect(code).toContain('git clone https://github.com/KonstantinBeregovoy/plain-a11y.git');
    expect(code.indexOf('git clone')).toBeLessThan(code.indexOf('npm install'));
    const hrefs = [...doc.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://github.com/KonstantinBeregovoy/plain-a11y');
  });

  it('sends people to the Chrome Web Store first: the main button and the Install section', () => {
    const hrefs = [...doc.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(doc.querySelector('a.btn.btn-primary')?.getAttribute('href')).toBe(STORE);
    expect(doc.querySelector('a.btn.btn-primary')?.textContent.trim()).toBe('Add to Chrome');
    expect([...doc.querySelectorAll('#install a')].map((a) => a.getAttribute('href'))).toContain(STORE);
    expect(hrefs.filter((href) => href === STORE).length).toBeGreaterThanOrEqual(3);
    expect(doc.querySelector('#build-from-source')?.tagName).toBe('H3');
    expect(doc.querySelector('a[href="#build-from-source"]')).not.toBeNull();
  });

  it('offers Firefox next to Chrome: a second main button, a link in the Install section, the store address for search engines and AI assistants', () => {
    const buttons = [...doc.querySelectorAll('a.btn.btn-primary')].map((a) => [a.getAttribute('href'), a.textContent.trim()]);
    expect(buttons).toEqual([[STORE, 'Add to Chrome'], [FIREFOX_STORE, 'Add to Firefox']]);
    expect([...doc.querySelectorAll('#install a')].map((a) => a.getAttribute('href'))).toContain(FIREFOX_STORE);
    expect(readFileSync(join(ROOT, 'llms.txt'), 'utf8')).toContain(FIREFOX_STORE);
  });

  it('says how to install and open the extension in Firefox for Android', () => {
    const install = doc.querySelector('#install')?.textContent ?? '';
    expect(install).toContain('Firefox for Android version 142 or newer');
    expect(install).toContain('In Firefox for Android, open the browser menu, then Extensions, then Plain A11y.');
    expect(readFileSync(join(ROOT, 'llms.txt'), 'utf8')).toContain('Firefox for Android, version 142 or newer');
  });

  it('no longer says that Firefox is only planned, anywhere on the home page or in the structured data', () => {
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
    expect(html).not.toMatch(/Firefox is planned/i);
    const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
    const app = data['@graph'].find((item) => item['@type'] === 'SoftwareApplication');
    expect(app.operatingSystem).toContain('Firefox');
    expect(app.description).toContain('Chrome and Firefox');
    const faq = data['@graph'].find((item) => item['@type'] === 'FAQPage');
    const answer = faq.mainEntity.find((q) => q.name === 'Which browsers and languages?').acceptedAnswer.text;
    expect(answer).toContain('Firefox for desktop (version 140 or newer)');
    expect(answer).toContain('Firefox for Android (version 142 or newer)');
    expect(app.browserRequirements).toContain('Firefox for Android 142 or newer');
    expect(doc.querySelector('details:last-of-type p')?.textContent).toBe(answer);
  });

  it('says nothing is coming soon any more', () => {
    expect(readFileSync(join(ROOT, 'index.html'), 'utf8')).not.toMatch(/coming soon/i);
  });

  it('gives the store address to search engines and to AI assistants', () => {
    const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
    expect(data['@graph'].find((item) => item['@type'] === 'SoftwareApplication').installUrl).toBe(STORE);
    expect(readFileSync(join(ROOT, 'llms.txt'), 'utf8')).toContain(STORE);
  });

  it('has no leftover placeholder comments', () => {
    expect(readFileSync(join(ROOT, 'index.html'), 'utf8')).not.toMatch(/<!--[^>]*(Add|TODO|once it is public)/i);
  });
});

const SITE = 'https://a11y-ext.bereg.dev';
const INDEXED = {
  'index.html': '/',
  'privacy.html': '/privacy',
  'license.html': '/license',
  'changelog.html': '/changelog',
  'laws.html': '/laws',
  'rules.html': '/rules',
  'accessibility.html': '/accessibility',
};

describe.each(Object.entries(INDEXED))('search and sharing data of %s', (page, path) => {
  const doc = load(page);
  const meta = (selector) => doc.querySelector(selector)?.getAttribute('content');

  it('has an absolute canonical address that matches the address the site serves', () => {
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(SITE + path);
  });

  it('has Open Graph and Twitter card data that repeats the title, the description and the address', () => {
    expect(meta('meta[property="og:type"]')).toBe('website');
    expect(meta('meta[property="og:site_name"]')).toBe('Plain A11y');
    expect(meta('meta[property="og:title"]')).toBe(doc.title);
    expect(meta('meta[property="og:description"]')).toBe(meta('meta[name="description"]'));
    expect(meta('meta[property="og:url"]')).toBe(SITE + path);
    expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  });

  it('shares a real 1200x630 image with a text description', () => {
    expect(meta('meta[property="og:image"]')).toBe(`${SITE}/assets/og.png`);
    expect(meta('meta[property="og:image:width"]')).toBe('1200');
    expect(meta('meta[property="og:image:height"]')).toBe('630');
    expect(meta('meta[property="og:image:alt"]')?.length).toBeGreaterThan(20);
    const png = readFileSync(join(ROOT, 'assets', 'og.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('points at the favicon and the touch icon, and the files exist', () => {
    const hrefs = [...doc.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')].map((l) => l.getAttribute('href'));
    expect(hrefs).toEqual(expect.arrayContaining(['favicon.ico', 'apple-touch-icon.png']));
    expect(existsSync(join(ROOT, 'favicon.ico'))).toBe(true);
    expect(existsSync(join(ROOT, 'apple-touch-icon.png'))).toBe(true);
  });
});

describe('structured data of the home page', () => {
  const doc = load('index.html');
  const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]')?.textContent ?? 'null');
  const byType = (type) => data['@graph'].find((item) => item['@type'] === type);

  it('describes the app as free, with the author, and without a rating or review that does not exist', () => {
    expect(data['@context']).toBe('https://schema.org');
    const app = byType('SoftwareApplication');
    expect(app.name).toBe('Plain A11y');
    expect(app.offers.price).toBe('0');
    expect(app.description).toBe(doc.querySelector('meta[name="description"]').getAttribute('content'));
    expect(byType('Person').name).toBe('Konstantin Beregovoy');
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|review/i);
  });

  it('repeats the visible questions and answers of the page, word for word', () => {
    const visible = [...doc.querySelectorAll('#faq details')].map((d) => [
      d.querySelector('summary').textContent.trim(),
      d.querySelector('p').textContent.replace(/\s+/g, ' ').trim(),
    ]);
    const marked = byType('FAQPage').mainEntity.map((q) => [q.name, q.acceptedAnswer.text]);
    expect(visible.length).toBeGreaterThan(2);
    expect(marked).toEqual(visible);
  });
});

describe('files for crawlers', () => {
  it('lists exactly the indexable pages in the sitemap, with their canonical addresses', () => {
    const xml = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual(Object.values(INDEXED).map((path) => SITE + path));
  });

  it('points robots.txt at the sitemap and does not block anything', () => {
    const robots = readFileSync(join(ROOT, 'robots.txt'), 'utf8');
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(robots).not.toMatch(/Disallow:\s*\//);
  });

  it('has llms.txt with a summary, the honest limit and links to the real pages', () => {
    const text = readFileSync(join(ROOT, 'llms.txt'), 'utf8');
    expect(text.startsWith('# Plain A11y')).toBe(true);
    expect(text).toContain('does not mean a page is accessible');
    for (const path of Object.values(INDEXED)) expect(text).toContain(SITE + path);
  });

  it('has security.txt with a contact and an expiry date that is still ahead', () => {
    const text = readFileSync(join(ROOT, '.well-known', 'security.txt'), 'utf8');
    expect(text).toContain('Contact: mailto:contact@bereg.dev');
    const expires = /^Expires: (.+)$/m.exec(text)?.[1];
    expect(new Date(expires).getTime()).toBeGreaterThan(Date.now());
  });

  it('keeps the 404 page out of the index', () => {
    const doc = load('404.html');
    expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
    expect(doc.querySelector('link[rel="canonical"]')).toBeNull();
  });
});

describe('laws page', () => {
  const doc = load('laws.html');
  const text = doc.body.textContent.replace(/\s+/g, ' ');

  it('is dated and says that it is not legal advice', () => {
    expect(doc.querySelector('article time')?.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(text).toContain('not legal advice');
  });

  it('links every law in the summary table to its own section, and every section to an official source', () => {
    const rows = [...doc.querySelectorAll('table tbody tr')];
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const row of rows) {
      const id = row.querySelector('a')?.getAttribute('href')?.slice(1);
      const heading = id ? doc.getElementById(id) : null;
      expect(heading?.tagName, id).toBe('H3');
      let next = heading.nextElementSibling;
      const links = [];
      while (next && !/^H[23]$/.test(next.tagName)) {
        links.push(...[...next.querySelectorAll('a')].map((a) => a.getAttribute('href')));
        next = next.nextElementSibling;
      }
      expect(links.some((href) => /^https:\/\//.test(href)), id).toBe(true);
    }
  });

  it('gives the table a caption and column headers, in a region that can be scrolled with the keyboard', () => {
    const region = doc.querySelector('.table');
    expect(region?.getAttribute('role')).toBe('region');
    expect(region?.getAttribute('tabindex')).toBe('0');
    expect(doc.getElementById(region.getAttribute('aria-labelledby'))?.tagName).toBe('CAPTION');
    expect([...doc.querySelectorAll('thead th')].every((th) => th.getAttribute('scope') === 'col')).toBe(true);
  });

  it('says that no tool can prove that a site meets a law', () => {
    expect(text).toContain('No tool can say that a website meets a law');
  });
});

describe('rules page', () => {
  const html = readFileSync(join(ROOT, 'rules.html'), 'utf8');
  const data = JSON.parse(readFileSync(join(REPO, 'data', 'rules.json'), 'utf8'));
  const doc = load('rules.html');
  const clean = (el) => el?.textContent.replace(/\s+/g, ' ').trim();
  const headings = [...doc.querySelectorAll('article h3')];
  /** The facts of a rule as the page shows them: the name of a fact and its values. */
  const facts = (heading) =>
    Object.fromEntries(
      [...heading.nextElementSibling.nextElementSibling.querySelectorAll('div')].map((row) => [
        clean(row.querySelector('dt')),
        [...row.querySelectorAll('dd')].map(clean),
      ]),
    );

  it('is what the script makes from data/rules.json (after a change: npm run rules)', () => {
    expect(html === renderRules(data), 'public/rules.html is older than data/rules.json or the script; run npm run rules').toBe(true);
  });

  it('has the same header and footer as the other pages', () => {
    const other = load('privacy.html');
    for (const selector of ['header.site-header', 'footer.site-footer']) {
      expect(clean(doc.querySelector(selector))).toBe(clean(other.querySelector(selector)));
      const hrefs = (page) => [...page.querySelectorAll(`${selector} a`)].map((a) => a.getAttribute('href'));
      expect(hrefs(doc)).toEqual(hrefs(other));
    }
  });

  it('has all 110 rules once, each with its id as the anchor, and no id twice on the page', () => {
    expect(data.rules).toHaveLength(110);
    expect(headings.map((h) => h.id).sort()).toEqual(data.rules.map((rule) => rule.id).sort());
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('shows the words of the data, the role and the part of the result for every rule', () => {
    const roles = { design: 'Design', content: 'Content', code: 'Code' };
    const results = { issue: 'Issues', review: 'Needs manual review', aaa: 'AAA recommendations' };
    for (const rule of data.rules) {
      const heading = doc.getElementById(rule.id);
      expect(clean(heading), rule.id).toBe(rule.title);
      const shown = facts(heading);
      expect(shown['Who is affected'], rule.id).toEqual([rule.whoIsAffected]);
      expect(shown['How to fix'], rule.id).toEqual([rule.howToFix]);
      expect(shown['Whose task'], rule.id).toEqual([roles[rule.role]]);
      expect(shown['In the result'], rule.id).toEqual([results[rule.group]]);
      expect(shown['WCAG 2.2'].map((text) => text.split(' ')[0]), rule.id).toEqual(rule.wcag.length === 0 ? ['No'] : rule.wcag);
      const name = heading.nextElementSibling;
      expect(name.querySelector('a').getAttribute('href'), rule.id).toBe(`#${rule.id}`);
      expect(name.textContent.includes('our own check'), rule.id).toBe(rule.own);
    }
  });

  it('puts every rule under the principle of its first criterion, or in the group without one', () => {
    const digits = { perceivable: '1', operable: '2', understandable: '3', robust: '4', 'no-criterion': undefined };
    let group = null;
    const seen = [];
    for (const el of doc.querySelectorAll('article h2, article h3')) {
      if (el.tagName === 'H2') {
        group = el.id;
        if (group !== 'contents') seen.push(group);
      } else {
        expect(data.rules.find((rule) => rule.id === el.id).wcag[0]?.[0], el.id).toBe(digits[group]);
      }
    }
    expect(seen).toEqual(Object.keys(digits));
  });

  it('lists every group and every rule in the contents, in the order of the page, with the right numbers', () => {
    const contents = doc.querySelector('nav[aria-labelledby="contents"]');
    const targets = [...contents.querySelectorAll('a')].map((a) => a.getAttribute('href').slice(1));
    const order = [...doc.querySelectorAll('article h2, article h3')].map((h) => h.id).filter((id) => id !== 'contents');
    expect(targets).toEqual(order);
    for (const details of contents.querySelectorAll('details')) {
      expect(clean(details.querySelector('summary'))).toMatch(new RegExp(`^${details.querySelectorAll('a').length} rules: `));
    }
  });

  it('names the same A and AA criteria as the coverage on the home page', () => {
    const onHome = [...load('index.html').querySelectorAll('#coverage ~ details .columns ul')[0].children].map(clean);
    const onPage = new Set(
      [...doc.querySelectorAll('dl.rule dd a')].filter((a) => /level AA?$/.test(clean(a.parentElement))).map(clean),
    );
    expect(onHome).toHaveLength(25);
    expect([...onPage].sort()).toEqual([...onHome].sort());
  });

  it('says that an empty result does not mean that a page is accessible, and which version it describes', () => {
    expect(clean(doc.querySelector('article'))).toContain('an empty result does not mean that a page is accessible');
    expect(data.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(clean(doc.querySelector('article .meta'))).toBe(`Plain A11y ${data.version} · 110 rules`);
  });

  it('is linked from the home page next to the number of rules', () => {
    const fact = [...load('index.html').querySelectorAll('.facts li')].find((li) => li.querySelector('a[href="rules.html"]'));
    expect(fact?.querySelector('strong')?.textContent).toBe(String(data.rules.length));
  });

  it('stops on a role, a criterion or a part of the result it does not know', () => {
    const [rule] = data.rules;
    for (const wrong of [{ role: 'legal' }, { wcag: ['1.2.9'] }, { group: 'other' }]) {
      expect(() => renderRules({ ...data, rules: [{ ...rule, ...wrong }] }), JSON.stringify(wrong)).toThrow(/Unknown/);
    }
  });
});

describe('accessibility statement', () => {
  const doc = load('accessibility.html');
  const text = doc.body.textContent.replace(/\s+/g, ' ');

  it('is dated, names the target and does not claim conformance', () => {
    expect(doc.querySelector('article time')?.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(text).toContain('aims to meet WCAG 2.2 at level AA');
    expect(text).toContain('It does not claim that it does');
  });

  it('has a result row for every page of the site', () => {
    const pages = [...doc.querySelectorAll('#results-caption ~ tbody th')].map((th) => th.textContent.trim());
    expect(pages).toEqual(['Home', 'Privacy', 'License', 'Changelog', 'Laws', 'Rules', 'Accessibility', 'Page not found']);
  });

  it('says how to report a problem', () => {
    expect([...doc.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toContain('mailto:contact@bereg.dev');
  });
});

describe('links to the new pages', () => {
  it('links the laws page, the rules page and the accessibility statement from the footer of every page', () => {
    for (const page of PAGES) {
      const names = [...load(page).querySelectorAll('footer a')].map((a) => a.textContent.trim());
      expect(names, page).toEqual(expect.arrayContaining(['Laws', 'Rules', 'Accessibility']));
    }
  });

  it('no longer says on the home page that the extension has no rules of its own, or that comparing checks is planned', () => {
    const text = load('index.html').body.textContent.replace(/\s+/g, ' ');
    expect(text).not.toContain('does not invent its own rules');
    expect(load('index.html').querySelector('#roadmap')?.textContent).not.toContain('Compare two checks');
  });
});

describe('design of the pages', () => {
  it('keeps five links in the main navigation, and marks the current page', () => {
    for (const page of PAGES) {
      const links = [...load(page).querySelectorAll('nav.site-nav a.nav-link')].map((a) => a.textContent.trim());
      expect(links, page).toEqual(['Features', 'How it works', 'Laws', 'Install', 'Changelog']);
    }
    expect(load('laws.html').querySelector('nav a[aria-current="page"]')?.textContent.trim()).toBe('Laws');
  });

  it('draws the grid with two empty elements hidden from screen readers, never with a pseudo-element on the page', () => {
    for (const page of PAGES) {
      const grids = [...load(page).querySelectorAll('.margin-grid')];
      expect(grids, page).toHaveLength(2);
      for (const grid of grids) {
        expect(grid.getAttribute('aria-hidden'), page).toBe('true');
        expect(grid.childNodes, page).toHaveLength(0);
      }
      expect(load(page).body.classList.contains('blueprint'), page).toBe(false);
    }
    expect(readFileSync(join(ROOT, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/body[^{]*::(before|after)/);
  });

  it('shows the same problem in a developer report and in Plain A11y, as text', () => {
    const figures = [...load('index.html').querySelectorAll('#before-after figure')];
    expect(figures.map((f) => f.querySelector('figcaption')?.textContent.trim())).toEqual(['A developer report', 'Plain A11y']);
    expect(figures.every((f) => f.querySelector('img') === null)).toBe(true);
  });

  it('counts the WCAG coverage the same way in the squares, the key and the lists', () => {
    const doc = load('index.html');
    const squares = [...doc.querySelectorAll('ul.coverage > li')];
    const filled = squares.filter((li) => li.classList.contains('auto')).length;
    expect(squares).toHaveLength(55);
    expect(doc.querySelector('ul.coverage')?.getAttribute('aria-hidden')).toBe('true');
    const [auto, person] = [...doc.querySelectorAll('#coverage ~ details .columns ul')].map((ul) => ul.children.length);
    expect([auto, person]).toEqual([filled, 55 - filled]);
    const key = doc.querySelector('.coverage-key')?.textContent.replace(/\s+/g, ' ');
    expect(key).toContain(`An automated check helps: ${filled}`);
    expect(key).toContain(`A person only: ${55 - filled}`);
  });
});
