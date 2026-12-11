import { CHEMISTRY, TEAMS, TRAITS, getPlayer, isPitcher } from "./data";
import type { FieldMap, PlayerInstance, TeamId, Tier, TraitId } from "./types";
import { LINEUP_SLOTS } from "./types";

export interface ChemStatus {
  teamId: TeamId;
  count: number;
  activeTier: Tier | null;
  activeIndex: number; // -1 if none
  nextTier: Tier | null;
  contributors: string[]; // instance ids on field
}

export interface TraitStatus {
  traitId: TraitId;
  count: number;
  activeTier: Tier | null;
  activeIndex: number;
  nextTier: Tier | null;
  contributors: string[];
}

function onField(units: PlayerInstance[], field: FieldMap): { inst: PlayerInstance; slot: string }[] {
  const byId = new Map(units.map((u) => [u.instanceId, u]));
  const out: { inst: PlayerInstance; slot: string }[] = [];
  const seen = new Set<string>();
  for (const slot of LINEUP_SLOTS) {
    const id = field[slot];
    const inst = id ? byId.get(id) : undefined;
    if (!inst || seen.has(inst.playerId)) continue; // distinct players only
    seen.add(inst.playerId);
    out.push({ inst, slot });
  }
  return out;
}

function tierFor(tiers: Tier[], count: number): { tier: Tier | null; index: number; next: Tier | null } {
  let index = -1;
  tiers.forEach((t, i) => {
    if (count >= t.count) index = i;
  });
  return { tier: index >= 0 ? tiers[index] : null, index, next: tiers[index + 1] ?? null };
}

/** Team chemistry: distinct field players per team (bench excluded, stars ignored). Sorted by id for determinism. */
export function computeChemistry(units: PlayerInstance[], field: FieldMap): ChemStatus[] {
  const list = onField(units, field);
  return CHEMISTRY.map((c) => {
    const members = list.filter((x) => getPlayer(x.inst.playerId).teamId === c.teamId);
    const { tier, index, next } = tierFor(c.tiers, members.length);
    return {
      teamId: c.teamId,
      count: members.length,
      activeTier: tier,
      activeIndex: index,
      nextTier: next,
      contributors: members.map((m) => m.inst.instanceId),
    };
  }).sort((a, b) => (a.teamId < b.teamId ? -1 : 1));
}

/** Sub-synergies. Batter traits count the 9 batters; pitcher traits count only the P slot. */
export function computeTraits(units: PlayerInstance[], field: FieldMap): TraitStatus[] {
  const list = onField(units, field);
  return TRAITS.map((t) => {
    const members = list.filter((x) => {
      const def = getPlayer(x.inst.playerId);
      const pitcher = isPitcher(def);
      if (t.kind === "pitcher" ? !pitcher || x.slot !== "P" : pitcher) return false;
      return def.traits.includes(t.id);
    });
    const { tier, index, next } = tierFor(t.tiers, members.length);
    return {
      traitId: t.id,
      count: members.length,
      activeTier: tier,
      activeIndex: index,
      nextTier: next,
      contributors: members.map((m) => m.inst.instanceId),
    };
  }).sort((a, b) => (a.traitId < b.traitId ? -1 : 1));
}

export function teamOrder(): TeamId[] {
  return TEAMS.map((t) => t.id);
}
