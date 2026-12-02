import "server-only";
import type { Field, Resource } from "./resources";
import type { ClientField } from "@/components/admin/ResourceForm";

export const toClientFields = (fs: Field[]): ClientField[] => fs.map((f) => ({ name: f.name, label: f.label, type: f.type, required: f.required, options: f.options, hint: f.hint, immutable: f.immutable, picker: f.picker }));

/** DB row → form values (arrays → lines, timestamps → UTC datetime-local strings). */
export function rowToForm(r: Resource, row: Record<string, unknown>): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const f of r.fields) {
    const x = row[f.name];
    v[f.name] = f.type === "textlist" || f.type === "numlist" ? (Array.isArray(x) ? x.join("\n") : "")
      : f.type === "datetime" ? (x ? new Date(String(x)).toISOString().slice(0, 16) : "")
      : f.type === "bool" ? !!x : x ?? "";
  }
  return v;
}
export const fmtCell = (x: unknown): string => x === null || x === undefined ? "—" : typeof x === "boolean" ? (x ? "yes" : "no") : String(x).length > 48 ? `${String(x).slice(0, 46)}…` : String(x);
