import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// In-memory localStorage mock for Node
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const {
  SAVE_KEY,
  SAVE_KEY_PREFIX,
  PREFS_KEY,
  readSave,
  writeSave,
  clearSave,
  readPrefs,
  writePrefs,
} = await import('../js/save.js');

beforeEach(() => store.clear());

// ---------------------------------------------------------------------------
// Legacy SAVE_KEY still exported (backward compat)
// ---------------------------------------------------------------------------

test('SAVE_KEY is the v2 key (does not collide with v1)', () => {
  assert.equal(SAVE_KEY, 'state_capitals_quest_v2_save');
});

// ---------------------------------------------------------------------------
// SAVE_KEY_PREFIX and PREFS_KEY constants
// ---------------------------------------------------------------------------

test('SAVE_KEY_PREFIX is correct', () => {
  assert.equal(SAVE_KEY_PREFIX, 'state_capitals_quest_v2_save_');
});

test('PREFS_KEY is correct', () => {
  assert.equal(PREFS_KEY, 'state_capitals_quest_v2_prefs');
});

// ---------------------------------------------------------------------------
// Mode-keyed save: readSave(mode)
// ---------------------------------------------------------------------------

test('readSave returns null when no save exists (us)', () => {
  assert.equal(readSave('us'), null);
});

test('readSave returns null when no save exists (world)', () => {
  assert.equal(readSave('world'), null);
});

test('writeSave then readSave round-trips an object (us)', () => {
  const obj = {
    mode: 'us',
    adventure: 'sequential',
    character: 'boy',
    difficulty: 'easy',
    currentNode: 'ME',
    passedNodes: [],
    failedNodes: [],
    starsEarned: [],
  };
  writeSave('us', obj);
  assert.deepEqual(readSave('us'), obj);
});

test('writeSave then readSave round-trips an object (world)', () => {
  const obj = { mode: 'world', currentNode: 'ISL', passedNodes: [], failedNodes: [], starsEarned: [] };
  writeSave('world', obj);
  assert.deepEqual(readSave('world'), obj);
});

test('us and world saves are independent', () => {
  const usObj = { mode: 'us', currentNode: 'ME', passedNodes: [], failedNodes: [], starsEarned: [] };
  const worldObj = { mode: 'world', currentNode: 'ISL', passedNodes: [], failedNodes: [], starsEarned: [] };
  writeSave('us', usObj);
  writeSave('world', worldObj);
  assert.deepEqual(readSave('us'), usObj);
  assert.deepEqual(readSave('world'), worldObj);
});

test('readSave returns null on invalid JSON (us)', () => {
  store.set(SAVE_KEY_PREFIX + 'us', '{not valid');
  assert.equal(readSave('us'), null);
});

test('clearSave removes the save (us)', () => {
  writeSave('us', { x: 1 });
  clearSave('us');
  assert.equal(readSave('us'), null);
});

test('clearSave only removes the target mode save', () => {
  writeSave('us', { x: 1 });
  writeSave('world', { y: 2 });
  clearSave('us');
  assert.equal(readSave('us'), null);
  assert.deepEqual(readSave('world'), { y: 2 });
});

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------

test('readPrefs returns empty object when no prefs exist', () => {
  assert.deepEqual(readPrefs(), {});
});

test('writePrefs then readPrefs round-trips prefs', () => {
  writePrefs({ lastMode: 'us', lastCharacter: 'girl', lastAdventure: 'sequential' });
  const prefs = readPrefs();
  assert.equal(prefs.lastMode, 'us');
  assert.equal(prefs.lastCharacter, 'girl');
  assert.equal(prefs.lastAdventure, 'sequential');
});

test('writePrefs merges with existing prefs', () => {
  writePrefs({ lastMode: 'us', lastCharacter: 'boy' });
  writePrefs({ lastAdventure: 'free' });
  const prefs = readPrefs();
  assert.equal(prefs.lastMode, 'us');
  assert.equal(prefs.lastCharacter, 'boy');
  assert.equal(prefs.lastAdventure, 'free');
});

test('writePrefs overwrites existing keys', () => {
  writePrefs({ lastMode: 'us' });
  writePrefs({ lastMode: 'world' });
  assert.equal(readPrefs().lastMode, 'world');
});
