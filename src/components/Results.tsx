"use client";

import confetti from "canvas-confetti";
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { CheckCircle2, ChevronDown, Clock, Flag, Home, Lightbulb, ListChecks, MinusCircle, Repeat, RotateCcw, Volume2, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatDuration, isAnswered, isCorrect, letterFor, type TestItem, type TestSession } from "@/lib/quiz";
import { answerScript, explanationScript, questionScript } from "@/lib/speech";
import { sfx } from "@/lib/sound";
import { isCancel, tts } from "@/lib/tts";
import { usePrefs } from "./prefs";
import { OptionsBlock, PassagePanel, RichStem } from "./QuestionView";

type Filter = "all" | "wrong" | "skipped" | "correct" | "flagged";

function verdict(pct: number) {
  if (pct >= 90) return { title: "Outstanding", sub: "You know this material well." };
  if (pct >= 75) return { title: "Great work", sub: "Nearly there. Go over the few you missed." };
  if (pct >= 50) return { title: "Good effort", sub: "Read the explanations below, then retry the misses." };
  return { title: "Keep practising", sub: "Every miss below shows the right answer and why." };
}

function ScoreRing({ pct }: { pct: number }) {
  const v = useMotionValue(0);
  const [shown, setShown] = useState(0);
  const C = 2 * Math.PI * 88;
  const dash = useTransform(v, (x) => `${(x / 100) * C} ${C}`);
  useEffect(() => {
    const c = animate(v, pct, { duration: 1.6, ease: [0.16, 1, 0.3, 1], onUpdate: (x) => setShown(Math.round(x)) });
    return () => c.stop();
  }, [pct, v]);
  const color = pct >= 75 ? "var(--color-ok)" : pct >= 50 ? "var(--color-accent)" : pct >= 30 ? "var(--color-warn)" : "var(--color-bad)";
  return (
    <motion.div
      initial={{ rotateX: 50, scale: 0.85, opacity: 0 }}
      animate={{ rotateX: 0, scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 110, damping: 16 }}
      style={{ transformPerspective: 800 }}
      className="relative h-44 w-44 shrink-0 sm:h-48 sm:w-48"
      role="img"
      aria-label={`Score ${pct} percent`}
    >
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
        <circle cx="100" cy="100" r="88" stroke="var(--color-surface-3)" strokeWidth="12" fill="none" />
        <motion.circle cx="100" cy="100" r="88" stroke={color} strokeWidth="12" fill="none" strokeLinecap="round" style={{ strokeDasharray: dash }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-5xl font-semibold tabular-nums tracking-tight">{shown}%</div>
        <div className="text-xs text-faint">score</div>
      </div>
    </motion.div>
  );
}

function ReviewRow({ item, chosen, index, flagged, open, onToggle }: { item: TestItem; chosen: number[][] | null; index: number; flagged: boolean; open: boolean; onToggle: () => void }) {
  const { prefs } = usePrefs();
  const ok = isCorrect(item.q, chosen);
  const answered = isAnswered(item, chosen);
  const status = ok ? "correct" : answered ? "wrong" : "skipped";
  const yours = answered && chosen ? chosen.map((c, g) => c.map((o) => letterFor(item, g, o)).join(" & ")).join(", ") : "—";
  const right = item.q.answer ? item.q.answer.map((a, g) => a.map((o) => letterFor(item, g, o)).join(" & ")).join(", ") : "?";
  const textOf = (sel: number[][] | null) => (sel ? sel.map((c, g) => c.map((o) => item.q.groups[g].options[o]?.text).join(" & ")).join(", ") : "");
  const yoursText = answered ? textOf(chosen) : "";
  const rightText = item.q.answerText || textOf(item.q.answer);
  const Icon = status === "correct" ? CheckCircle2 : status === "wrong" ? XCircle : MinusCircle;
  const tone = status === "correct" ? "text-ok" : status === "wrong" ? "text-bad" : "text-warn";

  const listen = () =>
    tts
      .speak(`${questionScript(item, index + 1, false)} ${answerScript(item.q, (g, o) => letterFor(item, g, o))} ${explanationScript(item.q)}`, {
        engine: prefs.engine,
        voice: prefs.engine === "kokoro" ? prefs.kokoroVoice : prefs.voice,
        rate: prefs.rate,
      })
      .catch((e) => !isCancel(e) && console.warn(e));

  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} className="panel overflow-hidden rounded-xl">
      <button onClick={onToggle} aria-expanded={open} className="group flex w-full items-start gap-3 p-4 text-left transition-colors duration-200 hover:bg-surface-2/70">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone}`} aria-label={status} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-faint">
            <span className="font-medium text-muted">Q{index + 1}</span>
            <span>{item.q.section}</span>
            {flagged && (
              <span className="inline-flex items-center gap-1 text-warn">
                <Flag className="h-3 w-3" /> flagged
              </span>
            )}
          </span>
          <span className={`mt-1 block text-[15px] leading-snug ${open ? "" : "line-clamp-2"}`}>
            <RichStem text={item.q.stem} />
          </span>
          {!open && (
            <span className="mt-2 flex flex-wrap gap-2 text-xs">
              <span className={`max-w-full truncate rounded-md px-2 py-0.5 ${status === "correct" ? "bg-ok-soft text-ok" : status === "wrong" ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn"}`}>
                You: {yours}
                {yoursText ? ` · ${yoursText}` : ""}
              </span>
              {!ok && (
                <span className="max-w-full truncate rounded-md bg-ok-soft px-2 py-0.5 text-ok">
                  Answer: {right}
                  {rightText ? ` · ${rightText}` : ""}
                </span>
              )}
            </span>
          )}
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-faint transition-transform duration-300 group-hover:text-ink ${open ? "rotate-180" : "group-hover:translate-y-0.5"}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
            <div className="border-t border-line px-4 pb-4 pt-4">
              {item.q.passage && <PassagePanel title={item.q.passage.title} text={item.q.passage.text} defaultOpen={false} />}
              <OptionsBlock item={item} chosen={chosen} reveal />
              {item.q.explanation ? (
                <div className="mt-4 flex gap-2.5 rounded-xl bg-surface-2 p-3.5 text-sm leading-relaxed text-muted">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                  <div>
                    <span className="font-medium text-ink">Why: </span>
                    {item.q.tags?.length ? <b className="mr-1 font-mono text-xs text-warn">{item.q.tags.join(", ")}</b> : null}
                    {item.q.explanation}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-faint">The PDF gives no explanation for this one.</p>
              )}
              <div className="mt-3 flex items-center justify-between text-xs text-faint">
                <span>
                  {item.bankName} · #{item.q.number}, page {item.q.page}
                </span>
                <button onClick={listen} className="group inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-muted hover:bg-surface-2 hover:text-ink">
                  <Volume2 className="ico-wiggle h-4 w-4" /> Listen
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

