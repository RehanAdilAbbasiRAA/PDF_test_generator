"use client";

import { motion } from "motion/react";
import { Eye, EyeOff, Lightbulb, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Bank } from "@/lib/types";
import type { TestItem } from "@/lib/quiz";
import { OptionsBlock, PassagePanel, RichStem } from "./QuestionView";

/** Read through a whole bank, answers shown or covered. */
export default function BrowseModal({ bank, onClose }: { bank: Bank; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("all");
  const [limit, setLimit] = useState(30);
  const [hide, setHide] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bank.questions.filter(
      (x) => (section === "all" || x.section === section) && (!q || x.stem.toLowerCase().includes(q) || x.groups.some((g) => g.options.some((o) => o.text.toLowerCase().includes(q)))),
    );
  }, [bank, query, section]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex justify-center bg-black/70 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="study-title"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0, transition: { duration: 0.15 } }}
        transition={{ type: "spring", stiffness: 260, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="panel flex h-full w-full max-w-3xl flex-col overflow-hidden sm:rounded-2xl"
      >
        <div className="border-b border-line p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-accent">Study</p>
              <h2 id="study-title" className="truncate text-lg font-semibold">
                {bank.name}
              </h2>
            </div>
            <button ref={closeRef} onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink" aria-label="Close study view">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="flex min-h-10 min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 focus-within:border-accent">
              <Search className="h-4 w-4 text-faint" />
              <span className="sr-only">Search questions</span>
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(30);
                }}
                placeholder="Search questions"
                className="w-full bg-transparent text-sm outline-none placeholder:text-faint"
              />
            </label>
            <label className="min-w-0 max-w-full">
              <span className="sr-only">Topic</span>
              <select
                value={section}
                onChange={(e) => {
                  setSection(e.target.value);
                  setLimit(30);
                }}
                className="min-h-10 w-full max-w-[280px] rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent"
              >
                <option value="all">All topics ({bank.questions.length})</option>
                {bank.sections.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.count})
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => {
                setHide((h) => !h);
                setRevealed(new Set());
              }}
              aria-pressed={hide}
              className="group btn-ghost inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm"
            >
              {hide ? <EyeOff className="ico-blink h-4 w-4" /> : <Eye className="ico-blink h-4 w-4" />}
              {hide ? "Answers covered" : "Answers shown"}
            </button>
          </div>
        </div>
        <div
          className="nice-scroll flex-1 space-y-3 overflow-y-auto p-4 sm:p-5"
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.scrollTop + el.clientHeight > el.scrollHeight - 400 && limit < list.length) setLimit((l) => l + 30);
          }}
        >
          <p className="text-xs text-faint">{list.length} questions</p>
          {list.slice(0, limit).map((q) => {
            const item: TestItem = { q, bankName: bank.name, order: q.groups.map((g) => g.options.map((_, i) => i)) };
            const show = !hide || revealed.has(q.id);
            return (
              <article key={q.id} className="rounded-xl border border-line bg-surface-2/50 p-4 transition-colors duration-200 hover:border-line-strong hover:bg-surface-2">
                <div className="mb-2 flex flex-wrap gap-2 text-xs text-faint">
                  <span className="font-medium text-muted">#{q.number}</span>
                  <span>{q.section}</span>
                  <span>· page {q.page}</span>
                </div>
                {q.passage && <PassagePanel title={q.passage.title} text={q.passage.text} defaultOpen={false} />}
                <p className="font-medium leading-relaxed">
                  <RichStem text={q.stem} />
                </p>
                <div className="mt-3">
                  <OptionsBlock item={item} chosen={show ? q.answer : null} reveal={show} />
                </div>
                {show && q.explanation && (
                  <p className="mt-3 flex gap-2 text-sm leading-relaxed text-muted">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                    <span>
                      {q.tags?.length ? <b className="mr-1 font-mono text-xs text-warn">{q.tags.join(", ")}</b> : null}
                      {q.explanation}
                    </span>
                  </p>
                )}
                {!show && (
                  <button onClick={() => setRevealed((r) => new Set(r).add(q.id))} className="btn-ghost mt-3 min-h-9 rounded-lg px-3 text-xs font-medium">
                    Reveal answer
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
