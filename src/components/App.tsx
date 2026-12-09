"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { AlertTriangle, PlayCircle, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Bank } from "@/lib/types";
import { buildTest, shuffle, type AttemptSummary, type PoolItem, type TestItem, type TestSession } from "@/lib/quiz";
import { addSeen, clearSeenFor, deleteBank, getSeen, loadBanks, loadHistory, loadPrefs, loadSession, pushHistory, saveBank, savePrefs, saveSession } from "@/lib/storage";
import { setSoundEnabled, sfx } from "@/lib/sound";
import { isCorrect } from "@/lib/quiz";
import Background from "./Background";
import BrowseModal from "./BrowseModal";
import Library, { type TestConfig } from "./Library";
import QuizRunner from "./QuizRunner";
import Results from "./Results";
import UploadStage from "./UploadStage";

type View = "home" | "quiz" | "results";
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

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <div className="perspective">
        <motion.div
          className="preserve-3d relative h-9 w-9"
          animate={{ rotateY: 360, rotateX: [15, -15, 15] }}
          transition={{ rotateY: { duration: 10, repeat: Infinity, ease: "linear" }, rotateX: { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
        >
          {[
            "translateZ(18px)",
            "rotateY(180deg) translateZ(18px)",
            "rotateY(90deg) translateZ(18px)",
            "rotateY(-90deg) translateZ(18px)",
            "rotateX(90deg) translateZ(18px)",
            "rotateX(-90deg) translateZ(18px)",
          ].map((t, i) => (
            <div
              key={i}
              className="absolute inset-0 flex items-center justify-center rounded-md border border-white/30 text-[13px] font-black text-white"
              style={{ transform: t, background: ["#22e3ffcc", "#8b5cf6cc", "#f472b6cc", "#a3ff5ccc", "#7c3aedcc", "#06b6d4cc"][i] }}
            >
              {["A", "B", "C", "D", "✓", "?"][i]}
            </div>
          ))}
        </motion.div>
      </div>
      <div className="leading-tight">
        <div className="text-base font-black tracking-tight text-white">PDF Test Generator</div>
        <div className="text-[11px] text-violet-200/60">MCQ PDFs → real tests</div>
      </div>
    </div>
  );
}

export default function App() {
  const [mounted, setMounted] = useState(false);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [view, setView] = useState<View>("home");
  const [session, setSession] = useState<TestSession | null>(null);
  const [saved, setSaved] = useState<TestSession | null>(null);
  const [browse, setBrowse] = useState<Bank | null>(null);
  const [history, setHistory] = useState<AttemptSummary[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [sound, setSound] = useState(true);

  useEffect(() => {
    void loadBanks().then((b) => {
      setBanks(b);
      setSaved(loadSession());
      setHistory(loadHistory());
      const p = loadPrefs();
      setSound(p.sound);
      setSoundEnabled(p.sound);
      setMounted(true);
    });
  }, []);

  const toast = useCallback((text: string, kind: Toast["kind"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 4000);
  }, []);

  const addBank = useCallback(
    (b: Bank) => {
      setBanks((list) => [...list, b]);
      void saveBank(b).catch(() => toast("Could not save this PDF in the browser (storage is full?). It will stay until you reload.", "error"));
      toast(`${b.name}: found ${b.stats.detected} MCQs in ${b.sections.length} topics${b.stats.withoutAnswer ? `, ${b.stats.withoutAnswer} without an answer` : ""}.`);
    },
    [toast],
  );

  const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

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
    const title = `${items.length} mixed questions · ${used.length > 2 ? `${used.length} PDFs` : used.join(" + ")}`;
    const s = newSession(items, cfg.mode, title, cfg.timeLimitMin ? cfg.timeLimitMin * 60 : undefined);
    sfx.click();
    setSession(s);
    saveSession(s);
    setSaved(null);
    setView("quiz");
    scrollTop();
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
    setView("results");
    scrollTop();
  };

  const exit = (s: TestSession) => {
    saveSession(s);
    setSaved(s);
    setSession(null);
    setView("home");
    scrollTop();
  };

  const restartWith = (items: TestItem[], label: string) => {
    if (!session) return;
    const s = newSession(shuffle(items), session.mode, `${label} · ${items.length} questions`, session.timeLimitSec);
    setSession(s);
    saveSession(s);
    setView("quiz");
    scrollTop();
  };

  return (
    <MotionConfig reducedMotion="user">
      <Background />
      <div className="mx-auto min-h-screen w-full max-w-7xl px-4 pb-24 pt-5 sm:px-6">
        <header className="mb-8 flex items-center justify-between">
          <button onClick={() => view !== "quiz" && setView("home")} className="text-left">
            <Logo />
          </button>
          <button
            onClick={() => {
              const v = !sound;
              setSound(v);
              setSoundEnabled(v);
              savePrefs({ sound: v });
              if (v) sfx.select();
            }}
            className="glass rounded-xl p-2.5 text-violet-100 hover:text-white"
            title={sound ? "Sound on" : "Sound off"}
          >
            {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </header>

        <AnimatePresence mode="wait">
          {view === "home" && (
            <motion.main key="home" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20, scale: 0.98 }} transition={{ duration: 0.35 }}>
              <AnimatePresence>
                {saved && (
                  <motion.div
                    initial={{ opacity: 0, y: -10, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mb-6 overflow-hidden"
                  >
                    <div className="glass flex flex-wrap items-center gap-3 rounded-2xl border-cyan-300/30 p-4">
                      <PlayCircle className="h-6 w-6 text-cyan-300" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white">Unfinished test</div>
                        <div className="truncate text-sm text-violet-200/70">
                          {saved.title}: {saved.answers.filter(Boolean).length}/{saved.items.length} answered
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setSession(saved);
                          setView("quiz");
                        }}
                        className="btn-3d rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-sm font-black text-white"
                      >
                        Resume
                      </button>
                      <button
                        onClick={() => {
                          saveSession(null);
                          setSaved(null);
                        }}
                        className="rounded-xl bg-white/5 px-3 py-2 text-sm text-violet-100 hover:bg-white/10"
                      >
                        Discard
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <UploadStage banks={banks} onBank={addBank} onError={(m) => toast(m, "error")} />
              {mounted && (
                <Library
                  banks={banks}
                  history={history}
                  onBrowse={setBrowse}
                  onStart={start}
                  onResetSeen={(b) => {
                    clearSeenFor(b.id);
                    toast(`All questions in "${b.name}" will count as new again.`);
                  }}
                  onDelete={(b) => {
                    if (!confirm(`Remove "${b.name}" from the basket?`)) return;
                    setBanks((l) => l.filter((x) => x.id !== b.id));
                    void deleteBank(b.id);
                  }}
                />
              )}
            </motion.main>
          )}

          {view === "quiz" && session && (
            <motion.main key={`quiz-${session.id}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.35 }}>
              <QuizRunner session={session} onChange={change} onFinish={finish} onExit={exit} />
            </motion.main>
          )}

          {view === "results" && session && (
            <motion.main key="results" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
              <Results
                session={session}
                onRetryWrong={() =>
                  restartWith(
                    session.items.filter((it, k) => !isCorrect(it.q, session.answers[k])),
                    "Retry of missed questions",
                  )
                }
                onRetrySame={() => restartWith(session.items, "Retake")}
                onHome={() => {
                  setView("home");
                  scrollTop();
                }}
              />
            </motion.main>
          )}
        </AnimatePresence>

        <footer className="mt-20 text-center text-xs text-violet-200/40">
          Everything runs in your browser. Your PDFs are never uploaded to a server.
        </footer>
      </div>

      <AnimatePresence>{browse && <BrowseModal key="browse" bank={browse} onClose={() => setBrowse(null)} />}</AnimatePresence>

      <div className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(92vw,380px)] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 80, rotateY: -40 }}
              animate={{ opacity: 1, x: 0, rotateY: 0 }}
              exit={{ opacity: 0, x: 80 }}
              style={{ transformPerspective: 800 }}
              className={`glass-strong pointer-events-auto flex items-start gap-2 rounded-2xl p-3 text-sm ${t.kind === "error" ? "border-rose-400/40 text-rose-100" : "text-violet-50"}`}
            >
              {t.kind === "error" && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />}
              <div className="flex-1">{t.text}</div>
              <button onClick={() => setToasts((l) => l.filter((x) => x.id !== t.id))} className="text-violet-200/60 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
