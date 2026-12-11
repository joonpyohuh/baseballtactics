// Typed access to data/*.json. Balance numbers live in JSON, never here.
import teamsJson from "../data/teams.json";
import playersJson from "../data/players.json";
import chemistryJson from "../data/chemistry.json";
import traitsJson from "../data/traits.json";
import economyJson from "../data/economy.json";
import matchJson from "../data/match.json";
import opponentsJson from "../data/opponents.json";
import type {
  ChemistryDefinition, Cost, Outcome, PlayerDefinition, TeamDefinition, TeamId, TraitDefinition, TraitId,
} from "./types";
import { hashString } from "./rng";

export interface EconomyConfig {
  startHp: number; startGold: number; startLevel: number; benchSize: number; shopSize: number;
  rerollCost: number; xpCost: number; xpPerBuy: number; xpPerRound: number; maxLevel: number;
  xpToNext: Record<string, number>;
  baseIncome: number[]; winBonus: number; interestPer: number; interestMax: number;
  streakBonus: { min: number; gold: number }[];
  sellMultiplier: Record<string, number>;
  poolSize: Record<string, number>;
  shopOdds: Record<string, number[]>;
  starMultiplier: Record<string, number>;
  damage: { perStage: number; perRun: number; maxRunDiff: number };
  stages: number; roundsPerStage: number;
}

export interface MatchConfig {
  innings: number;
  baseWeights: Record<Outcome, number>;
  probFloor: Record<Outcome, number>;
  probCap: Record<Outcome, number>;
  sensitivity: Record<"K" | "BB" | "1B" | "2B" | "3B" | "HR" | "E" | "defense", number>;
  positionFit: { main: number; sub: number; none: number };
  fatigue: { baseThreshold: number; staminaFactor: number; perPitch: number; max: number };
  pitches: { K: [number, number]; BB: [number, number]; other: [number, number] };
  advance: {
    singleFromSecondScore: number; singleFromFirstToThird: number; doubleFromFirstScore: number;
    sacFly: number; groundOutAdvance: number; doublePlay: number; speedWeight: number; armWeight: number;
  };
  steal: {
    minSpeed: number; attemptBase: number; attemptPerSpeed: number; successBase: number;
    speedWeight: number; armWeight: number; min: number; max: number;
  };
  safetyPAperHalf: number;
}

export interface OpponentStageConfig {
  stage: number; costWeights: number[]; star2: number; star3: number; core: [number, number]; second: [number, number];
  /** 0..1: AI picks only among the weakest `talent` share of candidates (1 = any) */
  talent: number;
  /** stat pct applied to every AI player in this stage (rookie-league difficulty) */
  handicap: number;
}
export interface ArchetypeConfig {
  id: string; label: string; core: TeamId | null; second?: TeamId; minStage: number; acePitcher?: boolean; costShift?: number;
}
export interface OpponentConfig {
  stages: OpponentStageConfig[];
  roundRamp: { star2: number; costShift: number };
  lowCostStar3Boost: number;
  archetypes: ArchetypeConfig[];
}

export const TEAMS = teamsJson as TeamDefinition[];
export const PLAYERS = playersJson as PlayerDefinition[];
export const CHEMISTRY = chemistryJson as ChemistryDefinition[];
export const TRAITS = traitsJson as TraitDefinition[];
export const ECONOMY = economyJson as EconomyConfig;
export const MATCH = matchJson as unknown as MatchConfig;
export const OPPONENTS = opponentsJson as OpponentConfig;

export const DATA_VERSION = hashString(
  JSON.stringify([teamsJson, playersJson, chemistryJson, traitsJson, economyJson, matchJson, opponentsJson]),
).toString(36);

const playerIndex = new Map(PLAYERS.map((p) => [p.id, p]));
const teamIndex = new Map(TEAMS.map((t) => [t.id, t]));
const chemIndex = new Map(CHEMISTRY.map((c) => [c.teamId, c]));
const traitIndex = new Map(TRAITS.map((t) => [t.id, t]));

export function getPlayer(id: string): PlayerDefinition {
  const p = playerIndex.get(id);
  if (!p) throw new Error(`Unknown player ${id}`);
  return p;
}
export function getTeam(id: TeamId): TeamDefinition {
  const t = teamIndex.get(id);
  if (!t) throw new Error(`Unknown team ${id}`);
  return t;
}
export function getChemistry(id: TeamId): ChemistryDefinition {
  const c = chemIndex.get(id);
  if (!c) throw new Error(`Unknown chemistry ${id}`);
  return c;
}
export function getTrait(id: TraitId): TraitDefinition {
  const t = traitIndex.get(id);
  if (!t) throw new Error(`Unknown trait ${id}`);
  return t;
}
export function playersByCost(cost: Cost): PlayerDefinition[] {
  return PLAYERS.filter((p) => p.cost === cost).sort((a, b) => (a.id < b.id ? -1 : 1));
}
export function isPitcher(p: PlayerDefinition): boolean {
  return p.mainPosition === "P";
}
