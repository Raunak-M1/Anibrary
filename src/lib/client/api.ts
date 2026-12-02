/** Browser-side JSON helper. Never throws: network failures come back as { ok: false, status: 0 }. */
export interface ApiResult<T = Record<string, unknown>> { ok: boolean; status: number; data: T & { message?: string; error?: string } }

export async function api<T = Record<string, unknown>>(url: string, method: "POST" | "PUT" | "PATCH" | "DELETE" | "GET", body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as ApiResult<T>["data"];
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "network", message: "Network error. Check your connection and try again." } as ApiResult<T>["data"] };
  }
}

export const msg = (r: ApiResult, fallback = "Something went wrong. Please try again.") => r.data.message ?? fallback;
