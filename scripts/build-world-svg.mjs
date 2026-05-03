// Build script: converts world-atlas TopoJSON to SVG with Robinson projection.
// Run from repo root: node scripts/build-world-svg.mjs
// Requires: /tmp/topojson-client.min.js, /tmp/d3.min.js, /tmp/d3-geo-projection.min.js
//           and /tmp/world-atlas-110m.json (downloaded from jsDelivr / cdn.jsdelivr.net)
// Download commands:
//   curl -s https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js -o /tmp/topojson-client.min.js
//   curl -s https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js -o /tmp/d3.min.js
//   curl -s https://cdn.jsdelivr.net/npm/d3-geo-projection@4/dist/d3-geo-projection.min.js -o /tmp/d3-geo-projection.min.js
//   curl -s https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json -o /tmp/world-atlas-110m.json

import { createRequire } from 'node:module';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// Load libraries — try npm packages first, fall back to /tmp bundles
// ---------------------------------------------------------------------------
let feature, geoPath, geoRobinson;

function loadUmdBundle(filePath, req) {
  const src = readFileSync(filePath, 'utf8');
  const module = { exports: {} };
  const exports = module.exports;
  // eslint-disable-next-line no-new-func
  new Function('module', 'exports', 'require', src)(module, exports, req || (() => ({})));
  return module.exports;
}

try {
  const require = createRequire(import.meta.url);
  const topo = require('topojson-client');
  const d3geo = require('d3-geo');
  const d3proj = require('d3-geo-projection');
  feature = topo.feature;
  geoPath = d3geo.geoPath;
  geoRobinson = d3proj.geoRobinson;
  console.log('Loaded from npm packages.');
} catch {
  // Fall back to bundled /tmp downloads
  const topoBundle = '/tmp/topojson-client.min.js';
  const d3Bundle = '/tmp/d3.min.js';
  const projBundle = '/tmp/d3-geo-projection.min.js';
  for (const p of [topoBundle, d3Bundle, projBundle]) {
    if (!existsSync(p)) {
      console.error(`Missing: ${p}`);
      console.error('Download commands:');
      console.error('  curl -s https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js -o /tmp/topojson-client.min.js');
      console.error('  curl -s https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js -o /tmp/d3.min.js');
      console.error('  curl -s https://cdn.jsdelivr.net/npm/d3-geo-projection@4/dist/d3-geo-projection.min.js -o /tmp/d3-geo-projection.min.js');
      process.exit(1);
    }
  }
  const topoLib = loadUmdBundle(topoBundle);
  const d3 = loadUmdBundle(d3Bundle);
  const d3proj = loadUmdBundle(projBundle, (name) => {
    if (name === 'd3-geo') return d3;
    return {};
  });
  feature = topoLib.feature;
  geoPath = d3.geoPath;
  geoRobinson = d3proj.geoRobinson;
  console.log('Loaded from /tmp UMD bundles.');
}

// ---------------------------------------------------------------------------
// Load TopoJSON
// ---------------------------------------------------------------------------
const topoJsonPath = '/tmp/world-atlas-110m.json';
if (!existsSync(topoJsonPath)) {
  console.error('world-atlas-110m.json not found. Run:');
  console.error('  curl -s https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json -o /tmp/world-atlas-110m.json');
  process.exit(1);
}
const topo = JSON.parse(readFileSync(topoJsonPath, 'utf8'));
const countries = feature(topo, topo.objects.countries);
console.log(`Loaded ${countries.features.length} features from ${topoJsonPath}`);

// ---------------------------------------------------------------------------
// Load world.json to know which 198 ISO3 codes we need
// ---------------------------------------------------------------------------
const worldData = JSON.parse(readFileSync(resolve(repoRoot, 'data/world.json'), 'utf8'));
const neededIso3Set = new Set(Object.keys(worldData.nodes));
console.log(`Need ${neededIso3Set.size} ISO3 codes from world.json`);

