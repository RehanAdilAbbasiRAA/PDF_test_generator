"use client";

import { AnimatePresence, motion } from "motion/react";
import { Headphones, History, Menu, PenLine, Upload, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useState } from "react";
import { sfx } from "@/lib/sound";
import { usePrefs } from "./prefs";

export type NavTarget = "upload" | "test" | "listen" | "history";

const LINKS: { id: NavTarget; label: string; icon: typeof Upload }[] = [
  { id: "upload", label: "Add PDFs", icon: Upload },
  { id: "test", label: "Build test", icon: PenLine },
  { id: "listen", label: "Listen & learn", icon: Headphones },
  { id: "history", label: "History", icon: History },
];

export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="6" y="3" width="20" height="25" rx="4" fill="#26262a" stroke="rgba(255,255,255,0.16)" />
      <rect x="3" y="6" width="20" height="23" rx="4" fill="#f4f4f5" />
      <rect x="7" y="11" width="9" height="2" rx="1" fill="#a1a1aa" />
      <rect x="7" y="16" width="12" height="2" rx="1" fill="#a1a1aa" />
      <circle cx="20" cy="23" r="6.5" fill="#c6f24e" />
      <path d="M17.2 23.1l1.9 1.9 3.8-3.9" stroke="#0d1203" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Navbar({ active, onNavigate, inTest }: { active: NavTarget | null; onNavigate: (t: NavTarget) => void; inTest: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { prefs, update } = usePrefs();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const go = (t: NavTarget) => {
    setOpen(false);
    onNavigate(t);
  };

  const soundBtn = (
    <button
      onClick={() => {
        update({ sound: !prefs.sound });
        if (!prefs.sound) sfx.select();
      }}
      aria-label={prefs.sound ? "Turn sound effects off" : "Turn sound effects on"}
      aria-pressed={prefs.sound}
      className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink"
    >
      {prefs.sound ? <Volume2 className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px]" />}
    </button>
  );

  return (
    <header className={`sticky top-0 z-40 transition-[background,border-color,backdrop-filter] duration-300 ${scrolled || open ? "border-b border-line bg-bg/80 backdrop-blur-xl" : "border-b border-transparent"}`}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6" aria-label="Main">
        <button onClick={() => go("upload")} className="flex items-center gap-2.5 rounded-lg" aria-label="PDF Test Generator, home">
          <LogoMark />
          <span className="text-[15px] font-semibold tracking-tight">PDF Test Generator</span>
        </button>

        <div className="ml-6 hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <button
              key={l.id}
              onClick={() => go(l.id)}
              aria-current={active === l.id ? "page" : undefined}
              className={`relative rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active === l.id ? "text-ink" : "text-muted hover:text-ink"}`}
            >
              {active === l.id && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg bg-surface-2" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
              <span className="relative">{l.label}</span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1">
          {inTest && <span className="mr-2 hidden rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent sm:inline">Test in progress</span>}
          {soundBtn}
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink transition-colors hover:bg-surface-2 md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={open ? "x" : "m"} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
                {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-line md:hidden"
          >
            <ul className="mx-auto max-w-7xl space-y-1 px-4 py-3">
              {LINKS.map((l, i) => (
                <motion.li key={l.id} initial={{ x: -12, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.04 * i }}>
                  <button
                    onClick={() => go(l.id)}
                    aria-current={active === l.id ? "page" : undefined}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium transition-colors ${active === l.id ? "bg-surface-2 text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
                  >
                    <l.icon className="h-[18px] w-[18px]" />
                    {l.label}
                  </button>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
