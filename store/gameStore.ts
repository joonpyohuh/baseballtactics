"use client";
import { create } from "zustand";
import {
  apply, computeChemistry, createGame, getPlayer, getTeam, isValidState, DATA_VERSION, PLAYERS, STATE_VERSION, fieldSlotOf,
} from "@/sim";
import type { Command, GameEvent, GameState, MoveTarget, Slot } from "@/sim";
import { haptic, setSoundEnabled, sfx } from "@/lib/client/audio";
import { api, track, type Account } from "@/lib/client/account";

const SAVE_KEY = "bt.save";
const SETTINGS_KEY = "bt.settings";

export type Sheet =
  | { kind: "detail"; instanceId?: string; playerId?: string; shopSlot?: number }
  | { kind: "chem" }
  | { kind: "order" }
  | { kind: "opponent" }
  | { kind: "odds" }
  | { kind: "settings" }
  | { kind: "tutorial" }
  | { kind: "confirmNew" }
  | { kind: "account"; mode: "login" | "signup" }
  | null;

export interface Fx {
  id: number;
  kind: "merge" | "chem" | "legend" | "levelup" | "toast" | "error";
  text: string;
  sub?: string;
  color?: string;
  stars?: number;
  playerId?: string;
}

export interface Settings {
  sound: boolean;
  speed: 1 | 2 | 4;
  reducedMotion: boolean;
  tutorialSeen: boolean;
}

interface Store {
  account: Account | null;
  initAccount: () => Promise<void>;
  login: (id: string, pw: string) => Promise<string | null>;
  signup: (id: string, pw: string, confirm: string) => Promise<string | null>;
  logout: () => Promise<void>;
  hydrated: boolean;
  screen: "MENU" | "GAME";
  game: GameState | null;
  hasSave: boolean;
  saveNotice: string | null;
  selected: string | null;
  sheet: Sheet;
  fx: Fx[];
  settings: Settings;
  hydrate: () => void;
  newGame: () => void;
  continueGame: () => void;
  toMenu: () => void;
  resetSave: () => void;
  dispatch: (cmd: Command, opts?: { silent?: boolean }) => string | undefined;
  select: (id: string | null) => void;
  tapUnit: (id: string) => void;
  tapFieldSlot: (slot: Slot) => void;
  tapBenchSlot: (index: number) => void;
  openSheet: (s: Sheet) => void;
  closeSheet: () => void;
  pushFx: (f: Omit<Fx, "id">) => void;
  dropFx: (id: number) => void;
  updateSettings: (p: Partial<Settings>) => void;
}

let fxId = 1;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function writeSave(game: GameState | null) {
  try {
    if (game) localStorage.setItem(SAVE_KEY, JSON.stringify({ v: STATE_VERSION, dataVersion: DATA_VERSION, state: game }));
  } catch {
    /* storage full or blocked: game continues in memory */
  }
}

let pending: GameState | null = null;
/** Commands that change the season are saved immediately; playback ticks are debounced. */
function persist(game: GameState | null, immediate = true) {
  if (typeof window === "undefined") return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (immediate) { pending = null; writeSave(game); return; }
  pending = game;
  saveTimer = setTimeout(() => { writeSave(pending); pending = null; }, 400);
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => { if (pending) writeSave(pending); });
}

function loadSave(): { state: GameState | null; notice: string | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: null, notice: null };
    const parsed = JSON.parse(raw) as { v?: number; state?: unknown };
    if (parsed.v !== STATE_VERSION || !isValidState(parsed.state)) {
      return { state: null, notice: "저장 데이터가 손상되었거나 이전 버전이라 불러올 수 없습니다. 새 게임을 시작해 주세요." };
    }
    const ids = new Set(PLAYERS.map((p) => p.id));
    if (parsed.state.units.some((u) => !ids.has(u.playerId))) {
      return { state: null, notice: "선수 데이터가 변경되어 이전 저장을 불러올 수 없습니다." };
    }
    return { state: parsed.state, notice: null };
  } catch {
    return { state: null, notice: "저장 데이터를 읽는 중 오류가 발생했습니다." };
  }
}