// ---------------------------------------------------------------------------
// ISO numeric (3-digit string) -> ISO3 alpha-3 mapping
// Source: ISO 3166-1. Only codes present in the world-atlas 110m topology.
// ---------------------------------------------------------------------------
const numericToIso3 = {
  '004': 'AFG', '008': 'ALB', '012': 'DZA', '024': 'AGO', '031': 'AZE',
  '032': 'ARG', '036': 'AUS', '040': 'AUT', '044': 'BHS', '050': 'BGD',
  '051': 'ARM', '056': 'BEL', '064': 'BTN', '068': 'BOL', '070': 'BIH',
  '072': 'BWA', '076': 'BRA', '084': 'BLZ', '090': 'SLB', '096': 'BRN',
  '100': 'BGR', '104': 'MMR', '108': 'BDI', '112': 'BLR', '116': 'KHM',
  '120': 'CMR', '124': 'CAN', '140': 'CAF', '144': 'LKA', '148': 'TCD',
  '152': 'CHL', '156': 'CHN', '158': 'TWN', '170': 'COL', '178': 'COG',
  '180': 'COD', '188': 'CRI', '191': 'HRV', '192': 'CUB', '196': 'CYP',
  '203': 'CZE', '204': 'BEN', '208': 'DNK', '214': 'DOM', '218': 'ECU',
  '222': 'SLV', '226': 'GNQ', '231': 'ETH', '232': 'ERI', '233': 'EST',
  '242': 'FJI', '246': 'FIN', '250': 'FRA', '262': 'DJI', '266': 'GAB',
  '268': 'GEO', '270': 'GMB', '275': 'PSE', '276': 'DEU', '288': 'GHA',
  '300': 'GRC', '320': 'GTM', '324': 'GIN', '328': 'GUY', '332': 'HTI',
  '340': 'HND', '348': 'HUN', '352': 'ISL', '356': 'IND', '360': 'IDN',
  '364': 'IRN', '368': 'IRQ', '372': 'IRL', '376': 'ISR', '380': 'ITA',
  '384': 'CIV', '388': 'JAM', '392': 'JPN', '398': 'KAZ', '400': 'JOR',
  '404': 'KEN', '408': 'PRK', '410': 'KOR', '414': 'KWT', '417': 'KGZ',
  '418': 'LAO', '422': 'LBN', '426': 'LSO', '428': 'LVA', '430': 'LBR',
  '434': 'LBY', '440': 'LTU', '442': 'LUX', '450': 'MDG', '454': 'MWI',
  '458': 'MYS', '466': 'MLI', '478': 'MRT', '484': 'MEX', '496': 'MNG',
  '498': 'MDA', '499': 'MNE', '504': 'MAR', '508': 'MOZ', '512': 'OMN',
  '516': 'NAM', '524': 'NPL', '528': 'NLD', '548': 'VUT', '554': 'NZL',
  '558': 'NIC', '562': 'NER', '566': 'NGA', '578': 'NOR', '586': 'PAK',
  '591': 'PAN', '598': 'PNG', '600': 'PRY', '604': 'PER', '608': 'PHL',
  '616': 'POL', '620': 'PRT', '624': 'GNB', '626': 'TLS', '634': 'QAT',
  '642': 'ROU', '643': 'RUS', '646': 'RWA', '682': 'SAU', '686': 'SEN',
  '688': 'SRB', '694': 'SLE', '703': 'SVK', '704': 'VNM', '705': 'SVN',
  '706': 'SOM', '710': 'ZAF', '716': 'ZWE', '724': 'ESP', '728': 'SSD',
  '729': 'SDN', '732': 'ESH', '740': 'SUR', '748': 'SWZ', '752': 'SWE',
  '756': 'CHE', '760': 'SYR', '762': 'TJK', '764': 'THA', '768': 'TGO',
  '780': 'TTO', '784': 'ARE', '788': 'TUN', '792': 'TUR', '795': 'TKM',
  '800': 'UGA', '804': 'UKR', '807': 'MKD', '818': 'EGY', '826': 'GBR',
  '834': 'TZA', '840': 'USA', '854': 'BFA', '858': 'URY', '860': 'UZB',
  '862': 'VEN', '887': 'YEM', '894': 'ZMB',
};

