/**
 * Config-driven registry for the Owner panel's CRUD. PURE (no server-only imports) so it can be unit-tested.
 * The registry is the allow-list: only listed tables and listed columns can ever be written, so there is no
 * mass-assignment path to columns such as audit fields, user roles or the Owner tables.
 */
import { z } from "zod";

export type FieldType = "text" | "textarea" | "number" | "bool" | "select" | "url" | "datetime" | "uuid" | "textlist" | "numlist";

export interface Field {
  name: string; label: string; type: FieldType; required?: boolean; options?: readonly string[];
  max?: number; min?: number; hint?: string; slug?: boolean; immutable?: boolean;
  /** Show menus (Anime → Season → …) instead of a box for pasting an ID. */
  picker?: "anime" | "season" | "episode" | "source" | "server" | "language";
}
export interface Resource {
  key: string; label: string; singular: string; table: string; pk: string; pkType: "uuid" | "int" | "text";
  fields: Field[]; listCols: string[]; orderBy: string; orderAsc?: boolean; searchCol?: string;
  canCreate?: boolean; canDelete?: boolean; hint?: string;
  /** Extra cross-field validation (e.g. paired intro/outro timestamps). Returns an error message or null. */
  check?: (v: Record<string, unknown>) => string | null;
}

const QUALITIES = [144, 240, 360, 480, 720, 1080, 1440, 2160] as const;
const pairCheck = (v: Record<string, unknown>, a: string, b: string, label: string) => {
  const x = v[a] ?? null, y = v[b] ?? null;
  if ((x === null) !== (y === null)) return `${label}: set both start and end, or neither.`;
  if (x !== null && y !== null && (Number(x) < 0 || Number(y) <= Number(x))) return `${label}: end must be after start.`;
  return null;
};
const skipChecks = (v: Record<string, unknown>) => pairCheck(v, "intro_start", "intro_end", "Intro") ?? pairCheck(v, "outro_start", "outro_end", "Outro");
const skipFields: Field[] = [
  { name: "intro_start", label: "Intro start (s)", type: "number", min: 0 }, { name: "intro_end", label: "Intro end (s)", type: "number", min: 0 },
  { name: "outro_start", label: "Outro start (s)", type: "number", min: 0 }, { name: "outro_end", label: "Outro end (s)", type: "number", min: 0 },
];

