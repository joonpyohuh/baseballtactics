"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { PlayerRow } from "@/lib/server/players";

interface Daily { date: string; newGuests: number; newMembers: number; matches: number; seasons: number; victories: number }
interface Ev { type: string; key: string; at: number; [k: string]: unknown }
interface Data { members: number; guests: number; daily: Daily[]; events: Ev[]; memberRows: PlayerRow[]; guestRows: PlayerRow[] }

// validated (dark surface #0d1424): adjacent CVD ΔE 29.3, all checks pass
const C_MEMBER = "#3e8bff";
const C_GUEST = "#b8862a";

const fmt = (t: number) => (t ? new Date(t).toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) : "—");
const reach = (n: number) => (n ? `${Math.ceil(n / 5)}-${((n - 1) % 5) + 1}` : "—");
const EVENT_KO: Record<string, string> = { guest_new: "비회원 첫 방문", signup: "회원가입", season_start: "시즌 시작", season_end: "시즌 종료" };
const TEAM_KO: Record<string, string> = { dragons: "드래곤즈", panthers: "팬서스", whales: "웨일즈", phoenix: "피닉스", giants: "자이언츠", wolves: "울브스", foxes: "폭시즈", rhinos: "라이노스", bears: "베어스", sharks: "샤크스" };
const chemKo = (s: string) => s ? s.split(",").map((x) => { const [t, n] = x.split(":"); return `${TEAM_KO[t] ?? t} ${n}`; }).join(" · ") : "—";

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-[12px] bg-panel px-4 py-3.5 hairline">
      <div className="label-ko text-muted">{label}</div>
      <div className="num mt-1.5 text-[30px] leading-none">{value}</div>
      {sub && <div className="mt-1.5 text-[12px] text-dim">{sub}</div>}
    </div>
  );
}

