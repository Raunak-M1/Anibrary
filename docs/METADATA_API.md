# ANIBRARY — Metadata API notes (AniList)

**Status: not integrated.** Nothing in the app calls AniList today. `ANILIST_API_URL` in `.env.example` and the `anime.anilist_id` column are placeholders for it; no code reads them. When no provider is configured the Owner enters data by hand (the schedule, posters and descriptions stay manual) and the UI never shows made-up results.

## What AniList offers
- A public GraphQL API at `https://graphql.anilist.co` (read access to public data needs no key).
- Documented limit: **90 requests/minute**; AniList currently runs a **degraded 30/minute** "until the API is fully restored", and there is an extra burst limiter without published numbers. When limited you get **HTTP 429** with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and a 1-minute timeout. Rate-limit raises were not being accepted when this was checked. (Source: <https://docs.anilist.co/guide/rate-limiting>.)
- **Read AniList's terms of use yourself before building** (especially for commercial sites and for showing their images); the rate-limit page does not cover them. **[you]**

## Suggested design (Owner-triggered import, not live lookups)
1. A server-only function `fetchAniList(query, variables)` using `process.env.ANILIST_API_URL`, `AbortSignal.timeout(8000)`, and one retry that honours `Retry-After`. On any error return `{ ok: false, error }`; the admin page shows "AniList is unavailable, try again later". **Never substitute guessed data.**
2. An Owner-only admin action "Import from AniList" (search by title → pick a result → review → save). Imports are explicit, audited, one title at a time, so rate limits are never an issue and nothing changes without the Owner seeing it.
3. Store the provider id in `anime.anilist_id` so a re-import updates the same row.
4. Optional later: a nightly job (cron, same bearer pattern as `/api/cron/reminders`) that refreshes `status`, `episode_count` and the next airing time for titles that already have an `anilist_id`, at most ~20 requests per run.

## Field mapping
| AniList `Media` field | ANIBRARY column |
|---|---|
| `id` | `anime.anilist_id` |
| `title.romaji` / `english` / `native` | `title` / `title_english` / `title_native` |
| `synonyms` | `alt_titles` (also searched; see migration 4) |
| `description` (plain text, `asHtml: false`) | `description` |
| `coverImage.extraLarge` | `poster_url` (host `s4.anilist.co` is already allowed in `next.config.ts`) |
| `bannerImage` | `backdrop_url` |
| `format` | `format` (TV, MOVIE, OVA, ONA, SPECIAL, TV_SHORT) |
| `status` | `status` (RELEASING, FINISHED, NOT_YET_RELEASED, CANCELLED, HIATUS) |
| `season`, `seasonYear` | `season`, `release_year` |
| `episodes` | `episode_count` |
| `averageScore` (0–100) | `rating` (divide by 10; keep it clearly "AniList score") |
| `genres`, `tags{name}` | `genres` / `tags` through the existing link tables (use the Owner "genres, tags & related" page logic) |
| `studios{nodes{name isAnimationStudio}}` | `studio` (first with `isAnimationStudio`) |
| `relations` | `anime_relations` (only when the related title already exists here) |
| `nextAiringEpisode{episode airingAt}` | `schedule` rows (Part 2's "auto-fill" item) |

Query shape (illustrative, not tested here):
```graphql
query ($search: String) { Page(perPage: 8) { media(search: $search, type: ANIME) {
  id title { romaji english native } synonyms description(asHtml: false)
  coverImage { extraLarge } bannerImage format status season seasonYear episodes averageScore
  genres tags { name } studios { nodes { name isAnimationStudio } }
  nextAiringEpisode { episode airingAt } } } }
```

## Rules to keep
- Provider data is **metadata only**. It never adds a video source: those are entered by the Owner and only for content the Owner is authorized to distribute.
- Keep images hot-linked from the provider or copy them only if its terms allow; never claim them as your own artwork.
- Cache what you fetched in the database; do not call the provider on every page view.
- MyAnimeList needs its own OAuth application and a different API; it is a separate piece of work.
