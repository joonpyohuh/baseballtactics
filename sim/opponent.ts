import { OPPONENTS, PLAYERS, getTeam } from "./data";
import { recommendOrder, emptyField, fitLevel } from "./lineup";
import { Rng, deriveSeed } from "./rng";
import { roundOf, stageOf } from "./economy";
import type { Cost, OpponentTeam, PlayerDefinition, PlayerInstance, Slot, Stars, TeamId } from "./types";

const FILL_ORDER: Slot[] = ["P", "C", "SS", "2B", "CF", "3B", "RF", "LF", "1B", "DH"];

function shiftWeights(weights: number[], shift: number): number[] {
  // move `shift` fraction of each cost's weight to the next cost up
  const out = [...weights];
  for (let i = weights.length - 2; i >= 0; i--) {
    const moved = weights[i] * shift;
    out[i] -= moved;
    out[i + 1] += moved;
  }
  return out;
}

/** Deterministic AI opponent for a given match. Uses its own generator, never the player's pool. */
export function generateOpponent(seed: number, matchIndex: number): OpponentTeam {
  const rng = new Rng(deriveSeed(seed, "opponent", matchIndex));
  const stage = stageOf(matchIndex);
  const round = roundOf(matchIndex);
  const cfg = OPPONENTS.stages[Math.min(stage, OPPONENTS.stages.length) - 1];
  const eligible = OPPONENTS.archetypes.filter((a) => a.minStage <= stage);
  const arch = rng.pick(eligible);
  const shift = (round - 1) * OPPONENTS.roundRamp.costShift + (arch.costShift ?? 0);
  const weights = shiftWeights(cfg.costWeights, shift).map((w) => Math.round(w * 100));
  const star2 = cfg.star2 + (round - 1) * OPPONENTS.roundRamp.star2;

  let coreCount = arch.core ? rng.range(cfg.core[0], cfg.core[1]) + (arch.second ? 0 : 1) : 0;
  let secondCount = arch.second ? rng.range(cfg.second[0], cfg.second[1]) : 0;
  coreCount = Math.min(coreCount, 10);
  secondCount = Math.min(secondCount, 10 - coreCount);

  // decide which team each slot should come from
  const slotTeam = new Map<Slot, TeamId | null>();
  const slots = [...FILL_ORDER];
  const shuffled = rng.shuffle([...slots]);
  if (arch.acePitcher && arch.core) {
    shuffled.splice(shuffled.indexOf("P"), 1);
    shuffled.unshift("P");
  }
  shuffled.forEach((s, i) => slotTeam.set(s, i < coreCount ? arch.core : i < coreCount + secondCount ? arch.second ?? null : null));

  const used = new Set<string>();
  const field = emptyField();
  const units: PlayerInstance[] = [];
  let n = 0;

  for (const slot of FILL_ORDER) {
    const team = slotTeam.get(slot) ?? null;
    let cost = ([1, 2, 3, 4, 5] as Cost[])[Math.max(0, rng.weighted(weights))];
    if (slot === "P" && arch.acePitcher) cost = Math.min(5, cost + 1) as Cost;
    const fits = (p: PlayerDefinition) => {
      const f = fitLevel(p, slot);
      return f === "main" || f === "dh" || (f === "sub" && slot !== "C");
    };
    const tries: ((p: PlayerDefinition) => boolean)[] = [
      (p) => (!team || p.teamId === team) && p.cost === cost && fits(p),
      (p) => (!team || p.teamId === team) && Math.abs(p.cost - cost) <= 1 && fits(p),
      (p) => (!team || p.teamId === team) && p.cost <= Math.max(cost, 2) + 1 && fits(p),
      (p) => p.cost === cost && fits(p),
      (p) => Math.abs(p.cost - cost) <= 1 && fits(p),
      (p) => fits(p),
    ];
    let pick: PlayerDefinition | null = null;
    for (const t of tries) {
      const cands = PLAYERS.filter((p) => !used.has(p.id) && t(p));
      if (cands.length) {
        if (cfg.talent < 1) {
          const val = (p: PlayerDefinition) => Object.values(p.stats).reduce((a, b) => a + b, 0);
          cands.sort((a, b) => val(a) - val(b) || (a.id < b.id ? -1 : 1));
          pick = cands[rng.int(Math.max(1, Math.ceil(cands.length * cfg.talent)))];
        } else pick = rng.pick(cands);
        break;
      }
    }
    if (!pick) continue;
    used.add(pick.id);
    const s3 = cfg.star3 * (pick.cost <= 2 ? OPPONENTS.lowCostStar3Boost : 1);
    const stars: Stars = rng.chance(s3) ? 3 : rng.chance(star2) ? 2 : 1;
    const inst: PlayerInstance = { instanceId: `o${matchIndex}-${n++}`, playerId: pick.id, stars };
    units.push(inst);
    field[slot] = inst.instanceId;
  }

  // Name the club after the team that actually dominates the lineup, so the label never lies.
  const counts = new Map<TeamId, number>();
  for (const u of units) {
    const t = PLAYERS.find((p) => p.id === u.playerId)!.teamId;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const [topTeam, topCount] = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  const coreHeld = arch.core ? (counts.get(arch.core) ?? 0) >= Math.max(2, topCount) : false;
  const nameTeam = coreHeld && arch.core ? arch.core : topTeam;
  const name = !arch.core ? "BT 올스타즈" : `${getTeam(nameTeam).city} ${getTeam(nameTeam).nameKo}`;
  const label = !arch.core ? arch.label : coreHeld ? arch.label : "혼합덱";
  return { name, archetype: coreHeld || !arch.core ? arch.id : `mix-${nameTeam}`, archetypeLabel: label, handicap: cfg.handicap, units, field, order: recommendOrder(units, field) };
}
