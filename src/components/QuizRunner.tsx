"use client";

import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, CheckCircle2, Flag, Grid3x3, Lightbulb, LogOut, Timer, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration, isAnswered, isCorrect, letterFor, type TestSession } from "@/lib/quiz";
import { sfx } from "@/lib/sound";
import { kindHint, OptionsBlock, PassagePanel, RichStem } from "./QuestionView";

export default function QuizRunner({
  session,
  onChange,
  onFinish,
  onExit,
}: {
  session: TestSession;
  onChange: (s: TestSession) => void;
  onFinish: (s: TestSession) => void;
  onExit: (s: TestSession) => void;
}) {
  const i = session.current;
  const item = session.items[i];
  const chosen = session.answers[i];
  const practice = session.mode === "practice";
  const checked = session.checked[i];
  const total = session.items.length;

  const [dir, setDir] = useState(1);
  const [showNav, setShowNav] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [ag, setAg] = useState({ i: 0, g: 0 });
  const activeGroup = ag.i === i ? ag.g : 0;
  const setActiveGroup = useCallback((g: number) => setAg({ i, g }), [i]);
  const [cardShake, setCardShake] = useState(0);
  // ---- timer -------------------------------------------------------------
  // segStart: when the current un-saved time segment began; elapsed = saved + (now - segStart)
  const [clock, setClock] = useState(() => ({ segStart: Date.now(), now: Date.now() }));
  const timeUp = useRef<() => void>(() => {});
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now();
      setClock((c) => ({ ...c, now: n }));
      timeUp.current();
    }, 500);
    return () => clearInterval(t);
  }, []);
  const elapsed = session.elapsedMs + Math.max(0, clock.now - clock.segStart);
  const withTime = useCallback(
    (s: TestSession): TestSession => {
      const n = Date.now();
      const add = n - clock.segStart;
      setClock({ segStart: n, now: n });
      return { ...s, elapsedMs: s.elapsedMs + add };
    },
    [clock.segStart],
  );
  const remaining = session.timeLimitSec ? session.timeLimitSec * 1000 - elapsed : null;

  const finish = useCallback(() => onFinish(withTime({ ...session, finishedAt: Date.now() })), [onFinish, session, withTime]);

  useEffect(() => {
    timeUp.current = () => {
      if (session.timeLimitSec && session.elapsedMs + (Date.now() - clock.segStart) >= session.timeLimitSec * 1000) finish();
    };
  }, [session, clock.segStart, finish]);


  // ---- actions ------------------------------------------------------------
  const go = useCallback(
    (to: number) => {
      if (to < 0 || to >= total) return;
      setDir(to > i ? 1 : -1);
      sfx.click();
      onChange(withTime({ ...session, current: to }));
    },
    [i, total, onChange, session, withTime],
  );

  const choose = useCallback(
    (g: number, orig: number) => {
      if (practice && checked) return;
      const q = item.q;
      const next = (chosen ?? q.groups.map(() => [])).map((a) => a.slice());
      if (q.kind === "multi") {
        const need = q.answer?.[0].length ?? 2;
        if (next[g].includes(orig)) next[g] = next[g].filter((x) => x !== orig);
        else {
          next[g].push(orig);
          if (next[g].length > need) next[g].shift();
        }
      } else {
        next[g] = [orig];
        if (q.groups.length > 1 && g < q.groups.length - 1) setActiveGroup(g + 1);
      }
      sfx.select();
      const answers = session.answers.slice();
      answers[i] = next;
      onChange({ ...session, answers });
    },
    [practice, checked, item, chosen, session, i, onChange, setActiveGroup],
  );

  const check = useCallback(
    (origin?: { x: number; y: number }) => {
      if (!isAnswered(item, chosen)) return;
      const ok = isCorrect(item.q, chosen);
      const checkedArr = session.checked.slice();
      checkedArr[i] = true;
      onChange(withTime({ ...session, checked: checkedArr }));
      if (ok) {
        sfx.correct();
        void confetti({
          particleCount: 70,
          spread: 75,
          startVelocity: 38,
          origin: origin ?? { x: 0.5, y: 0.6 },
          colors: ["#22e3ff", "#8b5cf6", "#f472b6", "#a3ff5c"],
          scalar: 0.9,
        });
      } else {
        sfx.wrong();
        setCardShake((k) => k + 1);
      }
    },
    [item, chosen, session, i, onChange, withTime],
  );

  const primary = useCallback(
    (e?: { clientX: number; clientY: number }) => {
      const origin = e ? { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight } : undefined;
      if (practice && !checked) return check(origin);
      if (i < total - 1) return go(i + 1);
      const unanswered = session.answers.filter((a, k) => !isAnswered(session.items[k], a)).length;
      if (unanswered) setConfirmFinish(true);
      else finish();
    },
    [practice, checked, check, i, total, go, session, finish],
  );

  // ---- keyboard -----------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmFinish || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      const g = Math.min(activeGroup, item.q.groups.length - 1);
      let display = -1;
      if (/^[a-j]$/.test(k)) display = k.charCodeAt(0) - 97;
      else if (/^[1-9]$/.test(k)) display = +k - 1;
      if (display >= 0 && display < item.order[g].length) {
        e.preventDefault();
        choose(g, item.order[g][display]);
      } else if (e.key === "Enter") {
        e.preventDefault();
        primary();
      } else if (e.key === "ArrowRight") go(i + 1);
      else if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeGroup, item, choose, primary, go, i, confirmFinish]);

  const answeredCount = session.answers.filter((a, k) => isAnswered(session.items[k], a)).length;
  const progress = (answeredCount / total) * 100;
  const hint = kindHint(item);
  const reveal = practice && checked;
  const correctNow = reveal && isCorrect(item.q, chosen);

  const primaryLabel = practice && !checked ? "Check answer" : i < total - 1 ? "Next" : "Finish test";
  const primaryDisabled = practice && !checked ? !isAnswered(item, chosen) : false;

  return (
    <div className="mx-auto w-full max-w-4xl">
      {/* top bar */}
      <div className="glass sticky top-3 z-30 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-3">
          <button onClick={() => onExit(withTime(session))} className="rounded-xl bg-white/5 p-2 text-violet-100 hover:bg-white/10" title="Save & exit">
            <LogOut className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-white">{session.title}</div>
            <div className="text-xs text-violet-200/60">
              {practice ? "Practice mode" : "Exam mode"} · {answeredCount}/{total} answered
            </div>
          </div>
          <div
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm tabular-nums ${remaining !== null && remaining < 60000 ? "animate-pulse bg-rose-500/20 text-rose-200" : "bg-white/5 text-cyan-100"}`}
          >
            <Timer className="h-4 w-4" />
            {remaining !== null ? formatDuration(remaining) : formatDuration(elapsed)}
          </div>
          <button onClick={() => setShowNav((v) => !v)} className={`rounded-xl p-2 ${showNav ? "bg-cyan-400/20 text-cyan-100" : "bg-white/5 text-violet-100 hover:bg-white/10"}`} title="All questions">
            <Grid3x3 className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-500 to-fuchsia-500"
            animate={{ width: `${progress}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
        </div>
        <AnimatePresence>
          {showNav && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="nice-scroll mt-3 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
                {session.items.map((it, k) => {
                  const ans = isAnswered(it, session.answers[k]);
                  const pr = practice && session.checked[k];
                  const ok = pr && isCorrect(it.q, session.answers[k]);
                  return (
                    <button
                      key={k}
                      onClick={() => go(k)}
                      className={`relative h-8 w-9 rounded-lg text-xs font-bold transition ${k === i ? "ring-2 ring-cyan-300" : ""} ${
                        pr ? (ok ? "bg-emerald-500/30 text-emerald-100" : "bg-rose-500/30 text-rose-100") : ans ? "bg-violet-500/40 text-white" : "bg-white/5 text-violet-200/60 hover:bg-white/10"
                      }`}
                    >
                      {k + 1}
                      {session.flagged[k] && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* question card */}
      <div className="perspective relative mt-6">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={i}
            custom={dir}
            initial={{ opacity: 0, rotateY: dir * 70, x: dir * 120, z: -200 }}
            animate={{ opacity: 1, rotateY: 0, x: 0, z: 0 }}
            exit={{ opacity: 0, rotateY: dir * -70, x: dir * -120, z: -200 }}
            transition={{ type: "spring", stiffness: 140, damping: 20 }}
            className="preserve-3d"
          >
            <motion.div
              key={cardShake}
              animate={cardShake ? { x: [0, -14, 14, -8, 8, 0], rotateZ: [0, -1, 1, 0] } : {}}
              transition={{ duration: 0.45 }}
              className={`glass-strong relative overflow-hidden rounded-3xl p-6 sm:p-8 ${reveal ? (correctNow ? "ring-2 ring-emerald-400/60" : "ring-2 ring-rose-500/50") : ""}`}
            >
              <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-violet-600/20 blur-3xl" />
              <div className="relative">
                <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-3 py-1 font-black text-white">
                    Q {i + 1} / {total}
                  </span>
                  <span data-section className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-violet-100/80">{item.q.section}</span>
                  <span className="hidden rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-violet-200/60 sm:inline">{item.bankName}</span>
                  <div className="flex-1" />
                  <button
                    onClick={() => {
                      const flagged = session.flagged.slice();
                      flagged[i] = !flagged[i];
                      onChange({ ...session, flagged });
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition ${session.flagged[i] ? "bg-amber-400/20 text-amber-200" : "bg-white/5 text-violet-200/60 hover:text-white"}`}
                  >
                    <Flag className="h-3.5 w-3.5" /> {session.flagged[i] ? "Flagged" : "Flag"}
                  </button>
                </div>

                {item.q.passage && <PassagePanel title={item.q.passage.title} text={item.q.passage.text} />}

                <h2 className="text-xl font-bold leading-relaxed text-white sm:text-2xl">
                  <RichStem text={item.q.stem} />
                </h2>
                {hint && <div className="mt-2 inline-flex rounded-lg bg-fuchsia-500/15 px-2.5 py-1 text-xs font-semibold text-fuchsia-200">{hint}</div>}

                <div className="mt-6">
                  <OptionsBlock item={item} chosen={chosen} reveal={reveal} activeGroup={activeGroup} onChoose={(g, o) => choose(g, o)} />
                </div>

                <AnimatePresence>
                  {reveal && (
                    <motion.div
                      ref={(el) => {
                        if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "nearest" }), 250);
                      }}
                      initial={{ opacity: 0, y: 20, rotateX: -30 }}
                      animate={{ opacity: 1, y: 0, rotateX: 0 }}
                      className={`mt-6 rounded-2xl border p-4 ${correctNow ? "border-emerald-400/40 bg-emerald-400/10" : "border-rose-400/40 bg-rose-500/10"}`}
                    >
                      <div className={`flex items-center gap-2 text-base font-black ${correctNow ? "text-emerald-200" : "text-rose-200"}`}>
                        {correctNow ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                        {correctNow ? "Correct! Well done." : "Not quite."}
                        {!correctNow && item.q.answer && (
                          <span className="font-semibold text-white">
                            Correct answer: {item.q.answer.map((a, g) => a.map((o) => letterFor(item, g, o)).join(" & ")).join(", ")}
                            {item.q.answerText ? ` (${item.q.answerText})` : ""}
                          </span>
                        )}
                      </div>
                      {item.q.explanation && (
                        <div className="mt-2 flex gap-2 text-sm leading-relaxed text-violet-50/90">
                          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                          <span>
                            {item.q.tags?.length ? <b className="mr-1 text-amber-200">[{item.q.tags.join(", ")}]</b> : null}
                            {item.q.explanation}
                          </span>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* bottom controls */}
      <div className="mt-6 flex items-center gap-3">
        <button
          onClick={() => go(i - 1)}
          disabled={i === 0}
          className="inline-flex items-center gap-2 rounded-2xl bg-white/5 px-4 py-3 text-sm font-bold text-violet-100 transition hover:bg-white/10 disabled:opacity-30"
        >
          <ArrowLeft className="h-4 w-4" /> Prev
        </button>
        <div className="hidden flex-1 text-center text-xs text-violet-200/50 sm:block">
          Keys: <b>A–F</b> or <b>1–6</b> to choose · <b>Enter</b> {practice ? "to check / next" : "for next"} · <b>← →</b> to move
        </div>
        <div className="flex-1 sm:hidden" />
        {i < total - 1 && (
          <button onClick={() => setConfirmFinish(true)} className="rounded-2xl bg-white/5 px-4 py-3 text-sm font-bold text-violet-100 hover:bg-white/10">
            Finish
          </button>
        )}
        <button
          onClick={(e) => primary(e)}
          disabled={primaryDisabled}
          className="btn-3d inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 px-6 py-3 text-sm font-black text-white"
        >
          {primaryLabel} <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* finish confirm */}
      <AnimatePresence>
        {confirmFinish && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.8, rotateX: 30, opacity: 0 }}
              animate={{ scale: 1, rotateX: 0, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              style={{ transformPerspective: 900 }}
              className="glass-strong w-full max-w-md rounded-3xl p-6 text-center"
            >
              <div className="text-xl font-black text-white">Finish the test?</div>
              <p className="mt-2 text-sm text-violet-200/70">
                {total - answeredCount > 0 ? (
                  <>
                    You have <b className="text-amber-300">{total - answeredCount}</b> unanswered question{total - answeredCount === 1 ? "" : "s"}. They will count as wrong.
                  </>
                ) : (
                  "All questions are answered."
                )}
              </p>
              <div className="mt-6 flex gap-3">
                <button onClick={() => setConfirmFinish(false)} className="flex-1 rounded-2xl bg-white/5 py-3 font-bold text-violet-100 hover:bg-white/10">
                  Keep going
                </button>
                <button
                  onClick={() => {
                    setConfirmFinish(false);
                    finish();
                  }}
                  className="btn-3d flex-1 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 py-3 font-black text-white"
                >
                  Finish & mark
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