// ---------------------------------------------------------------------------
// Set up Robinson projection
// ViewBox: 960 x 500 is the standard for Robinson at this scale.
// We translate and scale to fit the full world in 960x500.
// ---------------------------------------------------------------------------
const W = 960, H = 500;
const projection = geoRobinson()
  .scale(153)
  .translate([W / 2, H / 2]);
const pathGenerator = geoPath(projection);

// ---------------------------------------------------------------------------
// Build SVG paths from topology features
// ---------------------------------------------------------------------------
const renderedIso3 = new Set();
const pathLines = [];

for (const f of countries.features) {
  const numericId = f.id != null ? String(f.id).padStart(3, '0') : null;
  const name = f.properties && f.properties.name;

  // Resolve ISO3: numeric mapping first, then name-based fallback for Kosovo
  let iso3 = numericId ? numericToIso3[numericId] : null;
  if (!iso3 && name === 'Kosovo') iso3 = 'XKX';

  // Skip if not in our world.json set, or already rendered
  if (!iso3 || !neededIso3Set.has(iso3) || renderedIso3.has(iso3)) continue;

  const d = pathGenerator(f);
  if (!d) {
    console.warn(`Empty path for ${iso3} (${name}) — skipped`);
    continue;
  }

  pathLines.push(`  <path id="country-${iso3}" data-name="${name || iso3}" d="${d}"/>`);
  renderedIso3.add(iso3);
}

console.log(`Rendered ${renderedIso3.size} countries from topology.`);

// ---------------------------------------------------------------------------
// Synthesized paths for countries absent from 110m simplified data.
// These are small island states and microstates whose polygons fall below
// the 110m simplification threshold.
// Coordinates are approximate country centroids (WGS84 lon/lat).
// Each renders as a small circle (r=4 px) at the projected position.
// Synthesized: AND, ATG, BHR, BRB, COM, CPV, DMA, FSM, GRD, KIR, KNA,
//              LCA, LIE, MCO, MDV, MHL, MLT, MUS, NRU, PLW, SGP, SMR,
//              STP, SYC, TON, TUV, VAT, VCT, WSM, XKX (Kosovo via name—
//              Kosovo was found in topology so is NOT synthesized if found above)
// ---------------------------------------------------------------------------
const toSynthesize = [
  { iso3: 'AND', name: 'Andorra',                          lon:   1.52, lat: 42.50 },
  { iso3: 'ATG', name: 'Antigua and Barbuda',              lon: -61.80, lat: 17.12 },
  { iso3: 'BHR', name: 'Bahrain',                          lon:  50.55, lat: 26.07 },
  { iso3: 'BRB', name: 'Barbados',                         lon: -59.54, lat: 13.19 },
  { iso3: 'COM', name: 'Comoros',                          lon:  43.33, lat:-11.70 },
  { iso3: 'CPV', name: 'Cape Verde',                       lon: -23.60, lat: 16.00 },
  { iso3: 'DMA', name: 'Dominica',                         lon: -61.37, lat: 15.42 },
  { iso3: 'FSM', name: 'Micronesia',                       lon: 158.25, lat:  6.92 },
  { iso3: 'GRD', name: 'Grenada',                          lon: -61.68, lat: 12.12 },
  { iso3: 'KIR', name: 'Kiribati',                         lon: 173.00, lat:  1.34 },
  { iso3: 'KNA', name: 'Saint Kitts and Nevis',            lon: -62.72, lat: 17.34 },
  { iso3: 'LCA', name: 'Saint Lucia',                      lon: -60.98, lat: 13.90 },
  { iso3: 'LIE', name: 'Liechtenstein',                    lon:   9.55, lat: 47.14 },
  { iso3: 'MCO', name: 'Monaco',                           lon:   7.38, lat: 43.73 },
  { iso3: 'MDV', name: 'Maldives',                         lon:  73.22, lat:  3.20 },
  { iso3: 'MHL', name: 'Marshall Islands',                 lon: 171.18, lat:  7.09 },
  { iso3: 'MLT', name: 'Malta',                            lon:  14.37, lat: 35.90 },
  { iso3: 'MUS', name: 'Mauritius',                        lon:  57.55, lat:-20.28 },
  { iso3: 'NRU', name: 'Nauru',                            lon: 166.92, lat: -0.52 },
  { iso3: 'PLW', name: 'Palau',                            lon: 134.58, lat:  7.52 },
  { iso3: 'SGP', name: 'Singapore',                        lon: 103.82, lat:  1.35 },
  { iso3: 'SMR', name: 'San Marino',                       lon:  12.46, lat: 43.94 },
  { iso3: 'STP', name: 'São Tomé and Príncipe',            lon:   6.61, lat:  0.19 },
  { iso3: 'SYC', name: 'Seychelles',                       lon:  55.48, lat: -4.68 },
  { iso3: 'TON', name: 'Tonga',                            lon:-175.20, lat:-21.18 },
  { iso3: 'TUV', name: 'Tuvalu',                           lon: 179.19, lat: -7.11 },
  { iso3: 'VAT', name: 'Vatican City',                     lon:  12.45, lat: 41.90 },
  { iso3: 'VCT', name: 'Saint Vincent and the Grenadines', lon: -61.20, lat: 13.25 },
  { iso3: 'WSM', name: 'Samoa',                            lon:-172.13, lat:-13.76 },
  // XKX handled via topology name lookup above; synthesize only if not already rendered
  { iso3: 'XKX', name: 'Kosovo',                           lon:  21.00, lat: 42.60 },
];

