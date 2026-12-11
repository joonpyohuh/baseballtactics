import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PID_COOKIE, getSession } from "@/lib/server/auth";
import { track } from "@/lib/server/players";

const TYPES = new Set(["season_start", "match_end", "season_end"]);

/** Fire-and-forget play telemetry. Members are tracked by account, everyone else by guest id. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { type?: unknown; data?: unknown };
  if (typeof body.type !== "string" || !TYPES.has(body.type)) return NextResponse.json({ ok: false }, { status: 400 });
  const s = await getSession();
  const pid = (await cookies()).get(PID_COOKIE)?.value;
  if (s?.role === "admin") return NextResponse.json({ ok: true, skipped: "admin" });
  const key = s ? `m:${s.sub}` : pid ? `g:${pid}` : null;
  if (!key) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    await track(key, body.type, (body.data ?? {}) as Record<string, unknown>);
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
