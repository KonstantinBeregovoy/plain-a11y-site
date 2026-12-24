// Makes public/rules.html, the page with every rule of the extension, from data/rules.json.
// The data comes from the extension repository (`npm run site-rules` there), so do not edit it or the page by hand.
// Both files are committed, so the site still has no build step. Run after changing the data or this file:
//   npm run rules
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(repo, 'data', 'rules.json');
const PAGE = join(repo, 'public', 'rules.html');

// The success criteria the rules use: name, level and the name of the W3C page that explains it.
// Copied from https://www.w3.org/WAI/WCAG22/wcag.json on 23 December 2026.
const CRITERIA = {
  '1.1.1': ['Non-text Content', 'A', 'non-text-content'],
  '1.2.2': ['Captions (Prerecorded)', 'A', 'captions-prerecorded'],
  '1.3.1': ['Info and Relationships', 'A', 'info-and-relationships'],
  '1.3.5': ['Identify Input Purpose', 'AA', 'identify-input-purpose'],
  '1.4.1': ['Use of Color', 'A', 'use-of-color'],
  '1.4.2': ['Audio Control', 'A', 'audio-control'],
  '1.4.3': ['Contrast (Minimum)', 'AA', 'contrast-minimum'],
  '1.4.4': ['Resize Text', 'AA', 'resize-text'],
  '1.4.6': ['Contrast (Enhanced)', 'AAA', 'contrast-enhanced'],
  '1.4.11': ['Non-text Contrast', 'AA', 'non-text-contrast'],
  '1.4.12': ['Text Spacing', 'AA', 'text-spacing'],
  '2.1.1': ['Keyboard', 'A', 'keyboard'],
  '2.1.3': ['Keyboard (No Exception)', 'AAA', 'keyboard-no-exception'],
  '2.2.1': ['Timing Adjustable', 'A', 'timing-adjustable'],
  '2.2.2': ['Pause, Stop, Hide', 'A', 'pause-stop-hide'],
  '2.2.4': ['Interruptions', 'AAA', 'interruptions'],
  '2.3.3': ['Animation from Interactions', 'AAA', 'animation-from-interactions'],
  '2.4.1': ['Bypass Blocks', 'A', 'bypass-blocks'],
  '2.4.2': ['Page Titled', 'A', 'page-titled'],
  '2.4.4': ['Link Purpose (In Context)', 'A', 'link-purpose-in-context'],
  '2.4.7': ['Focus Visible', 'AA', 'focus-visible'],
  '2.4.9': ['Link Purpose (Link Only)', 'AAA', 'link-purpose-link-only'],
  '2.5.3': ['Label in Name', 'A', 'label-in-name'],
  '2.5.8': ['Target Size (Minimum)', 'AA', 'target-size-minimum'],
  '3.1.1': ['Language of Page', 'A', 'language-of-page'],
  '3.1.2': ['Language of Parts', 'AA', 'language-of-parts'],
  '3.2.5': ['Change on Request', 'AAA', 'change-on-request'],
  '3.3.1': ['Error Identification', 'A', 'error-identification'],
  '3.3.2': ['Labels or Instructions', 'A', 'labels-or-instructions'],
  '3.3.8': ['Accessible Authentication (Minimum)', 'AA', 'accessible-authentication-minimum'],
  '4.1.2': ['Name, Role, Value', 'A', 'name-role-value'],
};

// The four principles of WCAG, by the first digit of a criterion, and the rules without a criterion.
const GROUPS = [
  { digit: '1', id: 'perceivable', title: 'Perceivable', text: 'People can see, hear or otherwise notice everything on the page.' },
  { digit: '2', id: 'operable', title: 'Operable', text: 'People can use every part of the page, also without a mouse, and have enough time for it.' },
  { digit: '3', id: 'understandable', title: 'Understandable', text: 'People can understand the text and know what to enter in a form.' },
  { digit: '4', id: 'robust', title: 'Robust', text: 'Browsers and assistive technology, such as screen readers, can tell what each part is and what it does.' },
  {
    digit: null,
    id: 'no-criterion',
    title: 'No single WCAG criterion',
    text: 'The check does not tie these rules to one success criterion of WCAG. Most of them are best practices of axe-core.',
  },
];

