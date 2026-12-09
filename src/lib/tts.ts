"use client";

/* ------------------------------------------------------------------ *
 *  Text-to-speech
 *   - "system": the browser's built-in voices (instant, offline)
 *   - "kokoro": Kokoro-82M neural voice running locally in a Web Worker
 *               (free, ~90 MB one-time download, cached by the browser)
 * ------------------------------------------------------------------ */

export type Engine = "system" | "kokoro";

export interface VoiceOption {
  id: string;
  label: string;
}

export const KOKORO_VOICES: VoiceOption[] = [
  { id: "af_heart", label: "Heart (US, female)" },
  { id: "af_bella", label: "Bella (US, female)" },
  { id: "af_nicole", label: "Nicole (US, female, soft)" },
  { id: "af_sarah", label: "Sarah (US, female)" },
  { id: "am_michael", label: "Michael (US, male)" },
  { id: "am_fenrir", label: "Fenrir (US, male)" },
  { id: "am_puck", label: "Puck (US, male)" },
  { id: "bf_emma", label: "Emma (UK, female)" },
  { id: "bm_george", label: "George (UK, male)" },
  { id: "bm_fable", label: "Fable (UK, male)" },
];

export interface TtsState {
  speaking: boolean;
  kokoro: "idle" | "loading" | "ready" | "error";
  kokoroProgress: number; // 0..1
  kokoroError?: string;
}

type Listener = () => void;

function splitText(text: string, max = 220): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?;:])\s+/);
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + " " + s).trim().length > max && cur) {
      out.push(cur.trim());
      cur = s;
    } else cur = (cur + " " + s).trim();
    while (cur.length > max) {
      const cut = cur.lastIndexOf(",", max) > 60 ? cur.lastIndexOf(",", max) + 1 : cur.lastIndexOf(" ", max);
      out.push(cur.slice(0, cut > 0 ? cut : max).trim());
      cur = cur.slice(cut > 0 ? cut : max).trim();
    }
  }
  if (cur) out.push(cur);
  return out.filter(Boolean);
}

class TtsManager {
  state: TtsState = { speaking: false, kokoro: "idle", kokoroProgress: 0 };
  private listeners = new Set<Listener>();
  private token = 0;
  private worker: Worker | null = null;
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private genId = 0;
  private pending = new Map<number, { resolve: (v: { samples: Float32Array; sampleRate: number }) => void; reject: (e: Error) => void }>();

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getState = () => this.state;
  private set(p: Partial<TtsState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((l) => l());
  }

  /* ---------------- system voices ---------------- */
  systemVoices(): VoiceOption[] {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
    const all = window.speechSynthesis.getVoices();
    const en = all.filter((v) => /^en/i.test(v.lang));
    return (en.length ? en : all).map((v) => ({ id: v.name, label: `${v.name.replace(/^Microsoft |Google /, "")} (${v.lang})` }));
  }
  get systemSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  private speakSystemChunk(text: string, voice: string | undefined, rate: number, token: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (token !== this.token) return reject(new Error("cancelled"));
      const u = new SpeechSynthesisUtterance(text);
      const v = window.speechSynthesis.getVoices().find((x) => x.name === voice);
      if (v) u.voice = v;
      u.lang = v?.lang ?? "en-US";
      u.rate = rate;
      u.onend = () => resolve();
      u.onerror = (e) => (e.error === "interrupted" || e.error === "canceled" ? reject(new Error("cancelled")) : resolve());
      window.speechSynthesis.speak(u);
    });
  }

  /* ---------------- kokoro ---------------- */
  private ensureWorker() {
    if (this.worker) return this.worker;
    const w = new Worker(new URL("../workers/tts.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === "progress") this.set({ kokoro: "loading", kokoroProgress: m.total ? m.loaded / m.total : 0 });
      else if (m.type === "ready") this.set({ kokoro: "ready", kokoroProgress: 1 });
      else if (m.type === "audio") {
        this.pending.get(m.id)?.resolve({ samples: m.samples, sampleRate: m.sampleRate });
        this.pending.delete(m.id);
      } else if (m.type === "error") {
        if (m.id !== undefined && this.pending.has(m.id)) {
          this.pending.get(m.id)!.reject(new Error(m.message));
          this.pending.delete(m.id);
        } else this.set({ kokoro: "error", kokoroError: m.message });
      }
    };
    w.onerror = (e) => this.set({ kokoro: "error", kokoroError: e.message || "Voice worker failed to start" });
    this.worker = w;
    return w;
  }

  loadKokoro() {
    if (this.state.kokoro === "ready" || this.state.kokoro === "loading") return;
    this.set({ kokoro: "loading", kokoroProgress: 0, kokoroError: undefined });
    this.ensureWorker().postMessage({ type: "load" });
  }

  private generate(text: string, voice: string, speed: number) {
    const id = ++this.genId;
    return new Promise<{ samples: Float32Array; sampleRate: number }>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ensureWorker().postMessage({ type: "gen", id, text, voice, speed });
    });
  }

  private play(samples: Float32Array, sampleRate: number, token: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (token !== this.token) return reject(new Error("cancelled"));
      this.ctx ??= new AudioContext();
      if (this.ctx.state === "suspended") void this.ctx.resume();
      const buf = this.ctx.createBuffer(1, samples.length, sampleRate);
      buf.copyToChannel(new Float32Array(samples), 0);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.onended = () => (token === this.token ? resolve() : reject(new Error("cancelled")));
      this.source = src;
      src.start();
    });
  }

  /* ---------------- public ---------------- */
  /** Speaks text. Resolves when finished; rejects with "cancelled" if stopped. */
  async speak(text: string, opts: { engine: Engine; voice?: string; rate: number }): Promise<void> {
    this.stop();
    const token = ++this.token;
    const chunks = splitText(text);
    if (!chunks.length) return;
    this.set({ speaking: true });
    try {
      if (opts.engine === "kokoro") {
        this.loadKokoro();
        const voice = opts.voice || "af_heart";
        // pipeline: generate next chunk while the current one plays
        let next = this.generate(chunks[0], voice, opts.rate);
        for (let i = 0; i < chunks.length; i++) {
          const cur = await next;
          if (token !== this.token) throw new Error("cancelled");
          if (i + 1 < chunks.length) next = this.generate(chunks[i + 1], voice, opts.rate);
          await this.play(cur.samples, cur.sampleRate, token);
        }
      } else {
        if (!this.systemSupported) throw new Error("This browser has no built-in speech voices.");
        for (const c of chunks) await this.speakSystemChunk(c, opts.voice, opts.rate, token);
      }
    } finally {
      if (token === this.token) this.set({ speaking: false });
    }
  }

  stop() {
    this.token++;
    if (this.systemSupported) window.speechSynthesis.cancel();
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source = null;
    if (this.state.speaking) this.set({ speaking: false });
  }
}

export const tts = new TtsManager();

export const isCancel = (e: unknown) => e instanceof Error && e.message === "cancelled";

/* ---------------- text helpers ---------------- */
const NUM = ["one", "two", "three", "four", "five"];

export function speakableStem(stem: string): string {
  return stem
    .replace(/\((i{1,3}|iv|v)\)\s*_{2,}/g, (_m, r: string) => ` blank ${NUM[["i", "ii", "iii", "iv", "v"].indexOf(r)] ?? r} `)
    .replace(/_{2,}/g, " blank ")
    .replace(/\s+/g, " ")
    .trim();
}
