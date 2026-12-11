"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export function AdminLogin({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, password: pw }) });
    const json = (await res.json().catch(() => ({}))) as { user?: { role: string }; error?: string };
    setBusy(false);
    if (!res.ok) { setError(json.error ?? "로그인 실패"); return; }
    if (json.user?.role !== "admin") {
      await fetch("/api/auth/logout", { method: "POST" });
      setError("관리자 계정이 아닙니다");
      return;
    }
    router.refresh();
  };
  return (
    <main className="grid min-h-[100dvh] place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-[340px]" data-testid="admin-login">
        <div className="label text-muted">Admin Console</div>
        <h1 className="mt-2 text-[24px] font-bold tracking-[-0.03em]">BT 관리자 로그인</h1>
        {!configured && <p className="mt-3 rounded-[10px] bg-[#2a1e0a] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#ffd59a]">관리자 계정이 설정되지 않았습니다. ADMIN_ID / ADMIN_PASSWORD_HASH 환경변수를 등록하세요.</p>}
        <label className="mt-6 block">
          <span className="label-ko text-muted">아이디</span>
          <input name="id" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" autoCapitalize="none" className="mt-1.5 h-12 w-full rounded-[10px] bg-panel-2 px-3.5 text-[15px] outline-none hairline" />
        </label>
        <label className="mt-3 block">
          <span className="label-ko text-muted">비밀번호</span>
          <input name="password" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" className="mt-1.5 h-12 w-full rounded-[10px] bg-panel-2 px-3.5 text-[15px] outline-none hairline" />
        </label>
        {error && <p className="mt-3 text-[13px] text-[#ff9aa2]" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="mt-5 h-12 w-full rounded-[10px] bg-accent text-[15px] font-semibold text-white disabled:opacity-60" data-testid="admin-submit">{busy ? "확인 중…" : "로그인"}</button>
        <Link href="/" className="mt-4 block text-center text-[12.5px] text-muted">게임으로 돌아가기</Link>
      </form>
    </main>
  );
}