export const RESOURCES: Resource[] = [
  {
    key: "anime", label: "Anime", singular: "anime", table: "anime", pk: "id", pkType: "uuid", orderBy: "updated_at", searchCol: "title",
    listCols: ["title", "format", "status", "is_featured"], canCreate: true, canDelete: true,
    hint: "Deleting an anime also deletes its seasons, episodes and sources. Prefer archiving (set “Archived at”).",
    fields: [
      { name: "title", label: "Title", type: "text", required: true, max: 200 },
      { name: "slug", label: "Slug", type: "text", required: true, slug: true, max: 120, hint: "lowercase-with-dashes; part of the public URL" },
      { name: "title_english", label: "English title", type: "text", max: 200 }, { name: "title_native", label: "Native title", type: "text", max: 200 },
      { name: "alt_titles", label: "Alternative titles", type: "textlist", hint: "one per line" },
      { name: "description", label: "Description", type: "textarea", max: 5000 },
      { name: "poster_url", label: "Poster URL (https)", type: "url" }, { name: "backdrop_url", label: "Backdrop URL (https)", type: "url" },
      { name: "format", label: "Format", type: "select", required: true, options: ["TV", "MOVIE", "OVA", "ONA", "SPECIAL", "TV_SHORT"] },
      { name: "status", label: "Status", type: "select", required: true, options: ["RELEASING", "FINISHED", "NOT_YET_RELEASED", "CANCELLED", "HIATUS"] },
      { name: "release_year", label: "Release year", type: "number", min: 1900, max: 2100 },
      { name: "season", label: "Season", type: "select", options: ["WINTER", "SPRING", "SUMMER", "FALL"] },
      { name: "episode_count", label: "Episode count", type: "number", min: 0, max: 5000 }, { name: "studio", label: "Studio", type: "text", max: 120 },
      { name: "is_featured", label: "Featured on homepage", type: "bool" }, { name: "archived_at", label: "Archived at", type: "datetime", hint: "set to hide from the public site" },
    ],
  },
  {
    key: "seasons", label: "Seasons", singular: "season", table: "seasons", pk: "id", pkType: "uuid", orderBy: "number", orderAsc: true,
    listCols: ["anime_id", "number", "title"], canCreate: true, canDelete: true,
    fields: [
      { name: "anime_id", label: "Anime", type: "uuid", required: true, immutable: true, picker: "anime" }, { name: "number", label: "Season number (0 = specials)", type: "number", required: true, min: 0, max: 99 },
      { name: "title", label: "Title", type: "text", max: 200 },
    ],
  },
  {
    key: "episodes", label: "Episodes", singular: "episode", table: "episodes", pk: "id", pkType: "uuid", orderBy: "created_at",
    listCols: ["season_id", "number", "title", "is_published"], canCreate: true, canDelete: true, check: skipChecks,
    hint: "Episodes are hidden from the public until “Published” is on.",
    fields: [
      { name: "season_id", label: "Season", type: "uuid", required: true, immutable: true, picker: "season" }, { name: "number", label: "Episode number", type: "number", required: true, min: 0.1, max: 9999 },
      { name: "title", label: "Title", type: "text", max: 200 }, { name: "thumbnail_url", label: "Thumbnail URL (https)", type: "url" },
      { name: "duration_seconds", label: "Duration (s)", type: "number", min: 1, max: 86400 }, { name: "released_at", label: "Released at", type: "datetime" },
      { name: "is_published", label: "Published", type: "bool" }, ...skipFields,
    ],
  },
  {
    key: "servers", label: "Servers", singular: "server", table: "video_servers", pk: "id", pkType: "uuid", orderBy: "sort_order", orderAsc: true,
    listCols: ["label", "name", "enabled", "sort_order"], canCreate: true, canDelete: true,
    hint: "Servers are data, not code: add or disable them here and the player updates.",
    fields: [
      { name: "label", label: "Label (e.g. HD-1)", type: "text", required: true, max: 24 }, { name: "name", label: "Name", type: "text", max: 80 },
      { name: "enabled", label: "Enabled", type: "bool" }, { name: "sort_order", label: "Sort order", type: "number", min: -9999, max: 9999 },
      { name: "supported_formats", label: "Supported formats", type: "textlist", hint: "any of: hls, mp4, dash, embed — one per line" },
    ],
  },
  {
    key: "languages", label: "Languages", singular: "language", table: "languages", pk: "id", pkType: "int", orderBy: "sort_order", orderAsc: true,
    listCols: ["code", "label", "enabled", "sort_order"], canCreate: true, canDelete: true,
    fields: [
      { name: "code", label: "Code (e.g. ja, en, pt-BR)", type: "text", required: true, max: 10 }, { name: "label", label: "Label", type: "text", required: true, max: 60 },
      { name: "enabled", label: "Enabled", type: "bool" }, { name: "sort_order", label: "Sort order", type: "number", min: -9999, max: 9999 },
    ],
  },
  {
    key: "sources", label: "Video sources", singular: "video source", table: "video_sources", pk: "id", pkType: "uuid", orderBy: "created_at",
    listCols: ["episode_id", "server_id", "provider_type", "enabled"], canCreate: true, canDelete: true, check: skipChecks,
    hint: "Only add sources you are authorized to distribute or embed. The authorization note is required and kept for audit.",
    fields: [
      { name: "episode_id", label: "Episode", type: "uuid", required: true, immutable: true, picker: "episode" }, { name: "server_id", label: "Server", type: "uuid", required: true, immutable: true, picker: "server" },
      { name: "display_label", label: "Display label", type: "text", max: 60 }, { name: "url", label: "URL (https)", type: "url", required: true },
      { name: "provider_type", label: "Provider type", type: "select", required: true, options: ["hls", "mp4", "dash", "embed"] },
      { name: "enabled", label: "Enabled", type: "bool" }, { name: "priority", label: "Priority", type: "number", min: -9999, max: 9999 },
      { name: "qualities", label: "Qualities", type: "numlist", hint: `any of ${QUALITIES.join(", ")} — one per line` },
      ...skipFields,
      { name: "authorization_note", label: "Authorization note (who permits distribution)", type: "textarea", required: true, max: 1000 },
      { name: "notes", label: "Internal notes", type: "textarea", max: 2000 },
    ],
  },
  {
    key: "audio", label: "Audio tracks", singular: "audio track", table: "audio_tracks", pk: "id", pkType: "uuid", orderBy: "id",
    listCols: ["source_id", "language_id", "kind", "is_default"], canCreate: true, canDelete: true,
    fields: [
      { name: "source_id", label: "Video source", type: "uuid", required: true, immutable: true, picker: "source" }, { name: "language_id", label: "Language", type: "number", required: true, min: 1, picker: "language" },
      { name: "kind", label: "Kind (sub = original audio, dub = localized)", type: "select", required: true, options: ["sub", "dub"] },
      { name: "label", label: "Label", type: "text", max: 60 }, { name: "is_default", label: "Default", type: "bool" },
    ],
  },
  {
    key: "subtitles", label: "Subtitle tracks", singular: "subtitle track", table: "subtitle_tracks", pk: "id", pkType: "uuid", orderBy: "id",
    listCols: ["source_id", "language_id", "format", "is_default"], canCreate: true, canDelete: true,
    hint: "The player renders WebVTT only; other formats are stored but not displayed.",
    fields: [
      { name: "source_id", label: "Video source", type: "uuid", required: true, immutable: true, picker: "source" }, { name: "language_id", label: "Language", type: "number", required: true, min: 1, picker: "language" },
      { name: "label", label: "Label", type: "text", max: 60 }, { name: "file_url", label: "File URL (https)", type: "url" },
      { name: "format", label: "Format", type: "select", options: ["vtt", "srt", "ass"] }, { name: "is_default", label: "Default", type: "bool" },
    ],
  },
  {
    key: "banners", label: "Homepage banners", singular: "banner", table: "homepage_banners", pk: "id", pkType: "uuid", orderBy: "sort_order", orderAsc: true,
    listCols: ["headline", "enabled", "sort_order"], canCreate: true, canDelete: true,
    fields: [
      { name: "anime_id", label: "Anime", type: "uuid", picker: "anime", hint: "The hero shows this anime; the image below is optional (otherwise its backdrop is used)." }, { name: "headline", label: "Headline", type: "text", max: 140 },
      { name: "image_url", label: "Image URL (https)", type: "url" }, { name: "enabled", label: "Enabled", type: "bool" }, { name: "sort_order", label: "Sort order", type: "number", min: -9999, max: 9999 },
    ],
  },
  {
    key: "sections", label: "Homepage sections", singular: "section", table: "homepage_sections", pk: "key", pkType: "text", orderBy: "sort_order", orderAsc: true,
    listCols: ["key", "title", "enabled", "sort_order"], canCreate: false, canDelete: false,
    fields: [
      { name: "title", label: "Title", type: "text", required: true, max: 80 }, { name: "enabled", label: "Enabled", type: "bool" }, { name: "sort_order", label: "Sort order", type: "number", min: -9999, max: 9999 },
    ],
  },
  {
    key: "news", label: "News", singular: "news article", table: "news_articles", pk: "id", pkType: "uuid", orderBy: "created_at", searchCol: "title",
    listCols: ["title", "category", "published_at"], canCreate: true, canDelete: true, hint: "Leave “Published at” empty to keep it as a draft.",
    fields: [
      { name: "title", label: "Title", type: "text", required: true, max: 200 }, { name: "slug", label: "Slug", type: "text", required: true, slug: true, max: 120 },
      { name: "category", label: "Category", type: "text", required: true, max: 40 }, { name: "body", label: "Body (plain text)", type: "textarea", required: true, max: 20000 },
      { name: "published_at", label: "Published at", type: "datetime" },
    ],
  },
  {
    key: "guides", label: "Guides & FAQ", singular: "guide", table: "guides", pk: "id", pkType: "uuid", orderBy: "sort_order", orderAsc: true, searchCol: "title",
    listCols: ["title", "is_faq", "published", "sort_order"], canCreate: true, canDelete: true,
    fields: [
      { name: "title", label: "Title / question", type: "text", required: true, max: 200 }, { name: "slug", label: "Slug", type: "text", required: true, slug: true, max: 120 },
      { name: "body", label: "Body / answer (plain text)", type: "textarea", required: true, max: 20000 }, { name: "is_faq", label: "Is an FAQ entry", type: "bool" },
      { name: "published", label: "Published", type: "bool" }, { name: "sort_order", label: "Sort order", type: "number", min: -9999, max: 9999 },
    ],
  },
  {
    key: "categories", label: "Community categories", singular: "category", table: "community_categories", pk: "id", pkType: "int", orderBy: "sort_order", orderAsc: true,
    listCols: ["name", "slug", "sort_order"], canCreate: true, canDelete: true,
    fields: [
      { name: "name", label: "Name", type: "text", required: true, max: 60 }, { name: "slug", label: "Slug", type: "text", required: true, slug: true, max: 60 },
      { name: "sort_order", label: "Sort order", type: "number", min: -9999, max: 9999 },
    ],
  },
  {
    key: "schedule", label: "Airing schedule", singular: "schedule entry", table: "airing_schedule", pk: "id", pkType: "uuid", orderBy: "airs_at", orderAsc: false,
    listCols: ["anime_id", "episode_number", "airs_at"], canCreate: true, canDelete: true,
    fields: [
      { name: "anime_id", label: "Anime", type: "uuid", required: true, immutable: true, picker: "anime" }, { name: "episode_number", label: "Episode number", type: "number", required: true, min: 0.1, max: 9999 },
      { name: "airs_at", label: "Airs at", type: "datetime", required: true },
    ],
  },
];

