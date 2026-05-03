// validate-us.mjs
// Validates data/us.json for structural and adjacency correctness.
// Run: node data/validate-us.mjs
//
// Transition rules:
//   1. Adjacent: path[i+1] is listed in path[i].adjacent
//   2. Plane hop: at least one of the two nodes has isIsland: true
//   3. DC terminal: the final node (DC) has isCapstone: true; no adjacency
//      check is applied to the last transition (the walk ends here and DC
//      is treated as a fly-in capstone from wherever AK or the last island is).

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(join(__dirname, 'us.json'), 'utf8');
const data = JSON.parse(raw);

const EXPECTED_COUNT = 51;
const ALL_POSTAL_CODES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY',
  'DC'
];

let passed = true;
const failures = [];

function fail(msg) {
  passed = false;
  failures.push(msg);
}

// --- Check 1: path length and all 50 states + DC present ---
const { path, nodes } = data;

if (path.length !== EXPECTED_COUNT) {
  fail(`Check 1 FAIL: path.length = ${path.length}, expected ${EXPECTED_COUNT}`);
} else {
  console.log(`Check 1 PASS: path.length = ${EXPECTED_COUNT}`);
}

const pathSet = new Set(path);
const missingFromPath = ALL_POSTAL_CODES.filter(c => !pathSet.has(c));
const extraInPath = path.filter(c => !ALL_POSTAL_CODES.includes(c));

if (missingFromPath.length > 0) {
  fail(`Check 1 FAIL: missing from path: ${missingFromPath.join(', ')}`);
} else {
  console.log('Check 1 PASS: all 51 nodes present in path');
}
if (extraInPath.length > 0) {
  fail(`Check 1 FAIL: unknown codes in path: ${extraInPath.join(', ')}`);
}

// --- Check 2: path uniqueness ---
if (pathSet.size !== path.length) {
  fail(`Check 2 FAIL: path contains duplicates`);
} else {
  console.log('Check 2 PASS: no duplicates in path');
}

// --- Check 3: nodes keys match postal codes ---
const nodeKeys = Object.keys(nodes);
const missingNodes = ALL_POSTAL_CODES.filter(c => !nodes[c]);
const extraNodes = nodeKeys.filter(c => !ALL_POSTAL_CODES.includes(c));

if (missingNodes.length > 0) {
  fail(`Check 3 FAIL: missing node keys: ${missingNodes.join(', ')}`);
} else {
  console.log('Check 3 PASS: all 51 postal codes present in nodes');
}
if (extraNodes.length > 0) {
  fail(`Check 3 FAIL: extra node keys: ${extraNodes.join(', ')}`);
}

// --- Check 4: every consecutive path pair is adjacent OR island-hop OR DC terminal ---
let hopFailures = [];
for (let i = 0; i < path.length - 1; i++) {
  const fromId = path[i];
  const toId = path[i + 1];
  const fromNode = nodes[fromId];
  const toNode = nodes[toId];

  if (!fromNode) { hopFailures.push(`step ${i}: unknown node ${fromId}`); continue; }
  if (!toNode) { hopFailures.push(`step ${i}: unknown node ${toId}`); continue; }

  // Rule 3: DC is the terminal capstone; skip adjacency check for the transition into DC
  if (toNode.isCapstone) {
    console.log(`  step ${i}: ${fromId} -> ${toId} [DC terminal - skipping adjacency check]`);
    continue;
  }

  // Rule 1: adjacent
  if (fromNode.adjacent.includes(toId)) {
    continue;
  }

  // Rule 2: plane hop (at least one side is an island)
  if (fromNode.isIsland || toNode.isIsland) {
    continue;
  }

  hopFailures.push(`step ${i}: ${fromId} -> ${toId} is NOT adjacent and neither is an island`);
}

if (hopFailures.length > 0) {
  fail(`Check 4 FAIL: invalid path transitions:\n  ${hopFailures.join('\n  ')}`);
} else {
  console.log('Check 4 PASS: all path transitions are adjacent or island-hop or DC terminal');
}

// --- Check 5: adjacency symmetry ---
let symFailures = [];
for (const [id, node] of Object.entries(nodes)) {
  for (const neighborId of node.adjacent) {
    if (!nodes[neighborId]) {
      symFailures.push(`${id} lists neighbor ${neighborId} but ${neighborId} is not in nodes`);
    } else if (!nodes[neighborId].adjacent.includes(id)) {
      symFailures.push(`${id} lists ${neighborId} as adjacent but ${neighborId} does not list ${id}`);
    }
  }
}

if (symFailures.length > 0) {
  fail(`Check 5 FAIL: asymmetric adjacency:\n  ${symFailures.join('\n  ')}`);
} else {
  console.log('Check 5 PASS: all adjacency lists are symmetric');
}

// --- Check 6: DC is last in path ---
if (path[path.length - 1] !== 'DC') {
  fail(`Check 6 FAIL: DC is not the last element in path (got ${path[path.length - 1]})`);
} else {
  console.log('Check 6 PASS: DC is the final node in path');
}

// --- Check 7: DC has isCapstone: true ---
if (!nodes['DC'] || !nodes['DC'].isCapstone) {
  fail('Check 7 FAIL: DC.isCapstone is not true');
} else {
  console.log('Check 7 PASS: DC.isCapstone = true');
}

// --- Summary ---
console.log('');
if (passed) {
  console.log('PASS: us.json is valid. 51 nodes, adjacency-validated walk path, symmetric adjacency, DC capstone terminal.');
} else {
  console.log('FAIL:');
  for (const f of failures) {
    console.log('  - ' + f);
  }
  process.exit(1);
}
