"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Headphones, Pause, Play, Shuffle, SkipBack, SkipForward, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Bank, Question } from "@/lib/types";
import { shuffle } from "@/lib/quiz";
import { answerScript, explanationScript } from "@/lib/speech";
import { loadListenPos, saveListenPos } from "@/lib/storage";
import { isCancel, speakableStem, tts } from "@/lib/tts";
import { usePrefs, useTtsState, VoiceSettings } from "./prefs";
import { PassagePanel, RichStem } from "./QuestionView";

type Phase = "idle" | "question" | "answer" | "explanation";
interface Track {
  q: Question;
  bankName: string;
}

function answerText(q: Question): string {
  if (!q.answer) return "";
  if (q.kind === "blanks") return q.answer.map((a, g) => `${q.groups[g].label ?? `Blank ${g + 1}`}: ${q.groups[g].options[a[0]].text}`).join(" · ");
  return q.answer[0].map((o) => `${"ABCDEFGHIJ"[o]}. ${q.groups[0].options[o].text}`).join("  ·  ");
}

const wait = (ms: number, signal: { cancelled: boolean }) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(() => (signal.cancelled ? rej(new Error("cancelled")) : res()), ms);
    if (signal.cancelled) {
      clearTimeout(t);
      rej(new Error("cancelled"));
    }
  });

