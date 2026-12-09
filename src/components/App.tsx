"use client";

import { AnimatePresence, motion, MotionConfig, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { AlertTriangle, Clock, FileSearch, Headphones, PenLine, PlayCircle, Upload, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Bank } from "@/lib/types";
import { buildTest, formatDuration, isAnswered, isCorrect, shuffle, type AttemptSummary, type PoolItem, type TestItem, type TestSession } from "@/lib/quiz";
import { addSeen, clearSeenFor, deleteBank, getSeen, loadBanks, loadHistory, loadSession, pushHistory, saveBank, saveSession } from "@/lib/storage";
import { sfx } from "@/lib/sound";
import { tts } from "@/lib/tts";
import BrowseModal from "./BrowseModal";
import Library, { type TestConfig } from "./Library";
import ListenMode from "./ListenMode";
import Navbar, { LogoMark, type NavTarget } from "./Navbar";
import { PrefsProvider } from "./prefs";
import QuizRunner from "./QuizRunner";
import Results from "./Results";
import UploadStage from "./UploadStage";
import { Reveal, ScrollProgressBar, ScrollRise, SectionTitle } from "./motion";

type View = "home" | "quiz" | "results" | "listen";
interface Toast {
  id: number;
  text: string;
  kind: "error" | "info";
}

function newSession(items: TestItem[], mode: TestSession["mode"], title: string, timeLimitSec?: number): TestSession {
  return {
    id: Math.random().toString(36).slice(2),
    mode,
    items,
    answers: items.map(() => null),
    checked: items.map(() => false),
    flagged: items.map(() => false),
    current: 0,
    startedAt: Date.now(),
    elapsedMs: 0,
    timeLimitSec,
    title,
  };
}

const STEPS = [
  { icon: Upload, title: "Drop in your PDFs", text: "Any MCQ book or AI-generated question set. Several at once is fine." },
  { icon: FileSearch, title: "Answers found for you", text: "Covers and guides are skipped. Options, answers, keys and explanations are picked up." },
  { icon: PenLine, title: "Test yourself", text: "Mixed questions from every topic, marked at the end with the reason for each miss." },
  { icon: Headphones, title: "Or just listen", text: "Questions and their correct answers read aloud by a natural AI voice." },
];

function StepCard({ step, i, progress }: { step: (typeof STEPS)[number]; i: number; progress: MotionValue<number> }) {
  // each card owns a slice of the scroll range, so they arrive one after another
  const start = i * 0.16;
  const end = start + 0.42;
  const rotateX = useTransform(progress, [start, end], [-72, 0]);
  const y = useTransform(progress, [start, end], [90, 0]);
  const opacity = useTransform(progress, [start, start + 0.22], [0, 1]);
  const lit = useTransform(progress, [end - 0.05, end + 0.08], [0, 1]);
  const iconColor = useTransform(lit, [0, 1], ["#a1a1aa", "#0d1203"]);
  const reduce = useReducedMotion();
  return (
    <motion.li style={reduce ? undefined : { rotateX, y, opacity, transformPerspective: 1200, transformOrigin: "50% 0%" }} className="min-w-0">
      <div className="panel card-hover group relative h-full overflow-hidden rounded-2xl p-6 sm:p-7">
        <span aria-hidden className="pointer-events-none absolute -right-3 -top-6 font-mono text-[7rem] font-semibold leading-none text-white/[0.03] transition-colors duration-500 group-hover:text-accent/[0.1]">
          {i + 1}
        </span>
        <div className="relative flex items-center gap-3">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-surface-3 text-muted">
            <motion.span aria-hidden className="absolute inset-0 rounded-xl bg-accent" style={{ opacity: reduce ? 1 : lit }} />
            <motion.span className="relative" style={{ color: reduce ? "#0d1203" : iconColor }}>
              <step.icon className="ico-pop h-5 w-5" aria-hidden />
            </motion.span>
          </span>
          <span className="font-mono text-xs text-faint">Step 0{i + 1}</span>
        </div>
        <h3 className="mt-6 text-lg font-semibold">{step.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted">{step.text}</p>
      </div>
    </motion.li>
  );
}

/* scroll-driven story: the four steps turn up one by one and a line fills across them */
function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.95", "end 0.6"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 });
  return (
    <section aria-labelledby="how-title" className="py-20 sm:py-28">
      <SectionTitle id="how-title" eyebrow="How it works" title="From PDF to" accent="practice in seconds" />
      <div ref={ref} className="relative">
        <div aria-hidden className="absolute left-0 right-0 top-[-22px] hidden h-px bg-line xl:block">
          <motion.div className="h-full origin-left bg-accent" style={{ scaleX: reduce ? 1 : progress }} />
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">
          {STEPS.map((s, i) => (
            <StepCard key={s.title} step={s} i={i} progress={progress} />
          ))}
        </ol>
      </div>
    </section>
  );
}

/* three ways to use the same questions, each with a small live-looking preview */
function Modes() {
  const cards = [
    {
      title: "Exam mode",
      text: "Answer everything first. Then a score, a topic-by-topic breakdown, and the reason behind every miss.",
      preview: (
        <div className="space-y-2">
          {["Islamabad", "Karachi", "Lahore", "Quetta"].map((o, k) => (
            <div key={o} className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm ${k === 0 ? "border-accent bg-accent-soft" : "border-line bg-surface-2"}`}>
              <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${k === 0 ? "bg-accent text-accent-ink" : "bg-surface-3 text-muted"}`}>{"ABCD"[k]}</span>
              {o}
            </div>
          ))}
        </div>
      ),
    },
    {
      title: "Practice mode",
      text: "Instant right or wrong after each question, with the explanation from the book right there.",
      preview: (
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 rounded-lg border border-bad/60 bg-bad-soft px-3 py-2 text-sm">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-bad text-[11px] font-semibold text-bg">✕</span> 1/4
          </div>
          <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-ok/60 px-3 py-2 text-sm">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ok-soft text-[11px] font-semibold text-ok">A</span> 1/2
            <span className="ml-auto text-xs text-ok">Correct answer</span>
          </div>
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">A fair coin has two equal outcomes, so one head out of two.</p>
        </div>
      ),
    },
    {
      title: "Listen & learn",
      text: "Questions and only their correct answers, read aloud by a natural AI voice. Revise with your eyes closed.",
      preview: (
        <div className="flex h-full flex-col justify-between gap-4">
          <div className="flex h-16 items-end justify-center gap-1" aria-hidden>
            {Array.from({ length: 28 }).map((_, k) => (
              <motion.span
                key={k}
                className="w-1.5 rounded-full bg-accent/80"
                initial={{ height: 6 }}
                whileInView={{ height: [6, 10 + ((k * 37) % 46), 8, 14 + ((k * 23) % 40), 6] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: k * 0.04, ease: "easeInOut" }}
              />
            ))}
          </div>
          <div className="rounded-lg border border-accent/50 bg-accent-soft px-3 py-2 text-sm">
            <div className="text-[11px] font-medium uppercase tracking-wider text-accent">Correct answer</div>
            B. Mitochondria
          </div>
        </div>
      ),
    },
  ];
  return (
    <section aria-labelledby="modes-title" className="pb-20 sm:pb-28">
      <SectionTitle id="modes-title" eyebrow="Three ways to prepare" title="Test it, drill it," accent="or hear it" />
      <div className="grid gap-4 lg:grid-cols-3 xl:gap-6">
        {cards.map((c, i) => (
          <ScrollRise key={c.title} side={i === 0 ? -1 : i === 2 ? 1 : 0} tilt={i === 1 ? 34 : 22} distance={i === 1 ? 200 : 140}>
            <article className="panel card-hover group flex h-full flex-col rounded-3xl p-6 sm:p-7">
              <div className="min-h-[190px] rounded-2xl border border-line bg-bg/70 p-4 transition-transform duration-500 group-hover:scale-[1.02]">{c.preview}</div>
              <h3 className="mt-6 text-xl font-semibold">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{c.text}</p>
            </article>
          </ScrollRise>
        ))}
      </div>
    </section>
  );
}

