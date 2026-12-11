"use client";
import { memo, useState } from "react";
import { getPlayer, getTeam, isPitcher } from "@/sim";
import type { BatterStats, Cost, PitcherStats, Stars as StarCount, TeamId } from "@/sim";
import { frameSrc, uniformSrc } from "@/lib/client/assets";
import { useGame } from "@/store/gameStore";
import { PixelFx } from "./PixelFx";

/** Uniform image with an SVG fallback in team colours if the asset fails to load. */
export function Uniform({ teamId, cost, className }: { teamId: TeamId; cost: Cost; className?: string }) {
  const [failed, setFailed] = useState(false);
  const team = getTeam(teamId);
  if (failed) {
    return (
      <svg viewBox="0 0 100 90" className={className} role="img" aria-label={`${team.nameKo} 유니폼`}>
        <path d="M30 6 L42 2 Q50 9 58 2 L70 6 L96 20 L86 40 L76 35 L76 86 L24 86 L24 35 L14 40 L4 20 Z" fill={team.primary} stroke={team.secondary} strokeWidth="2.5" />
        <path d="M50 8 L50 86" stroke={team.secondary} strokeWidth="1.5" opacity="0.6" />
        <text x="50" y="52" textAnchor="middle" fontSize="16" fontWeight="800" fontStyle="italic" fill={team.secondary} fontFamily="var(--font-display)">{team.abbr}</text>
      </svg>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={uniformSrc(teamId, cost)} alt={`${team.nameKo} 유니폼`} className={className} draggable={false} loading="lazy" decoding="async" onError={() => setFailed(true)} />
  );
}

export function StarRow({ stars, size = 10, className = "" }: { stars: StarCount; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[1px] ${className}`} aria-label={`${stars}성`}>
      {Array.from({ length: stars }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5 1.4-7.1-5.3-5 7.2-.9z" fill={stars === 3 ? "#ffd75a" : "#f3c653"} stroke="#3b2a05" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

export function TeamCrest({ teamId, size = 14 }: { teamId: TeamId; size?: number }) {
  const t = getTeam(teamId);
  return (
    <span
      className="inline-grid place-items-center rounded-full font-[family-name:var(--font-display)] font-bold italic leading-none"
      style={{ width: size, height: size, background: t.primary, color: t.secondary === "#FFFFFF" || t.secondary === "#E6EDFF" || t.secondary === "#F2EEDB" ? "#0b1220" : "#fff", fontSize: size * 0.62 }}
      aria-label={t.nameKo}
    >
      {t.emblem}
    </span>
  );
}

function keyStats(stats: BatterStats | PitcherStats, pitcher: boolean, mult: number): [string, number][] {
  if (pitcher) {
    const s = stats as PitcherStats;
    return [["STF", s.stuff], ["CTL", s.control], ["BRK", s.break], ["STA", s.stamina]].map(([k, v]) => [k as string, Math.round((v as number) * mult)]);
  }
  const s = stats as BatterStats;
  return [["CON", s.contact], ["POW", s.power], ["EYE", s.eye], ["SPD", s.speed]].map(([k, v]) => [k as string, Math.round((v as number) * mult)]);
}

const STAR_MULT: Record<StarCount, number> = { 1: 1, 2: 1.2, 3: 1.5 };

interface Props {
  playerId: string;
  stars?: StarCount;
  variant: "shop" | "detail";
  /** play the one-shot sheen for 4/5 cost (shop appearance) */
  reveal?: boolean;
}

/** Frame-based card. Cost = frame + badge (from the asset). Stars = gold stars, top-right. */
function PlayerCardImpl({ playerId, stars = 1, variant, reveal }: Props) {
  const p = getPlayer(playerId);
  const still = useGame((s) => s.settings.reducedMotion);
  const [revealed, setRevealed] = useState(false);
  const team = getTeam(p.teamId);
  const pitcher = isPitcher(p);
  const detail = variant === "detail";
  return (
    <div className="bt-card no-select" style={{ ["--glow" as string]: p.cost === 5 ? "#ff4d5e" : "#f2b53a" }}>
      <div className="portrait" style={{ background: `radial-gradient(90% 70% at 50% 35%, ${team.primary}55, transparent 70%)` }}>
        {p.cost >= 4 && (
          // pixelfx sunburst behind the jersey: a breathing corona with glints winking along the rays
          <PixelFx id={p.cost === 5 ? "retired-aura" : "legend-aura"} still={still}
            className="pointer-events-none absolute left-1/2 top-[44%] aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2 opacity-90" />
        )}
        <Uniform teamId={p.teamId} cost={p.cost} className="absolute inset-0 h-full w-full object-contain p-[7%] pb-[4%]" />
        {p.cost >= 4 && (
          // a second, screen-blended pass over the jersey: light rolling across the fabric, glints on top
          <PixelFx id={p.cost === 5 ? "retired-aura" : "legend-aura"} still={still}
            className="pointer-events-none absolute left-1/2 top-[38%] aspect-square w-[125%] -translate-x-1/2 -translate-y-1/2 mix-blend-screen"
            style={{ opacity: p.cost === 5 ? 0.42 : 0.34 }} />
        )}
        {stars === 3 && <div className="absolute inset-0 rounded-[2px] shadow-[inset_0_0_0_1.5px_#ffd75a,inset_0_0_18px_rgba(255,215,90,0.35)]" />}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frameSrc(p.cost)} alt="" className={`frame ${p.cost === 5 ? "c5" : ""} ${p.cost >= 4 && reveal ? "anim-glow" : ""}`} draggable={false} />
      {p.cost === 5 && (
        <div className="retired">
          <span className="num text-gold" style={{ fontSize: "max(8px, 8.5cqw)" }}>No.{p.number}</span>
        </div>
      )}
      <div className="absolute right-[9%] top-[10.5%] z-[3] flex">
        <StarRow stars={stars} size={detail ? 16 : 9} />
      </div>
      <div className="shield">
        <TeamCrest teamId={p.teamId} size={detail ? 22 : 10} />
      </div>
      <div className="namebar">
        <span className={detail ? "truncate px-1 font-bold tracking-[-0.02em] text-white" : "num text-white/90"} style={{ fontSize: detail ? "max(10px, 7.6cqw)" : "max(7px, 10cqw)" }}>
          {detail ? p.name : team.abbr}
        </span>
      </div>
      <div className="posbox">
        <span className="num leading-none text-white" style={{ fontSize: detail ? "max(9px, 6.4cqw)" : "max(7px, 9.5cqw)" }}>{p.mainPosition}</span>
      </div>
      {detail && (
        <div className="statrow">
          {keyStats(p.stats, pitcher, STAR_MULT[stars]).map(([k, v]) => (
            <div key={k} className="flex flex-col items-center leading-none">
              <span className="text-[max(6px,3.6cqw)] font-semibold tracking-[0.08em] text-white/55">{k}</span>
              <span className="num text-white" style={{ fontSize: "max(9px, 6cqw)" }}>{v}</span>
            </div>
          ))}
        </div>
      )}
      {reveal && p.cost >= 4 && <div className="sheen z-[4]" />}
      {reveal && p.cost >= 4 && !revealed && !still && (
        <PixelFx id={p.cost === 5 ? "retired-reveal" : "legend-reveal"} onDone={() => setRevealed(true)}
          className="pointer-events-none absolute left-1/2 top-[18%] z-[5] aspect-[112/108] w-[150%] -translate-x-1/2" />
      )}
    </div>
  );
}

export const PlayerCard = memo(PlayerCardImpl);
