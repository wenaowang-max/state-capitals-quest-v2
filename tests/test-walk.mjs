/**
 * test-walk.mjs - TDD test suite for WalkEngine.
 * Run with: node --test tests/test-walk.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { WalkEngine } from '../js/walk-engine.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const usData = JSON.parse(readFileSync(join(root, 'data/us.json'), 'utf8'));
const worldData = JSON.parse(readFileSync(join(root, 'data/world.json'), 'utf8'));

// ---------------------------------------------------------------------------
// Helper: fresh engine instances
// ---------------------------------------------------------------------------
function freshUs() { return new WalkEngine(usData); }
function freshWorld() { return new WalkEngine(worldData); }

// ---------------------------------------------------------------------------
// Test 1: New engine starts at dataset.startNode; all other nodes locked.
// ---------------------------------------------------------------------------
test('1: new US engine starts at startNode; all others locked', () => {
  const eng = freshUs();
  assert.equal(eng.getCurrentNode(), usData.startNode);

  for (const id of usData.path) {
    if (id === usData.startNode) {
      assert.equal(eng.getNodeState(id), 'unlocked', `${id} should be unlocked`);
    } else {
      assert.equal(eng.getNodeState(id), 'locked', `${id} should be locked`);
    }
  }
});

// ---------------------------------------------------------------------------
// Test 2: getCurrentNode() returns the start for world mode too.
// ---------------------------------------------------------------------------
test('2: new world engine starts at startNode', () => {
  const eng = freshWorld();
  assert.equal(eng.getCurrentNode(), worldData.startNode); // 'ISL'
});

// ---------------------------------------------------------------------------
// Test 3: After completeCurrentNode(), prev is 'completed', next is 'unlocked'.
// ---------------------------------------------------------------------------
test('3: completeCurrentNode advances state correctly', () => {
  const eng = freshUs();
  const start = eng.getCurrentNode(); // 'ME'
  const result = eng.completeCurrentNode();

  assert.equal(result.prevNode, start);
  assert.equal(result.nextNode, 'NH');
  assert.equal(eng.getNodeState(start), 'completed');
  assert.equal(eng.getNodeState('NH'), 'unlocked');
  assert.equal(eng.getCurrentNode(), 'NH');

  // All others still locked.
  for (const id of usData.path) {
    if (id === start) continue;
    if (id === 'NH') continue;
    assert.equal(eng.getNodeState(id), 'locked', `${id} should still be locked`);
  }
});

// ---------------------------------------------------------------------------
// Test 4: regionChanged: false for same-region consecutive nodes.
// ME and NH are both 'New England'.
// ---------------------------------------------------------------------------
test('4: regionChanged false for same-region hop (ME->NH)', () => {
  const eng = freshUs();
  const result = eng.completeCurrentNode(); // ME -> NH
  assert.equal(result.regionChanged, false);
  assert.equal(result.newRegion, null);
});

// ---------------------------------------------------------------------------
// Test 5: regionChanged: true and newRegion populated for cross-region hop.
// CT (New England) -> NY (Mid-Atlantic)
// ---------------------------------------------------------------------------
test('5: regionChanged true and newRegion populated for CT->NY', () => {
  const eng = freshUs();
  // Walk ME, NH, VT, MA, RI  (5 steps to get current to CT)
  for (let i = 0; i < 5; i++) eng.completeCurrentNode();
  assert.equal(eng.getCurrentNode(), 'CT');
  const result = eng.completeCurrentNode(); // CT -> NY
  assert.equal(result.prevNode, 'CT');
  assert.equal(result.nextNode, 'NY');
  assert.equal(result.regionChanged, true);
  assert.equal(result.newRegion, 'Mid-Atlantic');
});

// ---------------------------------------------------------------------------
// Test 6a: isPlaneHop: true for AK->DC in US data.
// AK is island, DC.adjacent is []. They are not adjacent to each other.
// ---------------------------------------------------------------------------
test('6a: isPlaneHop true for AK->DC (US)', () => {
  const eng = freshUs();
  // Walk all nodes until current is AK (path index 50, 0-based)
  // path has 52 entries; AK is index 50, DC is 51.
  const akIndex = usData.path.indexOf('AK');
  for (let i = 0; i < akIndex; i++) eng.completeCurrentNode();
  assert.equal(eng.getCurrentNode(), 'AK');
  const result = eng.completeCurrentNode(); // AK -> DC
  assert.equal(result.isPlaneHop, true);
});

// ---------------------------------------------------------------------------
// Test 6b: isPlaneHop: true for a 'fly' transition in world data.
// ISL->GBR is "fly".
// ---------------------------------------------------------------------------
test('6b: isPlaneHop true for ISL->GBR (world, fly)', () => {
  const eng = freshWorld();
  assert.equal(eng.getCurrentNode(), 'ISL');
  const result = eng.completeCurrentNode(); // ISL -> GBR
  assert.equal(result.isPlaneHop, true);
});

// ---------------------------------------------------------------------------
// Test 7a: isPlaneHop: false for ME->NH (both continental, adjacent).
// ---------------------------------------------------------------------------
test('7a: isPlaneHop false for ME->NH (US, adjacent continental)', () => {
  const eng = freshUs();
  const result = eng.completeCurrentNode(); // ME -> NH
  assert.equal(result.isPlaneHop, false);
});

// ---------------------------------------------------------------------------
// Test 7b: isPlaneHop: false for an 'adjacent' transition in world data.
// NOR->SWE is "adjacent".
// ---------------------------------------------------------------------------
test('7b: isPlaneHop false for NOR->SWE (world, adjacent)', () => {
  const eng = freshWorld();
  // ISL -> GBR -> IRL -> NOR (3 steps)
  eng.completeCurrentNode(); // ISL
  eng.completeCurrentNode(); // GBR
  eng.completeCurrentNode(); // IRL
  assert.equal(eng.getCurrentNode(), 'NOR');
  const result = eng.completeCurrentNode(); // NOR -> SWE
  assert.equal(result.isPlaneHop, false);
});

// ---------------------------------------------------------------------------
// Test 8: Walk entire US path (51 steps completes all 51 nodes + DC).
// After the DC step: allDone true, starsEarned ['USA'], all 52 nodes completed.
// ---------------------------------------------------------------------------
test('8: walk entire US path to completion', () => {
  const eng = freshUs();
  const totalNodes = usData.path.length; // 52 (51 states + DC)
  let lastResult;

  for (let i = 0; i < totalNodes; i++) {
    lastResult = eng.completeCurrentNode();
  }

  assert.equal(lastResult.allDone, true);
  assert.deepEqual(eng.getStarsEarned(), ['USA']);

  const completed = new Set(eng.getCompletedNodes());
  assert.equal(completed.size, totalNodes, 'all nodes should be completed');
  for (const id of usData.path) {
    assert.ok(completed.has(id), `${id} should be in completedNodes`);
  }
});

// ---------------------------------------------------------------------------
// Test 9: Walk entire world path.
// allDone true, starsEarned.length === 198 (one per country).
// ---------------------------------------------------------------------------
test('9: walk entire world path to completion (198 countries)', () => {
  const eng = freshWorld();
  const totalNodes = worldData.path.length;
  let lastResult;

  for (let i = 0; i < totalNodes; i++) {
    lastResult = eng.completeCurrentNode();
  }

  assert.equal(lastResult.allDone, true);
  assert.equal(eng.getStarsEarned().length, totalNodes,
    `starsEarned should have ${totalNodes} entries`);
  assert.equal(totalNodes, 198, 'world path should have 198 nodes');
});

// ---------------------------------------------------------------------------
// Test 10: toSaveObj() / loadFromSave() round-trip after 5 steps.
// ---------------------------------------------------------------------------
test('10: save/load round-trip after 5 steps', () => {
  const eng1 = freshUs();
  for (let i = 0; i < 5; i++) eng1.completeCurrentNode();

  const save = eng1.toSaveObj();
  assert.equal(save.mode, 'us');

  const eng2 = freshUs();
  eng2.loadFromSave(save);

  assert.equal(eng2.getCurrentNode(), eng1.getCurrentNode());
  assert.deepEqual(
    new Set(eng2.getCompletedNodes()),
    new Set(eng1.getCompletedNodes())
  );
  assert.deepEqual(eng2.getStarsEarned(), eng1.getStarsEarned());

  // Verify node states match.
  for (const id of usData.path) {
    assert.equal(
      eng2.getNodeState(id),
      eng1.getNodeState(id),
      `state mismatch for ${id}`
    );
  }
});

// ---------------------------------------------------------------------------
// Test 11: Loading a save where currentNode === path[0] is a no-op.
// ---------------------------------------------------------------------------
test('11: loadFromSave with no progress is a no-op', () => {
  const eng = freshUs();
  const zeroSave = {
    mode: 'us',
    currentNode: usData.path[0],
    completedNodes: [],
    starsEarned: [],
  };
  eng.loadFromSave(zeroSave);

  assert.equal(eng.getCurrentNode(), usData.path[0]);
  assert.equal(eng.getCompletedNodes().length, 0);
  assert.equal(eng.getStarsEarned().length, 0);
  // All nodes except startNode should be locked.
  for (const id of usData.path) {
    const expected = id === usData.path[0] ? 'unlocked' : 'locked';
    assert.equal(eng.getNodeState(id), expected, `${id} should be ${expected}`);
  }
});

// ---------------------------------------------------------------------------
// Test 12: Loading a save where currentNode is mid-path correctly sets state.
// ---------------------------------------------------------------------------
test('12: loadFromSave mid-path restores correct completed set', () => {
  const eng = freshUs();
  // Simulate having completed ME, NH, VT with current = MA.
  const midSave = {
    mode: 'us',
    currentNode: 'MA',
    completedNodes: ['ME', 'NH', 'VT'],
    starsEarned: [],
  };
  eng.loadFromSave(midSave);

  assert.equal(eng.getCurrentNode(), 'MA');
  assert.equal(eng.getNodeState('ME'), 'completed');
  assert.equal(eng.getNodeState('NH'), 'completed');
  assert.equal(eng.getNodeState('VT'), 'completed');
  assert.equal(eng.getNodeState('MA'), 'unlocked');
  assert.equal(eng.getNodeState('RI'), 'locked');

  const completed = new Set(eng.getCompletedNodes());
  assert.equal(completed.size, 3);
  assert.ok(completed.has('ME'));
  assert.ok(completed.has('NH'));
  assert.ok(completed.has('VT'));
});

// ---------------------------------------------------------------------------
// Bonus: getNodeData() and getRegionForNode() sanity checks.
// ---------------------------------------------------------------------------
test('bonus: getNodeData and getRegionForNode', () => {
  const usEng = freshUs();
  const meData = usEng.getNodeData('ME');
  assert.equal(meData.name, 'Maine');
  assert.equal(usEng.getRegionForNode('ME'), 'New England');
  assert.equal(usEng.getRegionForNode('DC'), 'Capstone');

  const worldEng = freshWorld();
  const islData = worldEng.getNodeData('ISL');
  assert.equal(islData.name, 'Iceland');
  assert.equal(worldEng.getRegionForNode('ISL'), 'Europe');
});

// ---------------------------------------------------------------------------
// Bonus: defensive error on malformed dataset.
// ---------------------------------------------------------------------------
test('bonus: throws on malformed dataset', () => {
  assert.throws(() => new WalkEngine(null), /dataset must be an object/);
  assert.throws(() => new WalkEngine({ path: [], nodes: {}, startNode: 'X' }),
    /non-empty array/);
  assert.throws(
    () => new WalkEngine({ path: ['X'], nodes: {}, startNode: 'X' }),
    /startNode is missing or not in nodes/
  );
});
