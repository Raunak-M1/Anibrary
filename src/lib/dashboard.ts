/** Pure helpers for the Owner dashboard's small charts. */

/** Counts ISO timestamps per UTC day for the last `days` days (oldest first, today last). Missing days are 0. */
export function bucketByDay(dates: string[], days: number, now = new Date()): { day: string; count: number }[] {
  const dayKey = (d: Date) => d.toISOString().slice(0, 10);
  const out = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) out.set(dayKey(new Date(now.getTime() - i * 864e5)), 0);
  for (const s of dates) {
    const t = Date.parse(s); if (Number.isNaN(t)) continue;
    const k = dayKey(new Date(t));
    if (out.has(k)) out.set(k, (out.get(k) ?? 0) + 1);
  }
  return [...out].map(([day, count]) => ({ day, count }));
}

/** Top-N keys by count; ties are broken alphabetically so the order is stable. */
export function topCounts(keys: string[], n: number): { key: string; count: number }[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)).slice(0, n);
}
