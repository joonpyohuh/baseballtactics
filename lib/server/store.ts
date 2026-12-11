import "server-only";
import postgres from "postgres";

/**
 * Persistence for accounts, guests and play telemetry.
 * - POSTGRES_URL set (Vercel + Supabase): Postgres tables from supabase/migrations.
 * - otherwise (local dev, E2E): in-process memory, so tests never write to the production database.
 */

export interface PlayerRow {
  key: string; kind: "guest" | "member"; userId: string | null; createdAt: number; lastSeen: number;
  seasons: number; matches: number; wins: number; losses: number; draws: number; victories: number;
  bestReach: number; lastReach: number; totalHR: number; lastHp: number | null; lastChem: string; convertedTo: string | null;
}
export interface Daily { date: string; newGuests: number; newMembers: number; matches: number; seasons: number; victories: number }
export interface EventRow { type: string; key: string; at: number; data: Record<string, unknown> }
export interface MatchDelta { outcome: "W" | "L" | "D"; reach: number; homeRuns: number; hp: number; chem: string }
export interface Overview { members: number; guests: number; converted: number; active7: number; daily: Daily[]; events: EventRow[]; memberRows: PlayerRow[]; guestRows: PlayerRow[] }

export interface Store {
  mode: "postgres" | "memory";
  touchGuest(key: string): Promise<void>;
  getUserHash(id: string): Promise<string | null>;
  createUser(id: string, pwHash: string, fromGuest: string | null): Promise<boolean>;
  touchUser(id: string): Promise<void>;
  failCount(id: string): Promise<number>;
  addFail(id: string): Promise<void>;
  clearFail(id: string): Promise<void>;
  seasonStart(key: string): Promise<void>;
  matchEnd(key: string, d: MatchDelta): Promise<void>;
  seasonEnd(key: string, victory: boolean, reach: number): Promise<void>;
  overview(): Promise<Overview>;
}

const LOCK_MS = 10 * 60_000;
const KST = 9 * 3600_000;
const kstDate = (t: number) => new Date(t + KST).toISOString().slice(0, 10);
const last14 = (now: number) => Array.from({ length: 14 }, (_, i) => kstDate(now - (13 - i) * 86400_000));