function HistorySection({ history }: { history: AttemptSummary[] }) {
  const total = history.length;
  const avg = total ? Math.round(history.reduce((s, h) => s + (h.total ? h.correct / h.total : 0), 0) / total * 100) : 0;
  const best = total ? Math.max(...history.map((h) => (h.total ? Math.round((h.correct / h.total) * 100) : 0))) : 0;
  const answered = history.reduce((s, h) => s + h.total, 0);
  const time = history.reduce((s, h) => s + h.durationMs, 0);
  const stats = [
    { label: "Tests taken", value: total.toString() },
    { label: "Average score", value: `${avg}%` },
    { label: "Best score", value: `${best}%` },
    { label: "Questions answered", value: answered.toLocaleString() },
    { label: "Time practising", value: formatDuration(time) },
  ];
  return (
    <section id="history" className="scroll-mt-20 pt-24 sm:pt-32" aria-labelledby="history-title">
      <SectionTitle id="history-title" eyebrow="Progress" title="Recent" accent="attempts" />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_420px] xl:gap-8">
        <div className="min-w-0">
          {history.length === 0 ? (
            <Reveal from="up" className="panel rounded-2xl p-6 text-sm text-muted">
              Finished tests show up here with their score and time.
            </Reveal>
          ) : (
            <ul className="space-y-2">
              {history.slice(0, 10).map((h, i) => {
                const pct = h.total ? Math.round((h.correct / h.total) * 100) : 0;
                const tone = pct >= 75 ? "text-ok bg-ok-soft" : pct >= 50 ? "text-accent bg-accent-soft" : "text-bad bg-bad-soft";
                return (
                  <Reveal as="li" key={h.id} from="left" delay={Math.min(i, 6) * 0.06} duration={0.7}>
                  <div className="panel row-hover group flex items-center gap-4 rounded-xl px-4 py-3.5 sm:px-5">
                    <span className={`flex h-11 w-14 shrink-0 items-center justify-center rounded-lg text-sm font-semibold tabular-nums transition-transform duration-300 group-hover:scale-105 ${tone}`}>{pct}%</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{h.title}</span>
                      <span className="block text-xs text-faint">{new Date(h.date).toLocaleString()}</span>
                    </span>
                    <span className="hidden h-1.5 w-32 overflow-hidden rounded-full bg-surface-3 md:block" aria-hidden>
                      <span className={`block h-full rounded-full ${pct >= 75 ? "bg-ok" : pct >= 50 ? "bg-accent" : "bg-bad"}`} style={{ width: `${Math.max(pct, 3)}%` }} />
                    </span>
                    <span className="hidden shrink-0 text-right text-xs text-muted sm:block">
                      {h.correct}/{h.total} correct
                      <span className="mt-0.5 flex items-center justify-end gap-1 text-faint">
                        <Clock className="h-3 w-3" /> {formatDuration(h.durationMs)}
                      </span>
                    </span>
                  </div>
                  </Reveal>
                );
              })}
            </ul>
          )}
        </div>
        <ScrollRise side={1} tilt={24}>
          <div className="panel grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line">
            {stats.map((st, k) => (
              <div key={st.label} className={`bg-surface p-5 transition-colors duration-200 hover:bg-surface-2 ${k === stats.length - 1 ? "col-span-2" : ""}`}>
                <div className="text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{st.value}</div>
                <div className="mt-1 text-xs text-faint">{st.label}</div>
              </div>
            ))}
          </div>
        </ScrollRise>
      </div>
    </section>
  );
}

