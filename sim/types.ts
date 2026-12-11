// Pure data types for the BT simulation. No runtime imports.

export type TeamId =
  | "dragons" | "panthers" | "whales" | "phoenix" | "giants"
  | "wolves" | "foxes" | "rhinos" | "bears" | "sharks";

export type Cost = 1 | 2 | 3 | 4 | 5;
export type Stars = 1 | 2 | 3;

export type FieldPos = "C" | "1B" | "2B" | "3B" | "SS" | "LF" | "CF" | "RF";
export type Position = FieldPos | "P";
export type Slot = Position | "DH";

export const FIELD_POSITIONS: readonly FieldPos[] = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];
export const LINEUP_SLOTS: readonly Slot[] = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];

export type BatStat = "contact" | "power" | "eye" | "speed" | "fielding" | "arm";
export type PitchStat = "stuff" | "control" | "break" | "stamina" | "fielding";
export type StatKey = BatStat | PitchStat;

export interface BatterStats {
  contact: number; power: number; eye: number; speed: number; fielding: number; arm: number;
}
export interface PitcherStats {
  stuff: number; control: number; break: number; stamina: number; fielding: number;
}

export type TraitId =
  | "slugger" | "contactHitter" | "eye" | "speedster" | "glove" | "clutch" | "veteran"
  | "fireballer" | "control" | "workhorse" | "groundball";

export interface PlayerDefinition {
  id: string;
  name: string;
  teamId: TeamId;
  number: number;
  cost: Cost;
  mainPosition: Position;
  subPositions: FieldPos[];
  traits: TraitId[];
  stats: BatterStats | PitcherStats;
  nickname?: string;
  description?: string;
}

export interface TeamDefinition {
  id: TeamId;
  nameKo: string;
  nameEn: string;
  city: string;
  abbr: string;
  primary: string;
  secondary: string;
  chemName: string;
  chemSummary: string;
  identity: string;
  emblem: string; // single glyph used for the SVG fallback crest
}

// ---------- Effects (chemistry + traits share one DSL) ----------

export type Outcome = "K" | "BB" | "GO" | "FO" | "1B" | "2B" | "3B" | "HR" | "E";
export const OUTCOMES: readonly Outcome[] = ["K", "BB", "GO", "FO", "1B", "2B", "3B", "HR", "E"];

export type OutcomeTarget = Outcome | "HIT"; // HIT = 1B/2B/3B/HR

export type Condition = "risp" | "late" | "trailing" | "runnersOn" | "twoOuts" | "basesEmpty";

/** who: members = batters that carry the tag (team / trait); allBatters = all 9; memberPitcher = our P if tagged; pitcher = our P */
export type Who = "members" | "allBatters" | "memberPitcher" | "pitcher";

export type Effect =
  | { kind: "stat"; who: Who; stat: StatKey; pct: number }
  | { kind: "outcome"; who: "members" | "allBatters"; outcome: OutcomeTarget; pct: number; when?: Condition }
  | { kind: "allow"; outcome: OutcomeTarget; pct: number; when?: Condition } // what our pitcher/defence allows
  | { kind: "defense"; pct: number }
  | { kind: "advance"; pct: number }
  | { kind: "steal"; pct: number }
  | { kind: "stretch"; pct: number }
  | { kind: "afterHR"; pct: number; batters: number }
  | { kind: "kStack"; pct: number; max: number }
  | { kind: "fatigue"; pct: number }
  | { kind: "hitChain"; pct: number; max: number }
  | { kind: "comeback"; pct: number }
  | { kind: "pierce"; pct: number };

export interface Tier {
  count: number;
  label: string; // short Korean description of the tier
  effects: Effect[];
}

export interface ChemistryDefinition {
  teamId: TeamId;
  tiers: Tier[];
}

export interface TraitDefinition {
  id: TraitId;
  nameKo: string;
  kind: "batter" | "pitcher";
  summary: string;
  tiers: Tier[]; // pitcher traits use count 1 (individual)
}

// ---------- Game state ----------

export type Phase = "PREPARATION" | "BATTLE" | "ROUND_RESULT" | "VICTORY" | "GAME_OVER";

export interface PlayerInstance {
  instanceId: string;
  playerId: string;
  stars: Stars;
}

export type FieldMap = Record<Slot, string | null>;

export interface ShopState {
  slots: (string | null)[];
  locked: boolean;
}

export interface OpponentTeam {
  name: string;
  archetype: string;
  archetypeLabel: string;
  handicap: number; // stat pct (stage difficulty)
  units: PlayerInstance[];
  field: FieldMap;
  order: string[];
}

export interface IncomeBreakdown {
  base: number;
  win: number;
  interest: number;
  streak: number;
  total: number;
}

