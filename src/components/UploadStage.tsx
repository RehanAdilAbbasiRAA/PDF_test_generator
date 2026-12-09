"use client";

import { AnimatePresence, motion, useAnimationControls } from "motion/react";
import { FileUp, Settings2, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Bank } from "@/lib/types";
import { parsePdfFile, type ParseProgress } from "@/lib/pdf";
import { sfx } from "@/lib/sound";

const CHIP_COLORS = ["#22e3ff", "#f472b6", "#a3ff5c", "#fbbf24", "#8b5cf6", "#fb7185", "#34d399"];
const CARD_W = 92;
const CARD_H = 118;

interface Flight {
  id: string;
  name: string;
  from: { x: number; y: number };
  phase: "hover" | "dive" | "fail";
  progress?: ParseProgress;
  bank?: Bank;
  error?: string;
}

/* ------------------------------------------------------------------ */
/*  3D basket                                                          */
/* ------------------------------------------------------------------ */
function Basket({ banks, bounceKey, basketRef }: { banks: Bank[]; bounceKey: number; basketRef: React.RefObject<HTMLDivElement | null> }) {
  const controls = useAnimationControls();
  const burst = bounceKey;

  useEffect(() => {
    if (!bounceKey) return;
    void controls.start({
      scaleY: [1, 0.86, 1.08, 0.97, 1],
      scaleX: [1, 1.08, 0.95, 1.02, 1],
      transition: { duration: 0.7, ease: "easeOut" },
    });
  }, [bounceKey, controls]);

  const shown = banks.slice(-7);
  const total = banks.reduce((s, b) => s + b.stats.withAnswer, 0);

  return (
    <div className="flex flex-col items-center">
      <div className="perspective relative mt-16">
        <motion.div
          ref={basketRef}
          animate={controls}
          style={{ transformOrigin: "50% 100%" }}
          className="preserve-3d relative h-[210px] w-[280px]"
        >
          <motion.div
            className="preserve-3d absolute inset-0"
            animate={{ rotateY: [-6, 6, -6] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            style={{ rotateX: 10 }}
          >
            {/* floor glow */}
            <div className="absolute -bottom-6 left-1/2 h-10 w-[95%] -translate-x-1/2 rounded-[50%] bg-violet-600/50 blur-2xl" />
            {/* handle */}
            <div className="absolute left-[17%] right-[17%] top-[-78px] h-[190px] rounded-t-full border-[9px] border-b-0 border-violet-400/80 shadow-[0_0_30px_rgba(139,92,246,0.5)]" />
            {/* inner back rim */}
            <div className="basket-weave-back absolute left-0 right-0 top-[44px] h-[62px] rounded-[50%] shadow-[inset_0_-12px_30px_rgba(0,0,0,0.6)]" />
            {/* documents inside */}
            <div className="absolute left-[12%] right-[12%] top-[-6px] h-[110px]">
              <AnimatePresence>
                {shown.map((b, i) => {
                  const n = shown.length;
                  const left = n === 1 ? 50 : 12 + (i * 76) / (n - 1);
                  const rot = (i - (n - 1) / 2) * 9;
                  const color = CHIP_COLORS[(banks.length - shown.length + i) % CHIP_COLORS.length];
                  return (
                    <motion.div
                      key={b.id}
                      initial={{ y: -120, opacity: 0, rotate: rot * 2 }}
                      animate={{ y: Math.abs(i - (n - 1) / 2) * 6, opacity: 1, rotate: rot }}
                      exit={{ y: -80, opacity: 0, scale: 0.6 }}
                      transition={{ type: "spring", stiffness: 260, damping: 16 }}
                      className="absolute top-0 h-[84px] w-[64px] -translate-x-1/2 rounded-md bg-gradient-to-b from-white to-slate-200 shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
                      style={{ left: `${left}%` }}
                      title={b.name}
                    >
                      <div className="h-2 rounded-t-md" style={{ background: color }} />
                      <div className="space-y-1 p-1.5">
                        {[80, 60, 90, 70].map((w, k) => (
                          <div key={k} className="h-1 rounded bg-slate-400/70" style={{ width: `${w}%` }} />
                        ))}
                      </div>
                      <div className="absolute bottom-6 left-1 rounded bg-rose-600 px-1 text-[9px] font-black text-white">PDF</div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
            {/* front wall */}
            <div
              className="basket-weave absolute left-0 right-0 top-[76px] h-[134px] shadow-[inset_0_10px_25px_rgba(0,0,0,0.45)]"
              style={{ clipPath: "polygon(0 0, 100% 0, 88% 100%, 12% 100%)", borderRadius: "0 0 46px 46px" }}
            />
            {/* front rim */}
            <div
              className="absolute -left-1 -right-1 top-[42px] h-[66px] rounded-[50%] border-[7px] border-violet-300/90"
              style={{ clipPath: "inset(50% 0 0 0)" }}
            />
            {/* label plate */}
            <div className="absolute left-1/2 top-[132px] -translate-x-1/2 rounded-lg border border-white/20 bg-black/30 px-3 py-1 text-xs font-semibold tracking-wide text-violet-100 backdrop-blur">
              MCQ BASKET
            </div>
          </motion.div>

          {/* sparkle burst */}
          <AnimatePresence>
            {burst > 0 && (
              <div key={burst} className="pointer-events-none absolute left-1/2 top-[60px]">
                {Array.from({ length: 14 }).map((_, i) => {
                  const a = (i / 14) * Math.PI * 2;
                  return (
                    <motion.span
                      key={i}
                      className="absolute h-2 w-2 rounded-full"
                      style={{ background: CHIP_COLORS[i % CHIP_COLORS.length], boxShadow: `0 0 12px ${CHIP_COLORS[i % CHIP_COLORS.length]}` }}
                      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                      animate={{ x: Math.cos(a) * 140, y: Math.sin(a) * 90 - 40, opacity: 0, scale: 0.2 }}
                      transition={{ duration: 0.9, ease: "easeOut" }}
                    />
                  );
                })}
              </div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      <motion.div key={total} initial={{ scale: 1.25, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} className="mt-8 text-center">
        <div className="text-3xl font-black tabular-nums text-white">{total.toLocaleString()}</div>
        <div className="text-sm text-violet-200/70">
          questions ready from {banks.length} PDF{banks.length === 1 ? "" : "s"}
        </div>
      </motion.div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Flying PDF card                                                    */
/* ------------------------------------------------------------------ */
function FlyingPdf({ f, target, onDone }: { f: Flight; target: () => { x: number; y: number }; onDone: (f: Flight) => void }) {
  // computed once per phase so progress updates don't restart the animation
  const { animate, transition } = useMemo(() => {
    const t = target();
    const hoverX = t.x - CARD_W / 2;
    const hoverY = t.y - CARD_H - 120;
    const fromX = f.from.x - CARD_W / 2;
    const fromY = f.from.y - CARD_H / 2;
    const peakY = Math.min(fromY, hoverY) - 120;

    const animate =
      f.phase === "hover"
        ? {
            x: [fromX, (fromX + hoverX) / 2, hoverX],
            y: [fromY, peakY, hoverY],
            rotateY: [0, 200, 360],
            rotateZ: [-14, 10, 0],
            scale: [0.5, 1.15, 1],
            opacity: [0, 1, 1],
          }
        : f.phase === "dive"
          ? { x: hoverX, y: [hoverY, hoverY - 30, t.y - CARD_H / 2 + 30], rotateX: [0, -10, 65], scale: [1, 1.05, 0.42], opacity: [1, 1, 0] }
          : { x: [hoverX, hoverX - 12, hoverX + 12, hoverX - 8, hoverX + 140], y: [hoverY, hoverY, hoverY, hoverY, hoverY + 260], rotateZ: [0, -6, 6, -3, 50], opacity: [1, 1, 1, 1, 0] };

    const transition =
      f.phase === "hover"
        ? { duration: 1.1, ease: [0.22, 1, 0.36, 1] as const, times: [0, 0.55, 1] }
        : f.phase === "dive"
          ? { duration: 0.65, ease: "easeIn" as const, times: [0, 0.3, 1] }
          : { duration: 1.2, ease: "easeInOut" as const };

    return { animate, transition };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.phase]);

  const p = f.progress;
  const label =
    f.phase === "fail"
      ? "Could not read"
      : !p || p.stage === "reading"
        ? "Opening…"
        : p.stage === "extracting"
          ? `Reading ${p.done}/${p.total}`
          : "Finding MCQs…";

  return (
    <motion.div
      className="pointer-events-none fixed left-0 top-0 z-[60]"
      style={{ width: CARD_W, height: CARD_H, transformPerspective: 800 }}
      animate={animate}
      transition={transition}
      onAnimationComplete={() => {
        if (f.phase !== "hover") onDone(f);
      }}
    >
      <motion.div
        className="relative h-full w-full"
        animate={f.phase === "hover" ? { y: [0, -8, 0] } : { y: 0 }}
        transition={{ duration: 1.4, repeat: f.phase === "hover" ? Infinity : 0, ease: "easeInOut", delay: 1.1 }}
      >
        {/* thickness layers */}
        <div className="absolute inset-0 translate-x-[5px] translate-y-[5px] rounded-lg bg-slate-400" />
        <div className="absolute inset-0 translate-x-[2.5px] translate-y-[2.5px] rounded-lg bg-slate-300" />
        <div
          className={`absolute inset-0 overflow-hidden rounded-lg bg-gradient-to-b from-white to-slate-100 shadow-[0_25px_50px_-10px_rgba(34,227,255,0.55)] ${f.phase === "fail" ? "ring-4 ring-rose-500" : ""}`}
          style={{ clipPath: "polygon(0 0, 78% 0, 100% 16%, 100% 100%, 0 100%)" }}
        >
          <div className="absolute right-0 top-0 h-[19px] w-[22%] bg-gradient-to-bl from-slate-300 to-slate-100" />
          <div className="space-y-1.5 p-2.5 pt-4">
            {[85, 65, 90, 55, 75, 80].map((w, k) => (
              <div key={k} className="h-1.5 rounded bg-slate-300" style={{ width: `${w}%` }} />
            ))}
          </div>
          <div className="absolute bottom-3 left-2 rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-black text-white">PDF</div>
          {f.phase === "hover" && <div className="scanline absolute inset-x-0 top-0" />}
        </div>
      </motion.div>
      <div className="absolute -bottom-9 left-1/2 w-44 -translate-x-1/2 text-center">
        <div className="truncate text-[11px] font-semibold text-white drop-shadow">{f.name}</div>
        <div className={`text-[11px] ${f.phase === "fail" ? "text-rose-300" : "text-cyan-200"}`}>{label}</div>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  Upload stage: drop zone + flight + basket                          */
/* ------------------------------------------------------------------ */
export default function UploadStage({ banks, onBank, onError }: { banks: Bank[]; onBank: (b: Bank) => void; onError: (msg: string) => void }) {
  const [drag, setDrag] = useState(false);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [bounceKey, setBounceKey] = useState(0);
  const [showAdv, setShowAdv] = useState(false);
  const [range, setRange] = useState<{ from?: number; to?: number }>({});
  const basketRef = useRef<HTMLDivElement | null>(null);
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const target = useCallback(() => {
    const r = basketRef.current?.getBoundingClientRect();
    if (!r) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    return { x: r.left + r.width / 2, y: r.top + 70 };
  }, []);

  const handleFiles = useCallback(
    (files: File[], from?: { x: number; y: number }) => {
      const pdfs = files.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
      if (!pdfs.length) {
        onError("Please choose PDF files.");
        return;
      }
      pdfs.forEach((file, i) => {
        const zr = zoneRef.current?.getBoundingClientRect();
        const start = from ?? (zr ? { x: zr.left + zr.width / 2, y: zr.top + zr.height / 2 } : { x: 100, y: 100 });
        const id = `${Date.now()}-${i}-${file.name}`;
        queue.current = queue.current.then(async () => {
          // scroll basket into view on small screens so the flight is visible
          basketRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          setFlights((fl) => [...fl, { id, name: file.name, from: { x: start.x + i * 14, y: start.y }, phase: "hover" }]);
          const t0 = performance.now();
          try {
            const bank = await parsePdfFile(
              file,
              (p) => setFlights((fl) => fl.map((f) => (f.id === id ? { ...f, progress: p } : f))),
              range,
            );
            const wait = Math.max(0, 1200 - (performance.now() - t0)); // let the flight finish
            await new Promise((r) => setTimeout(r, wait));
            setFlights((fl) => fl.map((f) => (f.id === id ? { ...f, phase: "dive", bank } : f)));
          } catch (e) {
            const wait = Math.max(0, 1200 - (performance.now() - t0));
            await new Promise((r) => setTimeout(r, wait));
            setFlights((fl) => fl.map((f) => (f.id === id ? { ...f, phase: "fail", error: (e as Error).message } : f)));
            sfx.wrong();
            onError(`${file.name}: ${(e as Error).message}`);
          }
          await new Promise((r) => setTimeout(r, 700));
        });
      });
    },
    [onError, range],
  );

  const done = useCallback(
    (f: Flight) => {
      setFlights((fl) => fl.filter((x) => x.id !== f.id));
      if (f.phase === "dive" && f.bank) {
        sfx.drop();
        setBounceKey((k) => k + 1);
        onBank(f.bank);
      }
    },
    [onBank],
  );

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
      <div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-xs font-medium text-cyan-100">
            <Sparkles className="h-3.5 w-3.5" /> Works with MCQ PDFs from ChatGPT, Claude, Gemini, DeepSeek & books
          </div>
          <h1 className="text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-6xl">
            Drop your MCQ PDF.
            <br />
            <span className="text-gradient">Get a real test.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base text-violet-100/75 sm:text-lg">
            The app reads every page, skips covers and guides, finds each question, its options, the correct answer and the explanation, even when the answers are in a key at the end. Then it builds mixed tests and marks them.
          </p>
        </motion.div>

        <motion.div
          ref={zoneRef}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0, scale: drag ? 1.03 : 1, rotateX: drag ? 6 : 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 20 }}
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
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
          className={`glass relative mt-8 cursor-pointer overflow-hidden rounded-3xl p-8 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-cyan-300 ${drag ? "bg-cyan-400/10" : ""}`}
          style={{ transformPerspective: 900 }}
        >
          <div className="dash-border pointer-events-none absolute inset-3 rounded-2xl opacity-70" />
          <motion.div
            animate={{ y: drag ? -6 : [0, -6, 0] }}
            transition={drag ? { duration: 0.2 } : { duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-600 shadow-[0_15px_40px_-10px_rgba(34,227,255,0.8)]"
          >
            <FileUp className="h-8 w-8 text-white" />
          </motion.div>
          <div className="mt-4 text-lg font-bold text-white">{drag ? "Release to throw it in the basket" : "Drag & drop PDFs here"}</div>
          <div className="mt-1 text-sm text-violet-200/70">or click to choose files. Everything stays in your browser.</div>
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
          <button onClick={() => setShowAdv((v) => !v)} className="inline-flex items-center gap-1.5 text-xs text-violet-200/70 hover:text-white">
            <Settings2 className="h-3.5 w-3.5" /> Advanced: limit page range
          </button>
          <AnimatePresence>
            {showAdv && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-violet-100/80">
                  Only read pages
                  <input
                    type="number"
                    min={1}
                    placeholder="first"
                    value={range.from ?? ""}
                    onChange={(e) => setRange((r) => ({ ...r, from: e.target.value ? +e.target.value : undefined }))}
                    className="w-20 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-white outline-none focus:border-cyan-300"
                  />
                  to
                  <input
                    type="number"
                    min={1}
                    placeholder="last"
                    value={range.to ?? ""}
                    onChange={(e) => setRange((r) => ({ ...r, to: e.target.value ? +e.target.value : undefined }))}
                    className="w-20 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-white outline-none focus:border-cyan-300"
                  />
                  <span className="text-xs text-violet-200/60">(usually not needed: covers, guides and rulebooks are skipped automatically)</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Basket banks={banks} bounceKey={bounceKey} basketRef={basketRef} />

      {flights.map((f) => (
        <FlyingPdf key={f.id} f={f} target={target} onDone={done} />
      ))}
    </div>
  );
}
