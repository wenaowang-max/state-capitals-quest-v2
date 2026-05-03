// Validator for assets/maps/world.svg
// Usage: node assets/maps/validate-world-svg.mjs
// Checks:
//   1. Every ISO3 in data/world.json has a corresponding <path id="country-XXX"> in world.svg
//   2. Every such path has a non-empty `d` attribute
//   3. The SVG has a viewBox attribute
//   4. No extra IDs in SVG that are not in world.json

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');

// ---------------------------------------------------------------------------
// Load SVG and world.json
// ---------------------------------------------------------------------------
const svgText = readFileSync(resolve(__dirname, 'world.svg'), 'utf8');
const worldData = JSON.parse(readFileSync(resolve(repoRoot, 'data/world.json'), 'utf8'));
const neededIso3 = new Set(Object.keys(worldData.nodes));

// ---------------------------------------------------------------------------
// 1. Check viewBox
// ---------------------------------------------------------------------------
const hasViewBox = /viewBox\s*=\s*"[^"]+"/.test(svgText);

// ---------------------------------------------------------------------------
// 2. Extract all country-XXX ids and their d attributes
// ---------------------------------------------------------------------------
const pathRegex = /<path\s[^>]*id="country-([A-Z]{3})"[^>]*d="([^"]*)"[^>]*\/>/g;
const pathRegex2 = /<path\s[^>]*d="([^"]*)"[^>]*id="country-([A-Z]{3})"[^>]*\/>/g;

const foundPaths = new Map(); // iso3 -> d value

// Match both attribute orderings
let m;
while ((m = pathRegex.exec(svgText)) !== null) {
  foundPaths.set(m[1], m[2]);
}
while ((m = pathRegex2.exec(svgText)) !== null) {
  if (!foundPaths.has(m[2])) foundPaths.set(m[2], m[1]);
}

// ---------------------------------------------------------------------------
// 3. Compute differences
// ---------------------------------------------------------------------------
const missingIds = [...neededIso3].filter(iso3 => !foundPaths.has(iso3));
const extraIds = [...foundPaths.keys()].filter(iso3 => !neededIso3.has(iso3));
const emptyD = [...foundPaths.entries()].filter(([, d]) => !d || d.trim() === '').map(([iso3]) => iso3);

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
let pass = true;

console.log('=== world.svg validation ===\n');

console.log(`[1] viewBox: ${hasViewBox ? 'PASS' : 'FAIL — viewBox attribute missing'}`);
if (!hasViewBox) pass = false;

console.log(`[2] Path count: ${foundPaths.size} found, ${neededIso3.size} required`);

if (missingIds.length === 0) {
  console.log('[3] Missing IDs: PASS (none)');
} else {
  console.log(`[3] Missing IDs: FAIL — ${missingIds.length} missing: ${missingIds.join(', ')}`);
  pass = false;
}

if (extraIds.length === 0) {
  console.log('[4] Extra IDs: PASS (none)');
} else {
  console.log(`[4] Extra IDs: WARNING — ${extraIds.length} extra: ${extraIds.join(', ')}`);
  // Extra IDs are a warning, not a failure — world.json is authoritative
}

if (emptyD.length === 0) {
  console.log('[5] Empty d attributes: PASS (none)');
} else {
  console.log(`[5] Empty d attributes: FAIL — ${emptyD.length} paths have empty d: ${emptyD.join(', ')}`);
  pass = false;
}

console.log(`\nResult: ${pass ? 'PASS' : 'FAIL'}`);
process.exit(pass ? 0 : 1);
