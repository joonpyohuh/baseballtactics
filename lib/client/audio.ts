// Tiny Web Audio synth. No external audio files. Only starts after a user gesture.
type Tone = { f: number; t: number; d: number; type?: OscillatorType; g?: number; slide?: number };

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

function ac(): AudioContext | null {
  if (!enabled || typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function play(tones: Tone[]) {
  const a = ac();
  if (!a) return;
  const now = a.currentTime;
  for (const t of tones) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = t.type ?? "triangle";
    o.frequency.setValueAtTime(t.f, now + t.t);
    if (t.slide) o.frequency.exponentialRampToValueAtTime(t.slide, now + t.t + t.d);
    const peak = t.g ?? 0.08;
    g.gain.setValueAtTime(0.0001, now + t.t);
    g.gain.exponentialRampToValueAtTime(peak, now + t.t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t.t + t.d);
    o.connect(g).connect(a.destination);
    o.start(now + t.t);
    o.stop(now + t.t + t.d + 0.02);
  }
}

export const sfx = {
  click: () => play([{ f: 880, t: 0, d: 0.05, type: "square", g: 0.03 }]),
  buy: () => play([{ f: 660, t: 0, d: 0.08 }, { f: 990, t: 0.06, d: 0.1 }]),
  reroll: () => play([{ f: 420, t: 0, d: 0.12, slide: 840, type: "sawtooth", g: 0.04 }]),
  sell: () => play([{ f: 700, t: 0, d: 0.08 }, { f: 520, t: 0.06, d: 0.1 }]),
  merge2: () => play([{ f: 523, t: 0, d: 0.1 }, { f: 659, t: 0.08, d: 0.1 }, { f: 784, t: 0.16, d: 0.18 }]),
  merge3: () => play([{ f: 523, t: 0, d: 0.1 }, { f: 659, t: 0.08, d: 0.1 }, { f: 784, t: 0.16, d: 0.1 }, { f: 1047, t: 0.24, d: 0.35, g: 0.1 }]),
  legend: () => play([{ f: 392, t: 0, d: 0.15 }, { f: 587, t: 0.1, d: 0.15 }, { f: 784, t: 0.2, d: 0.4, g: 0.1 }]),
  levelUp: () => play([{ f: 600, t: 0, d: 0.08 }, { f: 900, t: 0.07, d: 0.16 }]),
  hit: () => play([{ f: 180, t: 0, d: 0.06, type: "square", g: 0.06 }, { f: 1200, t: 0, d: 0.05, type: "triangle", g: 0.04 }]),
  homerun: () => play([{ f: 150, t: 0, d: 0.08, type: "square", g: 0.08 }, { f: 400, t: 0.05, d: 0.6, slide: 1400, g: 0.06 }, { f: 784, t: 0.5, d: 0.3, g: 0.08 }, { f: 1047, t: 0.65, d: 0.45, g: 0.08 }]),
  strikeout: () => play([{ f: 300, t: 0, d: 0.18, slide: 120, type: "sawtooth", g: 0.05 }]),
  victory: () => play([{ f: 523, t: 0, d: 0.12 }, { f: 659, t: 0.12, d: 0.12 }, { f: 784, t: 0.24, d: 0.12 }, { f: 1047, t: 0.36, d: 0.5, g: 0.1 }]),
  defeat: () => play([{ f: 392, t: 0, d: 0.2 }, { f: 330, t: 0.18, d: 0.2 }, { f: 262, t: 0.36, d: 0.45 }]),
  error: () => play([{ f: 200, t: 0, d: 0.12, type: "square", g: 0.03 }]),
};

export function haptic(ms = 15) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(ms);
}