// ------------------------------------------------------------------ Postgres
function pgStore(url: string): Store {
  // Supabase pooler (transaction mode) does not support prepared statements.
  const g = globalThis as unknown as { __btSql?: postgres.Sql };
  const sql = (g.__btSql ??= postgres(url, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 }));
  const ev = (type: string, key: string, data: Record<string, unknown> = {}) =>
    sql`insert into bt_events (type, key, data) values (${type}, ${key}, ${sql.json(data as postgres.JSONValue)})`;
  type Row = Record<string, unknown>;
  const toRow = (r: Row): PlayerRow => ({
    key: r.key as string, kind: r.kind as "guest" | "member", userId: (r.user_id as string) ?? null,
    createdAt: new Date(r.created_at as string).getTime(), lastSeen: new Date(r.last_seen as string).getTime(),
    seasons: r.seasons as number, matches: r.matches as number, wins: r.wins as number, losses: r.losses as number,
    draws: r.draws as number, victories: r.victories as number, bestReach: r.best_reach as number, lastReach: r.last_reach as number,
    totalHR: r.total_hr as number, lastHp: (r.last_hp as number) ?? null, lastChem: (r.last_chem as string) ?? "", convertedTo: (r.converted_to as string) ?? null,
  });
  return {
    mode: "postgres",
    async touchGuest(key) {
      const inserted = await sql`insert into bt_players (key, kind) values (${key}, 'guest') on conflict (key) do update set last_seen = now() returning (xmax = 0) as fresh`;
      if (inserted[0]?.fresh) await ev("guest_new", key);
    },
    async getUserHash(id) {
      const r = await sql`select pw from bt_users where id = ${id}`;
      return (r[0]?.pw as string) ?? null;
    },
    async createUser(id, pwHash, fromGuest) {
      return sql.begin(async (tx) => {
        const r = await tx`insert into bt_users (id, pw, from_guest) values (${id}, ${pwHash}, ${fromGuest}) on conflict (id) do nothing returning id`;
        if (!r.length) return false;
        await tx`insert into bt_players (key, kind, user_id) values (${`m:${id}`}, 'member', ${id}) on conflict (key) do nothing`;
        if (fromGuest) await tx`update bt_players set converted_to = ${id} where key = ${fromGuest} and kind = 'guest'`;
        await tx`insert into bt_events (type, key, data) values ('signup', ${`m:${id}`}, ${tx.json({ from: fromGuest })})`;
        return true;
      });
    },
    async touchUser(id) {
      await sql`update bt_users set last_seen = now() where id = ${id}`;
      await sql`update bt_players set last_seen = now() where key = ${`m:${id}`}`;
    },
    async failCount(id) {
      const r = await sql`select count, first_at from bt_login_fail where id = ${id}`;
      if (!r.length) return 0;
      if (Date.now() - new Date(r[0].first_at as string).getTime() > LOCK_MS) return 0;
      return r[0].count as number;
    },
    async addFail(id) {
      await sql`insert into bt_login_fail (id, count, first_at) values (${id}, 1, now())
        on conflict (id) do update set
          count = case when bt_login_fail.first_at < now() - interval '10 minutes' then 1 else bt_login_fail.count + 1 end,
          first_at = case when bt_login_fail.first_at < now() - interval '10 minutes' then now() else bt_login_fail.first_at end`;
    },
    async clearFail(id) {
      await sql`delete from bt_login_fail where id = ${id}`;
    },
    async seasonStart(key) {
      await sql`update bt_players set seasons = seasons + 1, last_seen = now() where key = ${key}`;
      await ev("season_start", key);
    },
    async matchEnd(key, d) {
      await sql`update bt_players set
        matches = matches + 1,
        wins = wins + ${d.outcome === "W" ? 1 : 0}, losses = losses + ${d.outcome === "L" ? 1 : 0}, draws = draws + ${d.outcome === "D" ? 1 : 0},
        total_hr = total_hr + ${d.homeRuns}, last_reach = ${d.reach}, best_reach = greatest(best_reach, ${d.reach}),
        last_hp = ${d.hp}, last_chem = ${d.chem}, last_seen = now()
        where key = ${key}`;
      await ev("match_end", key, { outcome: d.outcome, reach: d.reach });
    },
    async seasonEnd(key, victory, reach) {
      if (victory) await sql`update bt_players set victories = victories + 1, last_seen = now() where key = ${key}`;
      await ev("season_end", key, { victory, reach });
    },
    async overview() {
      const now = Date.now();
      const [counts] = await sql`select
        count(*) filter (where kind = 'member')::int as members,
        count(*) filter (where kind = 'guest')::int as guests,
        count(*) filter (where kind = 'guest' and converted_to is not null)::int as converted,
        count(*) filter (where last_seen > now() - interval '7 days')::int as active7
        from bt_players`;
      const members = await sql`select * from bt_players where kind = 'member' order by created_at desc limit 200`;
      const guests = await sql`select * from bt_players where kind = 'guest' order by created_at desc limit 200`;
      const joins = await sql`select to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD') as d, kind, count(*)::int as n
        from bt_players where created_at > now() - interval '15 days' group by 1, 2`;
      const evs = await sql`select to_char(at at time zone 'Asia/Seoul', 'YYYY-MM-DD') as d,
        count(*) filter (where type = 'match_end')::int as matches,
        count(*) filter (where type = 'season_start')::int as seasons,
        count(*) filter (where type = 'season_end' and (data->>'victory')::boolean)::int as victories
        from bt_events where at > now() - interval '15 days' group by 1`;
      const recent = await sql`select type, key, at, data from bt_events where type <> 'match_end' order by at desc limit 60`;
      const daily = last14(now).map((date) => {
        const e = evs.find((x) => x.d === date);
        return {
          date,
          newGuests: (joins.find((x) => x.d === date && x.kind === "guest")?.n as number) ?? 0,
          newMembers: (joins.find((x) => x.d === date && x.kind === "member")?.n as number) ?? 0,
          matches: (e?.matches as number) ?? 0, seasons: (e?.seasons as number) ?? 0, victories: (e?.victories as number) ?? 0,
        };
      });
      return {
        members: counts.members as number, guests: counts.guests as number, converted: counts.converted as number, active7: counts.active7 as number,
        daily, memberRows: members.map(toRow), guestRows: guests.map(toRow),
        events: recent.map((r) => ({ type: r.type as string, key: r.key as string, at: new Date(r.at as string).getTime(), data: (r.data ?? {}) as Record<string, unknown> })),
      };
    },
  };
}

