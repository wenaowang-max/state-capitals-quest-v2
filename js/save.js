export const SAVE_KEY = 'state_capitals_quest_v2_save';

export function readSave() {
  // Returns parsed object or null if missing/invalid JSON.
  try {
    const raw = globalThis.localStorage?.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function writeSave(obj) {
  // Serializes and writes. No error if localStorage missing (silently no-op).
  try {
    globalThis.localStorage?.setItem(SAVE_KEY, JSON.stringify(obj));
  } catch {}
}

export function clearSave() {
  try {
    globalThis.localStorage?.removeItem(SAVE_KEY);
  } catch {}
}