export default function Results({ session, onRetryWrong, onRetrySame, onHome }: { session: TestSession; onRetryWrong: () => void; onRetrySame: () => void; onHome: () => void }) {
  const stats = useMemo(() => {
    let correct = 0,
      wrong = 0,
      skipped = 0;
    const bySection = new Map<string, { c: number; t: number }>();
    session.items.forEach((it, k) => {
      const a = session.answers[k];
      const ok = isCorrect(it.q, a);
      if (ok) correct++;
      else if (isAnswered(it, a)) wrong++;
      else skipped++;
      const s = bySection.get(it.q.section) ?? { c: 0, t: 0 };
      s.t++;
      if (ok) s.c++;
      bySection.set(it.q.section, s);
    });
    return { correct, wrong, skipped, total: session.items.length, bySection: [...bySection].sort((a, b) => a[1].c / a[1].t - b[1].c / b[1].t) };
  }, [session]);

  const [filter, setFilter] = useState<Filter>(() => (stats.wrong ? "wrong" : stats.skipped ? "skipped" : "all"));
  const [openSet, setOpenSet] = useState<Set<number>>(new Set());
  const [limit, setLimit] = useState(30);

  const pct = stats.total ? Math.round((stats.correct / stats.total) * 100) : 0;
  const v = verdict(pct);

  useEffect(() => {
    const t = setTimeout(() => {
      if (pct < 50) return;
      sfx.fanfare();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const end = Date.now() + (pct >= 90 ? 1800 : 900);
      const colors = ["#c6f24e", "#f4f4f5", "#4ade80"];
      (function frame() {
        void confetti({ particleCount: 4, angle: 60, spread: 55, origin: { x: 0, y: 0.75 }, colors, disableForReducedMotion: true });
        void confetti({ particleCount: 4, angle: 120, spread: 55, origin: { x: 1, y: 0.75 }, colors, disableForReducedMotion: true });
        if (Date.now() < end) requestAnimationFrame(frame);
      })();
    }, 700);
    return () => clearTimeout(t);
  }, [pct]);
  useEffect(() => () => tts.stop(), []);

  const counts: Record<Filter, number> = { all: stats.total, wrong: stats.wrong, skipped: stats.skipped, correct: stats.correct, flagged: session.flagged.filter(Boolean).length };
  const FILTERS: { id: Filter; label: string; icon: typeof ListChecks; tone: string }[] = [
    { id: "all", label: "All", icon: ListChecks, tone: "text-ink" },
    { id: "wrong", label: "Wrong", icon: XCircle, tone: "text-bad" },
    { id: "skipped", label: "Skipped", icon: MinusCircle, tone: "text-warn" },
    { id: "correct", label: "Correct", icon: CheckCircle2, tone: "text-ok" },
    { id: "flagged", label: "Flagged", icon: Flag, tone: "text-warn" },
  ];

  const list = session.items
    .map((it, k) => ({ it, k, a: session.answers[k] }))
    .filter(({ it, k, a }) => {
      if (filter === "all") return true;
      if (filter === "flagged") return session.flagged[k];
      const ok = isCorrect(it.q, a);
      if (filter === "correct") return ok;
      if (filter === "wrong") return !ok && isAnswered(it, a);
      return !isAnswered(it, a);
    });

  const tiles = [
    { label: "Correct", value: stats.correct, icon: CheckCircle2, tone: "text-ok" },
    { label: "Wrong", value: stats.wrong, icon: XCircle, tone: "text-bad" },
    { label: "Skipped", value: stats.skipped, icon: MinusCircle, tone: "text-warn" },
    { label: "Time", value: formatDuration(session.elapsedMs), icon: Clock, tone: "text-info" },
  ];
  const allOpen = list.slice(0, limit).every(({ k }) => openSet.has(k));

  return (
    <div className="mx-auto w-full max-w-4xl xl:max-w-[1400px]">
      <div className="grid items-start gap-4 xl:grid-cols-[1.2fr_1fr] xl:gap-6">
      {/* summary */}
      <section className="panel rounded-3xl p-5 sm:p-8" aria-labelledby="result-title">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
          <ScoreRing pct={pct} />
          <div className="w-full flex-1 text-center sm:text-left">
            <motion.h1 id="result-title" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {v.title}
              <span className="serif italic text-accent">.</span>
            </motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="mt-1 text-muted">
              {stats.correct} of {stats.total} right. {v.sub}
            </motion.p>
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {tiles.map((t, k) => (
                <motion.div
                  key={t.label}
                  initial={{ opacity: 0, y: 16, rotateX: -30 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ delay: 0.5 + k * 0.07, type: "spring", stiffness: 200, damping: 20 }}
                  style={{ transformPerspective: 600 }}
                  className="card-hover rounded-xl border border-transparent bg-surface-2 p-3 text-left"
                >
                  <t.icon className={`h-4 w-4 ${t.tone}`} aria-hidden />
                  <div className="mt-1.5 text-xl font-semibold tabular-nums">{t.value}</div>
                  <div className="text-xs text-faint">{t.label}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 border-t border-line pt-6 sm:flex-row">
          {stats.wrong + stats.skipped > 0 && (
            <button onClick={onRetryWrong} className="group btn-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold">
              <RotateCcw className="ico-spin h-4 w-4" /> Retry the {stats.wrong + stats.skipped} missed
            </button>
          )}
          <button onClick={onRetrySame} className="group btn-ghost inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-medium">
            <Repeat className="ico-spin h-4 w-4" /> Retake this test
          </button>
          <button onClick={onHome} className="group btn-ghost inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-medium">
            <Home className="ico-up h-4 w-4" /> New test
          </button>
        </div>
      </section>

      {/* topics */}
      {stats.bySection.length > 1 && (
        <section className="panel rounded-3xl p-5 sm:p-8" aria-labelledby="topics-title">
          <h2 id="topics-title" className="text-lg font-semibold">
            By topic <span className="text-sm font-normal text-faint">weakest first</span>
          </h2>
          <ul className="nice-scroll mt-4 grid gap-x-8 gap-y-3 md:grid-cols-2 xl:max-h-[420px] xl:grid-cols-1 xl:overflow-y-auto xl:pr-2">
            {stats.bySection.map(([name, s], k) => {
              const p = Math.round((s.c / s.t) * 100);
              return (
                <li key={name} className="min-w-0">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-muted">{name}</span>
                    <span className="shrink-0 tabular-nums">
                      {s.c}/{s.t}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={name}>
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${Math.max(p, 2)}%` }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.1 + k * 0.04, duration: 0.7, ease: "easeOut" }}
                      className={`h-full rounded-full ${p >= 75 ? "bg-ok" : p >= 50 ? "bg-accent" : p > 0 ? "bg-warn" : "bg-bad"}`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      </div>

      {/* review */}
      <section className="mt-10" aria-labelledby="review-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="review-title" className="text-2xl font-semibold tracking-tight">
            Review <span className="serif italic">answers</span>
          </h2>
          <button
            onClick={() => setOpenSet(allOpen ? new Set() : new Set(list.slice(0, limit).map((x) => x.k)))}
            className="min-h-9 rounded-lg px-3 text-sm text-muted hover:bg-surface-2 hover:text-ink"
          >
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        </div>

        <div className="nice-scroll -mx-4 mt-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div role="tablist" aria-label="Filter answers" className="inline-flex min-w-full gap-1 rounded-xl border border-line bg-surface p-1 sm:min-w-0">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filter === f.id}
                disabled={counts[f.id] === 0 && f.id !== "all"}
                onClick={() => {
                  setFilter(f.id);
                  setLimit(30);
                  setOpenSet(new Set());
                }}
                className="relative flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium disabled:opacity-35 sm:flex-none"
              >
                {filter === f.id && <motion.span layoutId="filter-pill" className="absolute inset-0 rounded-lg bg-surface-3" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <f.icon className={`relative h-4 w-4 ${filter === f.id ? f.tone : "text-faint"}`} aria-hidden />
                <span className={`relative ${filter === f.id ? "text-ink" : "text-muted"}`}>{f.label}</span>
                <span className={`relative rounded-md px-1.5 text-xs tabular-nums ${filter === f.id ? "bg-bg text-ink" : "text-faint"}`}>{counts[f.id]}</span>
              </button>
            ))}
          </div>
        </div>

        <ul className="mt-4 grid items-start gap-2 2xl:grid-cols-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {list.slice(0, limit).map(({ it, k, a }) => (
              <ReviewRow
                key={k}
                item={it}
                chosen={a}
                index={k}
                flagged={session.flagged[k]}
                open={openSet.has(k)}
                onToggle={() =>
                  setOpenSet((s) => {
                    const n = new Set(s);
                    if (n.has(k)) n.delete(k);
                    else n.add(k);
                    return n;
                  })
                }
              />
            ))}
          </AnimatePresence>
        </ul>
        {list.length === 0 && <div className="panel rounded-xl p-6 text-center text-sm text-muted">Nothing in this list.</div>}
        {list.length > limit && (
          <button onClick={() => setLimit((l) => l + 30)} className="btn-ghost mt-3 min-h-11 w-full rounded-xl text-sm font-medium">
            Show {Math.min(30, list.length - limit)} more ({list.length - limit} left)
          </button>
        )}
      </section>
    </div>
  );
}
