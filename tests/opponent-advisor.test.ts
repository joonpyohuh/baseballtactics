import { describe, expect, it } from "vitest";
import { generateOpponent, validateLineup, getPlayer, recommendBest, teamStrength, createGame, apply, computeChemistry, stageOf } from "@/sim";

describe("AI opponents", () => {
  it("always field a legal 10-man lineup with a valid batting order", () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (let m = 0; m < 25; m++) {
        const o = generateOpponent(seed, m);
        expect(validateLineup(o.units, o.field, o.order)).toEqual([]);
      }
    }
  });
  it("get stronger by stage on average", () => {
    const avgCost = (stage: number) => {
      let sum = 0, n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const o = generateOpponent(seed, (stage - 1) * 5 + 2);
        for (const u of o.units) { sum += getPlayer(u.playerId).cost * (u.stars === 1 ? 1 : u.stars === 2 ? 3 : 9); n++; }
      }
      return sum / n;
    };
    const c = [1, 2, 3, 4, 5].map(avgCost);
    for (let i = 1; i < 5; i++) expect(c[i]).toBeGreaterThan(c[i - 1]);
    expect(stageOf(24)).toBe(5);
  });
  it("names reflect the lineup (named team has the most players or archetype core)", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const o = generateOpponent(seed, 3);
      if (o.name === "BT 올스타즈") continue;
      const chem = computeChemistry(o.units, o.field);
      const max = Math.max(...chem.map((c) => c.count));
      const named = chem.find((c) => o.name.endsWith(` ${["블루 드래곤즈","레드 팬서스","오션 웨일즈","피닉스","스틸 자이언츠","나이트 울브스","스톰 폭시즈","그린 라이노스","썬더 베어스","화이트 샤크스"][["dragons","panthers","whales","phoenix","giants","wolves","foxes","rhinos","bears","sharks"].indexOf(c.teamId)]}`))!;
      expect(named.count).toBe(max);
    }
  });
});

describe("advisor", () => {
  it("recommended lineup is legal and never worse than the starting lineup", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = createGame(seed);
      const r = recommendBest(g.units, { field: g.field, order: g.order });
      expect(validateLineup(g.units, r.field, r.order)).toEqual([]);
      const a = teamStrength({ name: "", units: g.units, field: g.field, order: g.order }).total;
      const b = teamStrength({ name: "", units: g.units, field: r.field, order: r.order }).total;
      expect(b).toBeGreaterThanOrEqual(a - 0.05);
      expect(apply(g, { t: "AutoLineup" }).error).toBeUndefined();
    }
  });
});
