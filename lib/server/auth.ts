import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual, randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "bt_session";
export const PID_COOKIE = "bt_pid";
const SESSION_DAYS = 30;

export type Role = "member" | "admin";
export interface Session { sub: string; role: Role; exp: number }

// SESSION_SECRET must be set in production. Locally a per-process secret is used (sessions reset on restart).
const g = globalThis as unknown as { __btSecret?: string };
const SECRET = process.env.SESSION_SECRET ?? (g.__btSecret ??= randomBytes(32).toString("hex"));
export const secretConfigured = !!process.env.SESSION_SECRET;

/** scrypt hash, format: scrypt$<salt hex>$<hash hex> */
export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string | undefined): boolean {
  if (!stored) return false;
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const got = scryptSync(pw, Buffer.from(saltHex, "hex"), expected.length);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

function sign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("base64url");
}

export function makeToken(s: Session): string {
  const body = Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Session;
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

const cookieBase = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export async function getSession(): Promise<Session | null> {
  return readToken((await cookies()).get(SESSION_COOKIE)?.value);
}

export async function setSession(sub: string, role: Role): Promise<void> {
  const exp = Date.now() + SESSION_DAYS * 86400_000;
  (await cookies()).set(SESSION_COOKIE, makeToken({ sub, role, exp }), { ...cookieBase, maxAge: SESSION_DAYS * 86400 });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Anonymous guest id (random, httpOnly). Returns [pid, isNew]. */
export async function ensurePid(): Promise<[string, boolean]> {
  const jar = await cookies();
  const cur = jar.get(PID_COOKIE)?.value;
  if (cur && /^[0-9a-f-]{36}$/.test(cur)) return [cur, false];
  const pid = randomUUID();
  jar.set(PID_COOKIE, pid, { ...cookieBase, maxAge: 400 * 86400 });
  return [pid, true];
}

// ---------------- admin (credentials only in env) ----------------
export const ADMIN_ID = process.env.ADMIN_ID ?? "";
const ADMIN_HASH = process.env.ADMIN_PASSWORD_HASH ?? "";
export const adminConfigured = !!(ADMIN_ID && ADMIN_HASH);

export function isAdminLogin(id: string, pw: string): boolean {
  return adminConfigured && id === ADMIN_ID && verifyPassword(pw, ADMIN_HASH);
}
