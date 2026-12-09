"use client";

/* ------------------------------------------------------------------ *
 *  Scroll animation primitives.
 *  Everything animates transform + opacity only (GPU-composited) and is
 *  driven by motion values or IntersectionObserver, so scrolling never
 *  causes React re-renders. Reduced-motion users get plain fades via
 *  <MotionConfig reducedMotion="user">.
 * ------------------------------------------------------------------ */

import { motion, useReducedMotion, useScroll, useSpring, useTransform, type HTMLMotionProps } from "motion/react";
import { useRef, type ReactNode } from "react";

export type RevealFrom = "up" | "left" | "right" | "flip" | "zoom";

const EASE = [0.22, 1, 0.36, 1] as const;

const START: Record<RevealFrom, Record<string, number>> = {
  up: { opacity: 0, y: 70, rotateX: 18 },
  left: { opacity: 0, x: -90, rotateY: 22 },
  right: { opacity: 0, x: 90, rotateY: -22 },
  flip: { opacity: 0, y: 40, rotateX: -75 },
  zoom: { opacity: 0, scale: 0.86, rotateX: 14, y: 30 },
};

/** Fades/rotates an element into place the first time it scrolls into view. */
export function Reveal({
  children,
  from = "up",
  delay = 0,
  duration = 0.85,
  amount = 0.2,
  className,
  as = "div",
  ...rest
}: {
  children: ReactNode;
  from?: RevealFrom;
  delay?: number;
  duration?: number;
  amount?: number;
  className?: string;
  as?: "div" | "li" | "section" | "article" | "aside";
} & Omit<HTMLMotionProps<"div">, "children">) {
  const reduce = useReducedMotion();
  const Comp = motion[as] as typeof motion.div;
  return (
    <Comp
      initial={reduce ? { opacity: 0 } : START[from]}
      whileInView={{ opacity: 1, x: 0, y: 0, rotateX: 0, rotateY: 0, scale: 1 }}
      viewport={{ once: true, amount }}
      transition={{ duration, delay, ease: EASE }}
      style={{ transformPerspective: 1200, transformOrigin: from === "flip" ? "50% 0%" : "50% 50%" }}
      className={className}
      {...rest}
    >
      {children}
    </Comp>
  );
}

/**
 * Scroll-linked entrance: as the block travels from the bottom of the
 * viewport to its resting place, it lifts, un-tilts and scales into position.
 */
export function ScrollRise({ children, className, tilt = 28, distance = 160, side = 0 }: { children: ReactNode; className?: string; tilt?: number; distance?: number; side?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.55"] });
  const p = useSpring(scrollYProgress, { stiffness: 140, damping: 26, mass: 0.4 });
  const rotateX = useTransform(p, [0, 1], [tilt, 0]);
  const rotateY = useTransform(p, [0, 1], [side * 14, 0]);
  const y = useTransform(p, [0, 1], [distance, 0]);
  const x = useTransform(p, [0, 1], [side * 120, 0]);
  const scale = useTransform(p, [0, 1], [0.9, 1]);
  const opacity = useTransform(p, [0, 0.55], [0, 1]);
  return (
    <motion.div
      ref={ref}
      className={className}
      style={reduce ? undefined : { rotateX, rotateY, y, x, scale, opacity, transformPerspective: 1400, transformOrigin: "50% 100%" }}
    >
      {children}
    </motion.div>
  );
}

/** Section heading that slides up word by word on first view. */
export function SectionTitle({ eyebrow, title, accent, sub, id }: { eyebrow: string; title: string; accent: string; sub?: string; id?: string }) {
  const words = title.split(" ");
  return (
    <div className="mb-10">
      <Reveal from="left" duration={0.6}>
        <p className="flex items-center gap-2 text-sm font-medium text-accent">
          <span className="h-px w-8 bg-accent" aria-hidden />
          {eyebrow}
        </p>
      </Reveal>
      <motion.h2
        id={id}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.6 }}
        transition={{ staggerChildren: 0.06 }}
        className="mt-2 text-[clamp(1.9rem,1.2rem+2.2vw,3.25rem)] font-semibold leading-[1.1] tracking-[-0.02em]"
      >
        {[...words.map((w) => ({ w, accent: false })), { w: accent, accent: true }].map(({ w, accent: isAccent }, i) => (
          <span key={i} className="inline-block overflow-hidden pb-[0.12em] align-bottom">
            <motion.span
              className={isAccent ? "serif inline-block italic text-accent" : "mr-[0.25em] inline-block"}
              variants={{ hidden: { y: "110%", rotate: 6 }, show: { y: "0%", rotate: 0, transition: { duration: 0.7, ease: EASE } } }}
            >
              {w}
            </motion.span>
          </span>
        ))}
      </motion.h2>
      {sub && (
        <Reveal from="up" delay={0.15} duration={0.7}>
          <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-muted">{sub}</p>
        </Reveal>
      )}
    </div>
  );
}

/** Thin bar at the very top showing how far down the page you are. */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 200, damping: 30, mass: 0.3 });
  return <motion.div aria-hidden className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-accent" style={{ scaleX }} />;
}
