import { describe, expect, it } from "vitest";
import { apply, damage, interest, streakBonus, nextStreak, income, addXp, ECONOMY, shopOdds } from "@/sim";
import { fresh, run } from "./helpers";

describe("economy", () => {
  it("interest: 1 per 10 gold, max 5", () => {
    expect(interest(0)).toBe(0);
    expect(interest(9)).toBe(0);
    expect(interest(10)).toBe(1);
    expect(interest(37)).toBe(3);
    expect(interest(99)).toBe(5);
  });
  it("streak bonus thresholds", () => {
    expect(streakBonus(1)).toBe(0);
    expect(streakBonus(2)).toBe(1);
    expect(streakBonus(-3)).toBe(1);
    expect(streakBonus(4)).toBe(2);
    expect(streakBonus(-5)).toBe(3);
    expect(streakBonus(9)).toBe(3);
  });
  it("draw resets streak; win/loss continue or flip", () => {
    expect(nextStreak(3, "D")).toBe(0);
    expect(nextStreak(-2, "D")).toBe(0);
    expect(nextStreak(2, "W")).toBe(3);
    expect(nextStreak(2, "L")).toBe(-1);
    expect(nextStreak(-2, "L")).toBe(-3);
  });
  it("base income 2/3/4 then 5", () => {
    expect(income(1, 0, "L", -1).base).toBe(2);
    expect(income(2, 0, "L", -1).base).toBe(3);
    expect(income(3, 0, "L", -1).base).toBe(4);
    expect(income(4, 0, "L", -1).base).toBe(5);
    expect(income(20, 0, "L", -1).base).toBe(5);
    const inc = income(5, 34, "W", 4);
    expect(inc).toEqual({ base: 5, win: 1, interest: 3, streak: 2, total: 11 });
  });
  it("damage = stage*2 + min(diff,5)*2", () => {
    expect(damage(3, 2)).toBe(10);
    expect(damage(1, 9)).toBe(12);
    expect(damage(5, 1)).toBe(12);
  });
  it("xp carries over and stops at max", () => {
    expect(addXp(2, 0, 4)).toEqual({ level: 3, xp: 2, gained: 1 });
    expect(addXp(3, 4, 4)).toEqual({ level: 4, xp: 2, gained: 1 });
    expect(addXp(9, 66, 4).level).toBe(10);
    expect(addXp(10, 0, 4)).toEqual({ level: 10, xp: 0, gained: 0 });
  });
  it("odds tables sum to 100", () => {
    for (let l = 1; l <= ECONOMY.maxLevel; l++) expect(shopOdds(l).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it("cannot buy/reroll/xp without gold; gold never negative", () => {
    let s = run(fresh(), { t: "DevSetGold", value: 1 });
    expect(apply(s, { t: "Reroll" }).error).toBeTruthy();
    expect(apply(s, { t: "BuyXp" }).error).toBeTruthy();
    s = run(s, { t: "DevSetGold", value: 0 });
    const slot = s.shop.slots.findIndex(Boolean);
    expect(apply(s, { t: "Buy", shopSlot: slot }).error).toBeTruthy();
    expect(s.gold).toBe(0);
  });
  it("max level blocks xp purchase", () => {
    let s = run(fresh(), { t: "DevSetGold", value: 999 });
    for (let i = 0; i < 200 && s.level < 10; i++) s = run(s, { t: "BuyXp" });
    expect(s.level).toBe(10);
    expect(apply(s, { t: "BuyXp" }).error).toBeTruthy();
  });
  it("match reward is granted exactly once", () => {
    let s = run(fresh(3), { t: "StartMatch" });
    s = run(s, { t: "FinishMatch" });
    const gold = s.gold;
    const r = apply(s, { t: "FinishMatch" });
    expect(r.error).toBeTruthy();
    expect(r.state.gold).toBe(gold);
  });
  it("interest uses gold at match start", () => {
    let s = run(fresh(4), { t: "DevSetGold", value: 25 }, { t: "StartMatch" });
    s = run(s, { t: "FinishMatch" });
    expect(s.lastSummary!.income.interest).toBe(2);
    expect(s.gold).toBe(25 + s.lastSummary!.income.total);
  });
});