function AppInner() {
  const [mounted, setMounted] = useState(false);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [view, setView] = useState<View>("home");
  const [session, setSession] = useState<TestSession | null>(null);
  const [saved, setSaved] = useState<TestSession | null>(null);
  const [browse, setBrowse] = useState<Bank | null>(null);
  const [listenBank, setListenBank] = useState<string | undefined>();
  const [history, setHistory] = useState<AttemptSummary[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [spy, setSpy] = useState<NavTarget>("upload");
  const pendingScroll = useRef<string | null>(null);
  const sessionRef = useRef<TestSession | null>(null);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    void loadBanks().then((b) => {
      setBanks(b);
      setSaved(loadSession());
      setHistory(loadHistory());
      setMounted(true);
    });
  }, []);

  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 4000);
  }, []);

  /* ---------- navigation with browser back support ---------- */
  const goView = useCallback((v: View) => {
    setView((cur) => {
      if (cur !== v && v !== "home" && typeof window !== "undefined") window.history.pushState({ v }, "");
      return v;
    });
    window.scrollTo({ top: 0 });
  }, []);

  const leaveQuiz = useCallback(() => {
    const s = sessionRef.current;
    if (s && !s.finishedAt) {
      saveSession(s);
      setSaved(s);
    }
    tts.stop();
  }, []);

  useEffect(() => {
    const onPop = () => {
      setView((cur) => {
        if (cur === "quiz") leaveQuiz();
        return "home";
      });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [leaveQuiz]);

  useEffect(() => {
    if (view === "home" && pendingScroll.current) {
      const id = pendingScroll.current;
      pendingScroll.current = null;
      setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 60);
    }
  }, [view]);

  // scroll spy for nav highlight
  useEffect(() => {
    if (view !== "home" || !mounted) return;
    const ids: NavTarget[] = ["upload", "test", "history"];
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (vis) setSpy(vis.target.id as NavTarget);
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0, 0.2, 0.5] },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
    // the last section can't reach the middle of the screen, so treat "scrolled to the bottom" as History
    const onScroll = () => {
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 48) setSpy("history");
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [view, mounted, banks.length]);

  const navigate = (t: NavTarget) => {
    if (t === "listen") {
      if (view === "quiz") leaveQuiz();
      setListenBank(undefined);
      goView("listen");
      return;
    }
    if (view === "quiz") leaveQuiz();
    if (view !== "home") {
      pendingScroll.current = t;
      setView("home");
    } else document.getElementById(t)?.scrollIntoView({ behavior: "smooth" });
  };

  /* ---------- banks ---------- */
  const addBank = useCallback(
    (b: Bank) => {
      setBanks((list) => [...list, b]);
      void saveBank(b).catch(() => toast("Could not save this PDF in the browser (storage full?). It stays until you reload.", "error"));
      toast(`${b.name}: ${b.stats.detected} questions in ${b.sections.length} topics${b.stats.withoutAnswer ? `, ${b.stats.withoutAnswer} without an answer` : ""}.`);
    },
    [toast],
  );

  /* ---------- tests ---------- */
  const start = (cfg: TestConfig) => {
    const pool: PoolItem[] = [];
    const used: string[] = [];
    for (const b of banks) {
      if (!cfg.bankIds.includes(b.id)) continue;
      const secs = new Set(cfg.sections[b.id] ?? []);
      const qs = b.questions.filter((q) => secs.has(q.section));
      if (qs.length) used.push(b.name);
      qs.forEach((q) => pool.push({ q, bankName: b.name }));
    }
    const items = buildTest(pool, { count: cfg.count, shuffleOptions: cfg.shuffleOptions, preferUnseen: cfg.preferUnseen, seen: getSeen() });
    if (!items.length) return toast("No questions match your selection.", "error");
    const title = `${items.length} questions · ${used.length > 2 ? `${used.length} PDFs` : used.join(" + ")}`;
    const s = newSession(items, cfg.mode, title, cfg.timeLimitMin ? cfg.timeLimitMin * 60 : undefined);
    sfx.click();
    setSession(s);
    saveSession(s);
    setSaved(null);
    goView("quiz");
  };

  const change = (s: TestSession) => {
    setSession(s);
    saveSession(s);
  };

  const finish = (s: TestSession) => {
    setSession(s);
    saveSession(null);
    setSaved(null);
    addSeen(s.items.map((i) => i.q.id));
    const correct = s.items.filter((it, k) => isCorrect(it.q, s.answers[k])).length;
    pushHistory({ id: s.id, title: s.title, date: Date.now(), total: s.items.length, correct, durationMs: s.elapsedMs });
    setHistory(loadHistory());
    goView("results");
  };

  const exit = (s: TestSession) => {
    saveSession(s);
    setSaved(s);
    setSession(null);
    setView("home");
    window.scrollTo({ top: 0 });
  };

  const restartWith = (items: TestItem[], label: string) => {
    if (!session) return;
    const s = newSession(shuffle(items), session.mode, `${label} · ${items.length} questions`, session.timeLimitSec);
    setSession(s);
    saveSession(s);
    goView("quiz");
  };

  const activeNav: NavTarget | null = view === "listen" ? "listen" : view === "home" ? spy : null;

  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only z-[80] rounded-lg bg-accent px-3 py-2 text-accent-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <div aria-hidden className="paper-dots pointer-events-none fixed inset-x-0 top-0 -z-10 h-[90vh]" />
      {view === "home" && <ScrollProgressBar />}
      <div className="flex min-h-dvh flex-col">
      <Navbar active={activeNav} onNavigate={navigate} inTest={view === "quiz"} />

      <main id="main" className="shell flex-1 overflow-x-clip pb-16 pt-4">
        <AnimatePresence mode="wait">
          {view === "home" && (
            <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
              <AnimatePresence>
                {saved && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="panel mt-2 flex flex-wrap items-center gap-3 rounded-2xl p-3 sm:p-4" role="region" aria-label="Unfinished test">
                      <PlayCircle className="h-6 w-6 shrink-0 text-accent" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">Unfinished test</div>
                        <div className="truncate text-xs text-faint">
                          {saved.title} · {saved.answers.filter((a, k) => isAnswered(saved.items[k], a)).length}/{saved.items.length} answered
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setSession(saved);
                          goView("quiz");
                        }}
                        className="btn-primary min-h-10 rounded-xl px-4 text-sm font-semibold"
                      >
                        Resume
                      </button>
                      <button
                        onClick={() => {
                          saveSession(null);
                          setSaved(null);
                        }}
                        className="btn-ghost min-h-10 rounded-xl px-3 text-sm"
                      >
                        Discard
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <UploadStage banks={banks} onBank={addBank} onError={(m) => toast(m, "error")} />
              <HowItWorks />
              <Modes />
              {mounted && (
                <Library
                  banks={banks}
                  onBrowse={setBrowse}
                  onListen={(b) => {
                    setListenBank(b.id);
                    goView("listen");
                  }}
                  onStart={start}
                  onResetSeen={(b) => {
                    clearSeenFor(b.id);
                    toast(`Every question in "${b.name}" counts as new again.`);
                  }}
                  onDelete={(b) => {
                    if (!confirm(`Remove "${b.name}"? You can add the PDF again later.`)) return;
                    setBanks((l) => l.filter((x) => x.id !== b.id));
                    void deleteBank(b.id);
                  }}
                />
              )}
              {mounted && <HistorySection history={history} />}
            </motion.div>
          )}

          {view === "quiz" && session && (
            <motion.div key={`quiz-${session.id}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
              <QuizRunner session={session} onChange={change} onFinish={finish} onExit={exit} />
            </motion.div>
          )}

          {view === "results" && session && (
            <motion.div key="results" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
              <Results
                session={session}
                onRetryWrong={() => restartWith(session.items.filter((it, k) => !isCorrect(it.q, session.answers[k])), "Retry of missed questions")}
                onRetrySame={() => restartWith(session.items, "Retake")}
                onHome={() => navigate("test")}
              />
            </motion.div>
          )}

          {view === "listen" && (
            <motion.div key="listen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
              <ListenMode banks={banks} initialBankId={listenBank} onBack={() => navigate("test")} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="border-t border-line">
        <div className="shell flex flex-col items-center justify-between gap-3 py-8 text-xs text-faint sm:flex-row">
          <span className="flex items-center gap-2">
            <LogoMark className="h-5 w-5" /> PDF Test Generator
          </span>
          <span>Everything runs in your browser. Your PDFs are never uploaded.</span>
        </div>
      </footer>
      </div>

      <AnimatePresence>{browse && <BrowseModal key="browse" bank={browse} onClose={() => setBrowse(null)} />}</AnimatePresence>

      <div className="pointer-events-none fixed bottom-4 left-4 right-4 z-[70] flex flex-col items-end gap-2 sm:left-auto sm:w-[380px]" aria-live="polite" role="status">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.15 } }}
              className={`panel pointer-events-auto flex w-full items-start gap-2.5 rounded-xl p-3 text-sm ${t.kind === "error" ? "border-bad/40" : ""}`}
            >
              {t.kind === "error" && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" aria-hidden />}
              <div className="flex-1 text-muted">{t.text}</div>
              <button onClick={() => setToasts((l) => l.filter((x) => x.id !== t.id))} className="flex h-6 w-6 items-center justify-center rounded text-faint hover:text-ink" aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <PrefsProvider>
      <AppInner />
    </PrefsProvider>
  );
}
