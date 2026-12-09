"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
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

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="py-16 sm:py-20">
      <h2 id="how-title" className="sr-only">
        How it works
      </h2>
      <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <motion.li
            key={s.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ delay: i * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="bg-bg p-6"
          >
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-faint">0{i + 1}</span>
              <s.icon className="h-5 w-5 text-accent" aria-hidden />
            </div>
            <h3 className="mt-4 font-semibold">{s.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.text}</p>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

function HistorySection({ history }: { history: AttemptSummary[] }) {
  return (
    <section id="history" className="scroll-mt-20 pt-20" aria-labelledby="history-title">
      <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.5 }}>
        <p className="text-sm font-medium text-accent">Progress</p>
        <h2 id="history-title" className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
          Recent <span className="serif italic">attempts</span>
        </h2>
      </motion.div>
      {history.length === 0 ? (
        <p className="panel mt-6 rounded-2xl p-6 text-sm text-muted">Finished tests show up here with their score and time.</p>
      ) : (
        <ul className="panel mt-6 divide-y divide-line overflow-hidden rounded-2xl">
          {history.slice(0, 10).map((h, i) => {
            const pct = h.total ? Math.round((h.correct / h.total) * 100) : 0;
            const tone = pct >= 75 ? "text-ok bg-ok-soft" : pct >= 50 ? "text-accent bg-accent-soft" : "text-bad bg-bad-soft";
            return (
              <motion.li key={h.id} initial={{ opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.04 }} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                <span className={`flex h-11 w-14 shrink-0 items-center justify-center rounded-lg text-sm font-semibold tabular-nums ${tone}`}>{pct}%</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{h.title}</span>
                  <span className="block text-xs text-faint">{new Date(h.date).toLocaleString()}</span>
                </span>
                <span className="hidden shrink-0 text-right text-xs text-muted sm:block">
                  {h.correct}/{h.total} correct
                  <span className="mt-0.5 flex items-center justify-end gap-1 text-faint">
                    <Clock className="h-3 w-3" /> {formatDuration(h.durationMs)}
                  </span>
                </span>
              </motion.li>
            );
          })}
        </ul>
      )}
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
    return () => obs.disconnect();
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
      <Navbar active={activeNav} onNavigate={navigate} inTest={view === "quiz"} />

      <main id="main" className="mx-auto min-h-[70vh] w-full max-w-7xl px-4 pb-24 pt-4 sm:px-6">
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
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-8 text-xs text-faint sm:flex-row sm:px-6">
          <span className="flex items-center gap-2">
            <LogoMark className="h-5 w-5" /> PDF Test Generator
          </span>
          <span>Everything runs in your browser. Your PDFs are never uploaded.</span>
        </div>
      </footer>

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
