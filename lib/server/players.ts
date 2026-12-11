import "server-only";
import { cmd, pipeline, toHash } from "./kv";
import { ADMIN_ID, hashPassword, verifyPassword } from "./auth";

/*
 Keys
  user:{id}            hash  pw, createdAt, lastSeen, fromGuest
  users                zset  id by createdAt
  player:{key}         hash  kind(guest|member), userId, createdAt, lastSeen, seasons, matches, wins, losses, draws,
                             victories, bestReach, lastReach, totalHR, lastHp, lastChem, convertedTo
  guests               zset  guest key by createdAt          (key = g:{uuid}, member key = m:{id})
  day:{yyyy-mm-dd}     hash  newGuests, newMembers, matches, seasons, victories
  events               list  recent JSON events (500)
  fail:{id}            counter, 10 min TTL (login lockout)
*/

export const ID_RULE = /^[a-z0-9_]{4,16}$/;
const MAX_FAIL = 10;

const day = (t = Date.now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10); // KST date
const now = () => Date.now();

function event(type: string, key: string, data: Record<string, unknown> = {}) {
  return ["LPUSH", "events", JSON.stringify({ type, key, at: now(), ...data })];
}

export async function touchGuest(pid: string, isNew: boolean): Promise<void> {
  const key = `g:${pid}`;
  const exists = isNew ? 0 : await cmd("EXISTS", `player:${key}`);
  if (!exists) {
    await pipeline([
      ["HSET", `player:${key}`, "kind", "guest", "createdAt", now(), "lastSeen", now()],
      ["ZADD", "guests", now(), key],
      ["HINCRBY", `day:${day()}`, "newGuests", 1],
      event("guest_new", key),
      ["LTRIM", "events", 0, 499],
    ]);
  } else {
    await cmd("HSET", `player:${key}`, "lastSeen", now());
  }
}

export type AuthResult = { ok: true } | { ok: false; error: string };

export async function signup(id: string, pw: string, confirm: string, guestPid: string | null): Promise<AuthResult> {
  if (!ID_RULE.test(id)) return { ok: false, error: "아이디는 영문 소문자·숫자·_ 4~16자입니다" };
  if (id === ADMIN_ID || id === "admin") return { ok: false, error: "사용할 수 없는 아이디입니다" };
  if (pw.length < 4 || pw.length > 64) return { ok: false, error: "비밀번호는 4~64자입니다" };
  if (pw !== confirm) return { ok: false, error: "비밀번호 확인이 일치하지 않습니다" };
  if (await cmd("EXISTS", `user:${id}`)) return { ok: false, error: "이미 사용 중인 아이디입니다" };
  const key = `m:${id}`;
  const t = now();
  const cmds: (string | number)[][] = [
    ["HSET", `user:${id}`, "pw", hashPassword(pw), "createdAt", t, "lastSeen", t, "fromGuest", guestPid ? `g:${guestPid}` : ""],
    ["ZADD", "users", t, id],
    ["HSET", `player:${key}`, "kind", "member", "userId", id, "createdAt", t, "lastSeen", t],
    ["HINCRBY", `day:${day()}`, "newMembers", 1],
    event("signup", key, { from: guestPid ? `g:${guestPid}` : null }),
    ["LTRIM", "events", 0, 499],
  ];
  if (guestPid) cmds.push(["HSET", `player:g:${guestPid}`, "convertedTo", id]);
  await pipeline(cmds);
  return { ok: true };
}

export async function login(id: string, pw: string): Promise<AuthResult> {
  const fails = Number(await cmd("GET", `fail:${id}`) ?? 0);
  if (fails >= MAX_FAIL) return { ok: false, error: "로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요" };
  const user = toHash(await cmd("HGETALL", `user:${id}`));
  if (!verifyPassword(pw, user.pw)) {
    await pipeline([["INCR", `fail:${id}`], ["EXPIRE", `fail:${id}`, 600]]);
    return { ok: false, error: "아이디 또는 비밀번호가 올바르지 않습니다" };
  }
  await pipeline([["DEL", `fail:${id}`], ["HSET", `user:${id}`, "lastSeen", now()], ["HSET", `player:m:${id}`, "lastSeen", now()]]);
  return { ok: true };
}

// ---------------- telemetry ----------------
const int = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
};
const str = (v: unknown, max = 40) => (typeof v === "string" ? v.slice(0, max) : "");

