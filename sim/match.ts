/**
 * Plate-appearance baseball simulation.
 * Output depends only on (home lineup, away lineup, seed, data). The renderer replays events.
 */
import { MATCH, getPlayer, getChemistry, getTeam, getTrait } from "./data";
import { computeChemistry, computeTraits } from "./chemistry";
import { fitLevel, fitMultiplier, scaledStats } from "./lineup";
import { Rng } from "./rng";
import type {
  Bases, BatterLine, BatterStats, Condition, Effect, FieldMap, Half, MatchEvent, MatchResult, Outcome, OutcomeTarget,
  PitcherLine, PitcherStats, PlateEvent, PlayerInstance, Side, Slot, Trajectory,
} from "./types";
import { OUTCOMES } from "./types";

export interface LineupInput {
  name: string;
  units: PlayerInstance[];
  field: FieldMap;
  order: string[];
  /** flat stat pct on every player (AI stage difficulty) */
  handicap?: number;
}

interface OutcomeMod { outcome: OutcomeTarget; pct: number; when?: Condition }

interface BatterCtx {
  id: string;
  playerId: string;
  name: string;
  stats: BatterStats; // effective (stars, chemistry, traits; fielding with position fit)
  mods: OutcomeMod[];
}

interface Special {
  afterHR: { pct: number; batters: number } | null;
  kStack: { pct: number; max: number } | null;
  hitChain: { pct: number; max: number } | null;
  fatigueReduce: number; // 0..1
  comeback: number;
  advance: number;
  steal: number;
  stretch: number;
  pierce: number;
}

export interface SideCtx {
  name: string;
  batters: BatterCtx[];
  pitcher: { id: string; playerId: string; name: string; stats: PitcherStats };
  allow: OutcomeMod[];
  defenseRaw: number;
  defenseBonus: number; // pct
  outfieldArm: number;
  catcherArm: number;
  fielders: Partial<Record<Slot, string>>;
  special: Special;
  chemActive: string[];
  chemTags: Map<string, string>; // proc tag -> label
}

function applyStatPct<T extends object>(stats: T, pcts: Record<string, number>): T {
  const out = { ...stats } as Record<string, number>;
  for (const [k, pct] of Object.entries(pcts)) if (k in out) out[k] = out[k] * (1 + pct / 100);
  return out as T;
}

