"use client";
import { PLAYERS, stageOf, roundOf, DATA_VERSION } from "@/sim";
import Link from "next/link";
import { useGame } from "@/store/gameStore";
import { LOGO_SRC } from "@/lib/client/assets";
import { Button } from "@/components/ui/Button";
import { FieldSvg } from "./FieldSvg";
import { PlayerCard } from "./PlayerCard";

const SHOWCASE = [
  PLAYERS.find((p) => p.teamId === "wolves" && p.cost === 3)!.id,
  PLAYERS.find((p) => p.teamId === "dragons" && p.cost === 5)!.id,
  PLAYERS.find((p) => p.teamId === "phoenix" && p.cost === 4)!.id,
];

export function MainMenu() {
  const game = useGame((s) => s.game);
  const hasSave = useGame((s) => s.hasSave);
  const notice = useGame((s) => s.saveNotice);
  const newGame = useGame((s) => s.newGame);
  const continueGame = useGame((s) => s.continueGame);
  const openSheet = useGame((s) => s.openSheet);
  const account = useGame((s) => s.account);
  const logout = useGame((s) => s.logout);
  const resumable = hasSave && game && game.phase !== "VICTORY" && game.phase !== "GAME_OVER";

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="menu">
      <FieldSvg stadium className="pointer-events-none absolute -bottom-[18%] left-1/2 w-[150%] max-w-none -translate-x-1/2 opacity-30" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,#070b16_92%)]" />
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-end gap-1 px-3" style={{ paddingTop: "calc(var(--safe-top) + 8px)" }} data-testid="account-bar">
        {account ? (
          <>
            {account.role === "admin" && <Link href="/admin" className="flex h-9 items-center rounded-full bg-panel-2 px-3 text-[12.5px] font-semibold text-gold hairline" data-testid="admin-link">관리자 콘솔</Link>}
            <span className="px-2 text-[13px] font-semibold">{account.id}</span>
            <button onClick={() => void logout()} className="h-9 rounded-full px-3 text-[12.5px] text-muted active:bg-white/5">로그아웃</button>
          </>
        ) : (
          <>
            <span className="px-2 text-[12.5px] text-dim">비회원</span>
            <button onClick={() => openSheet({ kind: "account", mode: "login" })} className="h-9 rounded-full bg-panel-2 px-3.5 text-[12.5px] font-semibold hairline" data-testid="login-open">로그인 · 가입</button>
          </>
        )}
      </div>
      <div className="relative flex flex-1 flex-col items-center px-6" style={{ paddingTop: "calc(var(--safe-top) + 9dvh)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO_SRC} alt="BT Baseball Tactics" className="anim-rise h-auto w-[172px]" />
        <div className="label mt-4 text-[11px] tracking-[0.42em] text-fg/70">Baseball Tactics</div>
        <p className="mt-2 text-center text-[13.5px] tracking-[-0.02em] text-muted">팀 케미스트리로 쌓는 나만의 야구 왕조</p>

        <div className="relative mt-[5dvh] flex h-[30dvh] max-h-[250px] min-h-[170px] w-full items-center justify-center">
          {SHOWCASE.map((id, i) => (
            <div key={id} className="absolute aspect-[278/428] h-full"
              style={{ transform: `translateX(${(i - 1) * 62}%) rotate(${(i - 1) * 9}deg) translateY(${i === 1 ? -4 : 6}%) scale(${i === 1 ? 1 : 0.86})`, zIndex: i === 1 ? 2 : 1 }}>
              <div className="anim-rise h-full w-full" style={{ animationDelay: `${80 + i * 70}ms` }}>
                <PlayerCard playerId={id} stars={i === 1 ? 2 : 1} variant="detail" reveal={i === 1} />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto w-full max-w-[360px] space-y-2" style={{ paddingBottom: "calc(var(--safe-bottom) + 20px)" }}>
          {notice && <p className="rounded-[10px] bg-[#2a0f14] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ffb3b9]">{notice}</p>}
          {resumable && (
            <Button tone="primary" className="h-14 w-full flex-col gap-0 text-[16px]" onClick={continueGame} data-testid="continue">
              이어하기
              <span className="num text-[12px] font-semibold opacity-80">STAGE {stageOf(game.matchIndex)}-{roundOf(game.matchIndex)} · HP {game.hp} · {game.record.w}승 {game.record.l}패</span>
            </Button>
          )}
          <Button tone={resumable ? "ghost" : "primary"} className="h-[52px] w-full text-[15.5px]" data-testid="new-game"
            onClick={() => (resumable ? openSheet({ kind: "confirmNew" }) : newGame())}>새 게임 시작</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button tone="ghost" onClick={() => openSheet({ kind: "tutorial" })}>게임 방법</Button>
            <Button tone="ghost" onClick={() => openSheet({ kind: "settings" })}>설정</Button>
          </div>
          <div className="num pt-2 text-center text-[10.5px] text-dim">v0.1 · DATA {DATA_VERSION}</div>
        </div>
      </div>
    </div>
  );
}
