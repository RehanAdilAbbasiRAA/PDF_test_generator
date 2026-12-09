"use client";

import confetti from "canvas-confetti";
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from "motion/react";
import { CheckCircle2, Clock, Home, Lightbulb, MinusCircle, RotateCcw, Trophy, XCircle, Repeat } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatDuration, isAnswered, isCorrect, letterFor, type TestItem, type TestSession } from "@/lib/quiz";
import { sfx } from "@/lib/sound";
import { OptionsBlock, PassagePanel, RichStem } from "./QuestionView";

type Filter = "all" | "wrong" | "correct" | "skipped" | "flagged";

function grade(pct: number) {
  if (pct >= 90) return { title: "Outstanding!", sub: "You know this material well.", color: "from-emerald-300 to-cyan-300" };
  if (pct >= 75) return { title: "Great job!", sub: "Almost there. Go over the ones you missed.", color: "from-cyan-300 to-violet-300" };
  if (pct >= 50) return { title: "Good effort", sub: "Read the explanations below, then try again.", color: "from-amber-200 to-fuchsia-300" };
  return { title: "Keep practicing", sub: "Every wrong answer below shows the right one and why.", color: "from-rose-300 to-fuchsia-300" };
}

function ScoreRing({ pct }: { pct: number }) {
  const v = useMotionValue(0);
  const [shown, setShown] = useState(0);
  const dash = useTransform(v, (x) => `${(x / 100) * 565.5} 565.5`);
  useEffect(() => {
    const c = animate(v, pct, { duration: 1.8, ease: [0.16, 1, 0.3, 1], onUpdate: (x) => setShown(Math.round(x)) });
    return () => c.stop();
  }, [pct, v]);
  return (
    <motion.div
      initial={{ rotateX: 60, scale: 0.6, opacity: 0 }}
      animate={{ rotateX: 0, scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 90, damping: 14 }}
      style={{ transformPerspective: 800 }}
      className="relative h-52 w-52"
    >
      <div className="absolute inset-4 rounded-full bg-violet-600/30 blur-2xl" />
      <svg viewBox="0 0 200 200" className="relative h-full w-full -rotate-90">
        <defs>
          <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22e3ff" />
            <stop offset="50%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#f472b6" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="90" stroke="rgba(255,255,255,0.08)" strokeWidth="14" fill="none" />
        <motion.circle cx="100" cy="100" r="90" stroke="url(#ring)" strokeWidth="14" fill="none" strokeLinecap="round" style={{ strokeDasharray: dash }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-5xl font-black tabular-nums text-white">{shown}%</div>
        <div className="text-xs font-semibold uppercase tracking-widest text-violet-200/60">score</div>
      </div>
    </motion.div>
  );
}

function ReviewCard({ item, chosen, index, flagged }: { item: TestItem; chosen: number[][] | null; index: number; flagged: boolean }) {
  const ok = isCorrect(item.q, chosen);
  const answered = isAnswered(item, chosen);
  const status = ok ? "correct" : answered ? "wrong" : "skipped";
  const yours = answered && chosen ? chosen.map((c, g) => c.map((o) => letterFor(item, g, o)).join(" & ")).join(", ") : "—";
  const right = item.q.answer ? item.q.answer.map((a, g) => a.map((o) => letterFor(item, g, o)).join(" & ")).join(", ") : "?";
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 30, rotateX: -15 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ type: "spring", stiffness: 140, damping: 20 }}
      style={{ transformPerspective: 1000 }}
      className={`glass overflow-hidden rounded-3xl border-l-4 ${status === "correct" ? "border-l-emerald-400" : status === "wrong" ? "border-l-rose-500" : "border-l-amber-400"}`}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-white/10 px-2.5 py-1 font-black text-white">Q{index + 1}</span>
          {status === "correct" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-1 font-bold text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" /> Correct
            </span>
          )}
          {status === "wrong" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 font-bold text-rose-200">
              <XCircle className="h-3.5 w-3.5" /> Wrong
            </span>
          )}
          {status === "skipped" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 font-bold text-amber-200">
              <MinusCircle className="h-3.5 w-3.5" /> Not answered
            </span>
          )}
          {flagged && <span className="rounded-full bg-amber-400/15 px-2.5 py-1 font-semibold text-amber-200">Flagged</span>}
          <span className="rounded-full border border-white/10 px-2.5 py-1 text-violet-200/70">{item.q.section}</span>
          <span className="text-violet-200/40">
            {item.bankName} · original #{item.q.number}, page {item.q.page}
          </span>
        </div>
        {item.q.passage && <PassagePanel title={item.q.passage.title} text={item.q.passage.text} defaultOpen={false} />}
        <div className="text-lg font-semibold leading-relaxed text-white">
          <RichStem text={item.q.stem} />
        </div>
        <div className="mt-4">
          <OptionsBlock item={item} chosen={chosen} reveal />
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className={`rounded-2xl px-4 py-2.5 text-sm ${ok ? "bg-emerald-400/10 text-emerald-100" : "bg-rose-500/10 text-rose-100"}`}>
            Your answer: <b>{yours}</b>
          </div>
          <div className="rounded-2xl bg-emerald-400/10 px-4 py-2.5 text-sm text-emerald-100">
            Correct answer: <b>{right}</b>
            {item.q.answerText ? <span className="text-emerald-200/80"> ({item.q.answerText})</span> : null}
          </div>
        </div>
        {item.q.explanation ? (
          <div className="mt-3 flex gap-2.5 rounded-2xl border border-amber-300/20 bg-amber-300/[0.07] p-4 text-sm leading-relaxed text-amber-50/90">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <div className="mb-0.5 text-xs font-bold uppercase tracking-wider text-amber-200">
                Why {item.q.tags?.length ? <span className="ml-1 rounded bg-amber-300/20 px-1.5 py-0.5 normal-case tracking-normal">{item.q.tags.join(", ")}</span> : null}
              </div>
              {item.q.explanation}
            </div>
          </div>
        ) : (
          <div className="mt-3 text-xs text-violet-200/40">The PDF gives no explanation for this question.</div>
        )}
      </div>
    </motion.div>
  );
}