export async function track(key: string, type: string, data: Record<string, unknown>): Promise<void> {
  const p = `player:${key}`;
  const d = `day:${day()}`;
  const cmds: (string | number)[][] = [["HSET", p, "lastSeen", now()]];
  if (type === "season_start") {
    cmds.push(["HINCRBY", p, "seasons", 1], ["HINCRBY", d, "seasons", 1], event("season_start", key));
  } else if (type === "match_end") {
    const outcome = str(data.outcome, 1);
    const reach = int(data.matchIndex, 0, 24) + 1;
    cmds.push(
      ["HINCRBY", p, "matches", 1],
      ["HINCRBY", p, outcome === "W" ? "wins" : outcome === "L" ? "losses" : "draws", 1],
      ["HINCRBY", p, "totalHR", int(data.homeRuns, 0, 30)],
      ["HSET", p, "lastReach", reach, "lastHp", int(data.hp, 0, 100), "lastChem", str(data.chem, 60)],
      ["HINCRBY", d, "matches", 1],
    );
    const cur = toHash(await cmd("HGETALL", p));
    if (reach > Number(cur.bestReach ?? 0)) cmds.push(["HSET", p, "bestReach", reach]);
  } else if (type === "season_end") {
    const victory = data.victory === true;
    cmds.push(event("season_end", key, { victory, reach: int(data.matchIndex, 0, 24) + 1 }));
    if (victory) cmds.push(["HINCRBY", p, "victories", 1], ["HINCRBY", d, "victories", 1]);
  } else return;
  cmds.push(["LTRIM", "events", 0, 499]);
  await pipeline(cmds);
}

// ---------------- admin queries ----------------
export interface PlayerRow {
  key: string; kind: string; userId?: string; createdAt: number; lastSeen: number;
  seasons: number; matches: number; wins: number; losses: number; draws: number; victories: number;
  bestReach: number; lastReach: number; totalHR: number; lastHp: number | null; lastChem: string; convertedTo?: string;
}

function row(key: string, h: Record<string, string>): PlayerRow {
  const n = (k: string) => Number(h[k] ?? 0);
  return {
    key, kind: h.kind ?? (key.startsWith("m:") ? "member" : "guest"), userId: h.userId, createdAt: n("createdAt"), lastSeen: n("lastSeen"),
    seasons: n("seasons"), matches: n("matches"), wins: n("wins"), losses: n("losses"), draws: n("draws"), victories: n("victories"),
    bestReach: n("bestReach"), lastReach: n("lastReach"), totalHR: n("totalHR"), lastHp: h.lastHp ? Number(h.lastHp) : null,
    lastChem: h.lastChem ?? "", convertedTo: h.convertedTo || undefined,
  };
}

async function rows(keys: string[]): Promise<PlayerRow[]> {
  const replies = await pipeline(keys.map((k) => ["HGETALL", `player:${k}`]));
  return keys.map((k, i) => row(k, toHash(replies[i])));
}

export async function adminOverview() {
  const [members, guests] = (await pipeline([["ZCARD", "users"], ["ZCARD", "guests"]])) as number[];
  const memberIds = (await cmd("ZREVRANGE", "users", 0, 199)) as string[];
  const guestKeys = (await cmd("ZREVRANGE", "guests", 0, 199)) as string[];
  const days = Array.from({ length: 14 }, (_, i) => day(now() - (13 - i) * 86400_000));
  const dayReplies = await pipeline(days.map((x) => ["HGETALL", `day:${x}`]));
  const daily = days.map((date, i) => {
    const h = toHash(dayReplies[i]);
    return { date, newGuests: Number(h.newGuests ?? 0), newMembers: Number(h.newMembers ?? 0), matches: Number(h.matches ?? 0), seasons: Number(h.seasons ?? 0), victories: Number(h.victories ?? 0) };
  });
  const events = ((await cmd("LRANGE", "events", 0, 59)) as string[]).map((e) => JSON.parse(e) as { type: string; key: string; at: number; [k: string]: unknown });
  const memberRows = await rows(memberIds.map((id) => `m:${id}`));
  const guestRows = await rows(guestKeys);
  return { members: Number(members ?? 0), guests: Number(guests ?? 0), daily, events, memberRows, guestRows };
}