export default function ListenMode({ banks, initialBankId, onBack }: { banks: Bank[]; initialBankId?: string; onBack: () => void }) {
  const { prefs } = usePrefs();
  const ttsState = useTtsState();
  const [bankId, setBankId] = useState<string>(initialBankId ?? "all");
  const [section, setSection] = useState("all");
  const [shuffled, setShuffled] = useState(false);
  const [seed, setSeed] = useState(0);
  const [withExplanation, setWithExplanation] = useState(false);
  const [gapSec, setGapSec] = useState(1.5);
  const [showSettings, setShowSettings] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [idx, setIdx] = useState(0);
  const run = useRef<{ cancelled: boolean }>({ cancelled: true });

  const srcBanks = bankId === "all" ? banks : banks.filter((b) => b.id === bankId);
  const sections = useMemo(() => [...new Set(srcBanks.flatMap((b) => b.sections.map((s) => s.name)))], [srcBanks]);

  const base: Track[] = useMemo(
    () => srcBanks.flatMap((b) => b.questions.filter((q) => q.answer && (section === "all" || q.section === section)).map((q) => ({ q, bankName: b.name }))),
    [srcBanks, section],
  );
  const tracks = useMemo(() => (shuffled ? shuffle(base) : base),
    // seed re-shuffles on demand
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, shuffled, seed]);
  const key = `${bankId}|${section}|${shuffled ? "s" + seed : "o"}`;

  // restore position for this selection
  useEffect(() => {
    run.current.cancelled = true;
    tts.stop();
    const pos = loadListenPos(key);
    queueMicrotask(() => {
      setPlaying(false);
      setPhase("idle");
      setIdx(Math.min(pos, Math.max(0, tracks.length - 1)));
    });
  }, [key, tracks.length]);

  useEffect(() => saveListenPos(key, idx), [key, idx]);
  useEffect(() => () => {
    run.current.cancelled = true;
    tts.stop();
  }, []);

  const speakOpts = useMemo(() => ({ engine: prefs.engine, voice: prefs.engine === "kokoro" ? prefs.kokoroVoice : prefs.voice, rate: prefs.rate }), [prefs.engine, prefs.kokoroVoice, prefs.voice, prefs.rate]);

  const playFrom = useCallback(
    async (start: number) => {
      run.current.cancelled = true;
      tts.stop();
      const signal = { cancelled: false };
      run.current = signal;
      setPlaying(true);
      try {
        for (let i = start; i < tracks.length; i++) {
          if (signal.cancelled) return;
          setIdx(i);
          const { q } = tracks[i];
          setPhase("question");
          await tts.speak(`Question ${i + 1}. ${speakableStem(q.stem)}`, speakOpts);
          await wait(450, signal);
          setPhase("answer");
          await tts.speak(answerScript(q), speakOpts);
          if (withExplanation && q.explanation) {
            await wait(300, signal);
            setPhase("explanation");
            await tts.speak(explanationScript(q), speakOpts);
          }
          await wait(gapSec * 1000, signal);
        }
        setPlaying(false);
        setPhase("idle");
      } catch (e) {
        if (!isCancel(e)) {
          console.warn(e);
          setPlaying(false);
          setPhase("idle");
        }
      }
    },
    [tracks, speakOpts, withExplanation, gapSec],
  );

  const pause = useCallback(() => {
    run.current.cancelled = true;
    tts.stop();
    setPlaying(false);
  }, []);
  const jump = useCallback(
    (to: number) => {
      const t = Math.max(0, Math.min(tracks.length - 1, to));
      if (playing) void playFrom(t);
      else {
        setIdx(t);
        setPhase("idle");
      }
    },
    [playing, playFrom, tracks.length],
  );

  // restart current item with new settings when they change mid-play
  const settingsSig = `${speakOpts.engine}|${speakOpts.voice}|${speakOpts.rate}|${withExplanation}|${gapSec}`;
  const lastSig = useRef(settingsSig);
  useEffect(() => {
    if (lastSig.current !== settingsSig) {
      lastSig.current = settingsSig;
      if (playing) queueMicrotask(() => void playFrom(idx));
    }
  }, [settingsSig, playing, playFrom, idx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(t.tagName)) return;
      if (e.key === " ") {
        e.preventDefault();
        if (playing) pause();
        else void playFrom(idx);
      } else if (e.key === "ArrowRight") jump(idx + 1);
      else if (e.key === "ArrowLeft") jump(idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, pause, playFrom, idx, jump]);

  const cur = tracks[idx];
  const showAnswer = phase !== "question";

  const settings = (
    <div className="space-y-5">
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-muted">PDF</span>
          <select
            value={bankId}
            onChange={(e) => {
              setBankId(e.target.value);
              setSection("all");
            }}
            className="min-h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent"
          >
            <option value="all">All PDFs</option>
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-muted">Topic</span>
          <select value={section} onChange={(e) => setSection(e.target.value)} className="min-h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent">
            <option value="all">All topics</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1" role="radiogroup" aria-label="Order">
          {[false, true].map((s) => (
            <button key={String(s)} role="radio" aria-checked={shuffled === s} onClick={() => (s && shuffled ? setSeed((x) => x + 1) : setShuffled(s))} className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium ${shuffled === s ? "bg-surface-3 text-ink" : "text-muted"}`}>
              {s && <Shuffle className="h-3.5 w-3.5" />}
              {s ? "Shuffled" : "In order"}
            </button>
          ))}
        </div>
        <button role="switch" aria-checked={withExplanation} onClick={() => setWithExplanation((v) => !v)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2.5 text-left">
          <span>
            <span className="block text-sm font-medium">Also read the explanation</span>
            <span className="block text-xs text-faint">Off: question, then the correct answer only</span>
          </span>
          <span className={`relative h-6 w-10 shrink-0 rounded-full ${withExplanation ? "bg-accent" : "bg-surface-3"}`}>
            <span className={`absolute top-1 h-4 w-4 rounded-full transition-[left] ${withExplanation ? "left-5 bg-accent-ink" : "left-1 bg-muted"}`} />
          </span>
        </button>
        <label className="block">
          <span className="mb-1.5 flex justify-between text-xs font-medium text-muted">
            <span>Pause between questions</span>
            <span className="tabular-nums text-ink">{gapSec.toFixed(1)} s</span>
          </span>
          <input type="range" min={0.5} max={6} step={0.5} value={gapSec} onChange={(e) => setGapSec(+e.target.value)} className="w-full" />
        </label>
      </div>
      <div className="border-t border-line pt-5">
        <VoiceSettings />
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1400px]">
      <div className="mb-6 flex items-center gap-3">
        <button onClick={onBack} className="group flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink" aria-label="Back">
          <ArrowLeft className="ico-nudge-l h-5 w-5" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Listen <span className="serif italic text-accent">&amp; learn</span>
          </h1>
          <p className="text-sm text-muted">Each question is read aloud, followed by its correct answer. No wrong options, just what to remember.</p>
        </div>
        <button onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings} className="group btn-ghost inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm lg:hidden">
          <SlidersHorizontal className="ico-pop h-4 w-4" /> Settings
        </button>
      </div>

      {!banks.length ? (
        <div className="panel rounded-2xl p-8 text-center text-muted">Add a PDF first, then come back to listen.</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_380px] xl:gap-8">
          <div className="min-w-0">
            <AnimatePresence>
              {showSettings && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mb-4 overflow-hidden lg:hidden">
                  <div className="panel rounded-2xl p-4">{settings}</div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* player */}
            <div className="panel relative overflow-hidden rounded-3xl p-5 sm:p-8">
              {cur ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-ink px-2 py-1 font-semibold text-bg">
                      {idx + 1}
                      <span className="opacity-60"> / {tracks.length}</span>
                    </span>
                    <span className="rounded-md border border-line px-2 py-1 text-muted">{cur.q.section}</span>
                    <span className="hidden truncate text-faint sm:inline">{cur.bankName}</span>
                    <div className="flex-1" />
                    <span className={`inline-flex items-center gap-2 ${ttsState.speaking ? "text-accent" : "text-faint"}`} aria-live="polite">
                      {ttsState.speaking && (
                        <span className="eq flex h-4 items-center" aria-hidden>
                          <span />
                          <span />
                          <span />
                          <span />
                        </span>
                      )}
                      {phase === "question" ? "Reading question" : phase === "answer" ? "Reading answer" : phase === "explanation" ? "Reading explanation" : playing ? "…" : "Paused"}
                    </span>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div key={idx} initial={{ opacity: 0, y: 14, rotateX: -12 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.15 } }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} style={{ transformPerspective: 900 }} className="mt-6 min-h-[220px]">
                      {cur.q.passage && <PassagePanel title={cur.q.passage.title} text={cur.q.passage.text} defaultOpen={false} />}
                      <p className={`text-xl font-medium leading-relaxed transition-colors sm:text-2xl ${phase === "question" ? "text-ink" : "text-ink/85"}`}>
                        <RichStem text={cur.q.stem} />
                      </p>
                      <AnimatePresence>
                        {showAnswer && (
                          <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.98 }}
                            animate={{ opacity: phase === "idle" ? 0.9 : 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0 }}
                            className={`mt-6 rounded-2xl border p-4 sm:p-5 ${phase === "answer" ? "border-accent bg-accent-soft" : "border-line bg-surface-2"}`}
                          >
                            <div className="text-xs font-medium uppercase tracking-wider text-accent">Correct answer</div>
                            <div className="mt-1 text-lg font-semibold sm:text-xl">{answerText(cur.q)}</div>
                            {cur.q.explanation && (withExplanation || phase === "idle") && (
                              <p className={`mt-3 text-sm leading-relaxed ${phase === "explanation" ? "text-ink" : "text-muted"}`}>{cur.q.explanation}</p>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  </AnimatePresence>

                  {/* controls */}
                  <div className="mt-8">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, tracks.length - 1)}
                      value={idx}
                      onChange={(e) => jump(+e.target.value)}
                      className="w-full"
                      aria-label="Position in the list"
                    />
                    <div className="mt-4 flex items-center justify-center gap-4">
                      <button onClick={() => jump(idx - 1)} disabled={idx === 0} className="group flex h-12 w-12 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-30" aria-label="Previous question">
                        <SkipBack className="ico-nudge-l h-5 w-5" />
                      </button>
                      <motion.button
                        whileTap={{ scale: 0.94 }}
                        onClick={() => (playing ? pause() : void playFrom(idx))}
                        className="group btn-primary flex h-16 w-16 items-center justify-center rounded-full"
                        aria-label={playing ? "Pause" : "Play"}
                      >
                        {playing ? <Pause className="ico-pop h-6 w-6 fill-current" /> : <Play className="ico-pop ml-1 h-6 w-6 fill-current" />}
                      </motion.button>
                      <button onClick={() => jump(idx + 1)} disabled={idx >= tracks.length - 1} className="group flex h-12 w-12 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-30" aria-label="Next question">
                        <SkipForward className="ico-nudge h-5 w-5" />
                      </button>
                    </div>
                    <p className="mt-3 text-center text-xs text-faint">
                      <kbd className="font-mono">Space</kbd> play / pause · <kbd className="font-mono">← →</kbd> previous / next · your place is remembered
                    </p>
                    {prefs.engine === "kokoro" && ttsState.kokoro === "loading" && playing && (
                      <p className="mt-2 text-center text-xs text-warn">Preparing the AI voice ({Math.round(ttsState.kokoroProgress * 100)}%). It starts as soon as it is ready.</p>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-16 text-center text-muted">
                  <Headphones className="mx-auto mb-3 h-8 w-8 text-faint" />
                  No questions with answers in this selection.
                </div>
              )}
            </div>

            {/* up next */}
            {tracks.length > 1 && (
              <div className="mt-6">
                <h2 className="mb-2 text-sm font-medium text-muted">Up next</h2>
                <ol className="space-y-1.5">
                  {tracks.slice(idx + 1, idx + 6).map((t, k) => (
                    <li key={t.q.id}>
                      <button onClick={() => jump(idx + 1 + k)} className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface">
                        <span className="mt-0.5 w-8 shrink-0 text-xs tabular-nums text-faint">{idx + 2 + k}</span>
                        <span className="line-clamp-1 flex-1 text-sm text-muted">{t.q.stem}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <aside className="hidden lg:block" aria-label="Listening settings">
            <div className="panel sticky top-20 rounded-2xl p-5">{settings}</div>
          </aside>
        </div>
      )}
    </div>
  );
}