export default function Results({
  session,
  onRetryWrong,
  onRetrySame,
  onHome,
}: {
  session: TestSession;
  onRetryWrong: () => void;
  onRetrySame: () => void;
  onHome: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(25);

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

  const pct = stats.total ? Math.round((stats.correct / stats.total) * 100) : 0;
  const g = grade(pct);

  useEffect(() => {
    const t = setTimeout(() => {
      if (pct >= 50) {
        sfx.fanfare();
        const end = Date.now() + (pct >= 90 ? 2200 : 1000);
        const colors = ["#22e3ff", "#8b5cf6", "#f472b6", "#a3ff5c", "#fbbf24"];
        (function frame() {
          void confetti({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors });
          void confetti({ particleCount: 5, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors });
          if (Date.now() < end) requestAnimationFrame(frame);
        })();
      }
    }, 900);
    return () => clearTimeout(t);
  }, [pct]);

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
    { label: "Correct", value: stats.correct, icon: CheckCircle2, cls: "text-emerald-300 bg-emerald-400/10" },
    { label: "Wrong", value: stats.wrong, icon: XCircle, cls: "text-rose-300 bg-rose-500/10" },
    { label: "Skipped", value: stats.skipped, icon: MinusCircle, cls: "text-amber-300 bg-amber-400/10" },
    { label: "Time", value: formatDuration(session.elapsedMs), icon: Clock, cls: "text-cyan-300 bg-cyan-400/10" },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="glass-strong relative overflow-hidden rounded-[2rem] p-6 sm:p-10">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="relative flex flex-col items-center gap-8 md:flex-row">
          <ScoreRing pct={pct} />
          <div className="flex-1 text-center md:text-left">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="flex items-center justify-center gap-2 md:justify-start">
              <Trophy className="h-7 w-7 text-amber-300" />
              <h1 className={`bg-gradient-to-r ${g.color} bg-clip-text text-4xl font-black text-transparent`}>{g.title}</h1>
            </motion.div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-1 text-violet-100/75">
              You got <b className="text-white">{stats.correct}</b> of <b className="text-white">{stats.total}</b> right. {g.sub}
            </motion.p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {tiles.map((t, k) => (
                <motion.div
                  key={t.label}
                  initial={{ opacity: 0, y: 30, rotateX: -40 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ delay: 0.7 + k * 0.1, type: "spring", stiffness: 150, damping: 16 }}
                  style={{ transformPerspective: 600 }}
                  className={`rounded-2xl p-3 ${t.cls}`}
                >
                  <t.icon className="h-4 w-4" />
                  <div className="mt-1 text-2xl font-black tabular-nums text-white">{t.value}</div>
                  <div className="text-xs opacity-80">{t.label}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        {stats.bySection.length > 1 && (
          <div className="relative mt-8">
            <div className="mb-3 text-sm font-bold uppercase tracking-widest text-violet-200/60">By topic (weakest first)</div>
            <div className="grid gap-x-8 gap-y-2.5 md:grid-cols-2">
              {stats.bySection.map(([name, s], k) => {
                const p = Math.round((s.c / s.t) * 100);
                return (
                  <div key={name}>
                    <div className="flex justify-between text-xs text-violet-100/80">
                      <span className="truncate pr-2">{name}</span>
                      <span className="tabular-nums">
                        {s.c}/{s.t}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${p}%` }}
                        transition={{ delay: 1 + k * 0.05, duration: 0.8, ease: "easeOut" }}
                        className={`h-full rounded-full ${p >= 75 ? "bg-emerald-400" : p >= 50 ? "bg-amber-400" : "bg-rose-500"}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="relative mt-8 flex flex-wrap justify-center gap-3 md:justify-start">
          {stats.wrong + stats.skipped > 0 && (
            <button onClick={onRetryWrong} className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-fuchsia-500 px-5 py-3 font-black text-white">
              <RotateCcw className="h-4 w-4" /> Retry the {stats.wrong + stats.skipped} I missed
            </button>
          )}
          <button onClick={onRetrySame} className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-5 py-3 font-bold text-white hover:bg-white/15">
            <Repeat className="h-4 w-4" /> Retake same test
          </button>
          <button onClick={onHome} className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-5 py-3 font-bold text-white hover:bg-white/15">
            <Home className="h-4 w-4" /> New test
          </button>
        </div>
      </div>

      {/* review */}
      <div className="mt-10">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-2xl font-black text-white">Review answers</h2>
          {(
            [
              ["all", `All ${stats.total}`],
              ["wrong", `Wrong ${stats.wrong}`],
              ["skipped", `Skipped ${stats.skipped}`],
              ["correct", `Correct ${stats.correct}`],
              ["flagged", `Flagged ${session.flagged.filter(Boolean).length}`],
            ] as [Filter, string][]
          ).map(([f, label]) => (
            <button key={f} onClick={() => { setFilter(f); setLimit(25); }} className="relative rounded-xl px-3 py-1.5 text-sm font-bold text-white">
              {filter === f && <motion.div layoutId="filter-pill" className="absolute inset-0 rounded-xl bg-violet-500/40 ring-1 ring-violet-300/50" />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {list.slice(0, limit).map(({ it, k, a }) => (
              <ReviewCard key={k} item={it} chosen={a} index={k} flagged={session.flagged[k]} />
            ))}
          </AnimatePresence>
          {list.length === 0 && <div className="glass rounded-2xl p-6 text-center text-violet-200/60">Nothing here.</div>}
          {list.length > limit && (
            <button onClick={() => setLimit((l) => l + 25)} className="w-full rounded-2xl bg-white/5 py-3 font-bold text-violet-100 hover:bg-white/10">
              Show more ({list.length - limit} left)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
