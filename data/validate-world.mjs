#!/usr/bin/env node
// validate-world.mjs — validates data/world.json structure, path, and adjacency

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dir = dirname(__filename);
const worldPath = join(__dir, 'world.json');

const data = JSON.parse(readFileSync(worldPath, 'utf8'));

const VALID_CONTINENTS = new Set([
  'Europe', 'Africa', 'Asia', 'Oceania', 'South America', 'North America'
]);

const REQUIRED_FIELDS = ['name', 'capital', 'continent', 'iso3', 'adjacent', 'isIsland'];

let failures = [];
let warnings = [];

function fail(msg) {
  failures.push('FAIL: ' + msg);
}
function warn(msg) {
  warnings.push('WARN: ' + msg);
}

// ── 1. Node count ────────────────────────────────────────────────────────────
const nodeIds = Object.keys(data.nodes);
const nodeCount = nodeIds.length;
console.log(`\nNode count: ${nodeCount}`);
if (nodeCount < 195 || nodeCount > 200) {
  fail(`Node count ${nodeCount} is outside expected range 195-200`);
} else {
  console.log(`  OK: within expected range 195-200`);
}

// ── 2. Path length === node count ─────────────────────────────────────────────
const pathLen = data.path.length;
console.log(`Path length: ${pathLen}`);
if (pathLen !== nodeCount) {
  fail(`path.length (${pathLen}) !== nodes count (${nodeCount})`);
} else {
  console.log(`  OK: path.length === node count`);
}

// ── 3. All nodes appear in path exactly once ──────────────────────────────────
const pathArr = data.path;
const pathCounts = {};
for (const id of pathArr) {
  pathCounts[id] = (pathCounts[id] || 0) + 1;
}
let pathDupFail = false;
for (const id of pathArr) {
  if (pathCounts[id] > 1) {
    fail(`"${id}" appears in path ${pathCounts[id]} times`);
    pathDupFail = true;
  }
}
const pathNodeSet = new Set(pathArr);
for (const id of nodeIds) {
  if (!pathNodeSet.has(id)) {
    fail(`node "${id}" is missing from path`);
  }
}
for (const id of pathArr) {
  if (!data.nodes[id]) {
    fail(`path entry "${id}" has no corresponding node`);
  }
}
if (!pathDupFail && failures.length === 0) {
  console.log(`  OK: all ${nodeCount} nodes appear in path exactly once`);
}

// ── 4. startNode === path[0] === "ISL" ────────────────────────────────────────
if (data.startNode !== 'ISL') {
  fail(`startNode is "${data.startNode}", expected "ISL"`);
} else if (data.path[0] !== 'ISL') {
  fail(`path[0] is "${data.path[0]}", expected "ISL"`);
} else {
  console.log(`  OK: startNode === path[0] === "ISL"`);
}

// ── 5. Transitions coverage and validity ─────────────────────────────────────
const transKeys = new Set(Object.keys(data.transitions));
let adjCount = 0;
let flyCount = 0;
const flyHops = [];

console.log(`\nTransition checks:`);
let transOk = true;

for (let i = 0; i < pathArr.length - 1; i++) {
  const from = pathArr[i];
  const to = pathArr[i + 1];
  const key = `${from}->${to}`;

  if (!transKeys.has(key)) {
    fail(`Missing transition key "${key}"`);
    transOk = false;
    continue;
  }

  const tType = data.transitions[key];
  if (tType === 'adjacent') {
    adjCount++;
    // verify symmetry in adjacent lists
    const fromNode = data.nodes[from];
    const toNode = data.nodes[to];
    if (!fromNode || !toNode) continue;
    if (!fromNode.adjacent.includes(to)) {
      fail(`Transition "${key}" is "adjacent" but ${to} not in ${from}.adjacent`);
      transOk = false;
    }
    if (!toNode.adjacent.includes(from)) {
      fail(`Transition "${key}" is "adjacent" but ${from} not in ${to}.adjacent`);
      transOk = false;
    }
  } else if (tType === 'fly') {
    flyCount++;
    const fromContinent = data.nodes[from] ? data.nodes[from].continent : '?';
    const toContinent = data.nodes[to] ? data.nodes[to].continent : '?';
    const continentChange = fromContinent !== toContinent ? ` [${fromContinent} -> ${toContinent}]` : '';
    flyHops.push(`  fly: ${from} (${fromContinent}) -> ${to} (${toContinent})${continentChange}`);
  } else {
    fail(`Invalid transition type "${tType}" for key "${key}"`);
    transOk = false;
  }
}

