import { RESERVED_USERNAMES, USERNAME_RE } from "./validation.ts";

const clean = (s: string) => s.replace(/[^A-Za-z0-9_]/g, "");

/**
 * Safe username variations for a taken/invalid name, e.g. AnimeFan → AnimeFan07, AnimeFanX, RealAnimeFan, AnimeFan_01.
 * Pure and deterministic for a given `rand`; availability is checked separately against the database.
 */
export function candidateUsernames(requested: string, rand: () => number = Math.random, max = 12): string[] {
  let base = clean(requested).slice(0, 14);
  if (base.length < 3) base = (base + "AnimeFan").slice(0, 8);
  const two = () => String(Math.floor(rand() * 90) + 10);
  const three = () => String(Math.floor(rand() * 900) + 100);
  const raw = [
    `${base}${two()}`, `${base}X`, `Real${base}`, `${base}_01`, `The${base}`, `${base}_${two()}`, `${base}${three()}`,
    `${base}Fan`, `${base}_${three()}`, `Not${base}`, `${base}${two()}${two()}`, `${base}_x`,
  ];
  const seen = new Set<string>([requested.toLowerCase()]);
  const out: string[] = [];
  for (const c of raw) {
    // trim from the base (not the suffix) when over 20 chars so the variation stays recognisable
    const name = c.length > 20 ? c.slice(c.length - 20) : c;
    const key = name.toLowerCase();
    if (!USERNAME_RE.test(name) || seen.has(key) || RESERVED_USERNAMES.includes(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}
