export interface Account { id: string; role: "member" | "admin" }

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "요청에 실패했습니다");
  return json;
}

export const api = {
  session: () => post<{ user: Account | null }>("/api/session"),
  login: (id: string, password: string) => post<{ user: Account }>("/api/auth/login", { id, password }),
  signup: (id: string, password: string, confirm: string) => post<{ user: Account }>("/api/auth/signup", { id, password, confirm }),
  logout: () => post<{ ok: boolean }>("/api/auth/logout"),
};

/** Fire-and-forget; never blocks or breaks play (offline, storage down, etc.). */
export function track(type: "season_start" | "match_end" | "season_end", data: Record<string, unknown> = {}) {
  try {
    void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, data }), keepalive: true }).catch(() => {});
  } catch {
    /* ignore */
  }
}
