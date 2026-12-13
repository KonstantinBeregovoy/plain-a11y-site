// Copies the Bereg DS styles and fonts from node_modules into public/ds/, so the site serves them itself
// (no build step, and the Content Security Policy allows only this site). Run after changing the bereg-ds version:
//   npm install --save-exact --save-dev bereg-ds@<version> && npm run ds
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = join(repo, 'node_modules', 'bereg-ds');
const out = join(repo, 'public', 'ds');
const { version } = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'css'), { recursive: true });
// The site is dark only and has no HDR accent, so theme-light.css and hdr.css are left out.
for (const file of ['fonts.css', 'tokens.css', 'base.css', 'components.css']) {
  cpSync(join(pkg, 'dist', 'css', file), join(out, 'css', file));
}
cpSync(join(pkg, 'dist', 'fonts'), join(out, 'fonts'), { recursive: true });
cpSync(join(pkg, 'LICENSE'), join(out, 'LICENSE'));
writeFileSync(join(out, 'VERSION'), `${version}\n`);
console.log(`Bereg DS ${version} copied to public/ds/`);
