/** Pure helpers for community text. No I/O, so each rule is unit-tested. */

/** @usernames in a text: 3–20 letters/numbers/underscore, not part of an email or a longer word, unique, at most `max`. Lower-cased. */
export function extractMentions(text: string, max = 5): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?<![A-Za-z0-9_@.])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])/g)) {
    const u = m[1]!.toLowerCase();
    if (!out.includes(u)) out.push(u);
    if (out.length >= max) break;
  }
  return out;
}

export const TAG_RE = /^[a-z0-9][a-z0-9-]{1,23}$/;
/** Free-form tags → lowercase slugs ("One Piece!" → "one-piece"). Invalid or duplicate ones are dropped; at most `max` survive. */
export function normalizeTags(input: string[] | string | undefined | null, max = 5): string[] {
  const raw = Array.isArray(input) ? input : typeof input === "string" ? input.split(",") : [];
  const out: string[] = [];
  for (const r of raw) {
    const slug = r.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24).replace(/-+$/g, "");
    if (TAG_RE.test(slug) && !out.includes(slug)) out.push(slug);
    if (out.length >= max) break;
  }
  return out;
}

export interface FlatComment { id: string; parentId: string | null }
export type Threaded<T extends FlatComment> = T & { depth: number; children: Threaded<T>[] };

/**
 * Turns a flat, oldest-first comment list into a tree. Replies nest up to `maxDepth` levels; a reply to a comment that
 * is already at the last level is shown under that comment's own parent, so the page never becomes a staircase.
 * A reply whose parent is missing (hidden or deleted) becomes a top-level comment.
 */
export function buildThread<T extends FlatComment>(items: T[], maxDepth = 3): Threaded<T>[] {
  const nodes = new Map<string, Threaded<T>>();
  const hostOf = new Map<string, Threaded<T>>();
  for (const i of items) nodes.set(i.id, { ...i, depth: 0, children: [] });
  const roots: Threaded<T>[] = [];
  for (const i of items) {
    const node = nodes.get(i.id)!;
    const parent = i.parentId && i.parentId !== i.id ? nodes.get(i.parentId) : undefined;
    if (!parent) { roots.push(node); continue; }
    const host = parent.depth >= maxDepth - 1 ? hostOf.get(parent.id) ?? parent : parent;
    node.depth = host === parent ? parent.depth + 1 : parent.depth;
    hostOf.set(node.id, host === parent ? parent : host);
    host.children.push(node);
  }
  return roots;
}
