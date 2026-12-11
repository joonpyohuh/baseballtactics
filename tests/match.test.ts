import { describe, expect, it } from "vitest";
import { createGame, generateOpponent, simulateMatch, outcomeProbabilities, apply, OUTCOMES } from "@/sim";
import type { Bases, MatchResult, PlateEvent } from "@/sim";
import { run } from "./helpers";

const count = (b: Bases) => b.filter(Boolean).length;

function sample(n: number, offset = 0): MatchResult[] {
  const out: MatchResult[] = [];
  for (let i = 0; i < n; i++) {
    const g = createGame(900 + i + offset);
    const opp = generateOpponent(900 + i + offset, (i * 7) % 25);
    out.push(simulateMatch({ name: "me", units: g.units, field: g.field, order: g.order }, opp, i + offset));
  }
  return out;
}

const games = sample(1500);

describe("baseball rules (invariants over 1500 games)", () => {
  it("no safety stops in normal games", () => {
    expect(games.reduce((a, g) => a + g.safetyTriggered, 0)).toBe(0);
  });
  it("3 outs end the half; never more than 3", () => {
    for (const g of games) {
      g.events.forEach((e, i) => {
        if (e.t === "PA" || e.t === "STEAL") {
          expect(e.outsAfter).toBeLessThanOrEqual(3);
          if (e.outsAfter === 3) expect(g.events[i + 1].t).toBe("HALF_END");
        }
      });
    }
  });
  it("bases chain between events, no duplicate runners, runners conserved", () => {
    for (const g of games) {
      let prev: Bases | null = null;
      for (const e of g.events) {
        if (e.t !== "PA" && e.t !== "STEAL") {
          if (e.t === "HALF_START") prev = [null, null, null];
          continue;
        }
        expect(e.basesBefore).toEqual(prev);
        const ids = e.basesAfter.filter(Boolean);
        expect(new Set(ids).size).toBe(ids.length);
        if (e.t === "PA" && e.outsAfter < 3 && !e.walkoff) {
          // runners + batter = runners after + runs + outs recorded
          expect(count(e.basesBefore) + 1).toBe(count(e.basesAfter) + e.runsScored + (e.outsAfter - e.outsBefore));
        }
        prev = e.basesAfter;
      }
    }
  });
  it("batting order continues across innings", () => {
    for (const g of games) {
      for (const half of ["TOP", "BOTTOM"] as const) {
        const pas = g.events.filter((e): e is PlateEvent => e.t === "PA" && e.half === half);
        const order: string[] = [];
        for (const p of pas) if (!order.includes(p.batter) && order.length < 9) order.push(p.batter);
        pas.forEach((p, i) => expect(p.batter).toBe(order[i % 9] ?? p.batter));
      }
    }
  });
  it("bases-loaded walk forces one run; walks never move unforced runners", () => {
    let loaded = 0;
    for (const g of games) for (const e of g.events) {
      if (e.t !== "PA" || e.result !== "BB") continue;
      if (count(e.basesBefore) === 3) { loaded++; expect(e.runsScored).toBe(1); expect(count(e.basesAfter)).toBe(3); }
      if (!e.basesBefore[0]) { expect(e.basesAfter[1]).toBe(e.basesBefore[1]); expect(e.basesAfter[2]).toBe(e.basesBefore[2]); }
    }
    expect(loaded).toBeGreaterThan(0);
  });
  it("grand slam scores 4; any HR scores everyone", () => {
    let slams = 0;
    for (const g of games) for (const e of g.events) {
      if (e.t !== "PA" || e.result !== "HR") continue;
      expect(e.runsScored).toBe(count(e.basesBefore) + 1);
      expect(count(e.basesAfter)).toBe(0);
      if (count(e.basesBefore) === 3) { slams++; expect(e.runsScored).toBe(4); }
    }
    expect(slams).toBeGreaterThan(0);
  });
  it("bottom of 3rd skipped when home leads; walk-offs end the game; draws are draws", () => {
    let skipped = 0, walk = 0, draws = 0;
    for (const g of games) {
      const last = g.events[g.events.length - 1];
      const top3End = g.events.find((e) => e.t === "HALF_END" && e.inning === 3 && e.half === "TOP")!;
      if (top3End.homeScore > top3End.awayScore) { skipped++; expect(g.linescore.home[2]).toBeNull(); }
      if (g.walkoff) {
        walk++;
        const pa = [...g.events].reverse().find((e): e is PlateEvent => e.t === "PA")!;
        expect(pa.walkoff).toBe(true);
        expect(pa.inning).toBe(3);
        expect(pa.half).toBe("BOTTOM");
        expect(g.homeScore).toBeGreaterThan(g.awayScore);
        expect(pa.homeScore - pa.runsScored).toBeLessThanOrEqual(pa.awayScore);
      }
      if (g.homeScore === g.awayScore) { draws++; expect(g.winner).toBe("draw"); }
      expect(last.t).toBe("HALF_END");
      const sumH = g.linescore.home.reduce<number>((a, b) => a + (b ?? 0), 0);
      const sumA = g.linescore.away.reduce((a, b) => a + b, 0);
      expect(sumH).toBe(g.homeScore);
      expect(sumA).toBe(g.awayScore);
    }
    expect(skipped).toBeGreaterThan(0);
    expect(walk).toBeGreaterThan(0);
    expect(draws).toBeGreaterThan(0);
  });
  it("same seed -> identical result", () => {
    const g = createGame(5);
    const a = simulateMatch({ name: "me", units: g.units, field: g.field, order: g.order }, g.opponent, 123);
    const b = simulateMatch({ name: "me", units: g.units, field: g.field, order: g.order }, g.opponent, 123);
    expect(a).toEqual(b);
  });
  it("batting order changes the match", () => {
    const g = createGame(6);
    const rev = [...g.order].reverse();
    let diff = 0;
    for (let i = 0; i < 30; i++) {
      const a = simulateMatch({ name: "me", units: g.units, field: g.field, order: g.order }, g.opponent, i);
      const b = simulateMatch({ name: "me", units: g.units, field: g.field, order: rev }, g.opponent, i);
      if (JSON.stringify(a.events) !== JSON.stringify(b.events)) diff++;
    }
    expect(diff).toBeGreaterThan(20);
  });
});