const ROLES = { design: 'Design', content: 'Content', code: 'Code' };
const RESULTS = { issue: 'Issues', review: 'Needs manual review', aaa: 'AAA recommendations' };

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The value of a key, or an error: a new role, group or criterion must not reach the page as “undefined”. */
function known(table, key, what) {
  if (!Object.hasOwn(table, key)) throw new Error(`Unknown ${what}: ${key}. Add it to scripts/make-rules.mjs`);
  return table[key];
}

/** 1.4.3 comes before 1.4.11. */
function byCriterion(a, b) {
  const [x, y] = [a, b].map((rule) => (rule.wcag[0] ?? '0').split('.').map(Number));
  return x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0) || (x[2] ?? 0) - (y[2] ?? 0);
}

function criterion(number) {
  const [name, level, page] = known(CRITERIA, number, 'success criterion');
  return `<dd><a href="https://www.w3.org/WAI/WCAG22/Understanding/${page}.html" rel="noopener" target="_blank">${number} ${escape(name)}</a>, level ${level}</dd>`;
}

function ruleHtml(rule) {
  const wcag = rule.wcag.length === 0 ? ['<dd>No single criterion</dd>'] : rule.wcag.map(criterion);
  return `
          <h3 id="${rule.id}">${escape(rule.title)}</h3>
          <p class="meta"><a href="#${rule.id}">${rule.id}</a>${rule.own ? ' · our own check' : ''}</p>
          <dl class="rule">
            <div><dt>Who is affected</dt><dd>${escape(rule.whoIsAffected)}</dd></div>
            <div><dt>How to fix</dt><dd>${escape(rule.howToFix)}</dd></div>
            <div><dt>Whose task</dt><dd>${known(ROLES, rule.role, 'role')}</dd></div>
            <div><dt>WCAG 2.2</dt>${wcag.join('')}</div>
            <div><dt>In the result</dt><dd>${known(RESULTS, rule.group, 'part of the result')}</dd></div>
          </dl>`;
}

