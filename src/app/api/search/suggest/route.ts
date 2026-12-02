import { clientIp, json } from "@/lib/http";
import { suggestTitles } from "@/lib/catalog";
import { createLimiter } from "@/lib/ratelimit";

export const runtime = "nodejs";
const limiter = createLimiter({ windowMs: 60_000, max: 90 });

/** GET /api/search/suggest?q=text → up to 6 titles. Empty q returns the most-followed titles ("trending"). Public catalogue data only. */
export async function GET(req: Request) {
  if (!limiter.hit(clientIp(req)).ok) return json({ error: "rate_limited" }, 429);
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80);
  return json({ items: await suggestTitles(q) });
}
