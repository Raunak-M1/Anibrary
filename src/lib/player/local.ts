/** Guest persistence (browser only). Every access is wrapped: storage can be blocked, full or absent. */

export const KEYS = {
  prefs: "anibrary:player-prefs",
  settings: "anibrary:player-settings",
  progress: "anibrary:player-progress",
} as const;

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeLocal(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export interface LocalProgress { p: number; d: number | null; c: boolean }
export type LocalProgressMap = Record<string, LocalProgress>;

const MAX_ENTRIES = 200;

export function saveLocalProgress(map: LocalProgressMap, episodeId: string, entry: LocalProgress): LocalProgressMap {
  const next: LocalProgressMap = { ...map, [episodeId]: { ...entry, c: entry.c || map[episodeId]?.c === true } };
  const keys = Object.keys(next);
  if (keys.length > MAX_ENTRIES) delete next[keys[0]!]; // bounded growth
  writeLocal(KEYS.progress, next);
  return next;
}
