"use client";

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { loadPrefs, savePrefs, type Prefs } from "@/lib/storage";
import { setSoundEnabled } from "@/lib/sound";
import { KOKORO_VOICES, tts, type VoiceOption } from "@/lib/tts";

interface Ctx {
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
}

const PrefsCtx = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(() => ({ sound: true, engine: "system", kokoroVoice: "af_heart", rate: 1, autoRead: false }));
  useEffect(() => {
    const p = loadPrefs();
    queueMicrotask(() => setPrefs(p));
    setSoundEnabled(p.sound);
  }, []);
  const update = useCallback((p: Partial<Prefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...p };
      savePrefs(next);
      setSoundEnabled(next.sound);
      return next;
    });
  }, []);
  return <PrefsCtx.Provider value={{ prefs, update }}>{children}</PrefsCtx.Provider>;
}

export function usePrefs() {
  const c = useContext(PrefsCtx);
  if (!c) throw new Error("usePrefs outside provider");
  return c;
}

export function useTtsState() {
  return useSyncExternalStore(tts.subscribe, tts.getState, tts.getState);
}

/** Browser voices arrive asynchronously; this keeps the list fresh. */
export function useSystemVoices(): VoiceOption[] {
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  useEffect(() => {
    if (!tts.systemSupported) return;
    const upd = () => setVoices(tts.systemVoices());
    queueMicrotask(upd);
    window.speechSynthesis.addEventListener("voiceschanged", upd);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", upd);
  }, []);
  return voices;
}

/** Engine + voice + speed controls, shared by Listen mode and the test screen. */
export function VoiceSettings({ compact = false }: { compact?: boolean }) {
  const { prefs, update } = usePrefs();
  const st = useTtsState();
  const sysVoices = useSystemVoices();
  const kokoro = prefs.engine === "kokoro";

  return (
    <div className={`space-y-3 ${compact ? "text-sm" : ""}`}>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-muted">Voice engine</legend>
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1" role="radiogroup" aria-label="Voice engine">
          {(
            [
              ["system", "Device voice", "Instant, works offline"],
              ["kokoro", "Natural AI voice", "Kokoro, free, runs in browser"],
            ] as const
          ).map(([id, label, hint]) => (
            <button
              key={id}
              role="radio"
              aria-checked={prefs.engine === id}
              onClick={() => {
                update({ engine: id });
                if (id === "kokoro") tts.loadKokoro();
              }}
              className={`rounded-lg px-3 py-2 text-left transition-colors ${prefs.engine === id ? "bg-surface-3 text-ink" : "text-muted hover:text-ink"}`}
            >
              <div className="text-sm font-semibold">{label}</div>
              <div className="text-xs text-faint">{hint}</div>
            </button>
          ))}
        </div>
      </fieldset>

      {kokoro && st.kokoro !== "ready" && (
        <div className="rounded-xl border border-line bg-bg p-3 text-xs text-muted" role="status" aria-live="polite">
          {st.kokoro === "error" ? (
            <span className="text-bad">Could not load the AI voice ({st.kokoroError}). The device voice still works.</span>
          ) : st.kokoro === "loading" ? (
            <>
              <div className="mb-1.5 flex justify-between">
                <span>Downloading AI voice (one time, about 90 MB)</span>
                <span className="tabular-nums">{Math.round(st.kokoroProgress * 100)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(st.kokoroProgress * 100)}%` }} />
              </div>
            </>
          ) : (
            <button onClick={() => tts.loadKokoro()} className="font-semibold text-accent underline-offset-2 hover:underline">
              Download the AI voice now
            </button>
          )}
        </div>
      )}

      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-muted">Voice</span>
        <select
          value={kokoro ? prefs.kokoroVoice : (prefs.voice ?? "")}
          onChange={(e) => (kokoro ? update({ kokoroVoice: e.target.value }) : update({ voice: e.target.value }))}
          className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
        >
          {!kokoro && <option value="">Default voice</option>}
          {(kokoro ? KOKORO_VOICES : sysVoices).map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 flex justify-between text-xs font-medium text-muted">
          <span>Speed</span>
          <span className="tabular-nums text-ink">{prefs.rate.toFixed(2)}×</span>
        </span>
        <input type="range" min={0.6} max={1.6} step={0.05} value={prefs.rate} onChange={(e) => update({ rate: +e.target.value })} className="w-full" />
      </label>
    </div>
  );
}
