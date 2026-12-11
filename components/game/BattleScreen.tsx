"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { FastForward, Pause, Play } from "lucide-react";
import { getPlayer, getTeam, getChemistry, stageOf, roundOf, OPPONENTS } from "@/sim";
import type { Bases, MatchEvent, PlateEvent, PlayerInstance, TeamId } from "@/sim";
import { useGame } from "@/store/gameStore";
import { calloutSrc, type CalloutId } from "@/lib/client/assets";
import { BASES, BASE_LIST, FIELDER_POS, HOME, fieldPoint, pct } from "@/lib/client/field";
import { sfx, haptic } from "@/lib/client/audio";
import { GameShell } from "./layout/GameShell";
import { BoardFrame, BOARD_ASPECT } from "./layout/BoardFrame";
import { ChemRail } from "./layout/ChemRail";
import { PixelFx } from "./PixelFx";
import type { FxId } from "@/lib/client/pixelfx";
import { Uniform } from "./PlayerCard";

const DUR: Record<string, number> = {
  K: 650, BB: 650, GO: 650, FO: 700, DP: 750, SF: 800, E: 750, "1B": 800, "2B": 900, "3B": 950, HR: 1700,
  STEAL: 700, HALF_START: 480, HALF_END: 480,
};
const durationOf = (e: MatchEvent) => (e.t === "PA" ? DUR[e.result] : e.t === "STEAL" ? DUR.STEAL : DUR[e.t]);

const CALLOUT: Partial<Record<PlateEvent["result"], CalloutId>> = {
  "1B": "hit", "2B": "double", "3B": "triple", HR: "homerun", K: "strikeout", BB: "walk",
};