/** Compile a lineup into the numbers the engine needs. Pure. */
export function buildSide(input: LineupInput): SideCtx {
  const byId = new Map(input.units.map((u) => [u.instanceId, u]));
  const pitcherInst = byId.get(input.field.P!)!;
  const pDef = getPlayer(pitcherInst.playerId);
  const batterIds = input.order;

  const batterStatPct = new Map<string, Record<string, number>>();
  const batterMods = new Map<string, OutcomeMod[]>();
  const pitcherPct: Record<string, number> = {};
  const allow: OutcomeMod[] = [];
  let defenseBonus = 0;
  const special: Special = { afterHR: null, kStack: null, hitChain: null, fatigueReduce: 0, comeback: 0, advance: 0, steal: 0, stretch: 0, pierce: 0 };
  const hc = input.handicap ?? 0;
  for (const id of batterIds) {
    batterStatPct.set(id, hc ? { contact: hc, power: hc, eye: hc, speed: hc, fielding: hc, arm: hc } : {});
    batterMods.set(id, []);
  }
  if (hc) for (const k of ["stuff", "control", "break"]) pitcherPct[k] = hc;

  const applyEffects = (effects: Effect[], members: Set<string>, pitcherIsMember: boolean) => {
    for (const e of effects) {
      switch (e.kind) {
        case "stat": {
          if (e.who === "members" || e.who === "allBatters") {
            for (const id of batterIds) {
              if (e.who === "members" && !members.has(id)) continue;
              const rec = batterStatPct.get(id)!;
              rec[e.stat] = (rec[e.stat] ?? 0) + e.pct;
            }
          } else if (e.who === "pitcher" || (e.who === "memberPitcher" && pitcherIsMember)) {
            pitcherPct[e.stat] = (pitcherPct[e.stat] ?? 0) + e.pct;
          }
          break;
        }
        case "outcome":
          for (const id of batterIds) {
            if (e.who === "members" && !members.has(id)) continue;
            batterMods.get(id)!.push({ outcome: e.outcome, pct: e.pct, when: e.when });
          }
          break;
        case "allow": allow.push({ outcome: e.outcome, pct: e.pct, when: e.when }); break;
        case "defense": defenseBonus += e.pct; break;
        case "advance": special.advance += e.pct; break;
        case "steal": special.steal += e.pct; break;
        case "stretch": special.stretch += e.pct; break;
        case "comeback": special.comeback += e.pct; break;
        case "pierce": special.pierce = Math.min(100, special.pierce + e.pct); break;
        case "fatigue": special.fatigueReduce = Math.min(1, special.fatigueReduce + e.pct / 100); break;
        case "afterHR": if (!special.afterHR || e.pct > special.afterHR.pct) special.afterHR = { pct: e.pct, batters: e.batters }; break;
        case "kStack": if (!special.kStack || e.pct > special.kStack.pct) special.kStack = { pct: e.pct, max: e.max }; break;
        case "hitChain": if (!special.hitChain || e.pct > special.hitChain.pct) special.hitChain = { pct: e.pct, max: e.max }; break;
      }
    }
  };

  const chemActive: string[] = [];
  const chemTags = new Map<string, string>();
  for (const c of computeChemistry(input.units, input.field)) {
    if (!c.activeTier) continue;
    const team = getTeam(c.teamId);
    chemActive.push(`${c.teamId}:${c.count}`);
    chemTags.set(c.teamId, `${team.chemName}`);
    const members = new Set(c.contributors);
    applyEffects(getChemistry(c.teamId).tiers[c.activeIndex].effects, members, pDef.teamId === c.teamId);
  }
  for (const t of computeTraits(input.units, input.field)) {
    if (!t.activeTier) continue;
    const members = new Set(t.contributors);
    applyEffects(getTrait(t.traitId).tiers[t.activeIndex].effects, members, true);
  }

  const slotOf = new Map<string, Slot>();
  for (const [slot, id] of Object.entries(input.field)) if (id) slotOf.set(id, slot as Slot);

  const batters: BatterCtx[] = batterIds.map((id) => {
    const inst = byId.get(id)!;
    const def = getPlayer(inst.playerId);
    const slot = slotOf.get(id) ?? "DH";
    const fit = fitMultiplier(fitLevel(def, slot));
    const base = scaledStats(inst) as BatterStats;
    const withPos = { ...base, fielding: base.fielding * fit, arm: base.arm * fit };
    return { id, playerId: inst.playerId, name: def.name, stats: applyStatPct(withPos, batterStatPct.get(id)!), mods: batterMods.get(id)! };
  });

  const fielderSlots: Slot[] = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];
  const statOf = (slot: Slot) => batters.find((b) => b.id === input.field[slot])?.stats;
  let defSum = 0;
  for (const s of fielderSlots) {
    const st = statOf(s);
    defSum += st ? st.fielding * 0.7 + st.arm * 0.3 : 25;
  }
  const of = (["LF", "CF", "RF"] as Slot[]).map((s) => statOf(s)?.arm ?? 30);
  const fielders: Partial<Record<Slot, string>> = {};
  for (const s of [...fielderSlots, "P" as Slot, "DH" as Slot]) if (input.field[s]) fielders[s] = input.field[s]!;

  return {
    name: input.name,
    batters,
    pitcher: { id: pitcherInst.instanceId, playerId: pitcherInst.playerId, name: pDef.name, stats: applyStatPct(scaledStats(pitcherInst) as PitcherStats, pitcherPct) },
    allow,
    defenseRaw: defSum / fielderSlots.length,
    defenseBonus,
    outfieldArm: of.reduce((a, b) => a + b, 0) / of.length,
    catcherArm: statOf("C")?.arm ?? 30,
    fielders,
    special,
    chemActive,
    chemTags,
  };
}

// ---------------------------------------------------------------------------

