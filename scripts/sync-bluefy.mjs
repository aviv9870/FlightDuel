/**
 * public/bluefy.html must stay one self-contained file. This inlines the shared code (pairing, the 7 duel
 * games, lobby catalog, logo) between its @shared markers, so iPhone and Android run the same rules.
 *   node scripts/sync-bluefy.mjs           update the file
 *   node scripts/sync-bluefy.mjs --check   fail if it is out of date (CI)
 */
import fs from 'node:fs';
import { buildSync } from 'esbuild';

const js = buildSync({
  entryPoints: ['src/shared/index.ts'], bundle: true, write: false, format: 'iife', globalName: 'FD',
  target: 'safari14', charset: 'utf8', legalComments: 'none'
}).outputFiles[0].text;
const css = fs.readFileSync('src/shared/duels.css', 'utf8');
const logo = new Function(`${js}; return FD.LOGO_SVG;`)();
if (js.includes('</script')) throw new Error('shared bundle would close the inline script');

const file = 'public/bluefy.html';
const before = fs.readFileSync(file, 'utf8');
const put = (html, name, open, close, text) => {
  const a = `${open}@shared:${name}${close}`, b = `${open}@end:${name}${close}`;
  const i = html.indexOf(a), j = html.indexOf(b);
  if (i < 0 || j < i) throw new Error(`marker ${name} missing in ${file}`);
  return html.slice(0, i + a.length) + '\n' + text.trim() + '\n' + html.slice(j);
};
let html = put(before, 'css', '/*', '*/', css);
html = put(html, 'js', '/*', '*/', js);
html = put(html, 'icon', '<!--', '-->', `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(logo)}" />`);

const stale = html !== before || !fs.existsSync('public/logo.svg') || fs.readFileSync('public/logo.svg', 'utf8') !== logo;
if (process.argv.includes('--check')) {
  if (stale) { console.error('public/bluefy.html is out of date: run npm run sync:bluefy'); process.exit(1); }
} else if (stale) {
  fs.writeFileSync(file, html);
  fs.writeFileSync('public/logo.svg', logo);
  console.log('public/bluefy.html updated');
}