export interface RoundSummary {
  matchIndex: number;
  stage: number;
  round: number;
  outcome: "W" | "L" | "D";
  homeScore: number;
  awayScore: number;
  opponentName: string;
  income: IncomeBreakdown;
  damage: number;
  hpAfter: number;
  xpGained: number;
  streakAfter: number;
  homeRuns: number;
}

export interface GameState {
  version: number;
  dataVersion: string;
  seed: number;
  rng: Record<string, number>; // stream name -> internal state
  phase: Phase;
  matchIndex: number; // 0..24
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number; // +wins / -losses
  record: { w: number; l: number; d: number };
  totalHomeRuns: number;
  nextInstance: number;
  units: PlayerInstance[];
  bench: (string | null)[];
  field: FieldMap;
  order: string[]; // batting order, instance ids (9)
  shop: ShopState;
  pool: Record<string, number>;
  opponent: OpponentTeam;
  match: { seed: number; goldAtStart: number; result: MatchResult } | null;
  playback: number; // index of last shown event (renderer bookkeeping, persisted)
  lastSummary: RoundSummary | null;
  history: RoundSummary[];
}

export type MoveTarget = { zone: "bench"; index: number } | { zone: "field"; slot: Slot };

export type Command =
  | { t: "Buy"; shopSlot: number }
  | { t: "Sell"; instanceId: string }
  | { t: "Reroll" }
  | { t: "BuyXp" }
  | { t: "ToggleLock" }
  | { t: "Move"; instanceId: string; to: MoveTarget }
  | { t: "MoveOrder"; index: number; dir: -1 | 1 }
  | { t: "SwapOrder"; a: number; b: number }
  | { t: "AutoLineup" }
  | { t: "StartMatch" }
  | { t: "FinishMatch" }
  | { t: "NextRound" }
  | { t: "SetPlayback"; index: number }
  | { t: "DevSetGold"; value: number }
  | { t: "DevSpawn"; playerId: string; stars?: Stars };

export type GameEvent =
  | { t: "Bought"; playerId: string }
  | { t: "Merged"; playerId: string; stars: Stars; instanceId: string }
  | { t: "Sold"; playerId: string; gold: number }
  | { t: "Rerolled" }
  | { t: "LevelUp"; level: number }
  | { t: "MatchStarted" }
  | { t: "MatchFinished"; summary: RoundSummary }
  | { t: "RoundAdvanced"; matchIndex: number }
  | { t: "GameEnded"; victory: boolean };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
  error?: string;
}

// ---------- Match ----------

export type Bases = [string | null, string | null, string | null]; // runner instance ids on 1B, 2B, 3B
export type Half = "TOP" | "BOTTOM";
export type Side = "home" | "away";

export interface Trajectory {
  kind: "pitch" | "ground" | "line" | "fly" | "deep" | "homer";
  x: number; // landing point in field coordinates 0..100 (0 = 3B line, 100 = 1B line)
  y: number; // distance from home 0..100 (100 = fence)
}

export interface PlateEvent {
  t: "PA";
  id: number;
  inning: number;
  half: Half;
  batter: string;
  pitcher: string;
  result: Outcome | "SF" | "DP";
  outsBefore: number;
  outsAfter: number;
  basesBefore: Bases;
  basesAfter: Bases;
  runsScored: number;
  scorers: string[];
  homeScore: number;
  awayScore: number;
  pitches: number;
  trajectory: Trajectory;
  fielder: Slot | null;
  description: string;
  procs: string[]; // chemistry/trait mechanics that visibly fired
  walkoff?: boolean;
}

export interface StealEvent {
  t: "STEAL";
  id: number;
  inning: number;
  half: Half;
  runner: string;
  from: 1 | 2;
  success: boolean;
  outsBefore: number;
  outsAfter: number;
  basesBefore: Bases;
  basesAfter: Bases;
  homeScore: number;
  awayScore: number;
  description: string;
}

interface HalfEventBase {
  id: number;
  inning: number;
  half: Half;
  homeScore: number;
  awayScore: number;
  description: string;
}

export type HalfEvent = (HalfEventBase & { t: "HALF_START" }) | (HalfEventBase & { t: "HALF_END" });

export type MatchEvent = PlateEvent | StealEvent | HalfEvent;

export interface BatterLine {
  instanceId: string;
  playerId: string;
  side: Side;
  pa: number; ab: number; h: number; hr: number; rbi: number; bb: number; k: number; r: number; sb: number;
}

export interface PitcherLine {
  instanceId: string;
  playerId: string;
  side: Side;
  outs: number; h: number; r: number; bb: number; k: number; pitches: number;
}

export interface MatchResult {
  events: MatchEvent[];
  homeScore: number;
  awayScore: number;
  linescore: { home: (number | null)[]; away: number[] };
  winner: Side | "draw";
  walkoff: boolean;
  batting: BatterLine[];
  pitching: PitcherLine[];
  mvp: string | null;
  safetyTriggered: number;
  chemActive: { home: string[]; away: string[] };
}