function locate(game: GameState, id: string): MoveTarget | null {
  const slot = fieldSlotOf(game, id);
  if (slot) return { zone: "field", slot };
  const bi = game.bench.indexOf(id);
  return bi >= 0 ? { zone: "bench", index: bi } : null;
}

export const useGame = create<Store>((set, get) => ({
  account: null,
  initAccount: async () => {
    try { set({ account: (await api.session()).user }); } catch { /* offline: guest play continues */ }
  },
  login: async (id, pw) => {
    try { set({ account: (await api.login(id, pw)).user }); return null; } catch (e) { return (e as Error).message; }
  },
  signup: async (id, pw, confirm) => {
    try { set({ account: (await api.signup(id, pw, confirm)).user }); return null; } catch (e) { return (e as Error).message; }
  },
  logout: async () => {
    try { await api.logout(); } catch { /* ignore */ }
    set({ account: null });
  },
  hydrated: false,
  screen: "MENU",
  game: null,
  hasSave: false,
  saveNotice: null,
  selected: null,
  sheet: null,
  fx: [],
  settings: { sound: true, speed: 1, reducedMotion: false, tutorialSeen: false },

  hydrate: () => {
    if (get().hydrated) return;
    let settings = get().settings;
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) settings = { ...settings, ...(JSON.parse(raw) as Partial<Settings>) };
      else if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) settings = { ...settings, reducedMotion: true };
    } catch {
      /* ignore */
    }
    setSoundEnabled(settings.sound);
    if (process.env.NODE_ENV !== "production") {
      // test/dev hook: drive the game with the same Commands the UI uses
      (window as unknown as { __bt: unknown }).__bt = {
        dispatch: (c: Command) => get().dispatch(c),
        state: () => get().game,
        load: (g: GameState) => { set({ game: g, screen: "GAME", hasSave: true }); persist(g); },
        isPitcher: (instanceId: string) => getPlayer(get().game!.units.find((u) => u.instanceId === instanceId)!.playerId).mainPosition === "P",
      };
    }
    const { state, notice } = loadSave();
    set({ hydrated: true, game: state, hasSave: !!state, saveNotice: notice, settings });
  },

  newGame: () => {
    const seed = (crypto.getRandomValues(new Uint32Array(1))[0] ?? 1) >>> 0;
    const game = createGame(seed);
    persist(game);
    track("season_start");
    set({ game, hasSave: true, screen: "GAME", selected: null, sheet: get().settings.tutorialSeen ? null : { kind: "tutorial" }, saveNotice: null });
  },
  continueGame: () => {
    if (get().game) set({ screen: "GAME", selected: null, sheet: null });
  },
  toMenu: () => set({ screen: "MENU", selected: null, sheet: null }),
  resetSave: () => {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    set({ game: null, hasSave: false, saveNotice: null, screen: "MENU", sheet: null });
  },

  dispatch: (cmd, opts) => {
    const game = get().game;
    if (!game) return "게임이 없습니다";
    if (cmd.t.startsWith("Dev") && process.env.NODE_ENV === "production") return "개발 전용 명령";
    const r = apply(game, cmd);
    if (r.error) {
      if (!opts?.silent) {
        sfx.error();
        get().pushFx({ kind: "error", text: r.error });
      }
      return r.error;
    }
    // detect newly activated chemistry tiers
    const before = computeChemistry(game.units, game.field);
    const after = computeChemistry(r.state.units, r.state.field);
    set({ game: r.state });
    persist(r.state, cmd.t !== "SetPlayback");
    if (r.state.phase === "PREPARATION") {
      for (const a of after) {
        const b = before.find((x) => x.teamId === a.teamId)!;
        if (a.activeIndex > b.activeIndex && a.activeTier) {
          const t = getTeam(a.teamId);
          get().pushFx({ kind: "chem", text: t.chemName, sub: `${t.nameKo} ${a.count}인 · ${a.activeTier.label}`, color: t.primary });
        }
      }
    }
    handleEvents(r.events, get().pushFx);
    for (const e of r.events) {
      if (e.t === "MatchFinished") {
        const top = computeChemistry(r.state.units, r.state.field).filter((c) => c.activeTier).map((c) => `${c.teamId}:${c.count}`).join(",");
        track("match_end", { matchIndex: e.summary.matchIndex, outcome: e.summary.outcome, homeRuns: e.summary.homeRuns, hp: e.summary.hpAfter, chem: top });
      }
      if (e.t === "GameEnded") track("season_end", { victory: e.victory, matchIndex: r.state.matchIndex });
    }
    return undefined;
  },

  select: (id) => set({ selected: id }),

  tapUnit: (id) => {
    const { selected, game, dispatch } = get();
    if (!game || game.phase !== "PREPARATION") return;
    if (!selected) { sfx.click(); set({ selected: id }); return; }
    if (selected === id) { set({ sheet: { kind: "detail", instanceId: id }, selected: null }); return; }
    const target = locate(game, id);
    if (!target) return;
    const err = dispatch({ t: "Move", instanceId: selected, to: target }, { silent: true });
    if (err) {
      // not a legal swap: treat as re-selection, but explain why
      get().pushFx({ kind: "error", text: err });
      set({ selected: id });
    } else {
      sfx.click();
      set({ selected: null });
    }
  },
  tapFieldSlot: (slot) => {
    const { selected, dispatch } = get();
    if (!selected) return;
    if (!dispatch({ t: "Move", instanceId: selected, to: { zone: "field", slot } })) { sfx.click(); set({ selected: null }); }
  },
  tapBenchSlot: (index) => {
    const { selected, dispatch } = get();
    if (!selected) return;
    if (!dispatch({ t: "Move", instanceId: selected, to: { zone: "bench", index } })) { sfx.click(); set({ selected: null }); }
  },

  openSheet: (s) => set({ sheet: s, selected: null }),
  closeSheet: () => set({ sheet: null }),
  pushFx: (f) => {
    const id = fxId++;
    // one toast per transient kind: a newer level-up/error replaces the older one
    const replace = f.kind === "levelup" || f.kind === "error";
    set((st) => ({ fx: [...st.fx.filter((x) => !(replace && x.kind === f.kind)).slice(-2), { ...f, id }] }));
    setTimeout(() => get().dropFx(id), f.kind === "error" ? 1800 : 2200);
  },
  dropFx: (id) => set((st) => ({ fx: st.fx.filter((x) => x.id !== id) })),
  updateSettings: (p) => {
    const settings = { ...get().settings, ...p };
    setSoundEnabled(settings.sound);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
    set({ settings });
  },
}));

