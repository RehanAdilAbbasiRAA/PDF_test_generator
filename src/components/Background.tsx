"use client";

import { motion } from "motion/react";

export default function Background() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[radial-gradient(ellipse_at_top,#1a1450_0%,#0a0820_45%,#05040f_100%)]">
      <div className="stars" />
      <motion.div
        className="orb h-[38rem] w-[38rem] bg-[#7c3aed]"
        style={{ left: "-12rem", top: "-10rem" }}
        animate={{ x: [0, 120, 40, 0], y: [0, 60, 140, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="orb h-[30rem] w-[30rem] bg-[#06b6d4]"
        style={{ right: "-10rem", top: "10rem", opacity: 0.32 }}
        animate={{ x: [0, -100, -30, 0], y: [0, 80, -40, 0] }}
        transition={{ duration: 30, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="orb h-[26rem] w-[26rem] bg-[#db2777]"
        style={{ left: "35%", bottom: "-12rem", opacity: 0.28 }}
        animate={{ x: [0, 80, -60, 0], y: [0, -60, -20, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="grid-floor" />
    </div>
  );
}
