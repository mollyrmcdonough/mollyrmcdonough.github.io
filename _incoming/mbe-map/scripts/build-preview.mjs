// Builds dist/mbe-map.js (for your site) and dist/preview.html (single self-contained file
// with data, topology and placeholder entries inlined) for previewing without a server.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
await build({ entryPoints: ['src/main.ts'], bundle: true, format: 'esm', minify: true, outfile: 'dist/mbe-map.js', target: 'es2020' });

const js = await build({ entryPoints: ['src/main.ts'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020' });
const real = JSON.parse(readFileSync('public/data/mbe-systems.json', 'utf8'));
// placeholders.json is fake demo data kept out of git (see .gitignore); the preview
// simply shows the real entries when it's absent.
const PH = 'scripts/placeholders.json';
const ph = existsSync(PH) ? JSON.parse(readFileSync(PH, 'utf8')) : null;
const data = ph
  ? { sites: [...real.sites, ...ph.sites], systems: [...real.systems, ...ph.systems] }
  : real;
const topo = {
  world: JSON.parse(readFileSync('public/data/countries-110m.json', 'utf8')),
  us: JSON.parse(readFileSync('public/data/states-10m.json', 'utf8')),
  lakes: JSON.parse(readFileSync('public/data/great-lakes-50m.json', 'utf8')),
};
let html = readFileSync('index.html', 'utf8')
  .replace('<link rel="stylesheet" href="./src/styles.css" />', () => `<style>${readFileSync('src/styles.css', 'utf8')}</style>`)
  .replace('<script type="module" src="./dist/mbe-map.js"></script>',
    () => `<script>window.__MBE_DATA__=${JSON.stringify(data)};window.__MBE_TOPO__=${JSON.stringify(topo)};</script>\n<script>${js.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`)
  .replace('<p class="mbe-eyebrow">Community resource</p>', (m) =>
    ph ? '<p class="mbe-eyebrow">Mockup · faded “placeholder” sites are fake demo data</p>' : m);
writeFileSync('dist/preview.html', html);
console.log('built dist/mbe-map.js and dist/preview.html');
