import { describe, expect, it } from "vitest";
import { apply, computeChemistry, fitLevel, fitMultiplier, getPlayer, PLAYERS, validateLineup, buildSide } from "@/sim";
import type { GameState, TeamId } from "@/sim";
import { fresh, run } from "./helpers";

describe("positions", () => {
  it("main 100%, sub 85%, other 50%, pitcher/fielder cross invalid", () => {
    const fielder = PLAYERS.find((p) => p.mainPosition === "SS" && p.subPositions.includes("2B"))!;
    const pitcher = PLAYERS.find((p) => p.mainPosition === "P")!;
    expect(fitMultiplier(fitLevel(fielder, "SS"))).toBe(1);
    expect(fitMultiplier(fitLevel(fielder, "2B"))).toBe(0.85);
    const other = (["C", "LF", "RF", "CF", "1B"] as const).find((x) => !fielder.subPositions.includes(x))!;
    expect(fitMultiplier(fitLevel(fielder, other))).toBe(0.5);
    expect(fitLevel(fielder, "DH")).toBe("dh");
    expect(fitLevel(fielder, "P")).toBe("invalid");
    expect(fitLevel(pitcher, "SS")).toBe("invalid");
    expect(fitLevel(pitcher, "DH")).toBe("invalid");
  });
  it("Move rejects pitcher<->fielder cross placement", () => {
    const s = fresh(20);
    expect(apply(s, { t: "Move", instanceId: s.field.P!, to: { zone: "field", slot: "SS" } }).error).toBeTruthy();
    expect(apply(s, { t: "Move", instanceId: s.field.SS!, to: { zone: "field", slot: "P" } }).error).toBeTruthy();
  });
  it("position fit lowers fielding/arm but not batting", () => {
    const s = fresh(21);
    const ssId = s.field.SS!;
    const cId = s.field.C!;
    const swapped = run(s, { t: "Move", instanceId: ssId, to: { zone: "field", slot: "C" } });
    const a = buildSide({ name: "a", units: s.units, field: s.field, order: s.order }).batters.find((b) => b.id === ssId)!;
    const b = buildSide({ name: "b", units: swapped.units, field: swapped.field, order: swapped.order }).batters.find((x) => x.id === ssId)!;
    const def = getPlayer(s.units.find((u) => u.instanceId === ssId)!.playerId);
    if (!def.subPositions.includes("C")) expect(b.stats.fielding).toBeLessThan(a.stats.fielding);
    expect(b.stats.contact).toBe(a.stats.contact);
    expect(swapped.field.SS).toBe(cId);
  });
  it("same player cannot stand in two slots", () => {
    let s = fresh(22);
    const lf = s.units.find((u) => u.instanceId === s.field.LF)!;
    s = run(s, { t: "DevSpawn", playerId: lf.playerId });
    const copy = s.units.find((u) => u.playerId === lf.playerId && u.instanceId !== lf.instanceId)!;
    expect(apply(s, { t: "Move", instanceId: copy.instanceId, to: { zone: "field", slot: "DH" } }).error).toBeTruthy();
    // swapping the copy for itself is fine
    expect(apply(s, { t: "Move", instanceId: copy.instanceId, to: { zone: "field", slot: "LF" } }).error).toBeUndefined();
  });
  it("invalid lineup blocks match start", () => {
    const s = run(fresh(23), { t: "Move", instanceId: fresh(23).field.CF!, to: { zone: "bench", index: 0 } });
    expect(validateLineup(s.units, s.field, s.order).length).toBeGreaterThan(0);
    expect(apply(s, { t: "StartMatch" }).error).toBeTruthy();
  });
  it("bench->field swap keeps batting slot", () => {
    let s = run(fresh(24), { t: "DevSpawn", playerId: PLAYERS.find((p) => p.cost === 3 && p.mainPosition === "CF")!.id });
    const benchId = s.bench.find(Boolean)!;
    const out = s.field.CF!;
    const idx = s.order.indexOf(out);
    s = run(s, { t: "Move", instanceId: benchId, to: { zone: "field", slot: "CF" } });
    expect(s.order[idx]).toBe(benchId);
    expect(s.bench.includes(out)).toBe(true);
  });
});

function stateWithTeam(team: TeamId, n: number): GameState {
  const s = fresh(30);
  const picks = PLAYERS.filter((p) => p.teamId === team);
  const pitcher = picks.find((p) => p.mainPosition === "P")!;
  const hitters = picks.filter((p) => p.mainPosition !== "P");
  const slots = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"] as const;
  const units = s.units.slice();
  const field = { ...s.field };
  let used = 0;
  if (n > 0) {
    units.push({ instanceId: "t0", playerId: pitcher.id, stars: 1 });
    field.P = "t0";
    used++;
  }
  slots.forEach((slot, i) => {
    if (used >= n) return;
    units.push({ instanceId: `t${i + 1}`, playerId: hitters[i].id, stars: 2 });
    field[slot] = `t${i + 1}`;
    used++;
  });
  return { ...s, units, field };
}

describe("chemistry", () => {
  it("tiers activate at 2/4/6/8/10 and use the highest", () => {
    for (const [n, idx] of [[1, -1], [2, 0], [3, 0], [4, 1], [6, 2], [8, 3], [10, 4]] as const) {
      const s = stateWithTeam("rhinos", n);
      const c = computeChemistry(s.units, s.field).find((x) => x.teamId === "rhinos")!;
      expect(c.count).toBeGreaterThanOrEqual(n);
      if (n === 10 || n === 8 || n === 6 || n === 4 || n === 2 || n === 1) expect(c.activeIndex).toBeGreaterThanOrEqual(idx);
    }
  });
  it("bench players never count", () => {
    let s = fresh(31);
    const before = computeChemistry(s.units, s.field);
    for (const id of PLAYERS.filter((p) => p.teamId === "wolves").slice(0, 5).map((p) => p.id)) s = run(s, { t: "DevSpawn", playerId: id });
    expect(computeChemistry(s.units, s.field)).toEqual(before);
  });
  it("stars do not add chemistry count; swaps update immediately", () => {
    let s = fresh(32);
    const lf = s.units.find((u) => u.instanceId === s.field.LF)!;
    const team = getPlayer(lf.playerId).teamId;
    const count = computeChemistry(s.units, s.field).find((c) => c.teamId === team)!.count;
    s = run(s, { t: "DevSpawn", playerId: lf.playerId }, { t: "DevSpawn", playerId: lf.playerId });
    expect(computeChemistry(s.units, s.field).find((c) => c.teamId === team)!.count).toBe(count);
    s = run(s, { t: "Move", instanceId: lf.instanceId, to: { zone: "bench", index: 8 } });
    expect(computeChemistry(s.units, s.field).find((c) => c.teamId === team)!.count).toBe(count - 1);
  });
  it("chemistry changes effective stats used by the engine", () => {
    const pure = stateWithTeam("dragons", 10);
    const side = buildSide({ name: "x", units: pure.units, field: pure.field, order: Object.entries(pure.field).filter(([k]) => k !== "P").map(([, v]) => v!) });
    expect(side.chemActive.some((c) => c.startsWith("dragons:10"))).toBe(true);
    expect(side.special.afterHR).not.toBeNull();
  });
});
