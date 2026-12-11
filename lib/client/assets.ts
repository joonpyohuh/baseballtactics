import type { Cost, TeamId } from "@/sim";

/** Asset paths are derived from (teamId, cost) — never stored per player. */
export const uniformSrc = (teamId: TeamId, cost: Cost) => `/assets/uniforms/${teamId}-${cost}.webp`;
export const frameSrc = (cost: Cost) => `/assets/cards/frame-${cost}.webp`;
export const costStarSrc = (cost: Cost) => `/assets/effects/cost-star-${cost}.webp`;
export const LOGO_SRC = "/assets/logos/bt-logo.webp";
export const CARD_BACK_SRC = "/assets/cards/card-back.webp";

export type CalloutId = "hit" | "double" | "triple" | "homerun" | "strikeout" | "walk" | "steal" | "chem-active";
export const calloutSrc = (id: CalloutId) => `/assets/effects/${id}.webp`;

export const COST_COLOR: Record<Cost, string> = { 1: "#A9B3C4", 2: "#3E8BFF", 3: "#A55BFF", 4: "#F2B53A", 5: "#FF4D5E" };
export const COST_LABEL: Record<Cost, string> = { 1: "COMMON", 2: "UNCOMMON", 3: "STAR", 4: "LEGEND", 5: "RETIRED NUMBER" };
