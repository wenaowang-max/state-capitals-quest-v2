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
function freshUs(adventure = 'sequential') { return new WalkEngine(usData, { adventure }); }
function freshWorld(adventure = 'sequential') { return new WalkEngine(worldData, { adventure }); }

// ---------------------------------------------------------------------------
// Test 1: New engine starts at dataset.startNode; all other nodes locked.
// ---------------------------------------------------------------------------
test('1: new US engine starts at startNode; all others locked', () => {
  const eng = freshUs();
  assert.equal(eng.getCurrentNode(), usData.startNode);

  for (const id of usData.path) {
    if (id === usData.startNode) {
      assert.equal(eng.getNodeState(id), 'available', `${id} should be available`);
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
// Test 3: After markRightAndAdvance(), prev is 'passed', next is 'available'.
// ---------------------------------------------------------------------------
test('3: markRightAndAdvance advances state correctly', () => {
  const eng = freshUs();
  const start = eng.getCurrentNode(); // 'ME'
  const result = eng.markRightAndAdvance();

  assert.equal(result.result, 'right');
  assert.equal(result.prevNode, start);
  assert.equal(result.nextNode, 'NH');
  assert.equal(eng.getNodeState(start), 'passed');
  assert.equal(eng.getNodeState('NH'), 'available');
  assert.equal(eng.getCurrentNode(), 'NH');

  // All others still locked.
  for (const id of usData.path) {
    if (id === start) continue;
    if (id === 'NH') continue;
    assert.equal(eng.getNodeState(id), 'locked', `${id} should still be locked`);
  }
});

// ---------------------------------------------------------------------------
// Test 3b: completeCurrentNode() is a backward-compat alias for markRightAndAdvance().
// ---------------------------------------------------------------------------
test('3b: completeCurrentNode is alias for markRightAndAdvance', () => {
  const eng = freshUs();
  const start = eng.getCurrentNode();
  const result = eng.completeCurrentNode();

  assert.equal(result.result, 'right');
  assert.equal(result.prevNode, start);
  assert.equal(eng.getNodeState(start), 'passed');
});

// ---------------------------------------------------------------------------
// Test 3c: markWrongAndAdvance() marks node failed and still advances frontier.
// ---------------------------------------------------------------------------
test('3c: markWrongAndAdvance marks failed and advances frontier', () => {
  const eng = freshUs();
  const start = eng.getCurrentNode(); // 'ME'
  const result = eng.markWrongAndAdvance();

  assert.equal(result.result, 'wrong');
  assert.equal(result.prevNode, start);
  assert.equal(result.nextNode, 'NH');
  assert.equal(eng.getNodeState(start), 'failed');
  assert.equal(eng.getNodeState('NH'), 'available');
  assert.equal(eng.getCurrentNode(), 'NH');
});

// ---------------------------------------------------------------------------
// Test 3d: markRightAndAdvance on a failed node promotes it to passed.
// ---------------------------------------------------------------------------
test('3d: revisiting failed node with right answer promotes to passed', () => {
  const eng = freshUs();
  eng.markWrongAndAdvance(); // ME = failed, current = NH
  // Revisit ME.
  eng.markRightAndAdvance('ME');
  assert.equal(eng.getNodeState('ME'), 'passed');
  // Frontier should still be NH.
  assert.equal(eng.getCurrentNode(), 'NH');
});

// ---------------------------------------------------------------------------
// Test 4: regionChanged: false for same-region consecutive nodes.
// ME and NH are both 'New England'.
// ---------------------------------------------------------------------------
test('4: regionChanged false for same-region hop (ME->NH)', () => {
  const eng = freshUs();
  const result = eng.markRightAndAdvance(); // ME -> NH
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
  for (let i = 0; i < 5; i++) eng.markRightAndAdvance();
  assert.equal(eng.getCurrentNode(), 'CT');
  const result = eng.markRightAndAdvance(); // CT -> NY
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
  for (let i = 0; i < akIndex; i++) eng.markRightAndAdvance();
  assert.equal(eng.getCurrentNode(), 'AK');
  const result = eng.markRightAndAdvance(); // AK -> DC
  assert.equal(result.isPlaneHop, true);
});

// ---------------------------------------------------------------------------
// Test 6b: isPlaneHop: true for a 'fly' transition in world data.
// ISL->GBR is "fly".
// ---------------------------------------------------------------------------
test('6b: isPlaneHop true for ISL->GBR (world, fly)', () => {
  const eng = freshWorld();
  assert.equal(eng.getCurrentNode(), 'ISL');
  const result = eng.markRightAndAdvance(); // ISL -> GBR
  assert.equal(result.isPlaneHop, true);
});

// ---------------------------------------------------------------------------
// Test 7a: isPlaneHop: false for ME->NH (both continental, adjacent).
// ---------------------------------------------------------------------------
test('7a: isPlaneHop false for ME->NH (US, adjacent continental)', () => {
  const eng = freshUs();
  const result = eng.markRightAndAdvance(); // ME -> NH
  assert.equal(result.isPlaneHop, false);
});

// ---------------------------------------------------------------------------
// Test 7b: isPlaneHop: false for an 'adjacent' transition in world data.
// NOR->SWE is "adjacent".
// ---------------------------------------------------------------------------
test('7b: isPlaneHop false for NOR->SWE (world, adjacent)', () => {
  const eng = freshWorld();
  // ISL -> GBR -> IRL -> NOR (3 steps)
  eng.markRightAndAdvance(); // ISL
  eng.markRightAndAdvance(); // GBR
  eng.markRightAndAdvance(); // IRL
  assert.equal(eng.getCurrentNode(), 'NOR');
  const result = eng.markRightAndAdvance(); // NOR -> SWE
  assert.equal(result.isPlaneHop, false);
});

// ---------------------------------------------------------------------------
// Test 8: Walk entire US path (all right). Star only when all are green.
// ---------------------------------------------------------------------------
test('8: walk entire US path to completion (all right = USA star)', () => {
  const eng = freshUs();
  const totalNodes = usData.path.length; // 52 (51 states + DC)
  let lastResult;

  for (let i = 0; i < totalNodes; i++) {
    lastResult = eng.markRightAndAdvance();
  }

  assert.equal(lastResult.allDone, true);
  assert.deepEqual(eng.getStarsEarned(), ['USA']);

  const passed = new Set(eng.getPassedNodes());
  assert.equal(passed.size, totalNodes, 'all nodes should be passed');
  for (const id of usData.path) {
    assert.ok(passed.has(id), `${id} should be in passedNodes`);
  }
});

// ---------------------------------------------------------------------------
// Test 8b: US - star NOT earned if any node is failed (not all green).
// ---------------------------------------------------------------------------
test('8b: US star not earned when some nodes are red (failed)', () => {
  const eng = freshUs();
  const totalNodes = usData.path.length;
  // Fail the first node, pass all the rest.
  eng.markWrongAndAdvance(); // ME = failed
  for (let i = 1; i < totalNodes; i++) {
    eng.markRightAndAdvance();
  }
  // ME is still failed. No star should have been earned.
  assert.deepEqual(eng.getStarsEarned(), []);
  const lastResult = eng.getStarsEarned();
  assert.equal(lastResult.length, 0);
});

// ---------------------------------------------------------------------------
// Test 8c: US star earned after revisiting and passing all failed nodes.
// ---------------------------------------------------------------------------
test('8c: US star earned after all failed nodes are passed', () => {
  const eng = freshUs();
  const totalNodes = usData.path.length;
  // Fail ME, pass everything else.
  eng.markWrongAndAdvance(); // ME = failed, current = NH
  for (let i = 1; i < totalNodes; i++) {
    eng.markRightAndAdvance(); // NH...DC passed
  }
  // Now revisit ME and pass it.
  const result = eng.markRightAndAdvance('ME');
  assert.equal(result.starEarned, 'USA');
  assert.deepEqual(eng.getStarsEarned(), ['USA']);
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
    lastResult = eng.markRightAndAdvance();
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
  for (let i = 0; i < 5; i++) eng1.markRightAndAdvance();

  const save = eng1.toSaveObj();
  assert.equal(save.mode, 'us');

  const eng2 = freshUs();
  eng2.loadFromSave(save);

  assert.equal(eng2.getCurrentNode(), eng1.getCurrentNode());
  assert.deepEqual(
    new Set(eng2.getPassedNodes()),
    new Set(eng1.getPassedNodes())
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
// Test 10b: save/load round-trip preserves failed nodes.
// ---------------------------------------------------------------------------
test('10b: save/load round-trip preserves failed nodes', () => {
  const eng1 = freshUs();
  eng1.markWrongAndAdvance(); // ME = failed
  eng1.markRightAndAdvance(); // NH = passed

  const save = eng1.toSaveObj();
  const eng2 = freshUs();
  eng2.loadFromSave(save);

  assert.equal(eng2.getNodeState('ME'), 'failed');
  assert.equal(eng2.getNodeState('NH'), 'passed');
  assert.equal(eng2.getNodeState('VT'), 'available'); // frontier
});

// ---------------------------------------------------------------------------
// Test 11: Loading a save where currentNode === path[0] is a no-op.
// ---------------------------------------------------------------------------
test('11: loadFromSave with no progress is a no-op', () => {
  const eng = freshUs();
  const zeroSave = {
    mode: 'us',
    currentNode: usData.path[0],
    passedNodes: [],
    failedNodes: [],
    starsEarned: [],
  };
  eng.loadFromSave(zeroSave);

  assert.equal(eng.getCurrentNode(), usData.path[0]);
  assert.equal(eng.getPassedNodes().length, 0);
  assert.equal(eng.getStarsEarned().length, 0);
  // All nodes except startNode should be locked.
  for (const id of usData.path) {
    const expected = id === usData.path[0] ? 'available' : 'locked';
    assert.equal(eng.getNodeState(id), expected, `${id} should be ${expected}`);
  }
});

// ---------------------------------------------------------------------------
// Test 12: Loading a save where currentNode is mid-path correctly sets state.
// ---------------------------------------------------------------------------
test('12: loadFromSave mid-path restores correct passed set', () => {
  const eng = freshUs();
  // Simulate having passed ME, NH, VT with current = MA.
  const midSave = {
    mode: 'us',
    currentNode: 'MA',
    passedNodes: ['ME', 'NH', 'VT'],
    failedNodes: [],
    starsEarned: [],
  };
  eng.loadFromSave(midSave);

  assert.equal(eng.getCurrentNode(), 'MA');
  assert.equal(eng.getNodeState('ME'), 'passed');
  assert.equal(eng.getNodeState('NH'), 'passed');
  assert.equal(eng.getNodeState('VT'), 'passed');
  assert.equal(eng.getNodeState('MA'), 'available');
  assert.equal(eng.getNodeState('RI'), 'locked');

  const passed = new Set(eng.getPassedNodes());
  assert.equal(passed.size, 3);
  assert.ok(passed.has('ME'));
  assert.ok(passed.has('NH'));
  assert.ok(passed.has('VT'));
});

// ---------------------------------------------------------------------------
// Test 12b: loadFromSave with legacy completedNodes field (backward compat).
// ---------------------------------------------------------------------------
test('12b: loadFromSave accepts legacy completedNodes field', () => {
  const eng = freshUs();
  const legacySave = {
    mode: 'us',
    currentNode: 'MA',
    completedNodes: ['ME', 'NH', 'VT'], // old field name
    starsEarned: [],
  };
  eng.loadFromSave(legacySave);

  assert.equal(eng.getNodeState('ME'), 'passed');
  assert.equal(eng.getNodeState('NH'), 'passed');
  assert.equal(eng.getNodeState('VT'), 'passed');
  assert.equal(eng.getNodeState('MA'), 'available');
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

// ---------------------------------------------------------------------------
// Free Explorer mode tests
// ---------------------------------------------------------------------------

test('free: all nodes are available at start', () => {
  const eng = freshUs('free');
  for (const id of usData.path) {
    assert.equal(eng.getNodeState(id), 'available', `${id} should be available in free mode`);
  }
});

test('free: markRightAndAdvance on any node marks it passed', () => {
  const eng = freshUs('free');
  const result = eng.markRightAndAdvance('TX');
  assert.equal(result.result, 'right');
  assert.equal(result.prevNode, 'TX');
  assert.equal(eng.getNodeState('TX'), 'passed');
  // Other nodes still available.
  assert.equal(eng.getNodeState('CA'), 'available');
  assert.equal(eng.getNodeState('ME'), 'available');
});

test('free: markWrongAndAdvance on any node marks it failed', () => {
  const eng = freshUs('free');
  const result = eng.markWrongAndAdvance('CA');
  assert.equal(result.result, 'wrong');
  assert.equal(eng.getNodeState('CA'), 'failed');
  // nextNode is null in free mode.
  assert.equal(result.nextNode, null);
});

test('free: allDone only when all nodes are passed', () => {
  const eng = freshUs('free');
  const totalNodes = usData.path.length;
  // Pass all but one.
  for (let i = 0; i < totalNodes - 1; i++) {
    const r = eng.markRightAndAdvance(usData.path[i]);
    assert.equal(r.allDone, false);
  }
  // Pass the last one.
  const last = eng.markRightAndAdvance(usData.path[totalNodes - 1]);
  assert.equal(last.allDone, true);
});

test('free: getAdventure returns free', () => {
  const eng = freshUs('free');
  assert.equal(eng.getAdventure(), 'free');
});

test('sequential: getAdventure returns sequential', () => {
  const eng = freshUs('sequential');
  assert.equal(eng.getAdventure(), 'sequential');
});

test('free: save/load round-trip preserves adventure type', () => {
  const eng1 = freshUs('free');
  eng1.markRightAndAdvance('TX');
  eng1.markWrongAndAdvance('CA');

  const save = eng1.toSaveObj();
  assert.equal(save.adventure, 'free');

  const eng2 = freshUs(); // default sequential
  eng2.loadFromSave(save);
  assert.equal(eng2.getAdventure(), 'free');
  assert.equal(eng2.getNodeState('TX'), 'passed');
  assert.equal(eng2.getNodeState('CA'), 'failed');
});

test('free: getFrontierNode returns getCurrentNode', () => {
  const eng = freshUs('free');
  eng.markRightAndAdvance('TX');
  // getFrontierNode in free mode = getCurrentNode (start node, since we only passed TX out-of-order).
  assert.equal(eng.getFrontierNode(), eng.getCurrentNode());
});

test('sequential: getFrontierNode returns lowest unpassed node', () => {
  const eng = freshUs('sequential');
  // Pass ME.
  eng.markRightAndAdvance();
  // Fail NH - still available.
  eng.markWrongAndAdvance(); // current advances to VT
  // Frontier (lowest unpassed) should be NH (failed = unpassed).
  assert.equal(eng.getFrontierNode(), 'NH');
});

// ---------------------------------------------------------------------------
// getContinentCompletionForCountry tests (world mode)
// ---------------------------------------------------------------------------

test('continent: returns continent name and false when not yet complete', () => {
  const eng = freshWorld();
  // Pass ISL only - Europe is not complete yet.
  const result = eng.markRightAndAdvance('ISL');
  const cc = eng.getContinentCompletionForCountry('ISL');
  assert.equal(cc.continent, 'Europe');
  assert.equal(cc.isContinentComplete, false);
});

test('continent: isContinentComplete true when all continent nodes are passed', () => {
  const eng = freshWorld();
  // Find all European countries in the path.
  const europeanNodes = worldData.path.filter(id => {
    const n = worldData.nodes[id];
    return n && n.continent === 'Europe';
  });
  assert.ok(europeanNodes.length > 0, 'should have European nodes');

  // Pass all European nodes.
  for (const id of europeanNodes) {
    eng.markRightAndAdvance(id);
  }

  // Check the last European node triggers continent completion.
  const lastEu = europeanNodes[europeanNodes.length - 1];
  const cc = eng.getContinentCompletionForCountry(lastEu);
  assert.equal(cc.continent, 'Europe');
  assert.equal(cc.isContinentComplete, true);
});

test('continent: isContinentComplete false if one continent node still not passed', () => {
  const eng = freshWorld();
  const europeanNodes = worldData.path.filter(id => {
    const n = worldData.nodes[id];
    return n && n.continent === 'Europe';
  });
  // Pass all European nodes except the last one.
  for (let i = 0; i < europeanNodes.length - 1; i++) {
    eng.markRightAndAdvance(europeanNodes[i]);
  }
  const secondToLast = europeanNodes[europeanNodes.length - 2];
  const cc = eng.getContinentCompletionForCountry(secondToLast);
  assert.equal(cc.isContinentComplete, false);
});

test('continent: returns false in US mode (not world)', () => {
  const eng = freshUs();
  eng.markRightAndAdvance('ME');
  const cc = eng.getContinentCompletionForCountry('ME');
  assert.equal(cc.continent, null);
  assert.equal(cc.isContinentComplete, false);
});

test('continent: returns false for unknown node id', () => {
  const eng = freshWorld();
  const cc = eng.getContinentCompletionForCountry('XXXX');
  assert.equal(cc.continent, null);
  assert.equal(cc.isContinentComplete, false);
});

// ---------------------------------------------------------------------------
// setDisplayedNode / getDisplayedNode tests
// ---------------------------------------------------------------------------

test('displayedNode: starts at startNode', () => {
  const eng = freshUs();
  assert.equal(eng.getDisplayedNode(), usData.startNode);
  assert.equal(eng.getCurrentNode(), usData.startNode);
});

test('displayedNode: sequential advance updates displayedNode to next frontier', () => {
  const eng = freshUs('sequential');
  eng.markRightAndAdvance(); // ME -> NH
  // Both getCurrentNode and getDisplayedNode should return NH.
  assert.equal(eng.getDisplayedNode(), 'NH');
  assert.equal(eng.getCurrentNode(), 'NH');
});

test('displayedNode: setDisplayedNode in free mode lets character stay at clicked node', () => {
  const eng = freshUs('free');
  // Player clicks TX; engine tracks it.
  eng.setDisplayedNode('TX');
  assert.equal(eng.getDisplayedNode(), 'TX');
  assert.equal(eng.getCurrentNode(), 'TX');
  // Answering ISL in free mode does NOT auto-update displayedNode.
  eng.markRightAndAdvance('ME');
  // Character still at TX (caller must call setDisplayedNode again to move it).
  assert.equal(eng.getDisplayedNode(), 'TX');
});

test('displayedNode: setDisplayedNode ignores unknown nodeId', () => {
  const eng = freshUs('free');
  eng.setDisplayedNode('UNKNOWN_NODE');
  // Should still be at startNode.
  assert.equal(eng.getDisplayedNode(), usData.startNode);
});

test('displayedNode: save/load round-trips displayedNode', () => {
  const eng1 = freshUs('free');
  eng1.setDisplayedNode('CA');
  eng1.markRightAndAdvance('TX');

  const save = eng1.toSaveObj();
  assert.equal(save.displayedNode, 'CA');

  const eng2 = freshUs('free');
  eng2.loadFromSave(save);
  assert.equal(eng2.getDisplayedNode(), 'CA');
  assert.equal(eng2.getCurrentNode(), 'CA');
});

test('displayedNode: loadFromSave without displayedNode falls back to currentNode', () => {
  const eng = freshUs('sequential');
  const legacySave = {
    mode: 'us',
    currentNode: 'MA',
    passedNodes: ['ME', 'NH', 'VT'],
    failedNodes: [],
    starsEarned: [],
    // No displayedNode field (old save format).
  };
  eng.loadFromSave(legacySave);
  // Should fall back to currentNode.
  assert.equal(eng.getDisplayedNode(), 'MA');
  assert.equal(eng.getCurrentNode(), 'MA');
});