function handleEvents(events: GameEvent[], pushFx: Store["pushFx"]) {
  let merged = false;
  for (const e of events) {
    switch (e.t) {
      case "Bought": {
        const p = getPlayer(e.playerId);
        if (p.cost >= 4) {
          sfx.legend();
          haptic(30);
          pushFx({ kind: "legend", text: p.cost === 5 ? "영구결번 영입" : "레전드 영입", sub: `${p.nickname ? `“${p.nickname}” ` : ""}${p.name}`, playerId: p.id, color: p.cost === 5 ? "#FF4D5E" : "#F2B53A" });
        } else if (!events.some((x) => x.t === "Merged")) sfx.buy();
        break;
      }
      case "Merged": {
        merged = true;
        const p = getPlayer(e.playerId);
        if (e.stars === 3) sfx.merge3(); else sfx.merge2();
        haptic(e.stars === 3 ? 40 : 20);
        pushFx({ kind: "merge", text: `${e.stars}성 승급`, sub: p.name, stars: e.stars, playerId: p.id });
        break;
      }
      case "Sold": sfx.sell(); break;
      case "Rerolled": sfx.reroll(); break;
      case "LevelUp":
        sfx.levelUp();
        pushFx({ kind: "levelup", text: `레벨 ${e.level}`, sub: "상점 등장 확률이 바뀌었습니다" });
        break;
      default: break;
    }
  }
  void merged;
}
