import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// In-memory localStorage mock for Node
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { SAVE_KEY, readSave, writeSave, clearSave } = await import('../js/save.js');

beforeEach(() => store.clear());

test('readSave returns null when no save exists', () => {
  assert.equal(readSave(), null);
});

test('writeSave then readSave round-trips an object', () => {
  const obj = { mode: 'us', currentNode: 'ME', completedNodes: [], starsEarned: [] };
  writeSave(obj);
  assert.deepEqual(readSave(), obj);
});

test('readSave returns null on invalid JSON', () => {
  store.set(SAVE_KEY, '{not valid');
  assert.equal(readSave(), null);
});

test('clearSave removes the save', () => {
  writeSave({ x: 1 });
  clearSave();
  assert.equal(readSave(), null);
});

test('SAVE_KEY is the v2 key (does not collide with v1)', () => {
  assert.equal(SAVE_KEY, 'state_capitals_quest_v2_save');
});