const synthesizedList = [];

for (const { iso3, name, lon, lat } of toSynthesize) {
  if (renderedIso3.has(iso3)) continue; // already rendered from topology
  if (!neededIso3Set.has(iso3)) continue; // not needed

  const pt = projection([lon, lat]);
  if (!pt) {
    console.warn(`Cannot project ${iso3} at [${lon}, ${lat}] — skipping`);
    continue;
  }
  const [cx, cy] = pt;
  const r = 4;
  // SVG circle via arc path: M cx-r,cy  a r,r 0 1,0 2r,0  a r,r 0 1,0 -2r,0
  const d = `M${(cx - r).toFixed(2)},${cy.toFixed(2)} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 -${2 * r},0`;
  pathLines.push(`  <path id="country-${iso3}" data-name="${name}" d="${d}"/>`);
  renderedIso3.add(iso3);
  synthesizedList.push(iso3);
}

console.log(`Synthesized ${synthesizedList.length} micro-state paths: ${synthesizedList.join(', ')}`);

// ---------------------------------------------------------------------------
// Verify coverage
// ---------------------------------------------------------------------------
const missing = [...neededIso3Set].filter(iso3 => !renderedIso3.has(iso3));
const extra = [...renderedIso3].filter(iso3 => !neededIso3Set.has(iso3));
if (missing.length > 0) console.warn(`WARNING: Missing from SVG: ${missing.join(', ')}`);
if (extra.length > 0) console.warn(`WARNING: Extra in SVG (not in world.json): ${extra.join(', ')}`);

// ---------------------------------------------------------------------------
// Assemble SVG
// ---------------------------------------------------------------------------
const synthesizedComment = synthesizedList.length > 0
  ? `<!-- Synthesized (absent from 110m simplified data): ${synthesizedList.join(', ')}. -->`
  : '';

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Source: world-atlas v2 (Natural Earth 1:110m simplified). Robinson projection. -->
${synthesizedComment}
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
  <g class="countries" fill="#e5e7eb" stroke="#374151" stroke-width="0.3">
${pathLines.join('\n')}
  </g>
</svg>`;

const outPath = resolve(repoRoot, 'assets/maps/world.svg');
writeFileSync(outPath, svg, 'utf8');
const sizeKb = (svg.length / 1024).toFixed(1);
console.log(`Wrote ${outPath} (${sizeKb} KB)`);
console.log(`Total paths: ${renderedIso3.size} (${countries.features.length - synthesizedList.length} from topology + ${synthesizedList.length} synthesized)`);