function dominantTeam(units: PlayerInstance[]): TeamId {
  const c = new Map<TeamId, number>();
  for (const u of units) { const t = getPlayer(u.playerId).teamId; c.set(t, (c.get(t) ?? 0) + 1); }
  return [...c.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
}

interface View { inning: number; half: "TOP" | "BOTTOM"; outs: number; bases: Bases; home: number; away: number }

function viewOf(events: MatchEvent[], idx: number, phase: 0 | 1): View {
  const last = events[idx - 1];
  if (!last) return { inning: 1, half: "TOP", outs: 0, bases: [null, null, null], home: 0, away: 0 };
  if (last.t === "HALF_START") return { inning: last.inning, half: last.half, outs: 0, bases: [null, null, null], home: last.homeScore, away: last.awayScore };
  if (last.t === "HALF_END") return { inning: last.inning, half: last.half, outs: 3, bases: [null, null, null], home: last.homeScore, away: last.awayScore };
  if (phase === 1) return { inning: last.inning, half: last.half, outs: last.outsAfter, bases: last.basesAfter, home: last.homeScore, away: last.awayScore };
  const runs = last.t === "PA" ? last.runsScored : 0;
  return {
    inning: last.inning, half: last.half, outs: last.outsBefore, bases: last.basesBefore,
    home: last.homeScore - (last.half === "BOTTOM" ? runs : 0), away: last.awayScore - (last.half === "TOP" ? runs : 0),
  };
}

/** Ball path in SVG units for a plate appearance. */
function ballPath(e: PlateEvent): { pitch: string; hit: string | null; arc: boolean; homer: boolean } {
  const m = BASES.mound;
  const pitch = `M ${m.x} ${m.y} L ${HOME.x} ${HOME.y - 1}`;
  if (e.trajectory.kind === "pitch") return { pitch, hit: null, arc: false, homer: false };
  const land = fieldPoint(e.trajectory.x, e.trajectory.y);
  const ctrl = { x: (HOME.x + land.x) / 2, y: (HOME.y + land.y) / 2 - (e.trajectory.kind === "ground" ? 0 : e.trajectory.kind === "line" ? 4 : 10) };
  return { pitch, hit: `M ${HOME.x} ${HOME.y - 1} Q ${ctrl.x} ${ctrl.y} ${land.x} ${land.y}`, arc: e.trajectory.kind !== "ground", homer: e.trajectory.kind === "homer" };
}

export function BattleScreen() {
  const game = useGame((s) => s.game)!;
  const dispatch = useGame((s) => s.dispatch);
  const settings = useGame((s) => s.settings);
  const match = game.match!;
  const events = match.result.events;
  const idx = game.playback;
  const [speed, setSpeed] = useState<1 | 2 | 4>(settings.speed);
  const [paused, setPaused] = useState(false);
  // presentation state is keyed by event id, so it resets naturally when a new event arrives
  const [phase1Id, setPhase1Id] = useState<number | null>(null);
  const [hiddenCallout, setHiddenCallout] = useState<number | null>(null);
  const [walkoffShown, setWalkoffShown] = useState<number | null>(null);
  const [hiddenChip, setHiddenChip] = useState<number | null>(null);
  const finished = useRef(false);
  // pixelfx bursts live independently of event pacing so a 4x replay never cuts a firework short
  const [bursts, setBursts] = useState<{ key: number; id: FxId; x: number; y: number }[]>([]);

  const units = useMemo(() => new Map([...game.units, ...game.opponent.units].map((u) => [u.instanceId, u])), [game.units, game.opponent.units]);
  const oppTeam = useMemo(() => OPPONENTS.archetypes.find((a) => a.id === game.opponent.archetype)?.core ?? (game.opponent.archetype.startsWith("mix-") ? (game.opponent.archetype.slice(4) as TeamId) : dominantTeam(game.opponent.units)), [game.opponent]);
  // my side is always BT red; never let the opponent share it
  const oppColor = oppTeam === "panthers" ? "#f2f4f8" : getTeam(oppTeam).primary;
  const nameOf = (id: string) => getPlayer(units.get(id)!.playerId).name;
  const last = events[idx - 1];
  const ending = idx >= events.length;
  const phase: 0 | 1 = last && (last.t === "PA" || last.t === "STEAL") && phase1Id !== last.id ? 0 : 1;
  const view = viewOf(events, idx, phase);
  let callout: { id: number; img?: CalloutId; text?: string } | null = null;
  if (last && hiddenCallout !== last.id) {
    if (last.t === "PA" && walkoffShown === last.id) callout = { id: last.id + 0.5, text: "끝내기!" };
    else if (last.t === "PA" && CALLOUT[last.result]) callout = { id: last.id, img: CALLOUT[last.result] };
    else if (last.t === "STEAL" && last.success) callout = { id: last.id, img: "steal" };
  }
  const chemChip = last && last.t === "PA" && last.procs.length && hiddenChip !== last.id
    ? { id: last.id, label: getTeam(last.procs[0] as TeamId).chemName, color: getTeam(last.procs[0] as TeamId).primary } : null;
  const battingHome = view.half === "BOTTOM";

  // --- playback clock (render-only; never touches the result) ---
  useEffect(() => {
    if (paused || ending) return;
    const t = setTimeout(() => dispatch({ t: "SetPlayback", index: idx + 1 }, { silent: true }), (idx === 0 ? 350 : durationOf(events[idx - 1])) / speed);
    return () => clearTimeout(t);
  }, [idx, paused, speed, ending, events, dispatch]);

  // --- per-event presentation (timers + sound only; visuals are derived above) ---
  useEffect(() => {
    if (!last) return;
    const d = durationOf(last) / speed;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const id = last.id;
    timers.push(setTimeout(() => setPhase1Id(id), d * (last.t === "PA" && last.trajectory.kind !== "pitch" ? 0.55 : 0.35)));
    timers.push(setTimeout(() => setHiddenChip(id), 1400));
    if (last.t === "PA") {
      if (last.walkoff) timers.push(setTimeout(() => setWalkoffShown(id), Math.min(1000, d * 0.6)));
      timers.push(setTimeout(() => setHiddenCallout(id), last.walkoff ? 2200 : 1100));
      const burstId: FxId | null = settings.reducedMotion ? null : last.result === "HR" ? "homerun-firework" : last.result === "3B" ? "triple-burst" : last.result === "2B" ? "double-burst" : null;
      if (burstId) {
        const land = fieldPoint(last.trajectory.x, Math.min(last.trajectory.y, 100));
        const at = last.result === "HR" ? 0.28 : 0.66;
        timers.push(setTimeout(() => setBursts((b) => (b.some((x) => x.key === id) ? b : [...b, { key: id, id: burstId, x: land.x, y: last.result === "HR" ? 24 : land.y }])), d * at));
      }
      if (last.result === "HR") { sfx.homerun(); haptic(35); }
      else if (last.result === "K") sfx.strikeout();
      else if (["1B", "2B", "3B"].includes(last.result)) sfx.hit();
    } else timers.push(setTimeout(() => setHiddenCallout(id), 1100));
    return () => timers.forEach(clearTimeout);
  }, [last, speed, settings.reducedMotion]);

  // --- end of match: final banner, then hand off to the result screen ---
  useEffect(() => {
    if (!ending || finished.current) return;
    const w = match.result.winner;
    if (w === "home") sfx.victory(); else if (w === "away") sfx.defeat();
    const t = setTimeout(() => { finished.current = true; dispatch({ t: "FinishMatch" }); }, 1700);
    return () => clearTimeout(t);
  }, [ending, match.result.winner, dispatch]);

  const skip = () => {
    if (finished.current) return;
    finished.current = true;
    dispatch({ t: "SetPlayback", index: events.length }, { silent: true });
    dispatch({ t: "FinishMatch" });
  };

  // batter for the banner: current PA or the next one
  const bannerEvent = (last?.t === "PA" ? last : events.slice(idx).find((e): e is PlateEvent => e.t === "PA")) as PlateEvent | undefined;
  const batterLine = useMemo(() => {
    if (!bannerEvent) return null;
    let h = 0, ab = 0;
    for (const e of events.slice(0, idx)) {
      if (e.t === "PA" && e.batter === bannerEvent.batter && e.id !== bannerEvent.id) {
        if (["1B", "2B", "3B", "HR"].includes(e.result)) h++;
        if (e.result !== "BB" && e.result !== "SF") ab++;
      }
    }
    return { h, ab };
  }, [bannerEvent, events, idx]);
  const pitchCount = useMemo(() => {
    const pid = bannerEvent?.pitcher;
    return events.slice(0, idx).reduce((a, e) => a + (e.t === "PA" && e.pitcher === pid ? e.pitches : 0), 0);
  }, [bannerEvent, events, idx]);

  // runner markers
  const runners: { id: string; pos: { x: number; y: number }; fade: boolean; home: boolean }[] = [];
  if (last && (last.t === "PA" || last.t === "STEAL")) {
    const before = last.basesBefore;
    const after = last.basesAfter;
    const ids = new Set<string>([...before, ...after].filter((x): x is string => !!x));
    if (last.t === "PA" && last.outsAfter < 3) ids.add(last.batter);
    const scorers = last.t === "PA" ? last.scorers : [];
    scorers.forEach((s) => ids.add(s));
    for (const id of ids) {
      const b0 = before.indexOf(id);
      const b1 = after.indexOf(id);
      const atHome = last.t === "PA" && id === last.batter && b0 < 0;
      const p0 = b0 >= 0 ? BASE_LIST[b0] : HOME;
      const scored = scorers.includes(id);
      const p1 = b1 >= 0 ? BASE_LIST[b1] : scored ? HOME : p0;
      const gone = phase === 1 && b1 < 0;
      runners.push({ id, pos: phase === 0 ? p0 : p1, fade: gone, home: atHome && phase === 0 });
    }
  } else {
    view.bases.forEach((id, i) => id && runners.push({ id, pos: BASE_LIST[i], fade: false, home: false }));
  }

  const paLast = last?.t === "PA" ? last : null;
  const path = paLast ? ballPath(paLast) : null;
  const dur = last ? durationOf(last) / speed : 500;
  const defColor = battingHome ? oppColor : "#e8323f";
  const offColor = battingHome ? "#e8323f" : oppColor;
  const myName = "MY TEAM";

  const halfDone = (inning: number, half: "TOP" | "BOTTOM") => events.slice(0, idx).some((e) => e.t === "HALF_END" && e.inning === inning && e.half === half);

  const top = (
    <div className="flex h-11 items-stretch border-b border-line bg-[#0b1324]/95 backdrop-blur" data-testid="scoreboard">
      <div className={`flex min-w-0 flex-1 items-center gap-2 px-2.5 ${!battingHome ? "bg-white/[0.05]" : ""}`}>
        <span className="h-5 w-1 shrink-0 rounded-full" style={{ background: oppColor }} />
        <span className="truncate text-[12px] font-bold tracking-[-0.03em]">{game.opponent.name}</span>
        <span className="num ml-auto text-[24px] leading-none" data-testid="away-score">{view.away}</span>
      </div>
      <div className="flex w-[64px] shrink-0 flex-col items-center justify-center border-x border-line bg-black/25">
        <span className="num text-[15px] leading-none">{view.inning}<span className="text-[11px]">회</span>{view.half === "TOP" ? "초" : "말"}</span>
        <span className="mt-1 flex gap-1" aria-label={`${view.outs}아웃`}>
          {[0, 1, 2].map((o) => <span key={o} className={`h-[6px] w-[6px] rounded-full ${o < view.outs ? "bg-accent" : "bg-white/15"}`} />)}
        </span>
      </div>
      <div className={`flex min-w-0 flex-1 items-center gap-2 px-2.5 ${battingHome ? "bg-white/[0.05]" : ""}`}>
        <span className="num text-[24px] leading-none" data-testid="home-score">{view.home}</span>
        <span className="ml-auto truncate text-[12px] font-bold tracking-[-0.03em]">{myName}</span>
        <span className="h-5 w-1 shrink-0 rounded-full bg-accent" />
      </div>
    </div>
  );

  const board = (
    <BoardFrame>
      <svg viewBox="0 0 100 90" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        {Object.entries(FIELDER_POS).map(([slot, p]) => (
          <ellipse key={slot} cx={p.x} cy={p.y} rx="1.6" ry={(1.6 * 0.9) / BOARD_ASPECT} fill={defColor} stroke="#fff" strokeWidth="0.35" opacity="0.92" />
        ))}
        {path && paLast && (
          <g key={paLast.id}>
            <circle r="0.9" fill="#fff" opacity="0">
              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.05;0.9;1" dur={`${(dur * 0.3) / 1000}s`} fill="freeze" />
              <animateMotion path={path.pitch} dur={`${(dur * 0.28) / 1000}s`} fill="freeze" />
            </circle>
            {path.hit && (
              <>
                <path d={path.hit} fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="0.4" strokeDasharray="1 1.2" pathLength={1} vectorEffect="non-scaling-stroke">
                  <animate attributeName="stroke-dashoffset" from="1" to="0" begin={`${(dur * 0.28) / 1000}s`} dur={`${(dur * (path.homer ? 0.55 : 0.4)) / 1000}s`} fill="freeze" />
                </path>
                <circle r="1" fill="#fff" opacity="0" style={{ filter: path.homer ? "drop-shadow(0 0 2px #ffd75a)" : undefined }}>
                  <set attributeName="opacity" to="1" begin={`${(dur * 0.28) / 1000}s`} />
                  <animateMotion path={path.hit} begin={`${(dur * 0.28) / 1000}s`} dur={`${(dur * (path.homer ? 0.55 : 0.4)) / 1000}s`} fill="freeze" />
                  {path.arc && <animate attributeName="r" values={path.homer ? "1;2.2;1.2" : "1;1.7;1"} begin={`${(dur * 0.28) / 1000}s`} dur={`${(dur * (path.homer ? 0.55 : 0.4)) / 1000}s`} fill="freeze" />}
                </circle>
              </>
            )}
          </g>
        )}
      </svg>
      {runners.map((r) => {
        const u = units.get(r.id);
        const num = u ? getPlayer(u.playerId).number : "";
        return (
          <div key={r.id} className="absolute grid h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/90 text-[9px] font-bold shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
            style={{ ...pct(r.pos), background: offColor, color: offColor === "#f2f4f8" || offColor === "#F5C518" || offColor === "#9ADCF2" || offColor === "#A9B4C6" ? "#0b1220" : "#fff", opacity: r.fade ? 0 : 1, transition: `left ${dur * 0.4}ms ease-in-out, top ${dur * 0.4}ms ease-in-out, opacity 300ms ${dur * 0.35}ms` }}>
            <span className="num leading-none">{num}</span>
          </div>
        );
      })}
      {bursts.map((b) => {
        // keep pixel effects at their native aspect on the stretched board
        const big = b.id === "homerun-firework";
        const wPct = big ? 76 : 32;
        const ratio = big ? 248 / 240 : 108 / 112;
        const hPct = (wPct * ratio) / BOARD_ASPECT;
        const ox = big ? 120 / 240 : 56 / 112;
        const oy = big ? 100 / 248 : 94 / 108;
        const cx = big ? Math.max(30, Math.min(70, b.x)) : b.x;
        return (
          <PixelFx key={b.key} id={b.id} onDone={() => setBursts((all) => all.filter((x) => x.key !== b.key))}
            className="pointer-events-none absolute"
            style={{ left: `${cx - wPct * ox}%`, top: `${(b.y / 90) * 100 - hPct * oy}%`, width: `${wPct}%`, height: `${hPct}%` }} />
        );
      })}
      {callout && (
        <div key={callout.id} className="pointer-events-none absolute inset-x-0 top-[28%] flex justify-center">
          {callout.img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={calloutSrc(callout.img)} alt="" className={`anim-callout ${callout.img === "homerun" ? "h-[26%] min-h-[110px]" : "h-[16%] min-h-[60px]"} w-auto max-w-[78%] object-contain`} />
          ) : (
            <span className="anim-callout num text-[52px] text-gold drop-shadow-[0_4px_0_#5a3a00]" style={{ WebkitTextStroke: "1.5px #3b2400" }}>{callout.text}</span>
          )}
        </div>
      )}
      {callout?.img === "homerun" && !settings.reducedMotion && <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(255,215,90,0.32),transparent_60%)]" style={{ animation: "flash 0.9s ease-out both" }} />}
      {chemChip && (
        <div key={chemChip.id} className="anim-rise pointer-events-none absolute left-1 top-2 flex items-center gap-1.5 rounded-full bg-black/60 py-1 pl-2 pr-3 backdrop-blur-sm" style={{ boxShadow: `inset 0 0 0 1px ${chemChip.color}` }}>
          <span className="label text-[8px]" style={{ color: chemChip.color }}>Chem</span>
          <span className="text-[11.5px] font-bold">{chemChip.label}</span>
        </div>
      )}
      {last?.t === "HALF_START" && (
        <div key={last.id} className="anim-pop pointer-events-none absolute inset-x-0 top-[38%] text-center">
          <div className="num text-[34px] leading-none">{last.inning}회{last.half === "TOP" ? "초" : "말"}</div>
          <div className="mt-1 text-[12px] text-muted">{last.half === "TOP" ? game.opponent.name : myName} 공격</div>
        </div>
      )}
      <div className="pointer-events-none absolute right-1 top-2 flex items-center gap-2 rounded-full bg-black/55 px-2.5 py-1 text-[10.5px] text-muted backdrop-blur-sm">
        {[1, 2, 3].map((i) => (
          <span key={i} className="num">{i}회 <span className="text-fg/80">{halfDone(i, "TOP") ? match.result.linescore.away[i - 1] : "-"}:{halfDone(i, "BOTTOM") ? match.result.linescore.home[i - 1] ?? "X" : "-"}</span></span>
        ))}
        <span className="num">· {pitchCount}구</span>
      </div>
    </BoardFrame>
  );

  const bottom = (
    <div className="border-t border-line bg-[#080d19]/95 px-2 pt-1.5 backdrop-blur">
      {bannerEvent && (() => {
        const u = units.get(bannerEvent.batter)!;
        const p = getPlayer(u.playerId);
        const homeBat = bannerEvent.half === "BOTTOM";
        const order = (homeBat ? game.order : game.opponent.order).indexOf(bannerEvent.batter) + 1;
        const slot = Object.entries(homeBat ? game.field : game.opponent.field).find(([, v]) => v === bannerEvent.batter)?.[0];
        return (
          <div className="flex items-center gap-2.5 rounded-[10px] bg-panel-2/90 py-1.5 pl-1.5 pr-3 hairline">
            <Uniform teamId={p.teamId} cost={p.cost} className="h-10 w-11 object-contain" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                <span>{order}번 타자</span>
                <span className="num rounded-[4px] bg-gold px-1 text-[11px] leading-[15px] text-ink">{slot}</span>
                <span className="truncate">{homeBat ? myName : game.opponent.name}</span>
              </div>
              <div className="truncate text-[16px] font-bold tracking-[-0.03em]">{p.name}</div>
            </div>
            <div className="text-right">
              <div className="label-ko text-[9px] text-muted">오늘</div>
              <div className="num text-[17px]">{batterLine?.h ?? 0}/{batterLine?.ab ?? 0}</div>
            </div>
          </div>
        );
      })()}
      <ol className="mt-1 h-[50px] space-y-0.5 overflow-hidden px-1 text-[12px]" aria-live="polite" data-testid="battle-log">
        {events.slice(Math.max(0, idx - 3), idx).reverse().map((e, i) => (
          <li key={e.id} className={`truncate ${i === 0 ? "text-fg" : "text-dim"}`}>
            {e.t === "PA" && e.runsScored > 0 && <span className="mr-1 text-gold">●</span>}{e.description}
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-1.5 pb-1.5 pt-1">
        <button onClick={() => setPaused(!paused)} aria-label={paused ? "재생" : "일시정지"} className="grid h-11 w-11 place-items-center rounded-[10px] bg-panel-2 hairline">
          {paused ? <Play size={17} className="fill-current" /> : <Pause size={17} />}
        </button>
        <div className="flex flex-1 rounded-[10px] bg-panel-2 p-1 hairline" role="radiogroup" aria-label="재생 속도">
          {([1, 2, 4] as const).map((sp) => (
            <button key={sp} role="radio" aria-checked={speed === sp} onClick={() => setSpeed(sp)} data-testid={`speed-${sp}`}
              className={`num h-9 flex-1 rounded-[7px] text-[15px] ${speed === sp ? "bg-fg text-ink" : "text-muted"}`}>{sp}x</button>
          ))}
        </div>
        <button onClick={skip} data-testid="skip-btn" className="flex h-11 items-center gap-1.5 rounded-[10px] bg-panel-2 px-4 text-[13px] font-semibold hairline active:bg-panel-3">
          <FastForward size={16} /> 스킵
        </button>
      </div>
    </div>
  );

  return (
    <div className="anim-fade relative flex min-h-0 flex-1 flex-col" data-testid="battle">
      <GameShell top={top} rail={<ChemRail units={game.units} field={game.field} />} board={board} bottom={bottom} />
      {ending && (
        <div className="anim-fade absolute inset-0 z-30 grid place-items-center bg-black/55 backdrop-blur-[2px]">
          <div className="anim-pop text-center">
            <div className={`num text-[64px] leading-none ${match.result.winner === "home" ? "text-gold" : match.result.winner === "away" ? "text-[#ff6b77]" : "text-fg"}`}>
              {match.result.winner === "home" ? "VICTORY" : match.result.winner === "away" ? "DEFEAT" : "DRAW"}
            </div>
            <div className="num mt-2 text-[28px] text-fg/90">{match.result.awayScore} : {match.result.homeScore}</div>
            {match.result.walkoff && <div className="mt-1 text-[14px] font-bold text-gold">끝내기 승리</div>}
          </div>
        </div>
      )}
    </div>
  );
}
