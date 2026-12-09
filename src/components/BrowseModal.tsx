"use client";

import { motion } from "motion/react";
import { Lightbulb, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Bank } from "@/lib/types";
import type { TestItem } from "@/lib/quiz";
import { OptionsBlock, PassagePanel, RichStem } from "./QuestionView";

/** "Pass 1: read" study view: every question with its answer highlighted. */
export default function BrowseModal({ bank, onClose }: { bank: Bank; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("all");
  const [limit, setLimit] = useState(30);
  const [hide, setHide] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bank.questions.filter(
      (x) =>
        (section === "all" || x.section === section) &&
        (!q || x.stem.toLowerCase().includes(q) || x.groups.some((g) => g.options.some((o) => o.text.toLowerCase().includes(q)))),
    );
  }, [bank, query, section]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex justify-center bg-black/70 p-2 backdrop-blur-md sm:p-6" onClick={onClose}>
      <motion.div
        initial={{ y: 60, rotateX: 20, opacity: 0 }}
        animate={{ y: 0, rotateX: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 20 }}
        style={{ transformPerspective: 1200 }}
        onClick={(e) => e.stopPropagation()}
        className="glass-strong flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-3xl"
      >
        <div className="border-b border-white/10 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold uppercase tracking-widest text-cyan-200">Study mode</div>
              <div className="truncate text-lg font-black text-white">{bank.name}</div>
            </div>
            <button onClick={onClose} className="rounded-xl bg-white/5 p-2 text-white hover:bg-white/10" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3">
              <Search className="h-4 w-4 text-violet-200/60" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(30);
                }}
                placeholder="Search questions…"
                className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-violet-200/40"
              />
            </div>
            <select
              value={section}
              onChange={(e) => {
                setSection(e.target.value);
                setLimit(30);
              }}
              className="max-w-[260px] rounded-xl border border-white/10 bg-ink-800 px-3 py-2 text-sm text-white outline-none"
            >
              <option value="all">All topics ({bank.questions.length})</option>
              {bank.sections.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                setHide((h) => !h);
                setRevealed(new Set());
              }}
              className={`rounded-xl px-3 py-2 text-sm font-bold ${hide ? "bg-cyan-400/20 text-cyan-100" : "bg-white/5 text-violet-100"}`}
            >
              {hide ? "Answers hidden (cover test)" : "Answers shown"}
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
          <div className="text-xs text-violet-200/50">{list.length} questions</div>
          {list.slice(0, limit).map((q) => {
            const item: TestItem = { q, bankName: bank.name, order: q.groups.map((g) => g.options.map((_, i) => i)) };
            const show = !hide || revealed.has(q.id);
            return (
              <div key={q.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-2 flex flex-wrap gap-2 text-[11px] text-violet-200/60">
                  <span className="rounded-full bg-white/10 px-2 py-0.5 font-bold text-white">#{q.number}</span>
                  <span>{q.section}</span>
                  <span>· page {q.page}</span>
                </div>
                {q.passage && <PassagePanel title={q.passage.title} text={q.passage.text} defaultOpen={false} />}
                <div className="font-semibold text-white">
                  <RichStem text={q.stem} />
                </div>
                <div className="mt-3">
                  <OptionsBlock item={item} chosen={show ? q.answer : null} reveal={show} />
                </div>
                {show && q.explanation && (
                  <div className="mt-3 flex gap-2 text-sm text-amber-50/85">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <span>
                      {q.tags?.length ? <b className="mr-1 text-amber-200">[{q.tags.join(", ")}]</b> : null}
                      {q.explanation}
                    </span>
                  </div>
                )}
                {!show && (
                  <button
                    onClick={() => setRevealed((r) => new Set(r).add(q.id))}
                    className="mt-3 rounded-lg bg-cyan-400/15 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-400/25"
                  >
                    Reveal answer
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