interface Situation {
  bases: Bases;
  outs: number;
  inning: number;
  trailing: boolean;
}

function condMet(when: Condition | undefined, s: Situation): boolean {
  if (!when) return true;
  switch (when) {
    case "risp": return !!(s.bases[1] || s.bases[2]);
    case "late": return s.inning >= MATCH.innings;
    case "trailing": return s.trailing;
    case "runnersOn": return !!(s.bases[0] || s.bases[1] || s.bases[2]);
    case "twoOuts": return s.outs === 2;
    case "basesEmpty": return !s.bases[0] && !s.bases[1] && !s.bases[2];
  }
}

function addMod(acc: Record<Outcome, number>, mod: OutcomeMod) {
  const targets: Outcome[] = mod.outcome === "HIT" ? ["1B", "2B", "3B", "HR"] : [mod.outcome];
  for (const t of targets) acc[t] += mod.pct;
}

export interface PAInput {
  batter: BatterStats;
  batterMods: OutcomeMod[];
  pitcher: PitcherStats;
  allow: OutcomeMod[];
  defense: number;
  comeback: number;
  situation: Situation;
}

/** Outcome probabilities (sum to 1, floors/caps applied). Exported for tests/balance tools. */
export function outcomeProbabilities(inp: PAInput): Record<Outcome, number> {
  const b = inp.batter;
  const p = inp.pitcher;
  const s = MATCH.sensitivity;
  const bw = MATCH.baseWeights;
  const ex = (sens: number, diff: number) => Math.exp(sens * (diff / 50));
  // defence is judged against the batter: elite gloves vs elite bats is neutral
  const defF = ex(MATCH.sensitivity.defense, -(inp.defense - (b.contact * 0.6 + b.power * 0.4)));
  const w: Record<Outcome, number> = {
    K: bw.K * ex(s.K, p.stuff * 0.6 + p.break * 0.4 - (b.contact * 0.75 + b.eye * 0.25)),
    BB: bw.BB * ex(s.BB, b.eye - p.control),
    GO: bw.GO * ex(0.3, -(b.power - 55)),
    FO: bw.FO * ex(0.3, b.power - 55),
    "1B": bw["1B"] * ex(s["1B"], b.contact - (p.stuff * 0.4 + p.break * 0.6)) * defF,
    "2B": bw["2B"] * ex(s["2B"], b.power * 0.55 + b.contact * 0.45 - (p.stuff * 0.5 + p.break * 0.5)) * defF,
    "3B": bw["3B"] * ex(s["3B"], b.speed * 0.6 + b.power * 0.4 - 55) * defF,
    HR: bw.HR * ex(s.HR, b.power - (p.stuff * 0.5 + p.control * 0.25 + p.break * 0.25)),
    E: bw.E * ex(s.E, -(inp.defense - 55)),
  };
  const pct: Record<Outcome, number> = { K: 0, BB: 0, GO: 0, FO: 0, "1B": 0, "2B": 0, "3B": 0, HR: 0, E: 0 };
  for (const m of inp.batterMods) if (condMet(m.when, inp.situation)) addMod(pct, m);
  for (const m of inp.allow) if (condMet(m.when, inp.situation)) addMod(pct, m);
  if (inp.situation.trailing && inp.comeback) addMod(pct, { outcome: "HIT", pct: inp.comeback });
  for (const o of OUTCOMES) w[o] *= Math.max(0.1, 1 + pct[o] / 100);

  // normalise, then clamp to floors/caps twice so extremes stay sane
  let total = OUTCOMES.reduce((a, o) => a + w[o], 0);
  const prob = {} as Record<Outcome, number>;
  for (const o of OUTCOMES) prob[o] = w[o] / total;
  for (let pass = 0; pass < 3; pass++) {
    for (const o of OUTCOMES) prob[o] = Math.min(MATCH.probCap[o], Math.max(MATCH.probFloor[o], prob[o]));
    total = OUTCOMES.reduce((a, o) => a + prob[o], 0);
    for (const o of OUTCOMES) prob[o] /= total;
  }
  return prob;
}

