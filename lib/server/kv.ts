import "server-only";

/**
 * Minimal Redis command client.
 * - Production: Upstash Redis REST (env KV_REST_API_URL/KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL/_TOKEN).
 * - Otherwise: in-process memory (local dev/tests). Not durable — the admin console shows a warning.
 */
type Arg = string | number;
type Reply = string | number | null | Reply[];

const URL_ = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

export const storageMode: "redis" | "memory" = URL_ && TOKEN ? "redis" : "memory";

async function upstash(commands: Arg[][]): Promise<Reply[]> {
  const res = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`KV ${res.status}`);
  const out = (await res.json()) as { result?: Reply; error?: string }[];
  return out.map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result ?? null;
  });
}

// ---------------- memory fallback (subset of Redis semantics) ----------------
type Val = string | Map<string, string> | Set<string> | string[] | Map<string, number>;
const g = globalThis as unknown as { __btMem?: { data: Map<string, Val>; exp: Map<string, number> } };
const mem = (g.__btMem ??= { data: new Map(), exp: new Map() });

function live(key: string): Val | undefined {
  const e = mem.exp.get(key);
  if (e !== undefined && e < Date.now()) { mem.data.delete(key); mem.exp.delete(key); }
  return mem.data.get(key);
}

function memCmd(c: Arg[]): Reply {
  const [name, key, ...rest] = c.map(String);
  const op = name.toUpperCase();
  const v = live(key);
  switch (op) {
    case "GET": return typeof v === "string" ? v : null;
    case "SET": mem.data.set(key, rest[0]); if (rest[1]?.toUpperCase() === "EX") mem.exp.set(key, Date.now() + Number(rest[2]) * 1000); return "OK";
    case "DEL": return mem.data.delete(key) ? 1 : 0;
    case "EXISTS": return v === undefined ? 0 : 1;
    case "INCR": { const n = Number(typeof v === "string" ? v : 0) + 1; mem.data.set(key, String(n)); return n; }
    case "EXPIRE": mem.exp.set(key, Date.now() + Number(rest[0]) * 1000); return 1;
    case "HSET": { const h = (v as Map<string, string>) ?? new Map<string, string>(); for (let i = 0; i < rest.length; i += 2) h.set(rest[i], rest[i + 1]); mem.data.set(key, h); return rest.length / 2; }
    case "HGETALL": { const h = v as Map<string, string> | undefined; return h ? [...h.entries()].flat() : []; }
    case "HINCRBY": { const h = (v as Map<string, string>) ?? new Map<string, string>(); const n = Number(h.get(rest[0]) ?? 0) + Number(rest[1]); h.set(rest[0], String(n)); mem.data.set(key, h); return n; }
    case "SADD": { const s = (v as Set<string>) ?? new Set<string>(); const before = s.size; rest.forEach((x) => s.add(x)); mem.data.set(key, s); return s.size - before; }
    case "SCARD": return (v as Set<string> | undefined)?.size ?? 0;
    case "ZADD": { const z = (v as Map<string, number>) ?? new Map<string, number>(); for (let i = 0; i < rest.length; i += 2) z.set(rest[i + 1], Number(rest[i])); mem.data.set(key, z); return 1; }
    case "ZCARD": return (v as Map<string, number> | undefined)?.size ?? 0;
    case "ZREVRANGE": { const z = v as Map<string, number> | undefined; if (!z) return []; const sorted = [...z.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m); const stop = Number(rest[1]); return sorted.slice(Number(rest[0]), stop < 0 ? undefined : stop + 1); }
    case "LPUSH": { const l = (v as string[]) ?? []; rest.forEach((x) => l.unshift(x)); mem.data.set(key, l); return l.length; }
    case "LTRIM": { const l = v as string[] | undefined; if (l) mem.data.set(key, l.slice(Number(rest[0]), Number(rest[1]) + 1)); return "OK"; }
    case "LRANGE": { const l = (v as string[]) ?? []; const stop = Number(rest[1]); return l.slice(Number(rest[0]), stop < 0 ? undefined : stop + 1); }
    default: throw new Error(`memory KV: unsupported ${op}`);
  }
}

export async function pipeline(commands: Arg[][]): Promise<Reply[]> {
  if (!commands.length) return [];
  return storageMode === "redis" ? upstash(commands) : commands.map(memCmd);
}

export async function cmd(...c: Arg[]): Promise<Reply> {
  return (await pipeline([c]))[0];
}

export function toHash(reply: Reply): Record<string, string> {
  const arr = (reply as string[]) ?? [];
  const out: Record<string, string> = {};
  for (let i = 0; i < arr.length; i += 2) out[arr[i]] = arr[i + 1];
  return out;
}