export const resourceByKey = (key: string) => RESOURCES.find((r) => r.key === key);

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isHttps = (s: string) => { try { return new URL(s).protocol === "https:"; } catch { return false; } };

function fieldSchema(f: Field): z.ZodTypeAny {
  let base: z.ZodTypeAny;
  switch (f.type) {
    case "text": case "textarea": {
      let s = z.string().trim();
      if (f.required) s = s.min(1, "Required");
      if (f.max) s = s.max(f.max);
      if (f.slug) s = s.regex(SLUG, "Use lowercase letters, numbers and single dashes");
      base = s; break;
    }
    case "url": base = z.string().trim().max(2048).refine(isHttps, "Must be a valid https:// URL"); break;
    case "uuid": base = z.string().uuid(); break;
    case "number": { let n = z.number().finite(); if (f.min !== undefined) n = n.min(f.min); if (f.max !== undefined) n = n.max(f.max); base = n; break; }
    case "bool": base = z.boolean(); break;
    case "select": base = z.enum(f.options as [string, ...string[]]); break;
    case "datetime": base = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date/time").transform((s) => new Date(s).toISOString()); break;
    case "textlist": base = z.array(z.string().trim().min(1).max(200)).max(50); break;
    case "numlist": base = z.array(z.number().int()).max(20); break;
  }
  if (f.type === "bool") return f.required ? base : base.optional();
  if (f.required) return base;
  // Optional fields: empty string / null / missing all mean "no value".
  return z.preprocess((v) => (v === "" || v === undefined ? null : v), base.nullable()).optional();
}