/** Fixed-point pick (1/10000) to avoid float drift across engines. */
function pickOutcome(rng: Rng, prob: Record<Outcome, number>): Outcome {
  const weights = OUTCOMES.map((o) => Math.max(1, Math.round(prob[o] * 10000)));
  return OUTCOMES[rng.weighted(weights)];
}

const POS_KO: Record<Slot, string> = {
  P: "투수", C: "포수", "1B": "1루수", "2B": "2루수", "3B": "3루수", SS: "유격수", LF: "좌익수", CF: "중견수", RF: "우익수", DH: "지명타자",
};

function trajectoryFor(rng: Rng, result: PlateEvent["result"]): { traj: Trajectory; fielder: Slot | null } {
  const infielder = (x: number): Slot => (x < 28 ? "3B" : x < 47 ? "SS" : x < 53 ? "P" : x < 72 ? "2B" : "1B");
  const outfielder = (x: number): Slot => (x < 36 ? "LF" : x < 64 ? "CF" : "RF");
  switch (result) {
    case "K":
    case "BB":
      return { traj: { kind: "pitch", x: 50, y: 0 }, fielder: null };
    case "GO":
    case "E": {
      const x = rng.range(10, 90);
      return { traj: { kind: "ground", x, y: rng.range(28, 44) }, fielder: infielder(x) };
    }
    case "DP": {
      const x = rng.range(35, 65);
      return { traj: { kind: "ground", x, y: rng.range(30, 40) }, fielder: infielder(x) };
    }
    case "FO": {
      const x = rng.range(8, 92);
      if (rng.chance(0.25)) return { traj: { kind: "fly", x, y: rng.range(25, 42) }, fielder: infielder(x) };
      return { traj: { kind: "fly", x, y: rng.range(58, 90) }, fielder: outfielder(x) };
    }
    case "SF": {
      const x = rng.range(15, 85);
      return { traj: { kind: "fly", x, y: rng.range(75, 92) }, fielder: outfielder(x) };
    }
    case "1B": {
      const gaps = [[18, 34], [42, 58], [66, 82]];
      const g = rng.pick(gaps);
      const x = rng.range(g[0], g[1]);
      return { traj: { kind: "line", x, y: rng.range(52, 72) }, fielder: outfielder(x) };
    }
    case "2B": {
      const gaps = [[10, 28], [40, 60], [72, 90]];
      const g = rng.pick(gaps);
      const x = rng.range(g[0], g[1]);
      return { traj: { kind: "deep", x, y: rng.range(82, 96) }, fielder: outfielder(x) };
    }
    case "3B": {
      const x = rng.chance(0.5) ? rng.range(4, 14) : rng.range(86, 96);
      return { traj: { kind: "deep", x, y: rng.range(90, 98) }, fielder: outfielder(x) };
    }
    case "HR": {
      const x = rng.range(12, 88);
      return { traj: { kind: "homer", x, y: rng.range(112, 128) }, fielder: null };
    }
  }
}

function zoneKo(x: number): string {
  if (x < 20) return "좌측";
  if (x < 40) return "좌중간";
  if (x < 60) return "중앙";
  if (x < 80) return "우중간";
  return "우측";
}

function describe(name: string, res: PlateEvent["result"], traj: Trajectory, fielder: Slot | null, runs: number): string {
  const r = runs > 0 ? ` · ${runs}득점` : "";
  switch (res) {
    case "K": return `${name}, 삼진 아웃`;
    case "BB": return `${name}, 볼넷 출루${r}`;
    case "GO": return `${name}, ${fielder ? POS_KO[fielder] : ""} 땅볼 아웃${r}`;
    case "DP": return `${name}, 병살타`;
    case "FO": return `${name}, ${fielder ? POS_KO[fielder] : ""} 뜬공 아웃`;
    case "SF": return `${name}, 희생플라이${r}`;
    case "1B": return `${name}, ${zoneKo(traj.x)} 안타${r}`;
    case "2B": return `${name}, ${zoneKo(traj.x)} 2루타${r}`;
    case "3B": return `${name}, ${zoneKo(traj.x)} 3루타${r}`;
    case "HR": return runs >= 4 ? `${name}, 만루 홈런!` : `${name}, ${zoneKo(traj.x)} ${runs}점 홈런!`;
    case "E": return `${name}, ${fielder ? POS_KO[fielder] : ""} 실책으로 출루${r}`;
  }
}