describe("probabilities", () => {
  const base = { contact: 55, power: 55, eye: 55, speed: 55, fielding: 55, arm: 55 };
  const pit = { stuff: 55, control: 55, break: 55, stamina: 55, fielding: 50 };
  const sit = { bases: [null, null, null] as Bases, outs: 0, inning: 1, trailing: false };
  it("sum to 1, no negatives, capped extremes", () => {
    for (const b of [base, { ...base, power: 300, contact: 300 }, { ...base, power: 0, contact: 0, eye: 0 }]) {
      const p = outcomeProbabilities({ batter: b, batterMods: [], pitcher: pit, allow: [], defense: 55, comeback: 0, situation: sit });
      const sum = OUTCOMES.reduce((a, o) => a + p[o], 0);
      expect(sum).toBeCloseTo(1, 9);
      for (const o of OUTCOMES) expect(p[o]).toBeGreaterThan(0);
      expect(p.HR).toBeLessThanOrEqual(0.115);
    }
  });
  it("power raises HR, eye raises BB, stuff raises K", () => {
    const P = (b: typeof base, p = pit) => outcomeProbabilities({ batter: b, batterMods: [], pitcher: p, allow: [], defense: 55, comeback: 0, situation: sit });
    expect(P({ ...base, power: 80 }).HR).toBeGreaterThan(P(base).HR);
    expect(P({ ...base, eye: 80 }).BB).toBeGreaterThan(P(base).BB);
    expect(P(base, { ...pit, stuff: 80 }).K).toBeGreaterThan(P(base).K);
  });
});

describe("game flow", () => {
  it("skip and normal playback give the same final state", () => {
    const s = run(createGame(70), { t: "StartMatch" });
    const a = run({ ...s, playback: 0 }, { t: "FinishMatch" });
    const b = run({ ...s, playback: 17 }, { t: "FinishMatch" });
    expect({ ...a, playback: 0 }).toEqual({ ...b, playback: 0 });
  });
  it("HP 0 -> game over; final win -> victory", () => {
    let s = run(createGame(71), { t: "StartMatch" });
    s = { ...s, hp: 1, match: { ...s.match!, result: { ...s.match!.result, winner: "away", homeScore: 0, awayScore: 5 } } };
    s = run(s, { t: "FinishMatch" });
    expect(s.hp).toBe(0);
    s = run(s, { t: "NextRound" });
    expect(s.phase).toBe("GAME_OVER");

    let v = run(createGame(72), { t: "StartMatch" });
    v = { ...v, matchIndex: 24, match: { ...v.match!, result: { ...v.match!.result, winner: "home", homeScore: 3, awayScore: 1 } } };
    v = run(v, { t: "FinishMatch" }, { t: "NextRound" });
    expect(v.phase).toBe("VICTORY");

    let d = run(createGame(73), { t: "StartMatch" });
    d = { ...d, matchIndex: 24, match: { ...d.match!, result: { ...d.match!.result, winner: "draw", homeScore: 2, awayScore: 2 } } };
    d = run(d, { t: "FinishMatch" }, { t: "NextRound" });
    expect(d.phase).toBe("GAME_OVER");
  });
  it("stages and rounds advance; save/load replay is identical", () => {
    let s = createGame(74);
    for (let i = 0; i < 6; i++) {
      s = run(s, { t: "StartMatch" }, { t: "FinishMatch" });
      if (s.hp <= 0) break;
      s = run(s, { t: "NextRound" });
    }
    expect(s.matchIndex).toBe(6);
    const reloaded = JSON.parse(JSON.stringify(s));
    const a = run(s, { t: "StartMatch" });
    const b = run(reloaded, { t: "StartMatch" });
    expect(a.match).toEqual(b.match);
    expect(apply(a, { t: "Buy", shopSlot: 0 }).error).toBeTruthy(); // locked during battle
  });
});