// ------------------------------------------------------------------ memory
function memStore(): Store {
  const g = globalThis as unknown as { __btMem?: { users: Map<string, { pw: string; createdAt: number; lastSeen: number }>; players: Map<string, PlayerRow>; events: EventRow[]; fails: Map<string, { count: number; first: number }> } };
  const m: NonNullable<typeof g.__btMem> = (g.__btMem ??= { users: new Map(), players: new Map(), events: [], fails: new Map() });
  const blank = (key: string, kind: "guest" | "member", userId: string | null): PlayerRow => ({
    key, kind, userId, createdAt: Date.now(), lastSeen: Date.now(), seasons: 0, matches: 0, wins: 0, losses: 0, draws: 0, victories: 0,
    bestReach: 0, lastReach: 0, totalHR: 0, lastHp: null, lastChem: "", convertedTo: null,
  });
  const ev = (type: string, key: string, data: Record<string, unknown> = {}) => { m.events.unshift({ type, key, at: Date.now(), data }); m.events.length = Math.min(m.events.length, 2000); };
  const touch = (key: string) => { const p = m.players.get(key); if (p) p.lastSeen = Date.now(); return p; };
  return {
    mode: "memory",
    async touchGuest(key) { if (!touch(key)) { m.players.set(key, blank(key, "guest", null)); ev("guest_new", key); } },
    async getUserHash(id) { return m.users.get(id)?.pw ?? null; },
    async createUser(id, pw, fromGuest) {
      if (m.users.has(id)) return false;
      m.users.set(id, { pw, createdAt: Date.now(), lastSeen: Date.now() });
      m.players.set(`m:${id}`, blank(`m:${id}`, "member", id));
      const gp = fromGuest ? m.players.get(fromGuest) : undefined;
      if (gp) gp.convertedTo = id;
      ev("signup", `m:${id}`, { from: fromGuest });
      return true;
    },
    async touchUser(id) { touch(`m:${id}`); },
    async failCount(id) { const f = m.fails.get(id); return f && Date.now() - f.first < LOCK_MS ? f.count : 0; },
    async addFail(id) { const f = m.fails.get(id); if (!f || Date.now() - f.first > LOCK_MS) m.fails.set(id, { count: 1, first: Date.now() }); else f.count++; },
    async clearFail(id) { m.fails.delete(id); },
    async seasonStart(key) { const p = touch(key); if (p) p.seasons++; ev("season_start", key); },
    async matchEnd(key, d) {
      const p = touch(key);
      if (p) {
        p.matches++;
        if (d.outcome === "W") p.wins++; else if (d.outcome === "L") p.losses++; else p.draws++;
        p.totalHR += d.homeRuns; p.lastReach = d.reach; p.bestReach = Math.max(p.bestReach, d.reach); p.lastHp = d.hp; p.lastChem = d.chem;
      }
      ev("match_end", key, { outcome: d.outcome, reach: d.reach });
    },
    async seasonEnd(key, victory, reach) { const p = touch(key); if (p && victory) p.victories++; ev("season_end", key, { victory, reach }); },
    async overview() {
      const now = Date.now();
      const all = [...m.players.values()];
      const byDate = (t: number) => kstDate(t);
      const daily = last14(now).map((date) => ({
        date,
        newGuests: all.filter((p) => p.kind === "guest" && byDate(p.createdAt) === date).length,
        newMembers: all.filter((p) => p.kind === "member" && byDate(p.createdAt) === date).length,
        matches: m.events.filter((e) => e.type === "match_end" && byDate(e.at) === date).length,
        seasons: m.events.filter((e) => e.type === "season_start" && byDate(e.at) === date).length,
        victories: m.events.filter((e) => e.type === "season_end" && e.data.victory === true && byDate(e.at) === date).length,
      }));
      const sorted = (k: "guest" | "member") => all.filter((p) => p.kind === k).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200);
      return {
        members: all.filter((p) => p.kind === "member").length,
        guests: all.filter((p) => p.kind === "guest").length,
        converted: all.filter((p) => p.kind === "guest" && p.convertedTo).length,
        active7: all.filter((p) => p.lastSeen > now - 7 * 86400_000).length,
        daily, memberRows: sorted("member"), guestRows: sorted("guest"),
        events: m.events.filter((e) => e.type !== "match_end").slice(0, 60),
      };
    },
  };
}

const url = process.env.POSTGRES_URL;
export const store: Store = url ? pgStore(url) : memStore();
export const storageMode = store.mode;
