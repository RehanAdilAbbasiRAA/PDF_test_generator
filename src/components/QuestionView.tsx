"use client";

import { AnimatePresence, motion } from "motion/react";
import { BookOpenText, Check, ChevronDown, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { TestItem } from "@/lib/quiz";

/** Renders text with "_____" blanks drawn as underlines. */
export function RichStem({ text }: { text: string }) {
  const parts = text.split(/(\((?:i|ii|iii|iv|v)\)\s*_{2,}|_{3,})/g);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 1) {
          const label = p.match(/\((i|ii|iii|iv|v)\)/)?.[1];
          return (
            <span key={i} className="blank-mark text-center text-xs font-bold text-cyan-300">
              {label ? `(${label})` : " "}
            </span>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

export function PassagePanel({ title, text, defaultOpen = true }: { title?: string; text: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-5 overflow-hidden rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.06]">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-cyan-100">
        <BookOpenText className="h-4 w-4" />
        <span className="flex-1">Reading passage{title ? `: ${title}` : ""}</span>
        <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="nice-scroll max-h-64 overflow-y-auto px-4 pb-4 text-[15px] leading-relaxed text-violet-50/90">{text}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export type OptionState = "idle" | "selected" | "correct" | "wrong" | "missed" | "dim";

export function OptionButton({
  letter,
  text,
  state,
  onClick,
  disabled,
  multi,
}: {
  letter: string;
  text: string;
  state: OptionState;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  multi?: boolean;
}) {
  const styles: Record<OptionState, string> = {
    idle: "border-white/10 bg-white/[0.04] hover:border-violet-300/50 hover:bg-violet-400/10",
    selected: "border-cyan-300 bg-cyan-400/25 shadow-[0_0_0_1px_rgba(34,227,255,0.5),0_12px_35px_-12px_rgba(34,227,255,0.7)]",
    correct: "border-emerald-300/80 bg-emerald-400/15 shadow-[0_0_0_1px_rgba(52,211,153,0.6),0_12px_35px_-12px_rgba(52,211,153,0.8)]",
    wrong: "border-rose-400/80 bg-rose-500/15 shadow-[0_0_0_1px_rgba(244,63,94,0.5)]",
    missed: "border-emerald-300/60 border-dashed bg-emerald-400/[0.07]",
    dim: "border-white/5 bg-white/[0.02] opacity-50",
  };
  const badge: Record<OptionState, string> = {
    idle: "bg-white/10 text-violet-100",
    selected: "bg-cyan-400 text-ink-950",
    correct: "bg-emerald-400 text-ink-950",
    wrong: "bg-rose-500 text-white",
    missed: "bg-emerald-400/30 text-emerald-100",
    dim: "bg-white/5 text-violet-200/50",
  };
  let icon: ReactNode = letter;
  if (state === "correct") icon = <Check className="h-4 w-4" strokeWidth={3} />;
  if (state === "wrong") icon = <X className="h-4 w-4" strokeWidth={3} />;

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { y: -3, rotateX: 6, scale: 1.01 }}
      whileTap={disabled ? undefined : { scale: 0.97, y: 1 }}
      animate={state === "wrong" ? { x: [0, -10, 10, -6, 6, 0] } : state === "correct" ? { scale: [1, 1.04, 1] } : { x: 0, scale: 1 }}
      transition={{ duration: 0.45 }}
      style={{ transformPerspective: 700 }}
      className={`group relative flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-[15px] text-white transition-colors ${styles[state]} ${disabled ? "cursor-default" : "cursor-pointer"}`}
    >
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center ${multi ? "rounded-lg" : "rounded-full"} text-sm font-black transition ${badge[state]}`}>{icon}</span>
      <span className="flex-1 leading-snug">{text}</span>
      {state === "missed" && <span className="text-xs font-semibold text-emerald-200">correct answer</span>}
    </motion.button>
  );
}

/** Shows the options of a question for answering or reviewing. */
export function OptionsBlock({
  item,
  chosen,
  reveal,
  onChoose,
  activeGroup,
}: {
  item: TestItem;
  chosen: number[][] | null;
  reveal: boolean;
  onChoose?: (g: number, orig: number, e: React.MouseEvent<HTMLButtonElement>) => void;
  activeGroup?: number;
}) {
  const q = item.q;
  return (
    <div className="space-y-5">
      {q.groups.map((group, g) => (
        <div
          key={g}
          className={
            q.groups.length > 1
              ? `rounded-2xl border p-3 transition-colors ${activeGroup === g && !reveal ? "border-cyan-300/40 bg-cyan-300/[0.04]" : "border-transparent"}`
              : ""
          }
        >
          {group.label && <div className="mb-2 text-xs font-bold uppercase tracking-widest text-cyan-200/80">{group.label}</div>}
          <div className={`grid gap-2.5 ${group.options.length > 4 ? "sm:grid-cols-2" : ""}`}>
            {item.order[g].map((orig, display) => {
              const opt = group.options[orig];
              const isSel = chosen?.[g]?.includes(orig) ?? false;
              const isAns = q.answer?.[g]?.includes(orig) ?? false;
              let state: OptionState = isSel ? "selected" : "idle";
              if (reveal) {
                if (isAns && isSel) state = "correct";
                else if (isSel && !isAns) state = "wrong";
                else if (isAns) state = "missed";
                else state = "dim";
              }
              return (
                <OptionButton
                  key={orig}
                  letter={"ABCDEFGHIJ"[display]}
                  text={opt.text}
                  state={state}
                  multi={q.kind === "multi"}
                  disabled={reveal || !onChoose}
                  onClick={(e) => onChoose?.(g, orig, e)}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function kindHint(item: TestItem): string | null {
  const q = item.q;
  if (q.kind === "multi") return `Choose ${q.answer?.[0].length ?? 2} answers that give the sentence the same meaning`;
  if (q.kind === "blanks") return `Pick one word for each of the ${q.groups.length} blanks`;
  return null;
}
