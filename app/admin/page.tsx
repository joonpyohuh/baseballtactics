import type { Metadata } from "next";
import { adminConfigured, getSession, secretConfigured } from "@/lib/server/auth";
import { storageMode } from "@/lib/server/store";
import { adminOverview } from "@/lib/server/players";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const metadata: Metadata = { title: "BT 관리자 콘솔", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getSession();
  if (session?.role !== "admin") return <AdminLogin configured={adminConfigured} />;
  const data = await adminOverview();
  const warnings: string[] = [];
  if (storageMode === "memory") warnings.push("영구 저장소(Supabase)가 연결되지 않아 메모리에 임시 저장 중입니다. 서버가 재시작되면 데이터가 사라집니다.");
  if (!secretConfigured) warnings.push("SESSION_SECRET 환경변수가 없어 서버 재시작 시 모든 로그인이 풀립니다.");
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  return <AdminDashboard data={data} adminId={session.sub} warnings={warnings} now={Date.now()} />;
}
