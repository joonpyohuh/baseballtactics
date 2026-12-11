import { describe, expect, it } from "vitest";
import { apply, drawOne, initialPool, PLAYERS, Rng, getPlayer, fieldSlotOf } from "@/sim";
import type { Command, GameState } from "@/sim";
import { fresh, run, totalCopies, poolSizeOf } from "./helpers";

describe("shop", () => {
  it("level 1-2 only rolls 1-cost", () => {
    const pool = initialPool();
    const rng = new Rng(9);
    for (let i = 0; i < 300; i++) expect(getPlayer(drawOne(rng, pool, 2)!).cost).toBe(1);
  });
  it("exhausted cost is excluded and odds renormalised", () => {
    const pool = initialPool();
    for (const p of PLAYERS) if (p.cost === 1) pool[p.id] = 0;
    const rng = new Rng(3);
    for (let i = 0; i < 100; i++) expect(getPlayer(drawOne(rng, pool, 3)!).cost).toBe(2);
    for (const p of PLAYERS) if (p.cost === 2) pool[p.id] = 0;
    expect(drawOne(rng, pool, 3)).toBeNull();
  });
  it("lock prevents round refresh; reroll unlocks", () => {
    let s = run(fresh(5), { t: "ToggleLock" });
    const before = [...s.shop.slots];
    s = run(s, { t: "StartMatch" }, { t: "FinishMatch" }, { t: "NextRound" });
    expect(s.shop.slots).toEqual(before);
    expect(s.shop.locked).toBe(true);
    s = run(s, { t: "DevSetGold", value: 10 }, { t: "Reroll" });
    expect(s.shop.locked).toBe(false);
  });
  it("unlocked shop refreshes after a round and returns unsold cards", () => {
    let s = fresh(6);
    const id = s.shop.slots[0]!;
    const total = totalCopies(s, id);
    s = run(s, { t: "StartMatch" }, { t: "FinishMatch" }, { t: "NextRound" });
    expect(totalCopies(s, id)).toBe(total);
  });
  it("sell returns star-weighted copies to the pool and correct gold", () => {
    let s = run(fresh(7), { t: "DevSpawn", playerId: "dragons-07", stars: 2 });
    const inst = s.units.find((u) => u.playerId === "dragons-07")!;
    const gold = s.gold;
    const pool = s.pool["dragons-07"];
    s = run(s, { t: "Sell", instanceId: inst.instanceId });
    expect(s.pool["dragons-07"]).toBe(pool + 3);
    expect(s.gold).toBe(gold + getPlayer("dragons-07").cost * 3);
  });
});

