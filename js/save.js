/**
 * save.js - Persistence helpers for State Capitals Quest v2.
 *
 * Each game mode stores its own save under a mode-specific key.
 * A separate prefs key stores last picked mode/character/adventure.
 *
 * All functions are no-ops (silent) when localStorage is unavailable.
 */

export const SAVE_KEY_PREFIX = 'state_capitals_quest_v2_save_';
export const PREFS_KEY = 'state_capitals_quest_v2_prefs';

// ---------------------------------------------------------------------------
// Backward-compatible alias (kept so any existing callers still compile).
// Points at the legacy single key; not used by the v2 game flow.
// ---------------------------------------------------------------------------
export const SAVE_KEY = 'state_capitals_quest_v2_save';

// ---------------------------------------------------------------------------
// Mode-keyed save
// ---------------------------------------------------------------------------

/**
 * Read the save for a given mode ('us' | 'world').
 * @param {string} mode
 * @returns {object|null}
 */
export function readSave(mode) {
  try {
    const key = mode ? SAVE_KEY_PREFIX + mode : SAVE_KEY;
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Write the save for a given mode.
 * @param {string} mode
 * @param {object} obj
 */
export function writeSave(mode, obj) {
  try {
    const key = mode ? SAVE_KEY_PREFIX + mode : SAVE_KEY;
    globalThis.localStorage?.setItem(key, JSON.stringify(obj));
  } catch {}
}

/**
 * Clear the save for a given mode.
 * @param {string} mode
 */
export function clearSave(mode) {
  try {
    const key = mode ? SAVE_KEY_PREFIX + mode : SAVE_KEY;
    globalThis.localStorage?.removeItem(key);
  } catch {}
}

// ---------------------------------------------------------------------------
// Preferences (last mode, character, adventure type)
// ---------------------------------------------------------------------------

/**
 * Read stored preferences.
 * @returns {{ lastMode?: string, lastCharacter?: string, lastAdventure?: string }}
 */
export function readPrefs() {
  try {
    const raw = globalThis.localStorage?.getItem(PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * Merge and write preferences.
 * @param {{ lastMode?: string, lastCharacter?: string, lastAdventure?: string }} prefs
 */
export function writePrefs(prefs) {
  try {
    const current = readPrefs();
    globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify({ ...current, ...prefs }));
  } catch {}
}
