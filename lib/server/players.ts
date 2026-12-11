import "server-only";
import { ADMIN_ID, hashPassword, verifyPassword } from "./auth";
import { store } from "./store";

export type { PlayerRow, Overview } from "./store";

export const ID_RULE = /^[a-z0-9_]{4,16}$/;
const MAX_FAIL = 10;

export type AuthResult = { ok: true } | { ok: false; error: string };

export async function touchGuest(pid: string): Promise<void> {
  await store.touchGuest(`g:${pid}`);
}

export async function signup(id: string, pw: string, confirm: string, guestPid: string | null): Promise<AuthResult> {
  if (!ID_RULE.test(id)) return { ok: false, error: "아이디는 영문 소문자·숫자·_ 4~16자입니다" };
  if (id === ADMIN_ID || id === "admin") return { ok: false, error: "사용할 수 없는 아이디입니다" };
  if (pw.length < 4 || pw.length > 64) return { ok: false, error: "비밀번호는 4~64자입니다" };
  if (pw !== confirm) return { ok: false, error: "비밀번호 확인이 일치하지 않습니다" };
  const created = await store.createUser(id, hashPassword(pw), guestPid ? `g:${guestPid}` : null);
  return created ? { ok: true } : { ok: false, error: "이미 사용 중인 아이디입니다" };
}

export async function login(id: string, pw: string): Promise<AuthResult> {
  if ((await store.failCount(id)) >= MAX_FAIL) return { ok: false, error: "로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요" };
  if (!verifyPassword(pw, (await store.getUserHash(id)) ?? undefined)) {
    await store.addFail(id);
    return { ok: false, error: "아이디 또는 비밀번호가 올바르지 않습니다" };
  }
  await store.clearFail(id);
  await store.touchUser(id);
  return { ok: true };
}

// telemetry comes from the client: clamp everything
const int = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
};
const str = (v: unknown, max = 60) => (typeof v === "string" ? v.slice(0, max) : "");

export async function track(key: string, type: string, data: Record<string, unknown>): Promise<void> {
  if (type === "season_start") return store.seasonStart(key);
  if (type === "match_end") {
    const o = str(data.outcome, 1);
    return store.matchEnd(key, {
      outcome: o === "W" || o === "L" ? o : "D",
      reach: int(data.matchIndex, 0, 24) + 1,
      homeRuns: int(data.homeRuns, 0, 30),
      hp: int(data.hp, 0, 100),
      chem: str(data.chem),
    });
  }
  if (type === "season_end") return store.seasonEnd(key, data.victory === true, int(data.matchIndex, 0, 24) + 1);
}

export function adminOverview() {
  return store.overview();
}
