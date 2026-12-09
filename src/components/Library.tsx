"use client";

import { motion } from "motion/react";
import { BookOpen, Check, Eye, Headphones, Play, RotateCcw, Shuffle, Sparkles, Timer, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { Bank } from "@/lib/types";
import type { TestMode } from "@/lib/quiz";

export interface TestConfig {
  bankIds: string[];
  sections: Record<string, string[]>;
  count: number;
  mode: TestMode;
  shuffleOptions: boolean;
  preferUnseen: boolean;
  timeLimitMin: number;
}

const COUNT_PRESETS = [10, 20, 30, 50, 100];

function Switch({ on, onChange, label, hint, icon }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string; icon: React.ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-faint">{hint}</span>
      </span>
      <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-surface-3"}`}>
        <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={`absolute top-1 h-4 w-4 rounded-full ${on ? "bg-accent-ink" : "bg-muted"}`} style={{ left: on ? 20 : 4 }} />
      </span>
    </button>
  );
}

export default function Library({
  banks,
  onDelete,
  onBrowse,
  onListen,
  onStart,
  onResetSeen,
}: {
  banks: Bank[];
  onDelete: (b: Bank) => void;
  onBrowse: (b: Bank) => void;
  onListen: (b: Bank) => void;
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

  return (
    <section id="test" className="scroll-mt-20">
      <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="mb-8">
        <p className="text-sm font-medium text-accent">Step 2</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
          Build a <span className="serif italic">test</span>
        </h2>
        <p className="mt-2 max-w-2xl text-muted">Pick the PDFs and topics, set the length, and go. Questions are drawn from every topic and from the start, middle and end of each section.</p>
      </motion.div>

      {!banks.length ? (
        <div className="panel rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2">
            <BookOpen className="h-6 w-6 text-muted" />
          </div>
          <h3 className="text-lg font-semibold">No PDFs yet</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Add a PDF above. Questions can be numbered <b className="text-ink">Q1.</b> or <b className="text-ink">1.</b> with options <b className="text-ink">(A)…(D)</b> or <b className="text-ink">A)…D)</b>. Answers can be marked inline, like <b className="text-ink">[CORRECT]</b> or <b className="text-ink">Answer: B</b>, or listed in a key at the end.
          </p>
          <a href="#upload" className="btn-primary mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold">
            Add a PDF
          </a>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
          {/* banks */}
          <div className="min-w-0 space-y-4">
            {banks.map((b, bi) => {
              const on = !excluded.has(b.id);
              const secs = sectionsFor(b);
              return (
                <motion.article
                  key={b.id}
                  layout
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.5, delay: bi * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  className={`panel rounded-2xl p-4 transition-opacity sm:p-5 ${on ? "" : "opacity-50"}`}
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
                      role="checkbox"
                      aria-checked={on}
                      aria-label={`Use ${b.name} in the test`}
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${on ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-surface-2 text-transparent"}`}
                    >
                      <Check className="h-4 w-4" strokeWidth={3} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-semibold leading-snug [overflow-wrap:anywhere]">{b.name}</h3>
                      <p className="mt-0.5 text-xs text-faint">
                        {b.pageCount} pages · {b.stats.detected} questions · {b.stats.withExplanation} explained
                        {b.stats.withoutAnswer > 0 && <span className="text-warn"> · {b.stats.withoutAnswer} without answer (left out)</span>}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted">
                        Topics <span className="text-faint">({secs.length}/{b.sections.length})</span>
                      </span>
                      <div className="flex gap-1">
                        <button disabled={!on} onClick={() => setSectionSel((sel) => ({ ...sel, [b.id]: b.sections.map((x) => x.name) }))} className="min-h-8 rounded-lg px-2.5 text-xs text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40">
                          All
                        </button>
                        <button disabled={!on} onClick={() => setSectionSel((sel) => ({ ...sel, [b.id]: [] }))} className="min-h-8 rounded-lg px-2.5 text-xs text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40">
                          None
                        </button>
                      </div>
                    </div>
                    <div className="nice-scroll flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                      {b.sections.map((s) => {
                        const active = secs.includes(s.name);
                        return (
                          <button
                            key={s.name}
                            disabled={!on}
                            aria-pressed={active}
                            onClick={() =>
                              setSectionSel((sel) => {
                                const cur = new Set(sel[b.id] ?? b.sections.map((x) => x.name));
                                if (cur.has(s.name)) cur.delete(s.name);
                                else cur.add(s.name);
                                return { ...sel, [b.id]: [...cur] };
                              })
                            }
                            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors ${active ? "border-line-strong bg-surface-3 text-ink" : "border-line bg-transparent text-faint hover:text-muted"}`}
                          >
                            {active && <Check className="h-3 w-3 text-accent" strokeWidth={3} />}
                            {s.name}
                            <span className="tabular-nums text-faint">{s.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    <button onClick={() => onBrowse(b)} className="btn-ghost inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm">
                      <Eye className="h-4 w-4" /> Study
                    </button>
                    <button onClick={() => onListen(b)} className="btn-ghost inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm">
                      <Headphones className="h-4 w-4" /> Listen
                    </button>
                    <div className="flex-1" />
                    <button onClick={() => onResetSeen(b)} aria-label={`Mark every question in ${b.name} as new again`} title="Mark all as new again" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink">
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button onClick={() => onDelete(b)} aria-label={`Remove ${b.name}`} title="Remove" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-bad-soft hover:text-bad">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>

          {/* builder */}
          <motion.aside
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="min-w-0 lg:sticky lg:top-20 lg:self-start"
            aria-label="Test settings"
          >
            <div className="panel rounded-2xl p-5 sm:p-6">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-muted">Questions</span>
                <span className="text-xs text-faint">{available.toLocaleString()} available</span>
              </div>
              <div className="mt-1 text-5xl font-semibold tabular-nums tracking-tight">
                <motion.span key={effectiveCount} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="inline-block">
                  {effectiveCount}
                </motion.span>
              </div>

              <div className="mt-4 grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Number of questions">
                {[...COUNT_PRESETS, -1].map((n) => {
                  const val = n === -1 ? available : n;
                  const sel = n === -1 ? count >= available : count === n && n < available;
                  return (
                    <button
                      key={n}
                      role="radio"
                      aria-checked={sel}
                      onClick={() => setCount(val)}
                      className={`min-h-10 rounded-lg text-sm font-medium transition-colors ${sel ? "bg-ink text-bg" : "bg-surface-2 text-muted hover:text-ink"}`}
                    >
                      {n === -1 ? "All" : n}
                    </button>
                  );
                })}
              </div>
              <input
                type="range"
                min={1}
                max={Math.max(1, available)}
                value={Math.min(count, Math.max(1, available))}
                onChange={(e) => setCount(+e.target.value)}
                className="mt-4 w-full"
                aria-label="Number of questions"
              />

              <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1" role="radiogroup" aria-label="Mode">
                {(["exam", "practice"] as const).map((m) => (
                  <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className="relative min-h-10 rounded-lg px-3 text-sm font-medium">
                    {mode === m && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-lg bg-surface-3" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                    <span className={`relative ${mode === m ? "text-ink" : "text-muted"}`}>{m === "exam" ? "Exam" : "Practice"}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-faint">
                {mode === "exam" ? "Answer everything, then get a score with the right answers and reasons." : "See right or wrong after each question, with the explanation."}
              </p>

              <div className="mt-4 divide-y divide-line border-y border-line">
                <Switch on={preferUnseen} onChange={setPreferUnseen} label="New questions first" hint="Ones you haven't seen come first" icon={<Sparkles className="h-4 w-4" />} />
                <Switch on={shuffleOptions} onChange={setShuffleOptions} label="Shuffle options" hint="Learn the answer, not its letter" icon={<Shuffle className="h-4 w-4" />} />
                <label className="flex items-center gap-3 px-1 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
                    <Timer className="h-4 w-4" />
                  </span>
                  <span className="flex-1 text-sm font-medium">Time limit</span>
                  <select value={timeLimitMin} onChange={(e) => setTimeLimitMin(+e.target.value)} className="min-h-9 rounded-lg border border-line bg-surface-2 px-2 text-sm text-ink outline-none focus:border-accent">
                    <option value={0}>None</option>
                    {[5, 10, 15, 20, 30, 45, 60, 90, 120].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                </label>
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
                className="btn-primary mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold"
              >
                <Play className="h-4 w-4 fill-current" /> Start {effectiveCount}-question test
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </section>
  );
}
