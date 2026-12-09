"use client";

import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, CheckCircle2, Flag, Grid3x3, Lightbulb, LogOut, Settings2, Square, Timer, Volume2, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration, isAnswered, isCorrect, letterFor, type TestSession } from "@/lib/quiz";
import { answerScript, explanationScript, questionScript } from "@/lib/speech";
import { sfx } from "@/lib/sound";
import { isCancel, tts } from "@/lib/tts";
import { usePrefs, useTtsState, VoiceSettings } from "./prefs";
import { kindHint, OptionsBlock, PassagePanel, RichStem } from "./QuestionView";

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  const { prefs, update } = usePrefs();
  const ttsState = useTtsState();

  const [dir, setDir] = useState(1);
  const [showNav, setShowNav] = useState(false);
  const [showVoice, setShowVoice] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [ag, setAg] = useState({ i: 0, g: 0 });
  const activeGroup = ag.i === i ? ag.g : 0;
  const setActiveGroup = useCallback((g: number) => setAg({ i, g }), [i]);
  const [cardShake, setCardShake] = useState(0);

  // ---- timer -------------------------------------------------------------
  const [clock, setClock] = useState(() => ({ segStart: Date.now(), now: Date.now() }));
  const timeUp = useRef<() => void>(() => {});
  useEffect(() => {
    const t = setInterval(() => {
      setClock((c) => ({ ...c, now: Date.now() }));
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
  const finish = useCallback(() => {
    tts.stop();
    onFinish(withTime({ ...session, finishedAt: Date.now() }));
  }, [onFinish, session, withTime]);
  useEffect(() => {
    timeUp.current = () => {
      if (session.timeLimitSec && session.elapsedMs + (Date.now() - clock.segStart) >= session.timeLimitSec * 1000) finish();
    };
  }, [session, clock.segStart, finish]);

  // ---- read aloud ----------------------------------------------------------
  const say = useCallback(
    (text: string) => {
      tts.speak(text, { engine: prefs.engine, voice: prefs.engine === "kokoro" ? prefs.kokoroVoice : prefs.voice, rate: prefs.rate }).catch((e) => {
        if (!isCancel(e)) console.warn(e);
      });
    },
    [prefs.engine, prefs.kokoroVoice, prefs.voice, prefs.rate],
  );
  const readQuestion = useCallback(() => say(questionScript(item, i + 1)), [say, item, i]);
  useEffect(() => {
    if (prefs.autoRead) readQuestion();
    else tts.stop();
    // read when the question changes or auto-read is switched on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, prefs.autoRead]);
  useEffect(() => () => tts.stop(), []);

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
        if (!reduceMotion())
          void confetti({ particleCount: 60, spread: 70, startVelocity: 32, origin: origin ?? { x: 0.5, y: 0.6 }, colors: ["#c6f24e", "#f4f4f5", "#4ade80"], scalar: 0.85, disableForReducedMotion: true });
      } else {
        sfx.wrong();
        setCardShake((k) => k + 1);
      }
      if (prefs.autoRead) say(`${ok ? "Correct." : "Not quite."} ${answerScript(item.q, (g, o) => letterFor(item, g, o))} ${explanationScript(item.q)}`);
    },
    [item, chosen, session, i, onChange, withTime, prefs.autoRead, say],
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
      if (/^[a-j]$/.test(k) && k !== "r") display = k.charCodeAt(0) - 97;
      else if (/^[1-9]$/.test(k)) display = +k - 1;
      if (display >= 0 && display < item.order[g].length) {
        e.preventDefault();
        choose(g, item.order[g][display]);
      } else if (k === "r") readQuestion();
      else if (e.key === "Enter") {
        e.preventDefault();
        primary();
      } else if (e.key === "ArrowRight") go(i + 1);
      else if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeGroup, item, choose, primary, go, i, confirmFinish, readQuestion]);

  const answeredCount = session.answers.filter((a, k) => isAnswered(session.items[k], a)).length;
  const hint = kindHint(item);
  const reveal = practice && checked;
  const correctNow = reveal && isCorrect(item.q, chosen);
  const primaryLabel = practice && !checked ? "Check answer" : i < total - 1 ? "Next" : "Finish test";
  const primaryDisabled = practice && !checked ? !isAnswered(item, chosen) : false;

  return (
    <div className="mx-auto w-full max-w-3xl xl:max-w-4xl">
      {/* status bar */}
      <div className="panel sticky top-[72px] z-30 rounded-2xl px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2">
          <button onClick={() => { tts.stop(); onExit(withTime(session)); }} className="group flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink" aria-label="Save and leave the test">
            <LogOut className="ico-nudge-l h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{session.title}</div>
            <div className="text-xs text-faint">
              {practice ? "Practice" : "Exam"} · {answeredCount} of {total} answered
            </div>
          </div>
          <div
            className={`flex h-10 items-center gap-1.5 rounded-xl px-3 font-mono text-sm tabular-nums ${remaining !== null && remaining < 60000 ? "bg-bad-soft text-bad" : "bg-surface-2 text-ink"}`}
            aria-label={remaining !== null ? `Time left ${formatDuration(remaining)}` : `Time ${formatDuration(elapsed)}`}
          >
            <Timer className="h-4 w-4 text-muted" />
            {remaining !== null ? formatDuration(remaining) : formatDuration(elapsed)}
          </div>
          <button onClick={() => { setShowVoice((v) => !v); setShowNav(false); }} aria-expanded={showVoice} className={`group flex h-10 w-10 items-center justify-center rounded-xl ${showVoice ? "bg-surface-3 text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"}`} aria-label="Read-aloud settings">
            <Settings2 className="ico-spin h-4 w-4" />
          </button>
          <button onClick={() => { setShowNav((v) => !v); setShowVoice(false); }} aria-expanded={showNav} className={`group flex h-10 w-10 items-center justify-center rounded-xl ${showNav ? "bg-surface-3 text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"}`} aria-label="Show all questions">
            <Grid3x3 className="ico-pop h-4 w-4" />
          </button>
        </div>
        <div className="mt-2.5 flex gap-[3px]" aria-hidden>
          {session.items.length <= 60 ? (
            session.items.map((it, k) => {
              const ans = isAnswered(it, session.answers[k]);
              const pr = practice && session.checked[k];
              const ok = pr && isCorrect(it.q, session.answers[k]);
              return (
                <div
                  key={k}
                  className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${k === i ? "bg-ink" : pr ? (ok ? "bg-ok" : "bg-bad") : ans ? "bg-accent" : "bg-surface-3"}`}
                />
              );
            })
          ) : (
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
              <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${(answeredCount / total) * 100}%` }} />
            </div>
          )}
        </div>

        <AnimatePresence>
          {showVoice && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-3 border-t border-line pt-3">
                <button role="switch" aria-checked={prefs.autoRead} onClick={() => update({ autoRead: !prefs.autoRead })} className="mb-3 flex w-full items-center justify-between rounded-xl bg-surface-2 px-3 py-2.5 text-left">
                  <span>
                    <span className="block text-sm font-medium">Read each question aloud</span>
                    <span className="block text-xs text-faint">Question and options when it opens; the answer after you check it</span>
                  </span>
                  <span className={`relative h-6 w-10 shrink-0 rounded-full ${prefs.autoRead ? "bg-accent" : "bg-surface-3"}`}>
                    <span className={`absolute top-1 h-4 w-4 rounded-full transition-[left] ${prefs.autoRead ? "left-5 bg-accent-ink" : "left-1 bg-muted"}`} />
                  </span>
                </button>
                <VoiceSettings compact />
              </div>
            </motion.div>
          )}
          {showNav && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="nice-scroll mt-3 grid max-h-52 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 overflow-y-auto border-t border-line pt-3">
                {session.items.map((it, k) => {
                  const ans = isAnswered(it, session.answers[k]);
                  const pr = practice && session.checked[k];
                  const ok = pr && isCorrect(it.q, session.answers[k]);
                  const status = pr ? (ok ? "correct" : "wrong") : ans ? "answered" : "not answered";
                  return (
                    <button
                      key={k}
                      onClick={() => go(k)}
                      aria-label={`Question ${k + 1}, ${status}${session.flagged[k] ? ", flagged" : ""}`}
                      aria-current={k === i ? "step" : undefined}
                      className={`relative h-10 rounded-lg text-sm font-medium transition-colors ${k === i ? "ring-2 ring-ink" : ""} ${
                        pr ? (ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad") : ans ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted hover:text-ink"
                      }`}
                    >
                      {k + 1}
                      {session.flagged[k] && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-warn" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* question card */}
      <div className="relative mt-5" style={{ perspective: 1400 }}>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={i}
            initial={{ opacity: 0, rotateY: dir * 16, x: dir * 48 }}
            animate={{ opacity: 1, rotateY: 0, x: 0 }}
            exit={{ opacity: 0, rotateY: dir * -12, x: dir * -32, transition: { duration: 0.16 } }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            style={{ transformStyle: "preserve-3d" }}
          >
            <motion.div
              key={cardShake}
              animate={cardShake ? { x: [0, -10, 10, -5, 5, 0] } : {}}
              transition={{ duration: 0.4 }}
              className={`panel rounded-2xl p-5 sm:p-7 ${reveal ? (correctNow ? "border-ok/40" : "border-bad/40") : ""}`}
            >
              <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-md bg-ink px-2 py-1 font-semibold text-bg">
                  {i + 1}
                  <span className="opacity-60"> / {total}</span>
                </span>
                <span data-section className="rounded-md border border-line px-2 py-1 text-muted">
                  {item.q.section}
                </span>
                <span className="hidden truncate text-faint sm:inline">{item.bankName}</span>
                <div className="flex-1" />
                <button
                  onClick={() => (ttsState.speaking ? tts.stop() : readQuestion())}
                  className={`group inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-medium transition-colors ${ttsState.speaking ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
                  aria-label={ttsState.speaking ? "Stop reading" : "Read question aloud"}
                >
                  {ttsState.speaking ? (
                    <>
                      <span className="eq flex h-4 items-center" aria-hidden>
                        <span />
                        <span />
                        <span />
                      </span>
                      <Square className="h-3 w-3 fill-current" />
                    </>
                  ) : (
                    <>
                      <Volume2 className="ico-wiggle h-4 w-4" /> Read
                    </>
                  )}
                </button>
                <button
                  onClick={() => {
                    const flagged = session.flagged.slice();
                    flagged[i] = !flagged[i];
                    onChange({ ...session, flagged });
                  }}
                  aria-pressed={session.flagged[i]}
                  className={`group inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-medium transition-colors ${session.flagged[i] ? "bg-warn-soft text-warn" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
                >
                  <Flag className="ico-wiggle h-3.5 w-3.5" /> {session.flagged[i] ? "Flagged" : "Flag"}
                </button>
              </div>

              {item.q.passage && (
                <PassagePanel
                  title={item.q.passage.title}
                  text={item.q.passage.text}
                  action={
                    <button onClick={() => say(item.q.passage!.text)} className="group mr-2 flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink" aria-label="Read the passage aloud">
                      <Volume2 className="ico-wiggle h-4 w-4" />
                    </button>
                  }
                />
              )}

              <h2 className="text-lg font-medium leading-relaxed sm:text-xl">
                <RichStem text={item.q.stem} />
              </h2>
              {hint && <p className="mt-2 text-sm text-accent">{hint}</p>}

              <div className="mt-5">
                <OptionsBlock item={item} chosen={chosen} reveal={reveal} activeGroup={activeGroup} onChoose={choose} />
              </div>

              <AnimatePresence>
                {reveal && (
                  <motion.div
                    ref={(el) => {
                      if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "nearest" }), 200);
                    }}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`mt-5 rounded-xl border p-4 ${correctNow ? "border-ok/30 bg-ok-soft" : "border-bad/30 bg-bad-soft"}`}
                    role="status"
                  >
                    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold ${correctNow ? "text-ok" : "text-bad"}`}>
                      {correctNow ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                      {correctNow ? "Correct" : "Not quite"}
                      {!correctNow && item.q.answer && (
                        <span className="font-normal text-ink">
                          · Answer {item.q.answer.map((a, g) => a.map((o) => letterFor(item, g, o)).join(" & ")).join(", ")}
                          {item.q.answerText ? ` (${item.q.answerText})` : ""}
                        </span>
                      )}
                    </div>
                    {item.q.explanation && (
                      <p className="mt-2 flex gap-2 text-sm leading-relaxed text-muted">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                        <span>
                          {item.q.tags?.length ? <b className="mr-1 font-mono text-xs text-warn">{item.q.tags.join(", ")}</b> : null}
                          {item.q.explanation}
                        </span>
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* controls */}
      <div className="mt-5 flex items-center gap-2">
        <button onClick={() => go(i - 1)} disabled={i === 0} className="group btn-ghost inline-flex min-h-12 items-center gap-2 rounded-xl px-4 text-sm font-medium" aria-label="Previous question">
          <ArrowLeft className="ico-nudge-l h-4 w-4" /> <span className="hidden sm:inline">Previous</span>
        </button>
        <p className="hidden flex-1 text-center text-xs text-faint md:block">
          <kbd className="font-mono">A–F</kbd> choose · <kbd className="font-mono">Enter</kbd> {practice ? "check / next" : "next"} · <kbd className="font-mono">R</kbd> read aloud
        </p>
        <div className="flex-1 md:hidden" />
        {i < total - 1 && (
          <button onClick={() => setConfirmFinish(true)} className="btn-ghost min-h-12 rounded-xl px-4 text-sm font-medium">
            Finish
          </button>
        )}
        <button onClick={(e) => primary(e)} disabled={primaryDisabled} className="group btn-primary inline-flex min-h-12 items-center gap-2 rounded-xl px-5 text-sm font-semibold">
          {primaryLabel} <ArrowRight className="ico-nudge h-4 w-4" />
        </button>
      </div>

      {/* finish confirm */}
      <AnimatePresence>
        {confirmFinish && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center" onClick={() => setConfirmFinish(false)}>
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="finish-title"
              initial={{ y: 24, scale: 0.97, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 16, opacity: 0, transition: { duration: 0.15 } }}
              onClick={(e) => e.stopPropagation()}
              className="panel w-full max-w-md rounded-2xl p-6"
            >
              <h3 id="finish-title" className="text-lg font-semibold">
                Finish and see your score?
              </h3>
              <p className="mt-2 text-sm text-muted">
                {total - answeredCount > 0 ? (
                  <>
                    <b className="text-warn">{total - answeredCount}</b> question{total - answeredCount === 1 ? " is" : "s are"} not answered yet. They count as wrong.
                  </>
                ) : (
                  "Every question is answered."
                )}
              </p>
              <div className="mt-6 flex gap-2">
                <button autoFocus onClick={() => setConfirmFinish(false)} className="btn-ghost min-h-11 flex-1 rounded-xl text-sm font-medium">
                  Keep going
                </button>
                <button
                  onClick={() => {
                    setConfirmFinish(false);
                    finish();
                  }}
                  className="btn-primary min-h-11 flex-1 rounded-xl text-sm font-semibold"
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