/** 14-day stacked columns: new members + new guests. Hover/tap a column for exact values. */
function DailyChart({ daily }: { daily: Daily[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.newMembers + d.newGuests));
  const H = 160;
  const W = 560;
  const band = W / daily.length;
  const bar = Math.min(24, band * 0.6);
  const ticks = [0, Math.ceil(max / 2), max];
  const y = (v: number) => H - (v / max) * H;
  const top = (x: number, yy: number, w: number, h: number) =>
    h <= 0 ? "" : h < 4 ? `M${x},${yy + h}V${yy}H${x + w}V${yy + h}Z` : `M${x},${yy + h}V${yy + 4}Q${x},${yy} ${x + 4},${yy}H${x + w - 4}Q${x + w},${yy} ${x + w},${yy + 4}V${yy + h}Z`;
  const h = hover !== null ? daily[hover] : null;
  return (
    <div className="rounded-[12px] bg-panel p-4 hairline">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-bold tracking-[-0.02em]">일별 신규 유입 (최근 14일)</h2>
        <div className="flex gap-3 text-[12px] text-muted" aria-label="범례">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: C_MEMBER }} />회원가입</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: C_GUEST }} />비회원 첫 방문</span>
        </div>
      </div>
      <div className="relative mt-3">
        <svg viewBox={`-28 -8 ${W + 36} ${H + 30}`} className="w-full" role="img" aria-label="일별 신규 회원과 비회원 수">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={0} x2={W} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
              <text x={-8} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#8a95ab">{t}</text>
            </g>
          ))}
          {daily.map((d, i) => {
            const x = i * band + (band - bar) / 2;
            const gH = (d.newGuests / max) * H;
            const mH = (d.newMembers / max) * H;
            const gap = gH > 0 && mH > 0 ? 2 : 0;
            return (
              <g key={d.date} opacity={hover === null || hover === i ? 1 : 0.45}>
                {/* guests at the base (square), members stacked on top with the rounded data-end */}
                {gH > 0 && (mH > 0 ? <rect x={x} y={H - gH} width={bar} height={gH} fill={C_GUEST} /> : <path d={top(x, H - gH, bar, gH)} fill={C_GUEST} />)}
                {mH > 0 && <path d={top(x, H - gH - gap - mH, bar, mH)} fill={C_MEMBER} />}
                <text x={i * band + band / 2} y={H + 16} textAnchor="middle" fontSize="10" fill="#5b6680">{d.date.slice(8)}</text>
                <rect x={i * band} y={-8} width={band} height={H + 30} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)} />
              </g>
            );
          })}
        </svg>
        {h && hover !== null && (
          <div className="pointer-events-none absolute top-0 rounded-[8px] bg-ink/95 px-3 py-2 text-[12px] shadow-lg hairline" style={{ left: `${Math.min(70, ((hover + 0.5) / daily.length) * 100)}%` }}>
            <div className="font-semibold">{h.date}</div>
            <div className="text-muted">회원가입 <span className="num text-fg">{h.newMembers}</span></div>
            <div className="text-muted">비회원 <span className="num text-fg">{h.newGuests}</span></div>
            <div className="text-muted">경기 <span className="num text-fg">{h.matches}</span></div>
          </div>
        )}
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-[12px] text-muted">표로 보기</summary>
        <table className="mt-2 w-full text-[12.5px]">
          <thead><tr className="text-left text-muted"><th className="py-1 font-medium">날짜</th><th className="font-medium">가입</th><th className="font-medium">비회원</th><th className="font-medium">시즌</th><th className="font-medium">경기</th><th className="font-medium">우승</th></tr></thead>
          <tbody className="num">{[...daily].reverse().map((d) => <tr key={d.date} className="border-t border-line"><td className="py-1">{d.date}</td><td>{d.newMembers}</td><td>{d.newGuests}</td><td>{d.seasons}</td><td>{d.matches}</td><td>{d.victories}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

function PlayerTable({ rows, kind }: { rows: PlayerRow[]; kind: "member" | "guest" }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"lastSeen" | "createdAt" | "matches" | "bestReach">("lastSeen");
  const list = useMemo(() => rows.filter((r) => (kind === "member" ? r.userId ?? r.key : r.key).includes(q.toLowerCase())).sort((a, b) => b[sort] - a[sort]), [rows, q, sort, kind]);
  return (
    <div className="rounded-[12px] bg-panel hairline">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === "member" ? "아이디 검색" : "비회원 ID 검색"} className="h-9 min-w-0 flex-1 rounded-[8px] bg-panel-2 px-3 text-[13px] outline-none hairline" />
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-9 rounded-[8px] bg-panel-2 px-2 text-[13px] hairline" aria-label="정렬">
          <option value="lastSeen">최근 접속순</option><option value="createdAt">가입·첫 방문순</option><option value="matches">경기 수순</option><option value="bestReach">최고 도달순</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[12.5px]">
          <thead>
            <tr className="text-left text-muted">
              {[kind === "member" ? "아이디" : "비회원 ID", kind === "member" ? "가입" : "첫 방문", "최근 접속", "시즌", "경기", "승-패-무", "최고 도달", "우승", "홈런", "최근 케미"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={10} className="px-3 py-6 text-center text-dim">데이터 없음</td></tr>}
            {list.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="px-3 py-2 font-semibold">{kind === "member" ? r.userId ?? r.key.slice(2) : r.key.slice(2, 10)}{r.convertedTo && <span className="ml-1.5 text-[11px] font-normal" style={{ color: C_MEMBER }}>→ {r.convertedTo}</span>}</td>
                <td className="px-3 py-2 text-muted">{fmt(r.createdAt)}</td>
                <td className="px-3 py-2 text-muted">{fmt(r.lastSeen)}</td>
                <td className="num px-3 py-2">{r.seasons}</td>
                <td className="num px-3 py-2">{r.matches}</td>
                <td className="num px-3 py-2">{r.wins}-{r.losses}-{r.draws}</td>
                <td className="num px-3 py-2">{reach(r.bestReach)}</td>
                <td className="num px-3 py-2">{r.victories}</td>
                <td className="num px-3 py-2">{r.totalHR}</td>
                <td className="px-3 py-2 text-muted">{chemKo(r.lastChem)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminDashboard({ data, adminId, warnings, now }: { data: Data; adminId: string; warnings: string[]; now: number }) {
  const router = useRouter();
  const [tab, setTab] = useState<"member" | "guest">("member");
  const all = [...data.memberRows, ...data.guestRows];
  const today = data.daily[data.daily.length - 1];
  const converted = data.guestRows.filter((g) => g.convertedTo).length;
  const totalMatches = all.reduce((a, r) => a + r.matches, 0);
  const victories = all.reduce((a, r) => a + r.victories, 0);
  const active7 = all.filter((r) => r.lastSeen > now - 7 * 86400_000).length;
  const logout = async () => { await fetch("/api/auth/logout", { method: "POST" }); router.refresh(); };
  return (
    <main className="mx-auto max-w-[1100px] px-4 pb-16 pt-6" data-testid="admin-dashboard">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="label text-muted">Admin Console</div>
          <h1 className="mt-1.5 text-[26px] font-bold tracking-[-0.03em]">BT 플레이어 데이터</h1>
        </div>
        <div className="flex items-center gap-2 text-[13px]">
          <span className="text-muted">{adminId}</span>
          <button onClick={() => router.refresh()} className="h-9 rounded-[8px] bg-panel-2 px-3 hairline">새로고침</button>
          <Link href="/" className="flex h-9 items-center rounded-[8px] bg-panel-2 px-3 hairline">게임</Link>
          <button onClick={logout} className="h-9 rounded-[8px] px-3 text-muted">로그아웃</button>
        </div>
      </header>
      {warnings.map((w) => <p key={w} className="mt-4 rounded-[10px] bg-[#2a1e0a] px-3.5 py-2.5 text-[13px] text-[#ffd59a]">{w}</p>)}

      <section className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6" aria-label="요약">
        <Tile label="총 가입자" value={data.members} sub={`오늘 +${today?.newMembers ?? 0}`} />
        <Tile label="총 비회원" value={data.guests} sub={`오늘 +${today?.newGuests ?? 0}`} />
        <Tile label="비회원→가입 전환" value={converted} sub={data.guests ? `${Math.round((converted / data.guests) * 100)}%` : "—"} />
        <Tile label="7일 활성 플레이어" value={active7} />
        <Tile label="누적 경기" value={totalMatches} sub={`오늘 ${today?.matches ?? 0}`} />
        <Tile label="시즌 우승" value={victories} />
      </section>
      <p className="mt-2 text-[11.5px] text-dim">비회원 목록·전환율·활성 수치는 최근 200명 기준입니다. 비회원은 브라우저 쿠키 단위로 집계됩니다.</p>

      <section className="mt-6"><DailyChart daily={data.daily} /></section>

      <section className="mt-6">
        <div className="mb-3 inline-flex rounded-[10px] bg-panel-2 p-1" role="tablist">
          {(["member", "guest"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-9 rounded-[8px] px-4 text-[13.5px] font-semibold ${tab === t ? "bg-fg text-ink" : "text-muted"}`}>
              {t === "member" ? `가입자 ${data.members}` : `비회원 ${data.guests}`}
            </button>
          ))}
        </div>
        <PlayerTable rows={tab === "member" ? data.memberRows : data.guestRows} kind={tab} />
      </section>

      <section className="mt-6 rounded-[12px] bg-panel p-4 hairline">
        <h2 className="text-[15px] font-bold tracking-[-0.02em]">최근 활동</h2>
        <ul className="mt-2 divide-y divide-line text-[13px]">
          {data.events.length === 0 && <li className="py-4 text-dim">아직 기록이 없습니다</li>}
          {data.events.map((e, i) => (
            <li key={i} className="flex gap-3 py-2">
              <span className="num w-24 shrink-0 text-muted">{fmt(e.at)}</span>
              <span className="w-24 shrink-0">{EVENT_KO[e.type] ?? e.type}</span>
              <span className="truncate text-muted">{e.key.startsWith("m:") ? e.key.slice(2) : `비회원 ${e.key.slice(2, 10)}`}{e.type === "season_end" ? ` · ${e.victory ? "우승" : `도달 ${reach(Number(e.reach))}`}` : ""}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
