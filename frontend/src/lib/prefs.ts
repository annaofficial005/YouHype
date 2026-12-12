// Device-level app preferences (work without an account), persisted in localStorage.
export interface Prefs { feedSound: boolean; volume: number; reduceMotion: boolean }
const KEY = "yh-prefs";
const DEFAULTS: Prefs = { feedSound: true, volume: 0.9, reduceMotion: false };

export function getPrefs(): Prefs {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>) }; } catch { return DEFAULTS; }
}
export function setPrefs(p: Partial<Prefs>): Prefs {
  const next = { ...getPrefs(), ...p };
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("yh-prefs"));
  return next;
}
