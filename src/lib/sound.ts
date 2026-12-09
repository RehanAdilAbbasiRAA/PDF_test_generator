"use client";

/* Tiny synthesized sound effects (no audio files needed). */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

function ac(): AudioContext | null {
  if (!enabled || typeof window === "undefined") return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.08) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

export const sfx = {
  click: () => tone(660, 0, 0.06, "triangle", 0.04),
  select: () => tone(520, 0, 0.08, "sine", 0.05),
  correct: () => {
    tone(523.25, 0, 0.12, "sine");
    tone(659.25, 0.08, 0.12, "sine");
    tone(783.99, 0.16, 0.22, "sine");
  },
  wrong: () => {
    tone(220, 0, 0.18, "sawtooth", 0.035);
    tone(174.6, 0.12, 0.25, "sawtooth", 0.035);
  },
  drop: () => {
    tone(392, 0, 0.08, "triangle", 0.06);
    tone(587.3, 0.07, 0.14, "triangle", 0.06);
  },
  fanfare: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.11, 0.3, "triangle", 0.06));
  },
};
