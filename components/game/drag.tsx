"use client";
import { useCallback } from "react";
import { create } from "zustand";
import { getPlayer, sellValue, LINEUP_SLOTS } from "@/sim";
import type { Slot } from "@/sim";
import { useGame } from "@/store/gameStore";
import { sfx } from "@/lib/client/audio";
import { Uniform } from "./PlayerCard";

/**
 * Pointer-based drag & drop (touch + mouse). Drop targets are any element with data-drop:
 *   "field:SS" · "bench:3" · "sell"
 * A press that never moves past the threshold stays a normal tap.
 */
interface DragState {
  id: string | null;
  x: number;
  y: number;
  over: string | null;
}
export const useDrag = create<DragState>(() => ({ id: null, x: 0, y: 0, over: null }));

const THRESHOLD = 8;
let swallowClick = false;
if (typeof window !== "undefined") {
  // the click that follows a drop must not also count as a tap
  window.addEventListener("click", (e) => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); swallowClick = false; } }, true);
}

function targetAt(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y);
  return (el?.closest("[data-drop]") as HTMLElement | null)?.dataset.drop ?? null;
}

function drop(id: string, target: string | null) {
  const { dispatch, select } = useGame.getState();
  if (!target) return;
  if (target === "sell") {
    if (!dispatch({ t: "Sell", instanceId: id })) select(null);
    return;
  }
  const [zone, rest] = target.split(":");
  const err = zone === "field"
    ? dispatch({ t: "Move", instanceId: id, to: { zone: "field", slot: rest as Slot } })
    : dispatch({ t: "Move", instanceId: id, to: { zone: "bench", index: Number(rest) } });
  if (!err) { sfx.click(); select(null); }
}

export function useDragSource(id: string) {
  return useCallback((e: React.PointerEvent) => {
    if (e.button !== 0 || useGame.getState().game?.phase !== "PREPARATION") return;
    const sx = e.clientX, sy = e.clientY;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) < THRESHOLD) return;
      if (!dragging) { dragging = true; useGame.getState().select(id); }
      ev.preventDefault();
      useDrag.setState({ id, x: ev.clientX, y: ev.clientY, over: targetAt(ev.clientX, ev.clientY) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!dragging) return;
      swallowClick = true;
      setTimeout(() => { swallowClick = false; }, 50);
      const target = ev.type === "pointercancel" ? null : targetAt(ev.clientX, ev.clientY);
      useDrag.setState({ id: null, over: null });
      drop(id, target);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }, [id]);
}

/** The floating jersey under the finger while dragging. */
export function DragLayer() {
  const { id, x, y, over } = useDrag();
  const game = useGame((s) => s.game);
  if (!id || !game) return null;
  const inst = game.units.find((u) => u.instanceId === id);
  if (!inst) return null;
  const p = getPlayer(inst.playerId);
  const label = over === "sell" ? `판매 +${sellValue(p.cost, inst.stars)}G` : over?.startsWith("field:") ? over.slice(6) : over?.startsWith("bench:") ? "벤치" : null;
  return (
    <div className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-[70%]" style={{ left: x, top: y }}>
      <div className="h-14 w-16 scale-110 drop-shadow-[0_10px_14px_rgba(0,0,0,0.6)]">
        <Uniform teamId={p.teamId} cost={p.cost} className="h-full w-full object-contain" />
      </div>
      {label && <div className="num mt-0.5 rounded-full bg-black/75 px-2 py-0.5 text-center text-[11px] text-white">{label}</div>}
    </div>
  );
}

/** Is the current drag hovering this target? (for highlights) */
export function useDropHover(target: string) {
  return useDrag((s) => s.id !== null && s.over === target);
}
export function useIsDragging() {
  return useDrag((s) => s.id !== null);
}
export const ALL_SLOTS = LINEUP_SLOTS;