function clampP(v: number, min = 0.05, max = 0.95): number {
  return Math.max(min, Math.min(max, v));
}

interface SideState {
  ctx: SideCtx;
  idx: number; // batting order pointer
  afterHRLeft: number;
  chain: number; // consecutive hits in the current half
  kStack: number; // accumulated stuff pct (while pitching)
  pitches: number; // our pitcher's pitch count
}

export function simulateMatch(home: LineupInput, away: LineupInput, seed: number): MatchResult {
  const rng = new Rng(seed);
  const H: SideState = { ctx: buildSide(home), idx: 0, afterHRLeft: 0, chain: 0, kStack: 0, pitches: 0 };
  const A: SideState = { ctx: buildSide(away), idx: 0, afterHRLeft: 0, chain: 0, kStack: 0, pitches: 0 };
  const events: MatchEvent[] = [];
  let eid = 0;
  let homeScore = 0;
  let awayScore = 0;
  const lineHome: (number | null)[] = [];
  const lineAway: number[] = [];
  let walkoff = false;
  let safetyTriggered = 0;

  const bat = new Map<string, BatterLine>();
  const pit = new Map<string, PitcherLine>();
  for (const [side, st] of [["home", H], ["away", A]] as const) {
    for (const b of st.ctx.batters) bat.set(b.id, { instanceId: b.id, playerId: b.playerId, side, pa: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, k: 0, r: 0, sb: 0 });
    pit.set(st.ctx.pitcher.id, { instanceId: st.ctx.pitcher.id, playerId: st.ctx.pitcher.playerId, side, outs: 0, h: 0, r: 0, bb: 0, k: 0, pitches: 0 });
  }

  const N = MATCH.innings;
  for (let inning = 1; inning <= N; inning++) {
    for (const half of ["TOP", "BOTTOM"] as Half[]) {
      if (half === "BOTTOM" && inning === N && homeScore > awayScore) {
        lineHome.push(null);
        continue;
      }
      const off = half === "TOP" ? A : H;
      const def = half === "TOP" ? H : A;
      const offSide: Side = half === "TOP" ? "away" : "home";
      events.push({ t: "HALF_START", id: eid++, inning, half, homeScore, awayScore, description: `${inning}회${half === "TOP" ? "초" : "말"} ${off.ctx.name} 공격` });
      let outs = 0;
      let bases: Bases = [null, null, null];
      let runsThisHalf = 0;
      let paCount = 0;
      off.chain = 0;
      const pLine = pit.get(def.ctx.pitcher.id)!;

      const score = (n: number) => {
        if (offSide === "home") homeScore += n; else awayScore += n;
        runsThisHalf += n;
      };

      while (outs < 3) {
        if (++paCount > MATCH.safetyPAperHalf) { safetyTriggered++; break; }
        const batter = off.ctx.batters[off.idx % off.ctx.batters.length];

        // ---- steal attempt (separate running event) ----
        const stealFrom = bases[0] && !bases[1] ? 1 : bases[1] && !bases[2] && outs < 2 ? 2 : 0;
        if (stealFrom) {
          const runnerId = bases[stealFrom - 1]!;
          const runner = off.ctx.batters.find((b) => b.id === runnerId)!;
          const spd = runner.stats.speed;
          const cfg = MATCH.steal;
          if (spd >= cfg.minSpeed) {
            const attempt = Math.min(0.5, cfg.attemptBase + (spd - cfg.minSpeed) * cfg.attemptPerSpeed + off.ctx.special.steal / 300) * (stealFrom === 2 ? 0.4 : 1);
            if (rng.chance(attempt)) {
              const succ = clampP(cfg.successBase + (spd - 55) * cfg.speedWeight - (def.ctx.catcherArm - 55) * cfg.armWeight + off.ctx.special.steal / 200, cfg.min, cfg.max);
              const success = rng.chance(succ);
              const before: Bases = [...bases] as Bases;
              const outsBefore = outs;
              bases[stealFrom - 1] = null;
              if (success) { bases[stealFrom] = runnerId; bat.get(runnerId)!.sb++; } else { outs++; pLine.outs++; }
              events.push({
                t: "STEAL", id: eid++, inning, half, runner: runnerId, from: stealFrom as 1 | 2, success,
                outsBefore, outsAfter: outs, basesBefore: before, basesAfter: [...bases] as Bases, homeScore, awayScore,
                description: success ? `${runner.name}, ${stealFrom + 1}루 도루 성공!` : `${runner.name}, ${stealFrom + 1}루 도루 실패`,
              });
              if (outs >= 3) break;
            }
          }
        }

        // ---- plate appearance ----
        const procs: string[] = [];
        const fatigueCfg = MATCH.fatigue;
        const pst = def.ctx.pitcher.stats;
        const threshold = fatigueCfg.baseThreshold + pst.stamina * fatigueCfg.staminaFactor;
        const fatigue = Math.min(fatigueCfg.max, Math.max(0, def.pitches - threshold) * fatigueCfg.perPitch) * (1 - def.ctx.special.fatigueReduce);
        const kBoost = def.kStack / 100;
        const pitcher: PitcherStats = {
          ...pst,
          stuff: pst.stuff * (1 + kBoost) * (1 - fatigue),
          control: pst.control * (1 - fatigue * 0.8),
          break: pst.break * (1 - fatigue * 0.6),
        };
        let bStats = batter.stats;
        if (off.afterHRLeft > 0 && off.ctx.special.afterHR) {
          bStats = { ...bStats, power: bStats.power * (1 + off.ctx.special.afterHR.pct / 100), contact: bStats.contact * (1 + off.ctx.special.afterHR.pct / 200) };
          procs.push("dragons");
        }
        if (off.chain > 0 && off.ctx.special.hitChain) {
          const pct = Math.min(off.ctx.special.hitChain.max, off.chain * off.ctx.special.hitChain.pct);
          bStats = { ...bStats, contact: bStats.contact * (1 + pct / 100) };
          procs.push("whales");
        }
        const trailing = offSide === "home" ? homeScore < awayScore : awayScore < homeScore;
        if (trailing && off.ctx.special.comeback) procs.push("panthers");
        const defense = def.ctx.defenseRaw * (1 + (def.ctx.defenseBonus / 100) * (1 - off.ctx.special.pierce / 100));
        if (off.ctx.special.pierce && def.ctx.defenseBonus > 0) procs.push("rhinos");
        const prob = outcomeProbabilities({
          batter: bStats, batterMods: batter.mods, pitcher, allow: def.ctx.allow, defense,
          comeback: off.ctx.special.comeback, situation: { bases, outs, inning, trailing },
        });
        let outcome: Outcome = pickOutcome(rng, prob);
        if (outcome === "1B" && off.ctx.special.stretch > 0 && rng.chance((off.ctx.special.stretch / 100) * (bStats.speed / 60))) {
          outcome = "2B";
          procs.push("foxes");
        }

        const before: Bases = [...bases] as Bases;
        const outsBefore = outs;
        let result: PlateEvent["result"] = outcome;
        const scorers: string[] = [];
        const runnerSpeed = (id: string | null) => (id ? off.ctx.batters.find((b) => b.id === id)!.stats.speed : 50);
        const adv = MATCH.advance;
        const advP = (base: number, id: string | null) => {
          const p = clampP(base + (runnerSpeed(id) - 55) * adv.speedWeight - (def.ctx.outfieldArm - 55) * adv.armWeight + off.ctx.special.advance / 100);
          return p;
        };
        const advanceBonusUsed = () => { if (off.ctx.special.advance > 0 && !procs.includes("foxes")) procs.push("foxes"); };

        switch (outcome) {
          case "K":
            outs++;
            if (def.ctx.special.kStack) {
              def.kStack = Math.min(def.ctx.special.kStack.max, def.kStack + def.ctx.special.kStack.pct);
              procs.push("phoenix");
            }
            break;
          case "BB": {
            const [b1, b2, b3] = bases;
            // force chain only
            if (b1 && b2 && b3) scorers.push(b3);
            bases = b1 ? (b2 ? [batter.id, b1, b2] : [batter.id, b1, b3]) : [batter.id, b2, b3];
            break;
          }
          case "E": {
            const [b1, b2, b3] = bases;
            if (b3) scorers.push(b3);
            bases = [batter.id, b1, b2];
            break;
          }
          case "1B": {
            const [b1, b2, b3] = bases;
            const nb: Bases = [batter.id, null, null];
            if (b3) scorers.push(b3);
            if (b2) {
              if (rng.chance(advP(adv.singleFromSecondScore, b2))) { scorers.push(b2); advanceBonusUsed(); } else nb[2] = b2;
            }
            if (b1) {
              if (!nb[2] && rng.chance(advP(adv.singleFromFirstToThird, b1))) { nb[2] = b1; advanceBonusUsed(); } else nb[1] = b1;
            }
            bases = nb;
            break;
          }
          case "2B": {
            const [b1, b2, b3] = bases;
            const nb: Bases = [null, batter.id, null];
            if (b3) scorers.push(b3);
            if (b2) scorers.push(b2);
            if (b1) {
              if (rng.chance(advP(adv.doubleFromFirstScore, b1))) { scorers.push(b1); advanceBonusUsed(); } else nb[2] = b1;
            }
            bases = nb;
            break;
          }
          case "3B":
            for (const r of bases) if (r) scorers.push(r);
            bases = [null, null, batter.id];
            break;
          case "HR":
            for (const r of bases) if (r) scorers.push(r);
            scorers.push(batter.id);
            bases = [null, null, null];
            break;
          case "GO": {
            const [b1, b2, b3] = bases;
            if (b1 && outs < 2 && rng.chance(clampP(adv.doublePlay - (bStats.speed - 55) * 0.004, 0.03, 0.35))) {
              result = "DP";
              outs += 2;
              bases = [null, b2, b3];
              if (outs < 3 && b3 && outsBefore === 0 && rng.chance(0.5)) { scorers.push(b3); bases[2] = null; }
              break;
            }
            outs++;
            if (outs < 3) {
              // batter out at first; forced runners must move, others may advance
              const forced2 = !!b1 && !!b2;
              const forced3 = forced2 && !!b3;
              const nb: Bases = [null, null, null];
              if (b3) { if (forced3 || rng.chance(advP(adv.groundOutAdvance, b3))) scorers.push(b3); else nb[2] = b3; }
              if (b2) { if (forced2 || (!nb[2] && rng.chance(advP(adv.groundOutAdvance, b2)))) nb[2] = b2; else nb[1] = b2; }
              if (b1) nb[1] = b1;
              bases = nb;
            }
            break;
          }
          case "FO": {
            outs++;
            if (outs < 3 && bases[2] && rng.chance(advP(adv.sacFly, bases[2]))) {
              scorers.push(bases[2]);
              bases = [bases[0], bases[1], null];
              result = "SF";
            }
            break;
          }
        }

        // walk-off cap: only runs needed to win count unless it's a home run
        let runs = scorers.length;
        let isWalkoff = false;
        if (offSide === "home" && inning === N && homeScore + runs > awayScore) {
          isWalkoff = true;
          if (outcome !== "HR") {
            const needed = awayScore - homeScore + 1;
            runs = Math.min(runs, needed);
            scorers.length = runs;
          }
        }
        score(runs);

        const pitches = outcome === "K" ? rng.range(MATCH.pitches.K[0], MATCH.pitches.K[1])
          : outcome === "BB" ? rng.range(MATCH.pitches.BB[0], MATCH.pitches.BB[1])
          : rng.range(MATCH.pitches.other[0], MATCH.pitches.other[1]);
        def.pitches += pitches;
        pLine.pitches += pitches;
        pLine.outs += outs - outsBefore;
        pLine.r += runs;

        const line = bat.get(batter.id)!;
        line.pa++;
        if (outcome !== "BB" && result !== "SF") line.ab++;
        if (["1B", "2B", "3B", "HR"].includes(outcome)) { line.h++; pLine.h++; }
        if (outcome === "HR") line.hr++;
        if (outcome === "BB") { line.bb++; pLine.bb++; }
        if (outcome === "K") { line.k++; pLine.k++; }
        if (result !== "DP" && outcome !== "E") line.rbi += runs;
        for (const sId of scorers) bat.get(sId)!.r++;

        const isHit = ["1B", "2B", "3B", "HR"].includes(outcome);
        off.chain = isHit ? off.chain + 1 : outcome === "BB" || outcome === "E" ? off.chain : 0;
        if (outcome === "HR" && off.ctx.special.afterHR) off.afterHRLeft = off.ctx.special.afterHR.batters;
        else if (off.afterHRLeft > 0) off.afterHRLeft--;

        const { traj, fielder } = trajectoryFor(rng, result);
        events.push({
          t: "PA", id: eid++, inning, half, batter: batter.id, pitcher: def.ctx.pitcher.id, result,
          outsBefore, outsAfter: Math.min(outs, 3), basesBefore: before, basesAfter: outs >= 3 ? [null, null, null] : ([...bases] as Bases),
          runsScored: runs, scorers: [...scorers], homeScore, awayScore, pitches, trajectory: traj, fielder,
          description: describe(batter.name, result, traj, fielder, runs) + (isWalkoff ? " — 끝내기!" : ""),
          procs: [...new Set(procs)].filter((p) => off.ctx.chemTags.has(p) || def.ctx.chemTags.has(p)),
          walkoff: isWalkoff || undefined,
        });
        off.idx++;
        if (isWalkoff) { walkoff = true; break; }
      }
      if (half === "TOP") lineAway.push(runsThisHalf); else lineHome.push(runsThisHalf);
      events.push({ t: "HALF_END", id: eid++, inning, half, homeScore, awayScore, description: `${inning}회${half === "TOP" ? "초" : "말"} 종료 · ${awayScore}-${homeScore}` });
      if (walkoff) break;
    }
  }

  const winner: Side | "draw" = homeScore > awayScore ? "home" : awayScore > homeScore ? "away" : "draw";
  const batting = [...bat.values()];
  const pitching = [...pit.values()];
  const mvpSide: Side = winner === "away" ? "away" : "home";
  let mvp: string | null = null;
  let best = -Infinity;
  for (const l of batting) {
    if (l.side !== mvpSide) continue;
    const v = l.h * 2 + l.hr * 4 + l.rbi * 2 + l.bb + l.r + l.sb - l.k * 0.3;
    if (v > best) { best = v; mvp = l.instanceId; }
  }
  for (const l of pitching) {
    if (l.side !== mvpSide) continue;
    const v = l.k * 1.2 + l.outs * 0.6 - l.r * 2 - l.h * 0.5;
    if (v > best) { best = v; mvp = l.instanceId; }
  }

  return {
    events, homeScore, awayScore, linescore: { home: lineHome, away: lineAway }, winner, walkoff,
    batting, pitching, mvp, safetyTriggered,
    chemActive: { home: H.ctx.chemActive, away: A.ctx.chemActive },
  };
}

/** Rough team strength for UI (0-100-ish). Not used by the engine. */
export function powerRating(input: LineupInput): number {
  const side = buildSide(input);
  const bat = side.batters.reduce((a, b) => a + (b.stats.contact * 0.34 + b.stats.power * 0.3 + b.stats.eye * 0.18 + b.stats.speed * 0.1), 0) / side.batters.length / 0.92;
  const p = side.pitcher.stats;
  const pitch = p.stuff * 0.38 + p.control * 0.27 + p.break * 0.25 + p.stamina * 0.1;
  const defense = side.defenseRaw * (1 + side.defenseBonus / 100);
  const chemBonus = side.chemActive.reduce((a, c) => a + Number(c.split(":")[1]), 0) * 0.35;
  return Math.round(bat * 0.55 + pitch * 0.28 + defense * 0.17 + chemBonus);
}
