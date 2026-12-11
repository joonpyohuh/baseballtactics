import { NextResponse } from "next/server";
import { isAdminLogin, setSession } from "@/lib/server/auth";
import { login } from "@/lib/server/players";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { id?: unknown; password?: unknown };
  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  const pw = typeof body.password === "string" ? body.password : "";
  if (!id || !pw) return NextResponse.json({ error: "아이디와 비밀번호를 입력하세요" }, { status: 400 });
  if (isAdminLogin(id, pw)) {
    await setSession(id, "admin");
    return NextResponse.json({ user: { id, role: "admin" } });
  }
  const r = await login(id, pw);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 401 });
  await setSession(id, "member");
  return NextResponse.json({ user: { id, role: "member" } });
}
