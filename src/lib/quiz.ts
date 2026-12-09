import type { Question } from "./types";

export interface TestItem {
  q: Question;
  bankName: string;
  /** order[g][displayIndex] = original option index */
  order: number[][];
}

export type TestMode = "exam" | "practice";

export interface TestSession {
  id: string;
  mode: TestMode;
  items: TestItem[];
  /** chosen ORIGINAL option indexes per group, per question */
  answers: (number[][] | null)[];
  /** practice mode: question has been checked */
  checked: boolean[];
  flagged: boolean[];
  current: number;
  startedAt: number;
  elapsedMs: number;
  timeLimitSec?: number;
  finishedAt?: number;
  title: string;
}

export interface AttemptSummary {
  id: string;
  title: string;
  date: number;
  total: number;
  correct: number;
  durationMs: number;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const FIXED_ORDER = /\b(all|none|both|neither)\s+(of\s+)?(the\s+)?(above|these|of them)\b|^both\b|^(a|b|c)\s*(and|&)\s*(b|c|d)\b/i;

export interface PoolItem {
  q: Question;
  bankName: string;
}

export interface BuildOptions {
  count: number;
  shuffleOptions: boolean;
  preferUnseen: boolean;
  seen: Set<string>;
}

/**
 * Picks `count` questions spread across all sections, and across the beginning,
 * middle and end of each section, then interleaves them so consecutive questions
 * rarely come from the same section.
 */
export function buildTest(pool: PoolItem[], opts: BuildOptions): TestItem[] {
  const usable = pool.filter((p) => p.q.answer);
  const count = Math.min(opts.count, usable.length);

  // bucket by bank+section
  const buckets = new Map<string, PoolItem[]>();
  for (const p of usable) {
    const k = `${p.bankName}::${p.q.section}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(p);
  }

  // inside each bucket: stratified shuffle over thirds (start / middle / end), unseen first
  const prepared = new Map<string, PoolItem[]>();
  for (const [k, items] of buckets) {
    const thirds = [0, 1, 2].map((t) => shuffle(items.slice(Math.floor((t * items.length) / 3), Math.floor(((t + 1) * items.length) / 3))));
    const mixed: PoolItem[] = [];
    const startThird = Math.floor(Math.random() * 3);
    for (let i = 0; mixed.length < items.length; i++) {
      const th = thirds[(startThird + i) % 3];
      if (th.length) mixed.push(th.shift()!);
    }
    if (opts.preferUnseen) {
      const unseen = mixed.filter((p) => !opts.seen.has(p.q.id));
      const seen = mixed.filter((p) => opts.seen.has(p.q.id));
      prepared.set(k, [...unseen, ...seen]);
    } else prepared.set(k, mixed);
  }

  // proportional allocation with random remainder
  const keys = shuffle([...prepared.keys()]);
  const alloc = new Map<string, number>();
  let assigned = 0;
  for (const k of keys) {
    const n = Math.floor((prepared.get(k)!.length / usable.length) * count);
    alloc.set(k, n);
    assigned += n;
  }
  let guard = 0;
  while (assigned < count && guard++ < 100000) {
    const k = keys[Math.floor(Math.random() * keys.length)];
    if (alloc.get(k)! < prepared.get(k)!.length) {
      alloc.set(k, alloc.get(k)! + 1);
      assigned++;
    }
  }

  const picked = new Map<string, PoolItem[]>();
  for (const k of keys) picked.set(k, prepared.get(k)!.slice(0, alloc.get(k)!));

  // interleave: weighted random by remaining, avoid repeating the previous section
  const result: PoolItem[] = [];
  let prev = "";
  while (result.length < count) {
    const avail = keys.filter((k) => picked.get(k)!.length);
    if (!avail.length) break;
    const choices = avail.length > 1 ? avail.filter((k) => k !== prev) : avail;
    const total = choices.reduce((s, k) => s + picked.get(k)!.length, 0);
    let r = Math.random() * total;
    let chosen = choices[0];
    for (const k of choices) {
      r -= picked.get(k)!.length;
      if (r <= 0) {
        chosen = k;
        break;
      }
    }
    result.push(picked.get(chosen)!.shift()!);
    prev = chosen;
  }

  return result.map(({ q, bankName }) => ({
    q,
    bankName,
    order: q.groups.map((g) => {
      const idx = g.options.map((_, i) => i);
      const fixed = g.options.some((o) => FIXED_ORDER.test(o.text));
      return opts.shuffleOptions && !fixed ? shuffle(idx) : idx;
    }),
  }));
}

export function isAnswered(item: TestItem, chosen: number[][] | null): boolean {
  if (!chosen) return false;
  return item.q.groups.every((_, g) => {
    const need = item.q.kind === "multi" ? item.q.answer?.[0].length ?? 1 : 1;
    return (chosen[g]?.length ?? 0) >= need;
  });
}

export function isCorrect(q: Question, chosen: number[][] | null): boolean {
  if (!chosen || !q.answer) return false;
  return q.answer.every((ans, g) => {
    const c = chosen[g] ?? [];
    return c.length === ans.length && ans.every((a) => c.includes(a));
  });
}

export function letterFor(item: TestItem, g: number, originalIdx: number): string {
  const display = item.order[g].indexOf(originalIdx);
  return "ABCDEFGHIJ"[display] ?? "?";
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}
