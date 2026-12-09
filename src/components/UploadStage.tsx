"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { FileUp, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Bank } from "@/lib/types";
import { parsePdfFile, type ParseProgress } from "@/lib/pdf";
import { sfx } from "@/lib/sound";
import type { ScenePending, SceneSheet } from "./HeroScene";

const HeroScene = dynamic(() => import("./HeroScene"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-3xl bg-surface/60" />,
});

interface Job {
  id: string;
  name: string;
  progress?: ParseProgress;
}

interface Flight {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

const HEADLINE = ["Turn", "any", "MCQ", "PDF", "into", "a"];

function progressLabel(p?: ParseProgress) {
  if (!p || p.stage === "reading") return "Opening…";
  if (p.stage === "extracting") return `Reading page ${p.done} of ${p.total}`;
  return "Finding questions and answers…";
}

export default function UploadStage({ banks, onBank, onError }: { banks: Bank[]; onBank: (b: Bank) => void; onError: (msg: string) => void }) {
  const [drag, setDrag] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [showAdv, setShowAdv] = useState(false);
  const [range, setRange] = useState<{ from?: number; to?: number }>({});
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const sectionRef = useRef<HTMLElement | null>(null);
  const reduce = useReducedMotion();

  // scroll-linked parallax: text drifts up and fades, the 3D tray tilts away
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end start"] });
  const textY = useTransform(scrollYProgress, [0, 1], [0, -120]);
  const textOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const sceneScale = useTransform(scrollYProgress, [0, 1], [1, 0.9]);

  // only render WebGL frames while the tray is on screen
  const [sceneVisible, setSceneVisible] = useState(true);
  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSceneVisible(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const handleFiles = useCallback(
    (files: File[], from?: { x: number; y: number }) => {
      const pdfs = files.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
      if (!pdfs.length) return onError("Please choose PDF files.");
      pdfs.forEach((file, i) => {
        const id = `${Date.now()}-${i}-${file.name}`;
        queue.current = queue.current.then(async () => {
          const r = sceneRef.current?.getBoundingClientRect();
          const to = r ? { x: r.left + r.width / 2, y: r.top + r.height * 0.4 } : { x: window.innerWidth / 2, y: 200 };
          const start = from ?? { x: to.x - 260, y: to.y + 160 };
          if (r && (r.top < 0 || r.bottom > window.innerHeight)) sceneRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          setFlights((f) => [...f, { id, from: start, to }]);
          setJobs((j) => [...j, { id, name: file.name }]);
          try {
            const bank = await parsePdfFile(file, (p) => setJobs((j) => j.map((x) => (x.id === id ? { ...x, progress: p } : x))), range);
            await new Promise((res) => setTimeout(res, 900)); // let the sheet hover a moment
            setFresh((s) => new Set(s).add(bank.id));
            setJobs((j) => j.filter((x) => x.id !== id));
            sfx.drop();
            onBank(bank);
          } catch (e) {
            setJobs((j) => j.filter((x) => x.id !== id));
            sfx.wrong();
            onError(`${file.name}: ${(e as Error).message}`);
          }
        });
      });
    },
    [onBank, onError, range],
  );

  const sheets: SceneSheet[] = useMemo(() => banks.map((b) => ({ id: b.id, title: b.name, count: b.stats.withAnswer, animateIn: fresh.has(b.id) })), [banks, fresh]);
  const pending: ScenePending[] = jobs.map((j) => ({ id: j.id, title: j.name.replace(/\.pdf$/i, "").replace(/_/g, " ") }));
  const total = banks.reduce((s, b) => s + b.stats.withAnswer, 0);

  return (
    <section ref={sectionRef} id="upload" className="relative grid items-center lg:min-h-[min(820px,calc(100dvh-5rem))] gap-8 pt-6 lg:grid-cols-[1fr_1fr] lg:gap-12 lg:pt-10 2xl:grid-cols-[1fr_1.15fr] 2xl:gap-20">
      <motion.div className="min-w-0" style={reduce ? undefined : { y: textY, opacity: textOpacity }}>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          Works with PDFs from ChatGPT, Claude, Gemini, DeepSeek and books
        </motion.div>

        <h1 className="text-[clamp(2.1rem,1.4rem+3vw,3.6rem)] font-semibold leading-[1.05] tracking-[-0.03em]">
          {HEADLINE.map((w, i) => (
            <motion.span
              key={i}
              className="mr-[0.25em] inline-block"
              initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ delay: 0.05 + i * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {w}
            </motion.span>
          ))}
          <motion.span
            className="serif inline-block italic text-accent"
            initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ delay: 0.05 + HEADLINE.length * 0.06, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            real test.
          </motion.span>
        </h1>

        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }} className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">
          Drop in a question bank. Every question, option, correct answer and explanation is found automatically, even when the answers sit in a key at the back. Then take mixed tests, or listen to questions and answers read aloud.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.5 }}
          data-drag={drag}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            handleFiles([...e.dataTransfer.files], { x: e.clientX, y: e.clientY });
          }}
          className={`dropzone group relative mt-8 rounded-[22px] transition-colors ${drag ? "bg-accent-soft" : "bg-surface/60 hover:bg-surface"}`}
        >
          <button
            onClick={() => inputRef.current?.click()}
            className="group flex w-full flex-col items-center gap-3 rounded-[22px] px-6 py-9 text-center sm:flex-row sm:text-left"
            aria-describedby="drop-hint"
          >
            <motion.span
              animate={drag ? { y: -4, scale: 1.06 } : { y: 0, scale: 1 }}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-[0_8px_24px_-10px_rgba(198,242,78,0.7)]"
            >
              <FileUp className="ico-up h-6 w-6" />
            </motion.span>
            <span className="flex-1">
              <span className="block text-base font-semibold">{drag ? "Release to drop it in the tray" : "Drop PDFs here, or click to browse"}</span>
              <span id="drop-hint" className="mt-0.5 block text-sm text-faint">
                Several files at once is fine. Nothing is uploaded: it all runs in your browser.
              </span>
            </span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            hidden
            onChange={(e) => {
              handleFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </motion.div>

        <div className="mt-3">
          <button onClick={() => setShowAdv((v) => !v)} aria-expanded={showAdv} className="group inline-flex min-h-9 items-center gap-1.5 rounded-lg text-xs text-faint hover:text-ink">
            <SlidersHorizontal className="ico-pop h-3.5 w-3.5" /> Advanced: read only some pages
          </button>
          <AnimatePresence>
            {showAdv && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="flex flex-wrap items-end gap-3 pt-2 text-sm">
                  <label className="text-xs text-muted">
                    First page
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={range.from ?? ""}
                      onChange={(e) => setRange((r) => ({ ...r, from: e.target.value ? +e.target.value : undefined }))}
                      className="mt-1 block w-24 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <label className="text-xs text-muted">
                    Last page
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={range.to ?? ""}
                      onChange={(e) => setRange((r) => ({ ...r, to: e.target.value ? +e.target.value : undefined }))}
                      className="mt-1 block w-24 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <p className="max-w-xs pb-2 text-xs text-faint">Rarely needed: covers, guides and rulebooks are skipped automatically.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* 3D tray */}
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="relative min-w-0">
        <motion.div ref={sceneRef} style={reduce ? undefined : { y: sceneY, scale: sceneScale }} className="relative h-[300px] w-full overflow-hidden sm:h-[400px] lg:h-[520px] 2xl:h-[640px]" aria-hidden>
          <HeroScene sheets={sheets} pending={pending} scroll={scrollYProgress} active={sceneVisible} />
        </motion.div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
          <div className="panel flex items-center gap-4 rounded-2xl px-4 py-2.5" role="status" aria-live="polite">
            {jobs.length ? (
              <>
                <div className="eq flex h-4 items-center" aria-hidden>
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="text-sm">
                  <div className="max-w-[220px] truncate font-medium">{jobs[0].name}</div>
                  <div className="text-xs text-faint">{progressLabel(jobs[0].progress)}</div>
                </div>
              </>
            ) : (
              <>
                <motion.div key={total} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-2xl font-semibold tabular-nums">
                  {total.toLocaleString()}
                </motion.div>
                <div className="text-xs leading-tight text-faint">
                  questions ready
                  <br />
                  from {banks.length} PDF{banks.length === 1 ? "" : "s"}
                </div>
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* paper flying from the drop point into the tray */}
      <AnimatePresence>
        {flights.map((f) => (
          <motion.div
            key={f.id}
            className="pointer-events-none fixed left-0 top-0 z-50 h-[88px] w-[68px] rounded-md bg-[#f6f5f1] shadow-2xl"
            initial={{ x: f.from.x - 34, y: f.from.y - 44, rotate: -12, scale: 0.9, opacity: 0 }}
            animate={{
              x: [f.from.x - 34, (f.from.x + f.to.x) / 2 - 34, f.to.x - 34],
              y: [f.from.y - 44, Math.min(f.from.y, f.to.y) - 140, f.to.y - 44],
              rotate: [-12, 8, 0],
              rotateX: [0, 20, 60],
              scale: [0.9, 1, 0.55],
              opacity: [0, 1, 0],
            }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], times: [0, 0.5, 1] }}
            onAnimationComplete={() => setFlights((fl) => fl.filter((x) => x.id !== f.id))}
            style={{ transformPerspective: 700 }}
          >
            <div className="space-y-1.5 p-2 pt-3">
              {[80, 60, 90, 55, 70].map((w, k) => (
                <div key={k} className="h-1 rounded bg-zinc-300" style={{ width: `${w}%` }} />
              ))}
            </div>
            <div className="absolute bottom-2 left-2 rounded bg-red-600 px-1 text-[9px] font-bold text-white">PDF</div>
          </motion.div>
        ))}
      </AnimatePresence>
    </section>
  );
}
