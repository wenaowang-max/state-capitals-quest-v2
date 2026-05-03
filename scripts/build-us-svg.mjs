// Build script: converts us-atlas TopoJSON to SVG with Albers USA projection.
// Run from repo root: node scripts/build-us-svg.mjs
// Requires: /tmp/topojson-client.min.js and /tmp/d3.min.js (downloaded from jsDelivr)
// OR npm install topojson-client d3-geo (if npm registry is reachable)

import { createRequire } from 'node:module';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// Load libraries — try npm packages first, fall back to /tmp bundles
// ---------------------------------------------------------------------------
let feature, geoAlbersUsa, geoPath;

function loadUmdBundle(filePath) {
  const src = readFileSync(filePath, 'utf8');
  const module = { exports: {} };
  const exports = module.exports;
  // eslint-disable-next-line no-new-func
  new Function('module', 'exports', 'require', src)(module, exports, () => ({}));
  return module.exports;
}

try {
  // Try npm-installed packages first
  const require = createRequire(import.meta.url);
  const topo = require('topojson-client');
  const d3geo = require('d3-geo');
  feature = topo.feature;
  geoAlbersUsa = d3geo.geoAlbersUsa;
  geoPath = d3geo.geoPath;
  console.log('Loaded from npm packages.');
} catch {
  // Fall back to bundled /tmp downloads
  const topoBundle = '/tmp/topojson-client.min.js';
  const d3Bundle = '/tmp/d3.min.js';
  if (!existsSync(topoBundle) || !existsSync(d3Bundle)) {
    console.error('npm packages unavailable and /tmp bundles not found.');
    console.error('Run: curl -s https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js -o /tmp/topojson-client.min.js');
    console.error('     curl -s https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js -o /tmp/d3.min.js');
    process.exit(1);
  }
  const topoLib = loadUmdBundle(topoBundle);
  const d3 = loadUmdBundle(d3Bundle);
  feature = topoLib.feature;
  geoAlbersUsa = d3.geoAlbersUsa;
  geoPath = d3.geoPath;
  console.log('Loaded from /tmp UMD bundles.');
}

// ---------------------------------------------------------------------------
// Load TopoJSON — check /tmp first, then relative path
// ---------------------------------------------------------------------------
let topoJsonPath = resolve(__dirname, 'states-10m.json');
if (!existsSync(topoJsonPath)) {
  topoJsonPath = '/tmp/states-10m.json';
}
if (!existsSync(topoJsonPath)) {
  console.error('states-10m.json not found. Run:');
  console.error('  curl https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json -o /tmp/states-10m.json');
  process.exit(1);
}
const topo = JSON.parse(readFileSync(topoJsonPath, 'utf8'));
const states = feature(topo, topo.objects.states);
console.log(`Loaded ${states.features.length} features from ${topoJsonPath}`);

// ---------------------------------------------------------------------------
// FIPS -> USPS postal abbreviation map (all 50 states + DC)
// ---------------------------------------------------------------------------
const fipsToPostal = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA',
  '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
  '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN',
  '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
  '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS',
  '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
  '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
  '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
  '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
  '56': 'WY',
};

// ---------------------------------------------------------------------------
// Project and render paths
// ---------------------------------------------------------------------------
const W = 960, H = 600;
const projection = geoAlbersUsa().fitSize([W, H], states);
const pathGenerator = geoPath(projection);

const paths = states.features.map(f => {
  const fips = String(f.id).padStart(2, '0');
  const postal = fipsToPostal[fips];
  if (!postal) {
    console.warn(`Unknown FIPS ${fips} (${f.properties.name}) — skipping`);
    return null;
  }
  const d = pathGenerator(f);
  if (!d) {
    console.warn(`Empty path for ${postal} (FIPS ${fips}) — projected outside viewport`);
    return null;
  }
  const name = f.properties.name;
  return `  <path id="state-${postal}" data-name="${name}" d="${d}"/>`;
}).filter(Boolean).join('\n');

// ---------------------------------------------------------------------------
// Assemble SVG
// ---------------------------------------------------------------------------
const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Source: us-atlas v3 (Natural Earth simplified). Albers USA projection. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
  <g class="states" fill="#e5e7eb" stroke="#374151" stroke-width="0.5">
${paths}
  </g>
</svg>`;

const outPath = resolve(repoRoot, 'assets/maps/us.svg');
writeFileSync(outPath, svg, 'utf8');
console.log(`Wrote ${outPath} (${(svg.length / 1024).toFixed(1)} KB)`);
