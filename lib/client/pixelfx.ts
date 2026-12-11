/**
 * pixelfx (MIT, github.com/patch-gg/pixelfx) effects used by BT, loaded on demand.
 * Each entry: the effect module loader + BT palette overrides. Effects draw in pixels; the canvas is scaled up
 * with image-rendering: pixelated.
 */
export type FxId = "legend-aura" | "retired-aura" | "double-burst" | "triple-burst" | "legend-reveal" | "retired-reveal" | "homerun-firework";

interface FxModule { meta: { size: number[]; origin: number[]; duration: number; loop: boolean } }

const sunburst = () => import("@/lib/pixelfx/fx/holy/sunburst.js") as Promise<FxModule>;
const collect = () => import("@/lib/pixelfx/fx/pickups/collect-burst.js") as Promise<FxModule>;
const firework = () => import("@/lib/pixelfx/fx/explosions/firework-burst.js") as Promise<FxModule>;

export const FX: Record<FxId, { load: () => Promise<FxModule>; options: Record<string, unknown> }> = {
  // 4-cost: the library's own gold corona, softened a touch so the jersey stays the hero
  "legend-aura": { load: sunburst, options: { light: 0.75, rays: 8, seed: 3 } },
  // 5-cost: crimson-to-gold corona, more rays — matches the red/gold retired-number frame
  "retired-aura": { load: sunburst, options: { light: 0.95, rays: 10, seed: 7, palette: ["#2a0508", "#5c0c12", "#9e1622", "#e0302f", "#ff6a3d", "#ffb35c", "#ffe9a8", "#ffffff"] } },
  "legend-reveal": { load: collect, options: { light: 0.9, seed: 4, palette: ["#2a1606", "#5a3008", "#8f520c", "#c88414", "#f0b424", "#ffe066", "#fff6c4", "#ffffff"] } },
  "retired-reveal": { load: collect, options: { light: 1, seed: 5, palette: ["#2a0508", "#5c0c12", "#9e1622", "#e0302f", "#ff6a3d", "#ffb35c", "#ffe9a8", "#ffffff"] } },
  // extra-base hits: colours follow the existing 2루타(blue) / 3루타(purple) callouts
  "double-burst": { load: collect, options: { light: 0.9, seed: 11, palette: ["#04102a", "#08204d", "#0d3a80", "#1660c4", "#2f8bff", "#7cb8ff", "#c9e2ff", "#ffffff"] } },
  "triple-burst": { load: collect, options: { light: 1, seed: 12, palette: ["#14052a", "#2a0a52", "#48138a", "#6c22c4", "#9a4dff", "#c28bff", "#e6d1ff", "#ffffff"] } },
  "homerun-firework": { load: firework, options: { light: 1, seed: 9, palette: ["#3a1d00", "#6b3a00", "#a86200", "#e09a10", "#ffc94a", "#ffe7a3", "#ffffff"] } },
};
