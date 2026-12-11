import type { BatStat, PitchStat, Slot, TraitId } from "@/sim";

export const SLOT_KO: Record<Slot, string> = {
  P: "투수", C: "포수", "1B": "1루수", "2B": "2루수", "3B": "3루수", SS: "유격수", LF: "좌익수", CF: "중견수", RF: "우익수", DH: "지명타자",
};
export const BAT_STAT_LABEL: Record<BatStat, [string, string]> = {
  contact: ["컨택", "CON"], power: ["파워", "POW"], eye: ["선구안", "EYE"], speed: ["주루", "SPD"], fielding: ["수비", "FLD"], arm: ["송구", "ARM"],
};
export const PITCH_STAT_LABEL: Record<PitchStat, [string, string]> = {
  stuff: ["구위", "STF"], control: ["제구", "CTL"], break: ["변화구", "BRK"], stamina: ["체력", "STA"], fielding: ["수비", "FLD"],
};
export const TRAIT_SHORT: Record<TraitId, string> = {
  slugger: "거포", contactHitter: "교타자", eye: "선구안", speedster: "대도", glove: "수비장인", clutch: "해결사", veteran: "베테랑",
  fireballer: "파이어볼러", control: "제구장인", workhorse: "이닝이터", groundball: "땅볼유도",
};
