import type { Slot } from "@/sim";

/** Field geometry in SVG units (viewBox 0 0 100 90). Home plate at HOME, fence radius R. */
export const VIEW_W = 100;
export const VIEW_H = 90;
export const HOME = { x: 50, y: 74 };
export const FENCE_R = 68;
const BASE_DIST = 27;

/** x: 0..100 across fair territory (0 = 3B line), y: 0..100 distance (100 = fence). */
export function fieldPoint(x: number, y: number): { x: number; y: number } {
  const a = ((x / 100) * 90 - 45) * (Math.PI / 180);
  const d = (y / 100) * FENCE_R;
  return { x: HOME.x + d * Math.sin(a), y: HOME.y - d * Math.cos(a) };
}

const s45 = BASE_DIST * Math.SQRT1_2;
export const BASES = {
  home: HOME,
  first: { x: HOME.x + s45, y: HOME.y - s45 },
  second: { x: HOME.x, y: HOME.y - BASE_DIST * Math.SQRT2 },
  third: { x: HOME.x - s45, y: HOME.y - s45 },
  mound: { x: HOME.x, y: HOME.y - 18.2 },
};
export const BASE_LIST = [BASES.first, BASES.second, BASES.third];

/** Token anchor positions (SVG units) for the lineup screen. */
export const TOKEN_POS: Record<Slot, { x: number; y: number }> = {
  CF: { x: 50, y: 11 }, LF: { x: 17, y: 24 }, RF: { x: 83, y: 24 },
  SS: { x: 34, y: 38 }, "2B": { x: 66, y: 38 }, "3B": { x: 17, y: 55 }, "1B": { x: 83, y: 55 },
  P: { x: 50, y: 60 }, C: { x: 50, y: 79 }, DH: { x: 85, y: 79 },
};

/** Fielder dots for the battle screen (SVG units). */
export const FIELDER_POS: Record<Exclude<Slot, "DH">, { x: number; y: number }> = {
  P: BASES.mound,
  C: { x: HOME.x, y: HOME.y + 4 },
  "1B": fieldPoint(88, 38), "2B": fieldPoint(64, 50), SS: fieldPoint(36, 50), "3B": fieldPoint(12, 38),
  LF: fieldPoint(18, 80), CF: fieldPoint(50, 86), RF: fieldPoint(82, 80),
};

export const pct = (p: { x: number; y: number }) => ({ left: `${(p.x / VIEW_W) * 100}%`, top: `${(p.y / VIEW_H) * 100}%` });