/** Strict: unknown keys are rejected, so a request can never write a column the registry doesn't list. */
export function schemaFor(r: Resource, mode: "create" | "update") {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of r.fields) {
    if (mode === "update" && f.immutable) continue; // foreign keys can't be re-pointed on edit
    shape[f.name] = mode === "update" ? fieldSchema(f).optional() : fieldSchema(f);
  }
  return z.object(shape).strict();
}

export function validateValues(r: Resource, mode: "create" | "update", values: unknown): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const p = schemaFor(r, mode).safeParse(values);
  if (!p.success) {
    const i = p.error.issues[0];
    return { ok: false, error: `${i?.path.join(".") || "values"}: ${i?.message ?? "invalid"}` };
  }
  const data = p.data as Record<string, unknown>;
  // Resource-specific checks (e.g. intro/outro pairs, qualities, formats) run on create and on the supplied fields.
  for (const f of r.fields) {
    if (f.name === "qualities" && Array.isArray(data.qualities) && data.qualities.some((q: number) => !(QUALITIES as readonly number[]).includes(q))) return { ok: false, error: `qualities: use only ${QUALITIES.join(", ")}` };
    if (f.name === "supported_formats" && Array.isArray(data.supported_formats) && data.supported_formats.some((x: string) => !["hls", "mp4", "dash", "embed"].includes(x))) return { ok: false, error: "supported_formats: use only hls, mp4, dash, embed" };
  }
  if (mode === "create" || ["intro_start", "intro_end", "outro_start", "outro_end"].some((k) => k in data)) {
    const err = r.check?.(data);
    if (err) return { ok: false, error: err };
  }
  return { ok: true, data };
}

/** Defaults for empty create forms so booleans and NOT NULL arrays have sensible values. */
export function emptyValues(r: Resource): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const f of r.fields) v[f.name] = f.type === "bool" ? (f.name === "is_featured" || f.name === "is_published" || f.name === "is_default" || f.name === "is_faq" ? false : true) : f.type === "textlist" || f.type === "numlist" ? [] : f.type === "select" && f.required ? f.options![0] : "";
  return v;
}
