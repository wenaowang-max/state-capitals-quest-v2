// Validation script for assets/maps/us.svg
// Run from repo root: node assets/maps/validate-us-svg.mjs

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const svgPath = resolve(__dirname, 'us.svg');

const EXPECTED_IDS = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL',
  'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
  'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH',
  'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI',
  'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
];

let pass = true;
const failures = [];

function fail(msg) {
  pass = false;
  failures.push(msg);
}

// Read SVG
let svg;
try {
  svg = readFileSync(svgPath, 'utf8');
} catch (e) {
  console.error(`FAIL: Cannot read ${svgPath}: ${e.message}`);
  process.exit(1);
}

// 1. Assert viewBox present
if (!/viewBox="[^"]+"/.test(svg)) {
  fail('SVG is missing viewBox attribute');
} else {
  console.log('  viewBox: OK');
}

// 2. Extract all state-XX ids
const foundIds = new Set();
const idRegex = /id="state-([A-Z]{2})"/g;
let match;
while ((match = idRegex.exec(svg)) !== null) {
  foundIds.add(match[1]);
}

// 3. Assert all 51 expected ids are present
const missing = EXPECTED_IDS.filter(id => !foundIds.has(id));
const extra = [...foundIds].filter(id => !EXPECTED_IDS.includes(id));

if (missing.length > 0) {
  fail(`Missing state IDs: ${missing.join(', ')}`);
} else {
  console.log(`  All 51 expected IDs present: OK`);
}

if (extra.length > 0) {
  console.warn(`  Warning: unexpected IDs found: ${extra.join(', ')}`);
}

// 4. Assert each <path> with state-XX id has a non-empty d attribute
const pathRegex = /<path\s[^>]*id="state-([A-Z]{2})"[^>]*>/g;
const pathWithD = /<path\s[^>]*d="([^"]+)"[^>]*>/g;

// Extract all paths and check their d attribute
const emptyDPaths = [];
const fullPathRegex = /<path\s([^>]*)\/>/g;
let pm;
while ((pm = fullPathRegex.exec(svg)) !== null) {
  const attrs = pm[1];
  const idMatch = attrs.match(/id="(state-[A-Z]{2})"/);
  if (!idMatch) continue;
  const dMatch = attrs.match(/d="([^"]*)"/);
  if (!dMatch || !dMatch[1].trim()) {
    emptyDPaths.push(idMatch[1]);
  }
}

if (emptyDPaths.length > 0) {
  fail(`Paths with empty d attribute: ${emptyDPaths.join(', ')}`);
} else {
  console.log(`  All paths have non-empty d attribute: OK`);
}

// 5. Report file size
const sizeKB = (svg.length / 1024).toFixed(1);
console.log(`  File size: ${sizeKB} KB (limit: 500 KB)`);
if (svg.length > 500 * 1024) {
  fail(`File too large: ${sizeKB} KB exceeds 500 KB limit`);
}

// Summary
console.log('');
if (pass) {
  console.log(`PASS — us.svg validated: 51 states (50 + DC), all paths non-empty, viewBox present, ${sizeKB} KB`);
  process.exit(0);
} else {
  console.log('FAIL:');
  failures.forEach(f => console.log(`  - ${f}`));
  process.exit(1);
}