/** The whole page. The header and the footer are the same as on the other pages (the tests compare them). */
export function renderRules({ version, rules }) {
  const groups = GROUPS.map((group) => ({
    ...group,
    // The sort is stable: rules of one criterion stay in the order of the dictionary.
    rules: rules.filter((rule) => (rule.wcag[0]?.[0] ?? null) === group.digit).sort(byCriterion),
  }));
  const own = rules.filter((rule) => rule.own).length;
  const title = 'Accessibility rules: Plain A11y | Konstantin Beregovoy';
  const description = `All ${rules.length} accessibility rules that Plain A11y checks, in plain words: what is wrong, who is affected, how to fix it, whose task it is and which WCAG criterion it belongs to.`;

  const contents = groups
    .map(
      (group) => `
            <li>
              <a href="#${group.id}">${group.title}</a>
              <details>
                <summary>${group.rules.length} rules: ${group.title}</summary>
                <ul>
${group.rules.map((rule) => `                  <li><a href="#${rule.id}">${escape(rule.title)}</a></li>`).join('\n')}
                </ul>
              </details>
            </li>`,
    )
    .join('');

  const sections = groups
    .map(
      (group) => `
          <h2 id="${group.id}">${group.title}</h2>
          <p>${group.text}</p>
${group.rules.map(ruleHtml).join('\n')}

          <p><a href="#contents">Back to the contents</a></p>
`,
    )
    .join('');

  return `<!doctype html>
<!-- Made by scripts/make-rules.mjs from data/rules.json. Do not edit by hand: run npm run rules. -->
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="author" content="Konstantin Beregovoy" />
    <meta name="robots" content="index, follow" />
    <meta name="color-scheme" content="dark" />
    <meta name="theme-color" content="#0a1220" />
    <link rel="canonical" href="https://a11y-ext.bereg.dev/rules" />
    <link rel="icon" href="assets/icon.svg" type="image/svg+xml" />
    <link rel="icon" href="favicon.ico" sizes="48x48" />
    <link rel="apple-touch-icon" href="apple-touch-icon.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Plain A11y" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="https://a11y-ext.bereg.dev/rules" />
    <meta property="og:image" content="https://a11y-ext.bereg.dev/assets/og.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="The Plain A11y popup next to a coffee shop web page, listing six accessibility problems grouped by severity and by role." />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="ds/css/fonts.css" />
    <link rel="stylesheet" href="ds/css/tokens.css" />
    <link rel="stylesheet" href="ds/css/base.css" />
    <link rel="stylesheet" href="ds/css/components.css" />
    <link rel="stylesheet" href="style.css" />
  </head>
  <body class="page">
    <a class="skip" href="#main">Skip to the main content</a>

    <header class="site-header">
      <div class="wrap">
        <a class="brand" href="./" aria-label="Plain A11y, home">
          <img src="assets/icon.svg" alt="" width="36" height="36" />
          Plain A11y
        </a>
        <nav class="site-nav" aria-label="Main">
          <ul>
            <li><a class="nav-link" href="index.html#features">Features</a></li>
            <li><a class="nav-link" href="index.html#how-it-works">How it works</a></li>
            <li><a class="nav-link" href="laws.html">Laws</a></li>
            <li><a class="nav-link" href="index.html#install">Install</a></li>
            <li><a class="nav-link" href="changelog.html">Changelog</a></li>
          </ul>
        </nav>
      </div>
    </header>

    <main id="main">
      <div class="wrap">
        <article class="prose rules">
          <p class="meta">Plain A11y ${version} · ${rules.length} rules</p>
          <h1>Every rule, in plain words</h1>
          <p class="lede">
            Plain A11y checks a page against ${rules.length} rules. For each one, this page says what is wrong, who is affected,
            how to fix it and whose task it is, in the same words as the extension.
          </p>
          <p>
            Of the ${rules.length} rules, ${rules.length - own} come from the open-source axe-core engine and ${own} are checks of our own. An automated check finds
            only part of the problems: an empty result does not mean that a page is accessible.
          </p>
          <p>
            “In the result” names the part of the result where the extension shows what a rule finds. “Issues” are
            problems the check is sure about. “Needs manual review” is for cases a person has to look at. “AAA
            recommendations” are optional and stricter than level AA. A rule under “Issues” can also ask for a manual
            review when the check cannot tell.
          </p>
          <p>
            The rules are grouped by the four principles of <a href="https://www.w3.org/TR/WCAG22/" rel="noopener" target="_blank">WCAG 2.2</a>.
            A rule that belongs to more than one criterion is listed once, under the first of them. The name of a rule
            under its heading is a link to it, to use in a ticket or a message.
          </p>

          <h2 id="contents">Contents</h2>
          <nav class="contents" aria-labelledby="contents">
          <ul>${contents}
          </ul>
          </nav>
${sections}        </article>
      </div>
    </main>

    <footer class="site-footer">
      <div class="wrap">
        <p>© 2026 Konstantin Beregovoy · MIT</p>
        <p>
          <a href="https://www.linkedin.com/in/konstantin-beregovoy/" rel="me noopener" target="_blank">LinkedIn</a> ·
          <a href="https://github.com/KonstantinBeregovoy" rel="me noopener" target="_blank">GitHub</a> ·
          <a href="https://bereg.dev" rel="noopener" target="_blank">bereg.dev</a>
        </p>
        <ul class="footer-links">
          <li><a href="#main">Back to top</a></li>
          <li><a href="privacy.html">Privacy</a></li>
          <li><a href="license.html">License</a></li>
          <li><a href="changelog.html">Changelog</a></li>
          <li><a href="laws.html">Laws</a></li>
          <li><a href="rules.html">Rules</a></li>
          <li><a href="accessibility.html">Accessibility</a></li>
        </ul>
        <p class="site-note">Plain A11y is a working title. This site has no cookies. It counts visits with Cloudflare Web Analytics.</p>
      </div>
    </footer>
    <div class="margin-grid margin-grid-left" aria-hidden="true"></div>
    <div class="margin-grid margin-grid-right" aria-hidden="true"></div>
  </body>
</html>
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(readFileSync(DATA, 'utf8'));
  writeFileSync(PAGE, renderRules(data));
  console.log(`${data.rules.length} rules of version ${data.version} written to public/rules.html`);
}
