import { NextResponse } from "next/server";
import { ensurePid, getSession } from "@/lib/server/auth";
import { touchGuest } from "@/lib/server/players";

/** Called once per app load: issues the anonymous guest id and reports the logged-in account. */
export async function POST() {
  const [pid, isNew] = await ensurePid();
  const s = await getSession();
  try {
    if (!s) await touchGuest(pid, isNew);
  } catch {
    /* storage hiccup must never block play */
  }
  return NextResponse.json({ user: s ? { id: s.sub, role: s.role } : null });
}
