"use client";

import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Check, Clock, Eye, Layers, Play, RotateCcw, Shuffle, Sparkles, Target, Timer, Trash2, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import type { Bank } from "@/lib/types";
import type { AttemptSummary, TestMode } from "@/lib/quiz";
import { formatDuration } from "@/lib/quiz";
import Tilt from "./Tilt";

export interface TestConfig {
  bankIds: string[];
  sections: Record<string, string[]>; // bankId -> selected section names
  count: number;
  mode: TestMode;
  shuffleOptions: boolean;
  preferUnseen: boolean;
  timeLimitMin: number;
}

const COUNT_PRESETS = [10, 20, 30, 50, 100];

function Toggle({ on, onChange, label, hint, icon }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${on ? "border-cyan-300/50 bg-cyan-300/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}
    >
      <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${on ? "bg-cyan-400/25 text-cyan-200" : "bg-white/5 text-violet-200/60"}`}>{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-white">{label}</div>
        <div className="text-xs text-violet-200/60">{hint}</div>
      </div>
      <div className={`relative mt-1 h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-cyan-400" : "bg-white/15"}`}>
        <motion.div layout className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow" style={{ left: on ? 18 : 2 }} />
      </div>
    </button>
  );
}

export default function Library({
  banks,
  history,
  onDelete,
  onBrowse,
  onStart,
  onResetSeen,
}: {
  banks: Bank[];
  history: AttemptSummary[];
  onDelete: (b: Bank) => void;
  onBrowse: (b: Bank) => void;
  onStart: (cfg: TestConfig) => void;
  onResetSeen: (b: Bank) => void;
}) {
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [sectionSel, setSectionSel] = useState<Record<string, string[]>>({});
  const [count, setCount] = useState(20);
  const [mode, setMode] = useState<TestMode>("exam");
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [preferUnseen, setPreferUnseen] = useState(true);
  const [timeLimitMin, setTimeLimitMin] = useState(0);

  const selectedBanks = banks.filter((b) => !excluded.has(b.id));
  const sectionsFor = (b: Bank) => sectionSel[b.id] ?? b.sections.map((s) => s.name);

  const available = useMemo(
    () =>
      selectedBanks.reduce((sum, b) => {
        const secs = new Set(sectionSel[b.id] ?? b.sections.map((s) => s.name));
        return sum + b.questions.filter((q) => q.answer && secs.has(q.section)).length;
      }, 0),
    [selectedBanks, sectionSel],
  );

  const effectiveCount = Math.min(count, available);

  if (!banks.length) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass mx-auto mt-12 max-w-3xl rounded-3xl p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/20">
          <BookOpen className="h-6 w-6 text-violet-200" />
        </div>
        <div className="text-lg font-bold text-white">Your basket is empty</div>
        <p className="mx-auto mt-2 max-w-xl text-sm text-violet-200/70">
          Add one or more MCQ PDFs above. Questions can be numbered like <b>Q1.</b> or <b>1.</b>, with options <b>(A)…(D)</b> or <b>A)…D)</b>. Answers can be marked inline (for example <b>[CORRECT]</b> or <b>Answer: B</b>) or listed in an answer key at the end.
        </p>
      </motion.div>
    );
  }

  return (
    <div className="mt-16 grid gap-8 xl:grid-cols-[1fr_420px]">
      {/* ---------------- banks ---------------- */}
      <div>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-black text-white">Your question banks</h2>
            <p className="text-sm text-violet-200/60">Click a card to include or exclude it. Pick the topics you want in the test.</p>
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <AnimatePresence>
            {banks.map((b, bi) => {
              const on = !excluded.has(b.id);
              const secs = sectionsFor(b);
              return (
                <motion.div
                  key={b.id}
                  layout
                  initial={{ opacity: 0, y: 40, rotateX: -25 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  exit={{ opacity: 0, scale: 0.85, rotateZ: -4 }}
                  transition={{ type: "spring", stiffness: 180, damping: 20, delay: bi * 0.04 }}
                >
                  <Tilt max={4} className="rounded-3xl">
                    <div
                      className={`glass rounded-3xl p-5 transition ${on ? "" : "opacity-45 grayscale"}`}
                      style={{ transform: "translateZ(20px)" }}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() =>
                            setExcluded((s) => {
                              const n = new Set(s);
                              if (n.has(b.id)) n.delete(b.id);
                              else n.add(b.id);
                              return n;
                            })
                          }
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${on ? "border-cyan-300 bg-cyan-400 text-ink-950" : "border-white/25 bg-white/5 text-transparent"}`}
                          aria-label={on ? "Exclude from test" : "Include in test"}
                        >
                          <Check className="h-4 w-4" strokeWidth={3} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-base font-bold text-white" title={b.fileName}>
                            {b.name}
                          </div>
                          <div className="mt-0.5 text-xs text-violet-200/60">
                            {b.pageCount} pages · {b.stats.detected} MCQs · {b.stats.withExplanation} with explanations
                            {b.stats.withoutAnswer > 0 && <span className="text-amber-300"> · {b.stats.withoutAnswer} without answer (skipped)</span>}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex max-h-64 flex-wrap gap-1.5 overflow-y-auto pr-1 nice-scroll">
                        {b.sections.map((s) => {
                          const active = secs.includes(s.name);
                          return (
                            <button
                              key={s.name}
                              disabled={!on}
                              onClick={() =>
                                setSectionSel((sel) => {
                                  const cur = new Set(sel[b.id] ?? b.sections.map((x) => x.name));
                                  if (cur.has(s.name)) cur.delete(s.name);
                                  else cur.add(s.name);
                                  return { ...sel, [b.id]: [...cur] };
                                })
                              }
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${active ? "border-violet-300/60 bg-violet-500/25 text-white" : "border-white/10 bg-white/[0.03] text-violet-200/50 line-through"}`}
                            >
                              {s.name} <span className="opacity-60">{s.count}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                        <button
                          disabled={!on}
                          onClick={() => setSectionSel((sel) => ({ ...sel, [b.id]: b.sections.map((x) => x.name) }))}
                          className="rounded-lg bg-white/5 px-2.5 py-1.5 text-violet-100 hover:bg-white/10"
                        >
                          All topics
                        </button>
                        <button
                          disabled={!on}
                          onClick={() => setSectionSel((sel) => ({ ...sel, [b.id]: [] }))}
                          className="rounded-lg bg-white/5 px-2.5 py-1.5 text-violet-100 hover:bg-white/10"
                        >
                          None
                        </button>
                        <div className="flex-1" />
                        <button onClick={() => onBrowse(b)} className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-cyan-100 hover:bg-white/10">
                          <Eye className="h-3.5 w-3.5" /> Study
                        </button>
                        <button onClick={() => onResetSeen(b)} title="Forget which questions you have already seen" className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-violet-100 hover:bg-white/10">
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => onDelete(b)} title="Remove from basket" className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-rose-200 hover:bg-rose-500/20">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </Tilt>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {history.length > 0 && (
          <div className="mt-10">
            <h3 className="mb-3 text-lg font-bold text-white">Recent attempts</h3>
            <div className="glass divide-y divide-white/5 overflow-hidden rounded-2xl">
              {history.slice(0, 8).map((h) => {
                const pct = h.total ? Math.round((h.correct / h.total) * 100) : 0;
                return (
                  <div key={h.id} className="flex items-center gap-4 px-4 py-3 text-sm">
                    <div
                      className={`flex h-10 w-14 items-center justify-center rounded-xl font-black ${pct >= 75 ? "bg-emerald-400/15 text-emerald-300" : pct >= 50 ? "bg-amber-400/15 text-amber-300" : "bg-rose-400/15 text-rose-300"}`}
                    >
                      {pct}%
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-white">{h.title}</div>
                      <div className="text-xs text-violet-200/50">{new Date(h.date).toLocaleString()}</div>
                    </div>
                    <div className="text-right text-xs text-violet-200/70">
                      {h.correct}/{h.total} correct
                      <div className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {formatDuration(h.durationMs)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ---------------- test builder ---------------- */}
      <div className="xl:sticky xl:top-6 xl:self-start">
        <motion.div initial={{ opacity: 0, y: 30, rotateX: -20 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ type: "spring", stiffness: 140, damping: 18 }} style={{ transformPerspective: 1000 }}>
          <div className="glass-strong relative overflow-hidden rounded-3xl p-6">
            <div className="shimmer pointer-events-none absolute inset-0 opacity-30" />
            <div className="relative">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">
                <Target className="h-4 w-4" /> Build a test
              </div>
              <div className="mt-2 text-3xl font-black text-white">
                <motion.span key={effectiveCount} initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="inline-block tabular-nums">
                  {effectiveCount}
                </motion.span>{" "}
                <span className="text-lg font-semibold text-violet-200/70">questions</span>
              </div>
              <div className="text-xs text-violet-200/60">
                picked at random from {available.toLocaleString()} available, mixed across topics and from the start, middle and end of every section
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {COUNT_PRESETS.map((n) => (
                  <button
                    key={n}
                    onClick={() => setCount(n)}
                    className={`rounded-xl px-3.5 py-2 text-sm font-bold transition ${count === n ? "bg-gradient-to-r from-cyan-400 to-violet-500 text-white shadow-[0_8px_25px_-8px_rgba(34,227,255,0.8)]" : "bg-white/5 text-violet-100 hover:bg-white/10"}`}
                  >
                    {n}
                  </button>
                ))}
                <button
                  onClick={() => setCount(available)}
                  className={`rounded-xl px-3.5 py-2 text-sm font-bold transition ${count === available ? "bg-gradient-to-r from-cyan-400 to-violet-500 text-white" : "bg-white/5 text-violet-100 hover:bg-white/10"}`}
                >
                  All
                </button>
              </div>
              <input
                type="range"
                min={1}
                max={Math.max(1, available)}
                value={Math.min(count, Math.max(1, available))}
                onChange={(e) => setCount(+e.target.value)}
                className="mt-4 w-full accent-cyan-400"
                aria-label="Number of questions"
              />

              <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-black/25 p-1">
                {(["exam", "practice"] as const).map((m) => (
                  <button key={m} onClick={() => setMode(m)} className="relative rounded-xl px-3 py-2.5 text-sm font-bold">
                    {mode === m && <motion.div layoutId="mode-pill" className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-500" />}
                    <span className="relative inline-flex items-center gap-1.5 text-white">
                      {m === "exam" ? <Layers className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
                      {m === "exam" ? "Exam mode" : "Practice mode"}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-2 text-xs text-violet-200/60">
                {mode === "exam" ? "Answer everything, then see your score with the correct answers and reasons." : "See right or wrong straight after each question, with the explanation."}
              </div>

              <div className="mt-5 space-y-2">
                <Toggle on={preferUnseen} onChange={setPreferUnseen} label="Prefer new questions" hint="Questions you haven't seen yet come first" icon={<Sparkles className="h-4 w-4" />} />
                <Toggle on={shuffleOptions} onChange={setShuffleOptions} label="Shuffle options" hint="Mix up the A–D order, so you learn the answer and not its letter" icon={<Shuffle className="h-4 w-4" />} />
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/5 text-violet-200/70">
                  <Timer className="h-4 w-4" />
                </div>
                <div className="flex-1 text-sm font-semibold text-white">Time limit</div>
                <select
                  value={timeLimitMin}
                  onChange={(e) => setTimeLimitMin(+e.target.value)}
                  className="rounded-lg border border-white/15 bg-ink-800 px-2 py-1.5 text-sm text-white outline-none"
                >
                  <option value={0}>No limit</option>
                  {[5, 10, 15, 20, 30, 45, 60, 90, 120].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>

              <button
                disabled={effectiveCount < 1}
                onClick={() =>
                  onStart({
                    bankIds: selectedBanks.map((b) => b.id),
                    sections: Object.fromEntries(selectedBanks.map((b) => [b.id, sectionsFor(b)])),
                    count: effectiveCount,
                    mode,
                    shuffleOptions,
                    preferUnseen,
                    timeLimitMin,
                  })
                }
                className="btn-3d mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-400 px-6 py-4 text-lg font-black text-white"
              >
                <Play className="h-5 w-5 fill-white" /> Start test
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