// check no extra transitions not in path
for (const key of transKeys) {
  const [from, to] = key.split('->');
  if (!pathNodeSet.has(from) || !pathNodeSet.has(to)) {
    warn(`Transition "${key}" references nodes not in path`);
  }
}

console.log(`  Adjacent transitions: ${adjCount}`);
console.log(`  Fly transitions:      ${flyCount}`);
console.log(`  Total transitions:    ${adjCount + flyCount} (expected ${pathArr.length - 1})`);
if (adjCount + flyCount !== pathArr.length - 1) {
  fail(`transition count mismatch: ${adjCount + flyCount} vs expected ${pathArr.length - 1}`);
}

console.log(`\nAll fly hops (${flyCount}):`);
for (const h of flyHops) console.log(h);

if (transOk && failures.length === 0) {
  console.log(`\n  OK: all transitions valid`);
}

// ── 6. Required fields on all nodes ──────────────────────────────────────────
console.log(`\nNode field checks:`);
let fieldFails = 0;
for (const [id, node] of Object.entries(data.nodes)) {
  for (const field of REQUIRED_FIELDS) {
    if (node[field] === undefined || node[field] === null) {
      fail(`Node "${id}" missing required field "${field}"`);
      fieldFails++;
    }
  }
  if (!VALID_CONTINENTS.has(node.continent)) {
    fail(`Node "${id}" has invalid continent "${node.continent}"`);
    fieldFails++;
  }
  if (typeof node.iso3 !== 'string' || !/^[A-Z]{3}$/.test(node.iso3)) {
    fail(`Node "${id}" iso3 "${node.iso3}" is not uppercase 3-letter string`);
    fieldFails++;
  }
  if (node.iso3 !== id) {
    fail(`Node "${id}" iso3 "${node.iso3}" does not match its key`);
    fieldFails++;
  }
  if (!Array.isArray(node.adjacent)) {
    fail(`Node "${id}" adjacent is not an array`);
    fieldFails++;
  }
  if (typeof node.isIsland !== 'boolean') {
    fail(`Node "${id}" isIsland is not a boolean`);
    fieldFails++;
  }
}
if (fieldFails === 0) {
  console.log(`  OK: all ${nodeCount} nodes have valid required fields`);
}

// ── 7. Adjacency symmetry across entire dataset ───────────────────────────────
console.log(`\nAdjacency symmetry check:`);
let asymFails = 0;
for (const [id, node] of Object.entries(data.nodes)) {
  for (const neighborId of node.adjacent) {
    if (!data.nodes[neighborId]) {
      fail(`Node "${id}" claims adjacency with "${neighborId}" which does not exist`);
      asymFails++;
      continue;
    }
    if (!data.nodes[neighborId].adjacent.includes(id)) {
      fail(`Asymmetric adjacency: "${id}" lists "${neighborId}" but "${neighborId}" does not list "${id}"`);
      asymFails++;
    }
  }
}
if (asymFails === 0) {
  console.log(`  OK: all adjacency relationships are symmetric`);
}

// ── 8. Continent counts ───────────────────────────────────────────────────────
const continentCounts = {};
for (const node of Object.values(data.nodes)) {
  continentCounts[node.continent] = (continentCounts[node.continent] || 0) + 1;
}
console.log(`\nContinent distribution:`);
for (const [c, n] of Object.entries(continentCounts).sort((a,b) => b[1]-a[1])) {
  console.log(`  ${c}: ${n}`);
}

// ── 9. Summary ────────────────────────────────────────────────────────────────
console.log(`\nWarnings (${warnings.length}):`);
for (const w of warnings) console.log('  ' + w);

console.log(`\n${'='.repeat(60)}`);
if (failures.length === 0) {
  console.log(`PASS — ${nodeCount} nodes, ${adjCount} adjacent transitions, ${flyCount} fly transitions`);
} else {
  console.log(`FAIL — ${failures.length} error(s):`);
  for (const f of failures) console.log('  ' + f);
  process.exit(1);
}
