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
            <span key={i} className="blank-mark text-center font-mono text-xs font-semibold text-accent" aria-label={label ? `blank ${label}` : "blank"}>
              {label ? `(${label})` : " "}
            </span>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

export function PassagePanel({ title, text, defaultOpen = true, action }: { title?: string; text: string; defaultOpen?: boolean; action?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-5 overflow-hidden rounded-xl border border-line bg-bg/60">
      <div className="flex items-center">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-11 flex-1 items-center gap-2 px-4 text-left text-sm font-medium">
          <BookOpenText className="h-4 w-4 text-muted" />
          <span className="flex-1">Reading passage{title ? `: ${title}` : ""}</span>
          <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {action}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
            <div className="nice-scroll max-h-64 overflow-y-auto border-t border-line px-4 py-3 text-[15px] leading-relaxed text-muted">{text}</div>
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
  onClick?: () => void;
  disabled?: boolean;
  multi?: boolean;
}) {
  const box: Record<OptionState, string> = {
    idle: "border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3",
    selected: "border-accent bg-accent-soft",
    correct: "border-ok/70 bg-ok-soft",
    wrong: "border-bad/70 bg-bad-soft",
    missed: "border-ok/50 border-dashed bg-transparent",
    dim: "border-line bg-transparent opacity-55",
  };
  const badge: Record<OptionState, string> = {
    idle: "bg-surface-3 text-muted",
    selected: "bg-accent text-accent-ink",
    correct: "bg-ok text-bg",
    wrong: "bg-bad text-bg",
    missed: "bg-ok-soft text-ok",
    dim: "bg-surface-2 text-faint",
  };
  let icon: ReactNode = letter;
  if (state === "correct") icon = <Check className="h-4 w-4" strokeWidth={3} />;
  if (state === "wrong") icon = <X className="h-4 w-4" strokeWidth={3} />;
  const srState = state === "correct" ? ", correct, your answer" : state === "wrong" ? ", your answer, wrong" : state === "missed" ? ", correct answer" : state === "selected" ? ", selected" : "";

  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={state === "selected" || undefined}
      aria-label={`${letter}: ${text}${srState}`}
      whileTap={disabled ? undefined : { scale: 0.985 }}
      animate={state === "wrong" ? { x: [0, -6, 6, -3, 3, 0] } : state === "correct" ? { scale: [1, 1.02, 1] } : { x: 0, scale: 1 }}
      transition={{ duration: 0.4 }}
      className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-[15px] leading-snug transition-colors duration-150 ${box[state]} ${disabled ? "cursor-default" : ""}`}
    >
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center ${multi ? "rounded-md" : "rounded-full"} text-[13px] font-semibold transition-colors ${badge[state]}`}>{icon}</span>
      <span className="flex-1">{text}</span>
      {state === "missed" && <span className="shrink-0 text-xs font-medium text-ok">Correct answer</span>}
      {state === "wrong" && <span className="shrink-0 text-xs font-medium text-bad">Your answer</span>}
    </motion.button>
  );
}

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
  onChoose?: (g: number, orig: number) => void;
  activeGroup?: number;
}) {
  const q = item.q;
  return (
    <div className="space-y-4">
      {q.groups.map((group, g) => (
        <div
          key={g}
          role="group"
          aria-label={group.label ?? "Options"}
          className={q.groups.length > 1 ? `rounded-xl border p-3 transition-colors ${activeGroup === g && !reveal ? "border-line-strong bg-surface/60" : "border-transparent"}` : ""}
        >
          {group.label && <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{group.label}</div>}
          <div className={`grid gap-2 ${group.options.length > 4 ? "sm:grid-cols-2" : ""}`}>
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
                  onClick={() => onChoose?.(g, orig)}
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
