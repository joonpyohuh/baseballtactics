import { BASES, FENCE_R, HOME, VIEW_H, VIEW_W } from "@/lib/client/field";

/** Night stadium field. `stadium` adds stands + lights for the battle screen. */
export function FieldSvg({ stadium = false, stretch = false, className = "" }: { stadium?: boolean; stretch?: boolean; className?: string }) {
  const L = { x: HOME.x - FENCE_R * Math.SQRT1_2, y: HOME.y - FENCE_R * Math.SQRT1_2 };
  const R = { x: HOME.x + FENCE_R * Math.SQRT1_2, y: HOME.y - FENCE_R * Math.SQRT1_2 };
  const infR = 29;
  const iL = { x: HOME.x - infR * Math.SQRT1_2, y: HOME.y - infR * Math.SQRT1_2 };
  const iR = { x: HOME.x + infR * Math.SQRT1_2, y: HOME.y - infR * Math.SQRT1_2 };
  const b = BASES;
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className={className} aria-hidden preserveAspectRatio={stretch ? "none" : "xMidYMid meet"}>
      <defs>
        <pattern id="mow" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform={`rotate(45 ${HOME.x} ${HOME.y})`}>
          <rect width="7" height="7" fill="#0f3d28" />
          <rect width="3.5" height="7" fill="#124530" />
        </pattern>
        <radialGradient id="lightPool" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="stands" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a1122" />
          <stop offset="100%" stopColor="#141f38" />
        </linearGradient>
      </defs>
      {stadium && (
        <g>
          <path d={`M -10 ${L.y - 4} L ${L.x - 4} ${L.y - 4} A ${FENCE_R + 6} ${FENCE_R + 6} 0 0 1 ${R.x + 4} ${R.y - 4} L 110 ${R.y - 4} L 110 -20 L -10 -20 Z`} fill="url(#stands)" />
          {Array.from({ length: 34 }, (_, i) => (
            <circle key={i} cx={(i * 37) % 100} cy={((i * 53) % 18) - 6} r="0.35" fill="#9fb4e6" opacity={0.25 + ((i * 7) % 5) / 10} />
          ))}
          {[12, 88].map((x) => (
            <g key={x} transform={`translate(${x} -3)`}>
              <rect x="-4" y="0" width="8" height="2.6" rx="0.6" fill="#1d2945" />
              {[-2.6, -0.9, 0.9, 2.6].map((dx) => <circle key={dx} cx={dx} cy="1.3" r="0.7" fill="#eaf2ff" />)}
            </g>
          ))}
        </g>
      )}
      {/* fair territory grass */}
      <path d={`M ${HOME.x} ${HOME.y} L ${L.x} ${L.y} A ${FENCE_R} ${FENCE_R} 0 0 1 ${R.x} ${R.y} Z`} fill="url(#mow)" />
      <path d={`M ${HOME.x} ${HOME.y} L ${L.x} ${L.y} A ${FENCE_R} ${FENCE_R} 0 0 1 ${R.x} ${R.y} Z`} fill="url(#lightPool)" />
      {/* warning track + fence */}
      <path d={`M ${L.x} ${L.y} A ${FENCE_R} ${FENCE_R} 0 0 1 ${R.x} ${R.y}`} fill="none" stroke="#4a3a2c" strokeWidth="2.2" />
      <path d={`M ${L.x - 0.8} ${L.y - 0.8} A ${FENCE_R + 1.1} ${FENCE_R + 1.1} 0 0 1 ${R.x + 0.8} ${R.y - 0.8}`} fill="none" stroke="#1d3b6e" strokeWidth="1.2" />
      {/* infield dirt fan */}
      <path d={`M ${HOME.x} ${HOME.y + 3} L ${iL.x} ${iL.y} A ${infR} ${infR} 0 0 1 ${iR.x} ${iR.y} Z`} fill="#5b412d" opacity="0.92" />
      {/* infield grass */}
      <path d={`M ${HOME.x} ${HOME.y - 3} L ${b.first.x - 2.6} ${b.first.y} L ${b.second.x} ${b.second.y + 2.6} L ${b.third.x + 2.6} ${b.third.y} Z`} fill="#124530" />
      {/* foul lines */}
      <path d={`M ${HOME.x} ${HOME.y} L ${L.x} ${L.y} M ${HOME.x} ${HOME.y} L ${R.x} ${R.y}`} stroke="#ffffff" strokeOpacity="0.65" strokeWidth="0.35" />
      {/* home area + mound */}
      <circle cx={HOME.x} cy={HOME.y} r="4.2" fill="#5b412d" />
      <circle cx={b.mound.x} cy={b.mound.y} r="2.8" fill="#634632" />
      <rect x={b.mound.x - 0.9} y={b.mound.y - 0.25} width="1.8" height="0.5" fill="#f2f2f2" opacity="0.8" />
      {[b.first, b.second, b.third].map((p, i) => (
        <rect key={i} x={p.x - 1.1} y={p.y - 1.1} width="2.2" height="2.2" fill="#f4f4f4" transform={`rotate(45 ${p.x} ${p.y})`} />
      ))}
      <path d={`M ${HOME.x - 1.1} ${HOME.y - 0.6} h 2.2 v 0.9 l -1.1 1 l -1.1 -1 Z`} fill="#f4f4f4" />
    </svg>
  );
}
