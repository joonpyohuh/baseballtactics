import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PID_COOKIE, setSession } from "@/lib/server/auth";
import { signup } from "@/lib/server/players";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { id?: unknown; password?: unknown; confirm?: unknown };
  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  const pw = typeof body.password === "string" ? body.password : "";
  const confirm = typeof body.confirm === "string" ? body.confirm : "";
  const pid = (await cookies()).get(PID_COOKIE)?.value ?? null;
  const r = await signup(id, pw, confirm, pid);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  await setSession(id, "member");
  return NextResponse.json({ user: { id, role: "member" } });
}
