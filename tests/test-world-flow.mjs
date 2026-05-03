/**
 * test-world-flow.mjs - Verify WalkEngine sequential flow for world mode.
 *
 * Simulates correct answers for the first few countries (ISL → GBR → IRL)
 * and confirms the engine state machine transitions correctly.
 *
 * Run with: node --test tests/test-world-flow.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { WalkEngine } from '../js/walk-engine.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const worldData = JSON.parse(readFileSync(join(root, 'data/world.json'), 'utf8'));

function freshWorldSeq() {
  return new WalkEngine(worldData, { adventure: 'sequential' });
}

// ---------------------------------------------------------------------------
// Test: ISL is the start node
// ---------------------------------------------------------------------------
test('world sequential: starts at ISL', () => {
  const eng = freshWorldSeq();
  assert.equal(eng.getCurrentNode(), 'ISL');
  assert.equal(eng.getNodeState('ISL'), 'available');
  assert.equal(eng.getNodeState('GBR'), 'locked');
});

// ---------------------------------------------------------------------------
// Test: markRightAndAdvance('ISL') → nextNode=GBR, frontier=GBR
// ---------------------------------------------------------------------------
test('world sequential: correct answer on ISL advances to GBR', () => {
  const eng = freshWorldSeq();

  const result = eng.markRightAndAdvance('ISL');

  assert.equal(result.result, 'right', 'result should be right');
  assert.equal(result.prevNode, 'ISL', 'prevNode should be ISL');
  assert.equal(result.nextNode, 'GBR', 'nextNode should be GBR');
  assert.equal(result.allDone, false, 'allDone should be false');
  assert.equal(result.starEarned, 'ISL', 'starEarned should be ISL (world per-country star)');

  // Frontier should now be GBR.
  assert.equal(eng.getCurrentNode(), 'GBR', 'getCurrentNode should return GBR');
  assert.equal(eng.getFrontierNode(), 'GBR', 'getFrontierNode should return GBR');

  // ISL is now passed; GBR is now available.
  assert.equal(eng.getNodeState('ISL'), 'passed');
  assert.equal(eng.getNodeState('GBR'), 'available');
  assert.equal(eng.getNodeState('IRL'), 'locked');
});

// ---------------------------------------------------------------------------
// Test: regionChanged should be false (ISL and GBR are both Europe)
// ---------------------------------------------------------------------------
test('world sequential: ISL→GBR does not trigger regionChanged', () => {
  const eng = freshWorldSeq();
  const result = eng.markRightAndAdvance('ISL');

  // Both Iceland and UK are in Europe.
  assert.equal(result.regionChanged, false, 'regionChanged should be false for same continent');
  assert.equal(result.newRegion, null, 'newRegion should be null');
});

// ---------------------------------------------------------------------------
// Test: isPlaneHop for ISL→GBR (both islands, expect hop)
// ---------------------------------------------------------------------------
test('world sequential: ISL→GBR is a plane hop', () => {
  const eng = freshWorldSeq();
  const result = eng.markRightAndAdvance('ISL');

  // ISL is an island (isIsland:true), GBR is an island. The engine marks island-to-island
  // as a plane hop when the adjacent array is empty.
  assert.equal(result.isPlaneHop, true, 'ISL→GBR should be a plane hop');
});

// ---------------------------------------------------------------------------
// Test: correct answer on GBR advances to IRL
// ---------------------------------------------------------------------------
test('world sequential: correct answer on GBR advances to IRL', () => {
  const eng = freshWorldSeq();

  eng.markRightAndAdvance('ISL');
  const result = eng.markRightAndAdvance('GBR');

  assert.equal(result.result, 'right');
  assert.equal(result.prevNode, 'GBR');
  assert.equal(result.nextNode, 'IRL');
  assert.equal(result.allDone, false);

  assert.equal(eng.getCurrentNode(), 'IRL');
  assert.equal(eng.getFrontierNode(), 'IRL');

  assert.equal(eng.getNodeState('ISL'), 'passed');
  assert.equal(eng.getNodeState('GBR'), 'passed');
  assert.equal(eng.getNodeState('IRL'), 'available');
});

// ---------------------------------------------------------------------------
// Test: wrong answer on ISL stays at ISL
// ---------------------------------------------------------------------------
test('world sequential: wrong answer on ISL keeps ISL as frontier', () => {
  const eng = freshWorldSeq();
  const result = eng.markWrongAndAdvance('ISL');

  assert.equal(result.result, 'wrong');
  assert.equal(result.prevNode, 'ISL');
  // Sequential wrong: frontier advances to next node.
  assert.equal(result.nextNode, 'GBR');

  // ISL is now failed; GBR is now available.
  assert.equal(eng.getNodeState('ISL'), 'failed');
  assert.equal(eng.getNodeState('GBR'), 'available');
  assert.equal(eng.getCurrentNode(), 'GBR');
});

// ---------------------------------------------------------------------------
// Test: getFrontierNode after wrong answer returns ISL (failed = lowest unpassed)
//
// Design intent: failed nodes are not "passed", so getFrontierNode returns them
// so the game can send the player back to retry. After wrong on ISL, ISL is
// still "unpassed" (just failed), so getFrontierNode returns ISL.
// The sequential _currentIndex has advanced to GBR, but getFrontierNode
// intentionally returns the lowest unpassed node for retry routing.
// ---------------------------------------------------------------------------
test('world sequential: getFrontierNode returns ISL after wrong on ISL (retry routing)', () => {
  const eng = freshWorldSeq();
  eng.markWrongAndAdvance('ISL');
  // getCurrentNode advanced to GBR.
  assert.equal(eng.getCurrentNode(), 'GBR');
  // getFrontierNode returns ISL: it's the lowest unpassed (failed, not passed) node.
  assert.equal(eng.getFrontierNode(), 'ISL');
});

// ---------------------------------------------------------------------------
// Test: three-step simulation (ISL → GBR → IRL correct answers)
// ---------------------------------------------------------------------------
test('world sequential: three correct answers advance frontier correctly', () => {
  const eng = freshWorldSeq();
  const path = worldData.path;

  eng.markRightAndAdvance('ISL');
  eng.markRightAndAdvance('GBR');
  const r = eng.markRightAndAdvance('IRL');

  assert.equal(r.nextNode, path[3], `nextNode should be path[3]=${path[3]}`);
  assert.equal(eng.getFrontierNode(), path[3]);
  assert.equal(eng.getNodeState('ISL'), 'passed');
  assert.equal(eng.getNodeState('GBR'), 'passed');
  assert.equal(eng.getNodeState('IRL'), 'passed');
});
