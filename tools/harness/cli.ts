/**
 * BT harness. Node-only, no browser.
 *   npm run harness -- match --seed 42
 *   npm run harness -- determinism --seed 42 --runs 20
 *   npm run harness -- balance -n 2000
 *   npm run harness -- economy -n 200
 *   npm run harness -- dump --seed 42
 */
import {
  apply, createGame, emptyField, getPlayer, getTeam, hashString, PLAYERS, recommendLineup, Rng, simulateMatch,
  stageOf, roundOf, computeChemistry, generateOpponent, strengthRating,
} from "../../sim";
import type { Command, Cost, GameState, MatchResult, PlayerInstance, Stars, TeamId } from "../../sim";
import type { LineupInput } from "../../sim/match";
import { botTurn } from "./bot";

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name: string, def: number) => {
  const i = args.indexOf(`--${name}`) >= 0 ? args.indexOf(`--${name}`) : args.indexOf(`-${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};

export function syntheticLineup(rng: Rng, o: { cost: Cost; stars: Stars; team?: TeamId; teamCount?: number; tag: string }): LineupInput {
  const slots = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"] as const;
  const used = new Set<string>();
  const units: PlayerInstance[] = [];
  const field = emptyField();
  let teamLeft = o.teamCount ?? (o.team ? 10 : 0);
  slots.forEach((slot, i) => {
    const want = teamLeft > 0 ? o.team : undefined;
    const ok = (p: (typeof PLAYERS)[number], strictCost: boolean) =>
      !used.has(p.id) && (!want || p.teamId === want) && (!strictCost || p.cost === o.cost) &&
      (slot === "P" ? p.mainPosition === "P" : slot === "DH" ? p.mainPosition !== "P" : p.mainPosition === slot);
    let c = PLAYERS.filter((p) => ok(p, true));
    if (!c.length) c = PLAYERS.filter((p) => ok(p, false));
    const pick = rng.pick(c);
    if (want && pick.teamId === want) teamLeft--;
    used.add(pick.id);
    const inst = { instanceId: `${o.tag}${i}`, playerId: pick.id, stars: o.stars };
    units.push(inst);
    field[slot] = inst.instanceId;
  });
  const { order } = recommendLineup(units);
  // keep explicit field (recommendLineup might reshuffle positions); order only needs the 9 batters
  const batters = new Set(Object.entries(field).filter(([k]) => k !== "P").map(([, v]) => v));
  return { name: o.tag, units, field, order: order.filter((id) => batters.has(id)).length === 9 ? order.filter((id) => batters.has(id)) : [...batters] as string[] };
}

function stats(results: MatchResult[]) {
  let runs = 0, hr = 0, pa = 0, onBase = 0, k = 0, bb = 0, draws = 0, homeWins = 0, safety = 0, sb = 0, walkoffs = 0;
  for (const r of results) {
    runs += r.homeScore + r.awayScore;
    for (const b of r.batting) { hr += b.hr; pa += b.pa; onBase += b.h + b.bb; k += b.k; bb += b.bb; sb += b.sb; }
    if (r.winner === "draw") draws++;
    if (r.winner === "home") homeWins++;
    if (r.walkoff) walkoffs++;
    safety += r.safetyTriggered;
  }
  const n = results.length;
  return {
    games: n,
    runsPerTeam: (runs / n / 2).toFixed(2),
    hrPerGame: (hr / n).toFixed(2),
    hrRate: ((hr / pa) * 100).toFixed(1) + "%",
    obp: (onBase / pa).toFixed(3),
    kRate: ((k / pa) * 100).toFixed(1) + "%",
    bbRate: ((bb / pa) * 100).toFixed(1) + "%",
    sbPerGame: (sb / n).toFixed(2),
    drawRate: ((draws / n) * 100).toFixed(1) + "%",
    homeWin: ((homeWins / n) * 100).toFixed(1) + "%",
    walkoffs,
    safetyTriggered: safety,
  };
}

function winRate(a: (rng: Rng, i: number) => LineupInput, b: (rng: Rng, i: number) => LineupInput, n: number, seed = 1) {
  let w = 0, l = 0, d = 0;
  for (let i = 0; i < n; i++) {
    const rng = new Rng(seed * 100003 + i);
    const r = simulateMatch(a(rng, i), b(rng, i), seed * 7 + i);
    if (r.winner === "home") w++; else if (r.winner === "away") l++; else d++;
  }
  const p = (w + d / 2) / n;
  const ci = 1.96 * Math.sqrt((p * (1 - p)) / n);
  return `W ${((w / n) * 100).toFixed(1)}%  L ${((l / n) * 100).toFixed(1)}%  D ${((d / n) * 100).toFixed(1)}%  (score ${(p * 100).toFixed(1)} ±${(ci * 100).toFixed(1)})`;
}

function boxScore(r: MatchResult, homeName: string, awayName: string): string {
  const pad = (s: string, n: number) => s.padEnd(n);
  const lines = [
    `${pad("", 14)} 1 2 3   R`,
    `${pad(awayName.slice(0, 12), 14)} ${r.linescore.away.join(" ")}   ${r.awayScore}`,
    `${pad(homeName.slice(0, 12), 14)} ${r.linescore.home.map((x) => (x === null ? "X" : x)).join(" ")}   ${r.homeScore}`,
  ];
  return lines.join("\n");
}

export function dumpState(s: GameState): string {
  const name = (id: string | null) => {
    if (!id) return "_";
    const u = s.units.find((x) => x.instanceId === id)!;
    const d = getPlayer(u.playerId);
    return `${d.name}★${u.stars}(${d.cost}c ${getTeam(d.teamId).abbr})`;
  };
  const out: string[] = [];
  out.push(`[${stageOf(s.matchIndex)}-${roundOf(s.matchIndex)} | ${s.phase}] HP ${s.hp} Gold ${s.gold} Lv ${s.level} XP ${s.xp} Streak ${s.streak} Record ${s.record.w}-${s.record.l}-${s.record.d}`);
  out.push(`P  ${name(s.field.P)}`);
  s.order.forEach((id, i) => {
    const slot = Object.entries(s.field).find(([, v]) => v === id)?.[0];
    out.push(`${i + 1}. ${slot?.padEnd(3)} ${name(id)}`);
  });
  const chem = computeChemistry(s.units, s.field).filter((c) => c.count > 0).map((c) => `${getTeam(c.teamId).abbr} ${c.count}${c.activeTier ? "*" : ""}`);
  out.push(`CHEM  ${chem.join(" · ")}`);
  out.push(`BENCH ${s.bench.map(name).join(" ")}`);
  out.push(`SHOP  ${s.shop.slots.map((id) => (id ? `${getPlayer(id).name}(${getPlayer(id).cost}g)` : "_")).join(" ")} locked=${s.shop.locked}`);
  out.push(`VS    ${s.opponent.name} [${s.opponent.archetypeLabel}] power ${strengthRating(s.opponent)} vs mine ${strengthRating({ name: "me", units: s.units, field: s.field, order: s.order })}`);
  return out.join("\n");
}

function hashState(s: GameState): string {
  return hashString(JSON.stringify(s)).toString(16);
}

function runBotGame(seed: number, strategy: "greedy" | "chem" = "greedy"): { state: GameState; log: string[] } {
  let s = createGame(seed);
  const log: string[] = [];
  const rng = new Rng(seed ^ 0x9e3779b9);
  for (let guard = 0; guard < 2000; guard++) {
    if (s.phase === "VICTORY" || s.phase === "GAME_OVER") break;
    let cmds: Command[] = [];
    if (s.phase === "PREPARATION") cmds = [...botTurn(s, rng, strategy), { t: "StartMatch" }];
    else if (s.phase === "BATTLE") cmds = [{ t: "FinishMatch" }];
    else if (s.phase === "ROUND_RESULT") cmds = [{ t: "NextRound" }];
    for (const c of cmds) {
      const r = apply(s, c);
      if (r.error && c.t === "StartMatch") { log.push(`start error: ${r.error}`); }
      s = r.state;
    }
  }
  return { state: s, log };
}

switch (cmd) {
  case "match": {
    const seed = opt("seed", 42);
    const g = createGame(seed);
    const home = { name: "MY TEAM", units: g.units, field: g.field, order: g.order };
    const r = simulateMatch(home, g.opponent, seed);
    console.log(boxScore(r, "MY TEAM", g.opponent.name));
    for (const e of r.events) if (e.t !== "HALF_START") console.log(`  ${e.description}`);
    console.log(`MVP ${r.mvp}  chem home=${r.chemActive.home.join(",")} away=${r.chemActive.away.join(",")}`);
    break;
  }
  case "determinism": {
    const seed = opt("seed", 42);
    const runs = opt("runs", 20);
    const hashes = new Set<string>();
    for (let i = 0; i < runs; i++) hashes.add(hashState(runBotGame(seed).state));
    console.log(`determinism seed=${seed} runs=${runs} distinct final hashes=${hashes.size} ${hashes.size === 1 ? "OK" : "FAIL"}`);
    if (hashes.size !== 1) process.exit(1);
    break;
  }
  case "balance": {
    const n = opt("n", 1000);
    const base = (c: Cost, s: Stars, tag: string, team?: TeamId, tc?: number) => (rng: Rng) => syntheticLineup(rng, { cost: c, stars: s, team, teamCount: tc, tag });
    const results: MatchResult[] = [];
    for (let i = 0; i < n; i++) {
      const rng = new Rng(i + 1);
      results.push(simulateMatch(syntheticLineup(rng, { cost: 1, stars: 1, tag: "h" }), syntheticLineup(rng, { cost: 1, stars: 1, tag: "a" }), i));
    }
    console.log("Baseline (1c★1 vs 1c★1):", stats(results));
    const r3: MatchResult[] = [];
    for (let i = 0; i < n; i++) {
      const rng = new Rng(i + 77);
      r3.push(simulateMatch(syntheticLineup(rng, { cost: 3, stars: 2, tag: "h" }), syntheticLineup(rng, { cost: 3, stars: 2, tag: "a" }), i));
    }
    console.log("Mid (3c★2 vs 3c★2):", stats(r3));
    console.log("\nStars   1c★2 vs 1c★1      ", winRate(base(1, 2, "h"), base(1, 1, "a"), n));
    console.log("Stars   1c★3 vs 1c★1      ", winRate(base(1, 3, "h"), base(1, 1, "a"), n));
    console.log("Cost    3c★1 vs 1c★1      ", winRate(base(3, 1, "h"), base(1, 1, "a"), n));
    console.log("Cost    5c★1 vs 3c★1      ", winRate(base(5, 1, "h"), base(3, 1, "a"), n));
    console.log("Star/Co 1c★3 vs 3c★1      ", winRate(base(1, 3, "h"), base(3, 1, "a"), n));
    const teams: TeamId[] = ["dragons", "panthers", "whales", "phoenix", "giants", "wolves", "foxes", "rhinos", "bears", "sharks"];
    console.log("\nChemistry (2c★1, team x10 vs random 2c★1):");
    for (const t of teams) console.log(`  ${t.padEnd(9)} pure10`, winRate(base(2, 1, "h", t, 10), base(2, 1, "a"), n));
    console.log("\nChemistry depth (dragons, 2c★1 vs random 2c★1):");
    for (const c of [2, 4, 6, 8]) console.log(`  dragons x${c}`, winRate(base(2, 1, "h", "dragons", c), base(2, 1, "a"), n));
    console.log("\nAI by stage (start roster vs AI):");
    for (let st = 1; st <= 5; st++) {
      console.log(`  stage ${st} : 2c★2 player vs AI`, winRate(base(2, 2, "h"), (_r, i) => generateOpponent(i + 1, (st - 1) * 5 + 2), n));
    }
    break;
  }
  case "economy": {
    const n = opt("n", 100);
    const reach: Record<string, number> = {};
    let victories = 0;
    const byStage: Record<number, { w: number; g: number }> = {};
    const goldAt: Record<number, number[]> = {};
    const levelAt: Record<number, number[]> = {};
    const strategy = args.includes("--chem") ? "chem" : "greedy";
    console.log(`strategy: ${strategy}`);
    for (let i = 0; i < n; i++) {
      const { state } = runBotGame(1000 + i, strategy);
      if (state.phase === "VICTORY") victories++;
      const st = `${stageOf(state.matchIndex)}-${roundOf(state.matchIndex)}`;
      reach[st] = (reach[st] ?? 0) + 1;
      for (const h of state.history) {
        byStage[h.stage] ??= { w: 0, g: 0 };
        byStage[h.stage].g++;
        if (h.outcome === "W") byStage[h.stage].w++;
      }
      state.history.forEach((h, idx) => {
        (goldAt[idx] ??= []).push(h.income.total);
        (levelAt[idx] ??= []).push(h.hpAfter);
      });
    }
    console.log(`bot games ${n}: victories ${victories} (${((victories / n) * 100).toFixed(1)}%)`);
    console.log("ended at:", Object.entries(reach).sort().map(([k, v]) => `${k}:${v}`).join(" "));
    for (const [st, v] of Object.entries(byStage)) console.log(`  stage ${st} bot win rate ${((v.w / v.g) * 100).toFixed(1)}% (${v.g} games)`);
    const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
    console.log("avg income per match:", Object.entries(goldAt).filter(([k]) => Number(k) % 5 === 0).map(([k, v]) => `#${Number(k) + 1}:${avg(v)}`).join(" "));
    console.log("avg HP after match:", Object.entries(levelAt).filter(([k]) => Number(k) % 5 === 4).map(([k, v]) => `#${Number(k) + 1}:${avg(v)}`).join(" "));
    break;
  }
  case "dump": {
    const s = createGame(opt("seed", 42));
    console.log(dumpState(s));
    break;
  }
  default:
    console.log("commands: match | determinism | balance | economy | dump");
}