describe("merging", () => {
  const spawn = (s: GameState, id: string, n: number) => {
    for (let i = 0; i < n; i++) s = run(s, { t: "DevSpawn", playerId: id });
    return s;
  };
  it("three 1-stars make a 2-star", () => {
    const s = spawn(fresh(8), "whales-03", 3);
    const copies = s.units.filter((u) => u.playerId === "whales-03");
    expect(copies.length).toBe(1);
    expect(copies[0].stars).toBe(2);
  });
  it("nine 1-stars chain into a 3-star", () => {
    let s = fresh(9);
    for (let i = 0; i < 9; i++) s = run(s, { t: "DevSpawn", playerId: "foxes-02" });
    const copies = s.units.filter((u) => u.playerId === "foxes-02");
    expect(copies).toHaveLength(1);
    expect(copies[0].stars).toBe(3);
  });
  it("two 2-stars + three 1-stars chain merge", () => {
    let s = run(fresh(10), { t: "DevSpawn", playerId: "giants-04", stars: 2 }, { t: "DevSpawn", playerId: "giants-04", stars: 2 });
    s = spawn(s, "giants-04", 3);
    expect(s.units.filter((u) => u.playerId === "giants-04").map((u) => u.stars)).toEqual([3]);
  });
  it("field copy survives a merge and keeps its slot + batting order", () => {
    let s = fresh(11);
    const slot = "LF";
    const fieldInst = s.units.find((u) => u.instanceId === s.field[slot])!;
    const orderIdx = s.order.indexOf(fieldInst.instanceId);
    s = spawn(s, fieldInst.playerId, 2);
    expect(s.field[slot]).toBe(fieldInst.instanceId);
    expect(s.units.find((u) => u.instanceId === fieldInst.instanceId)!.stars).toBe(2);
    expect(s.order.indexOf(fieldInst.instanceId)).toBe(orderIdx);
    expect(s.units.filter((u) => u.playerId === fieldInst.playerId)).toHaveLength(1);
  });
  it("can buy into a full bench when the purchase merges", () => {
    let s = fresh(12);
    const target = s.shop.slots[0]!;
    s = spawn(s, target, 2);
    // fill remaining bench slots with other players
    const fillers = PLAYERS.filter((p) => p.cost === 5).map((p) => p.id);
    let k = 0;
    while (s.bench.includes(null)) s = run(s, { t: "DevSpawn", playerId: fillers[k++] });
    s = run(s, { t: "DevSetGold", value: 10 });
    const r = apply(s, { t: "Buy", shopSlot: 0 });
    expect(r.error).toBeUndefined();
    expect(r.events.some((e) => e.t === "Merged")).toBe(true);
    expect(r.state.units.filter((u) => u.playerId === target).map((u) => u.stars)).toEqual([2]);
  });
  it("full bench without merge blocks purchase", () => {
    let s = fresh(13);
    const fillers = PLAYERS.filter((p) => p.cost === 5).map((p) => p.id);
    let k = 0;
    while (s.bench.includes(null)) s = run(s, { t: "DevSpawn", playerId: fillers[k++] });
    s = run(s, { t: "DevSetGold", value: 10 });
    const slot = s.shop.slots.findIndex((id) => id && !s.units.some((u) => u.playerId === id));
    expect(apply(s, { t: "Buy", shopSlot: slot }).error).toBeTruthy();
  });
});

describe("conservation under random play", () => {
  it("copies, gold and pool stay consistent over 3000 random commands", () => {
    let s = run(fresh(42), { t: "DevSetGold", value: 60 });
    const rng = new Rng(77);
    const ids = PLAYERS.map((p) => p.id);
    const totals = new Map(ids.map((id) => [id, totalCopies(s, id)]));
    for (let i = 0; i < 3000; i++) {
      let c: Command;
      const roll = rng.int(10);
      if (s.phase === "BATTLE") c = { t: "FinishMatch" };
      else if (s.phase === "ROUND_RESULT") c = { t: "NextRound" };
      else if (s.phase !== "PREPARATION") break;
      else if (roll < 4) c = { t: "Buy", shopSlot: rng.int(5) };
      else if (roll < 5 && s.units.length) c = { t: "Sell", instanceId: rng.pick(s.units).instanceId };
      else if (roll < 6) c = { t: "Reroll" };
      else if (roll < 7) c = { t: "BuyXp" };
      else if (roll < 8 && s.units.length) c = { t: "Move", instanceId: rng.pick(s.units).instanceId, to: rng.chance(0.5) ? { zone: "bench", index: rng.int(9) } : { zone: "field", slot: rng.pick(["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"] as const) } };
      else if (roll < 9) c = { t: "AutoLineup" };
      else c = { t: "StartMatch" };
      const r = apply(s, c);
      s = r.state;
      if (rng.chance(0.02)) s = run(s, { t: "DevSetGold", value: s.gold + 20 });
      expect(s.gold).toBeGreaterThanOrEqual(0);
      for (const v of Object.values(s.pool)) expect(v).toBeGreaterThanOrEqual(0);
      // every unit is in exactly one place
      const placed = [...s.bench.filter(Boolean), ...Object.values(s.field).filter(Boolean)];
      expect(new Set(placed).size).toBe(placed.length);
      expect(placed.length).toBe(s.units.length);
      // no duplicate player on field
      const fieldPlayers = Object.values(s.field).filter(Boolean).map((id) => s.units.find((u) => u.instanceId === id)!.playerId);
      expect(new Set(fieldPlayers).size).toBe(fieldPlayers.length);
    }
    for (const id of ids) expect(totalCopies(s, id)).toBe(totals.get(id));
    for (const id of ids) expect(totalCopies(s, id)).toBeLessThanOrEqual(poolSizeOf(id));
    void fieldSlotOf;
  });
});
