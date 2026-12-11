"use client";
import { useState } from "react";
import { useGame } from "@/store/gameStore";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Coin } from "@/components/ui/Button";
import { calloutSrc, frameSrc, uniformSrc } from "@/lib/client/assets";
import { StarRow } from "../PlayerCard";

function Toggle({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on} className="flex min-h-14 w-full items-center gap-3 text-left">
      <span className="flex-1">
        <span className="block text-[14.5px] font-semibold">{label}</span>
        {sub && <span className="block text-[12px] text-muted">{sub}</span>}
      </span>
      <span className={`relative h-[26px] w-[44px] rounded-full transition-colors ${on ? "bg-accent" : "bg-panel-3"}`}>
        <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white transition-[left] ${on ? "left-[21px]" : "left-[3px]"}`} />
      </span>
    </button>
  );
}

export function SettingsSheet() {
  const settings = useGame((s) => s.settings);
  const update = useGame((s) => s.updateSettings);
  const close = useGame((s) => s.closeSheet);
  const openSheet = useGame((s) => s.openSheet);
  const toMenu = useGame((s) => s.toMenu);
  const resetSave = useGame((s) => s.resetSave);
  const inGame = useGame((s) => s.screen === "GAME");
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <Sheet title="설정" onClose={close}>
      <div className="divide-y divide-line">
        <Toggle on={settings.sound} onChange={(v) => update({ sound: v })} label="효과음" sub="Web Audio로 생성한 간단한 효과음" />
        <Toggle on={settings.reducedMotion} onChange={(v) => update({ reducedMotion: v })} label="모션 줄이기" sub="번쩍임·확대 애니메이션 최소화" />
        <div className="flex min-h-14 items-center gap-3">
          <span className="flex-1 text-[14.5px] font-semibold">기본 경기 속도</span>
          <div className="flex gap-1">
            {([1, 2, 4] as const).map((sp) => (
              <button key={sp} onClick={() => update({ speed: sp })} className={`num h-9 w-11 rounded-[8px] text-[15px] ${settings.speed === sp ? "bg-fg text-ink" : "bg-panel-2 text-muted"}`}>{sp}x</button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-5 grid gap-2">
        <Button tone="ghost" onClick={() => openSheet({ kind: "tutorial" })}>게임 방법 다시 보기</Button>
        {inGame && <Button tone="ghost" onClick={toMenu}>메인 메뉴로 (자동 저장됨)</Button>}
        <Button tone={confirmReset ? "primary" : "danger"} onClick={() => { if (!confirmReset) { setConfirmReset(true); return; } resetSave(); }}>
          {confirmReset ? "정말 삭제할까요? 다시 탭하면 삭제" : "저장 데이터 삭제"}
        </Button>
      </div>
    </Sheet>
  );
}

const STEPS: { title: string; body: string; visual: () => React.ReactNode }[] = [
  {
    title: "TEAM CHEMISTRY가 전부다",
    body: "같은 구단 선수를 필드에 2·4·6·8·10명 배치하면 구단별 케미스트리가 발동합니다. 능력치 한 명보다 조합이 강합니다. 벤치 선수는 포함되지 않습니다.",
    // eslint-disable-next-line @next/next/no-img-element
    visual: () => <img src="/assets/effects/chem-banner.webp" alt="" className="w-full" />,
  },
  {
    title: "상점에서 영입",
    body: "상점의 카드를 탭하면 바로 영입합니다. 가격 = 코스트(1~5). 이름을 탭하면 상세 정보를 볼 수 있습니다. 리롤 2G, 잠그면 다음 라운드에도 유지됩니다.",
    visual: () => (
      <div className="flex justify-center gap-2">
        {([1, 3, 5] as const).map((c, i) => (
          <div key={c} className="relative w-[64px]" style={{ aspectRatio: "278/428" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={uniformSrc((["whales", "wolves", "dragons"] as const)[i], c)} alt="" className="absolute left-[12%] top-[12%] w-[76%]" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={frameSrc(c)} alt="" className="absolute inset-0 h-full w-full" />
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "3명이면 승급",
    body: "같은 선수 1성 3명 → 2성(능력치 ×1.2), 2성 3명 → 3성(×1.5). 자동으로 합성되며 필드에 있던 선수는 자리를 지킵니다. 벤치가 꽉 차도 합성되는 구매는 가능합니다.",
    visual: () => (
      <div className="flex items-center justify-center gap-3">
        <StarRow stars={1} size={22} /><StarRow stars={1} size={22} /><StarRow stars={1} size={22} />
        <span className="text-[22px] text-muted">→</span>
        <StarRow stars={2} size={22} />
      </div>
    ),
  },
  {
    title: "골드는 이자를 낳는다",
    body: "경기 시작 시 보유 골드 10G당 +1G 이자(최대 5G). 승리 +1G, 연승·연패 보너스도 있습니다. 저축할지, 리롤할지, 레벨업할지가 핵심 선택입니다.",
    visual: () => (
      <div className="flex items-end justify-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="flex flex-col items-center gap-1">
            <div className="flex flex-col-reverse gap-[2px]">{Array.from({ length: n }, (_, i) => <Coin key={i} size={14} />)}</div>
            <span className="num text-[11px] text-muted">{n * 10}G</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "포지션에 맞게 배치",
    body: "선수를 탭해 선택한 뒤 원하는 자리를 탭하면 배치·교체됩니다. 주포지션 수비 100%, 부포지션 85%, 그 외 50%. 투수와 야수는 서로의 자리에 설 수 없습니다. ‘추천’은 자동 배치입니다.",
    visual: () => (
      <div className="flex justify-center gap-2 text-[12px]">
        <span className="rounded-full bg-ok/15 px-3 py-1.5 text-ok">주포지션 100%</span>
        <span className="rounded-full bg-[#e6d36a]/15 px-3 py-1.5 text-[#e6d36a]">부포지션 85%</span>
        <span className="rounded-full bg-warn/15 px-3 py-1.5 text-warn">그 외 50%</span>
      </div>
    ),
  },
  {
    title: "3이닝, 자동 경기",
    body: "경기 시작을 누르면 AI 구단과 3이닝 경기가 자동으로 진행됩니다. 패배하면 체력이 줄고, 0이 되면 시즌 종료. 5스테이지 25경기를 버티고 마지막 경기를 이기면 우승입니다.",
    // eslint-disable-next-line @next/next/no-img-element
    visual: () => <img src={calloutSrc("homerun")} alt="" className="mx-auto h-[86px]" />,
  },
];

export function TutorialSheet() {
  const close = useGame((s) => s.closeSheet);
  const update = useGame((s) => s.updateSettings);
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const done = () => { update({ tutorialSeen: true }); close(); };
  return (
    <Sheet title={step.title} kicker={`게임 방법 ${i + 1} / ${STEPS.length}`} onClose={done}
      footer={
        <div className="flex gap-2">
          <Button tone="quiet" onClick={done} data-testid="tutorial-skip">건너뛰기</Button>
          {i > 0 && <Button tone="ghost" onClick={() => setI(i - 1)}>이전</Button>}
          <Button tone="primary" className="flex-1" onClick={() => (i < STEPS.length - 1 ? setI(i + 1) : done())}>{i < STEPS.length - 1 ? "다음" : "시작하기"}</Button>
        </div>
      }>
      <div className="grid min-h-[120px] place-items-center rounded-[12px] bg-panel-2 px-4 py-5">{step.visual()}</div>
      <p className="mt-4 text-[14px] leading-[1.65] text-fg/85">{step.body}</p>
      <div className="mt-4 flex justify-center gap-1.5">
        {STEPS.map((_, k) => <span key={k} className={`h-1 rounded-full transition-all ${k === i ? "w-5 bg-fg" : "w-1.5 bg-white/20"}`} />)}
      </div>
    </Sheet>
  );
}

export function ConfirmNewSheet() {
  const close = useGame((s) => s.closeSheet);
  const newGame = useGame((s) => s.newGame);
  return (
    <Sheet title="새 시즌을 시작할까요?" onClose={close}
      footer={<div className="flex gap-2"><Button tone="ghost" className="flex-1" onClick={close}>취소</Button><Button tone="primary" className="flex-1" onClick={newGame} data-testid="confirm-new">새로 시작</Button></div>}>
      <p className="text-[14px] leading-relaxed text-fg/85">진행 중인 시즌 기록이 덮어써집니다. 이 작업은 되돌릴 수 없습니다.</p>
    </Sheet>
  );
}
