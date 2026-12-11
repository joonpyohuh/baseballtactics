"use client";
import { useState } from "react";
import { useGame } from "@/store/gameStore";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";

function Field({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="label-ko text-muted">{label}</span>
      <input {...rest} className="mt-1.5 h-12 w-full rounded-[10px] bg-panel-2 px-3.5 text-[15px] tracking-[-0.01em] text-fg outline-none hairline placeholder:text-dim focus:shadow-[inset_0_0_0_1px_rgba(232,50,63,0.7)]" />
    </label>
  );
}

export function AccountSheet({ mode: initial }: { mode: "login" | "signup" }) {
  const close = useGame((s) => s.closeSheet);
  const login = useGame((s) => s.login);
  const signup = useGame((s) => s.signup);
  const pushFx = useGame((s) => s.pushFx);
  const [mode, setMode] = useState(initial);
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = mode === "login" ? await login(id, pw) : await signup(id, pw, confirm);
    setBusy(false);
    if (err) { setError(err); return; }
    pushFx({ kind: "levelup", text: mode === "login" ? "로그인" : "가입 완료", sub: `${id.trim().toLowerCase()}님 환영합니다` });
    close();
  };

  return (
    <Sheet title={mode === "login" ? "로그인" : "회원가입"} kicker="계정 없이도 플레이할 수 있습니다" onClose={close}>
      <div className="mb-5 grid grid-cols-2 rounded-[10px] bg-panel-2 p-1" role="tablist">
        {(["login", "signup"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); }}
            className={`h-10 rounded-[8px] text-[14px] font-semibold ${mode === m ? "bg-fg text-ink" : "text-muted"}`}>
            {m === "login" ? "로그인" : "회원가입"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-3.5" data-testid="account-form">
        <Field label="아이디" name="id" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="영문 소문자·숫자·_ 4~16자" value={id} onChange={(e) => setId(e.target.value)} required />
        <Field label="비밀번호" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="4자 이상" value={pw} onChange={(e) => setPw(e.target.value)} required />
        {mode === "signup" && (
          <Field label="비밀번호 확인" name="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        )}
        {error && <p className="rounded-[9px] bg-[#2a0f14] px-3 py-2 text-[13px] text-[#ffb3b9]" role="alert">{error}</p>}
        <Button tone="primary" type="submit" disabled={busy} className="h-12 w-full text-[15px]" data-testid="account-submit">
          {busy ? "확인 중…" : mode === "login" ? "로그인" : "가입하고 시작"}
        </Button>
      </form>
      <p className="mt-4 text-[12px] leading-relaxed text-dim">가입하면 시즌·경기 기록이 계정에 집계됩니다. 진행 중인 시즌 저장은 지금처럼 이 기기에 보관됩니다.</p>
    </Sheet>
  );
}
