/// <reference lib="webworker" />
/* Kokoro text-to-speech, running fully in the browser inside a Web Worker
   so the page stays smooth while audio is generated. */
import { KokoroTTS } from "kokoro-js";

type InMsg = { type: "load" } | { type: "gen"; id: number; text: string; voice: string; speed: number };

let tts: KokoroTTS | null = null;
let loading: Promise<KokoroTTS> | null = null;

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

async function load(): Promise<KokoroTTS> {
  if (tts) return tts;
  if (!loading) {
    const hasGpu = typeof navigator !== "undefined" && "gpu" in navigator && !!(navigator as unknown as { gpu?: unknown }).gpu;
    const files = new Map<string, { loaded: number; total: number }>();
    loading = KokoroTTS.from_pretrained(MODEL, {
      dtype: hasGpu ? "fp32" : "q8",
      device: hasGpu ? "webgpu" : "wasm",
      progress_callback: (p: unknown) => {
        const e = p as { status?: string; file?: string; loaded?: number; total?: number };
        if (e.status === "progress" && e.file && e.total) {
          files.set(e.file, { loaded: e.loaded ?? 0, total: e.total });
          let loaded = 0;
          let total = 0;
          files.forEach((f) => {
            loaded += f.loaded;
            total += f.total;
          });
          self.postMessage({ type: "progress", loaded, total });
        }
      },
    }).then((t) => {
      tts = t;
      self.postMessage({ type: "ready", device: hasGpu ? "webgpu" : "wasm" });
      return t;
    });
  }
  return loading;
}

self.onmessage = async (ev: MessageEvent<InMsg>) => {
  const msg = ev.data;
  try {
    if (msg.type === "load") {
      await load();
    } else if (msg.type === "gen") {
      const t = await load();
      const audio = await t.generate(msg.text, { voice: msg.voice as never, speed: msg.speed });
      const samples = audio.audio as Float32Array;
      self.postMessage({ type: "audio", id: msg.id, samples, sampleRate: audio.sampling_rate }, { transfer: [samples.buffer] });
    }
  } catch (e) {
    loading = null;
    self.postMessage({ type: "error", id: (msg as { id?: number }).id, message: (e as Error).message || String(e) });
  }
};
