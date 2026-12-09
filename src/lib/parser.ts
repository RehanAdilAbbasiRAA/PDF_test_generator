import type { Bank, Option, OptionGroup, ParseOptions, Passage, Question, QuestionKind, SectionInfo } from "./types";

/* ------------------------------------------------------------------ *
 *  MCQ parser
 *
 *  Handles the common layouts that LLM-generated MCQ books use:
 *   - "Q12. stem (A) x (B) y [CORRECT] (C) z (D) w"  +  "Why: ..."
 *   - "12. stem" with options on separate lines "A) x" / "(a) x"
 *   - "Answer: B" / "Correct answer: (B)" lines under each question
 *   - multi-blank questions:  "Blank (i): (A) .. (B) .. Blank (ii): ..."
 *   - choose-two questions (answer "B, D")
 *   - reading passages that apply to the questions after them
 *   - separate "Answers and Explanations" sections after each part
 *   - a "Quick Answer Key" at the end ("1-B 2-C ...")
 *  Pages before the first question (cover, how-to-use, rulebook...) and
 *  after the last answer are ignored automatically.
 * ------------------------------------------------------------------ */

const LETTERS = "ABCDEFGHIJ";

const RX_Q_PREFIXED = /^\s*Q(?:uestion)?\s*(?:No\.?\s*)?[.#:]?\s*(\d{1,4})\s*[.):\-]?\s+(?=\S)/i;
const RX_Q_PLAIN = /^\s*(\d{1,4})\s*[.)]\s*(?=\S)/;
const RX_ANSWER_HEADER =
  /^\s*(?:quick\s+)?(?:answers?(?:\s+(?:and|&)\s+explanations?)?|answer\s+key|key\s+to\s+answers|answer\s+sheet|solutions?(?:\s+(?:and|&)\s+explanations?)?)\s*[:.]?\s*$/i;
const RX_ANSWER_HEADER_LOOSE = /^\s*(?:quick\s+)?answer\s+key\b/i;
const RX_PART_HEADER =
  /^\s*(?:part|section|chapter|unit|module|exercise|paper|test|topic|subject|category)\s*[-:#]?\s*(?:\d+|[ivxlc]+\b|[a-z]\b)?\s*[:.\-–—]?\s*[A-Za-z(]/i;
const RX_COUNT_HEADER = /\(\s*\d+\s*(?:mcqs?|questions?|qs|items)\s*\)\s*$/i;
const RX_PASSAGE =
  /^\s*(?:read\s+the\s+(?:following\s+)?passage|passage\s*(?:\d+|[ivx]+)?\s*[:.\-–—]|comprehension\s+passage|directions?\s*[:(].{0,80}passage)/i;
const RX_PAGE_NUM = /^\s*(?:page\s*)?\d{1,4}\s*(?:(?:of|\/)\s*\d{1,4})?\s*$/i;
const RX_CORRECT_MARK = /\s*(?:\[\s*correct\s*\]|\(\s*correct\s*\)|\{\s*correct\s*\}|[✓✔✅☑]|←\s*correct|<-+\s*correct|\(\s*right\s*\)|\[\s*answer\s*\])\s*/gi;
const RX_EXPLANATION = /(?:^|\n|\s)(?:why|explanation|explained|reason|rationale|solution|because)\s*[:\-–—]\s*/i;
const RX_INLINE_ANSWER =
  /(?:^|\n|\s)(?:correct\s+(?:answer|option)|right\s+answer|answer|ans)\s*(?:is)?\s*[:\-–—=]\s*(?:option\s*)?\(?([A-Ja-j])\)?((?:\s*(?:,|&|and)\s*\(?[A-Ja-j]\)?)*)(?![A-Za-z])\.?\s*(?:[:\-–—]?\s*[^\n]*)?/i;

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Or|Of|The|In|On|With|To|A|An)\b/g, (m) => m.toLowerCase()).replace(/^./, (m) => m.toUpperCase());
}

function cleanSectionName(s: string): string {
  let t = norm(s)
    .replace(RX_COUNT_HEADER, "")
    .replace(/\(\s*Q?\d+\s*(?:to|-|–)\s*Q?\d+\s*\)\s*$/i, "")
    .trim();
  t = titleCase(t);
  return t || "General";
}

/** Remove running headers / footers / page numbers. */
function cleanPages(pages: string[]): { text: string; page: number }[] {
  const freq = new Map<string, number>();
  const key = (l: string) => l.replace(/\d+/g, "#").toLowerCase();
  const pageLines = pages.map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean));
  for (const lines of pageLines) {
    const seen = new Set<string>();
    const edge = [...lines.slice(0, 3), ...lines.slice(-3)];
    for (const l of edge) {
      if (l.length > 140) continue;
      const k = key(l);
      if (seen.has(k)) continue;
      seen.add(k);
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.3));
  const out: { text: string; page: number }[] = [];
  pageLines.forEach((lines, i) => {
    lines.forEach((l, li) => {
      if (RX_PAGE_NUM.test(l)) return;
      const k = key(l);
      const atEdge = li < 3 || li >= lines.length - 3;
      if (atEdge && pages.length >= 4 && (freq.get(k) ?? 0) >= threshold && !RX_Q_PREFIXED.test(l) && !/^\(?[A-J][.)]/.test(l)) return;
      out.push({ text: l, page: i });
    });
  });
  return out;
}

interface Marker {
  letter: string;
  start: number; // index of marker start
  end: number; // index after marker
}

/** Finds a sequential A,B,C... run of markers with the given regex. */
function sequentialMarkers(text: string, rx: RegExp, minCount: number): Marker[] | null {
  const all: Marker[] = [];
  const re = new RegExp(rx.source, rx.flags.includes("g") ? rx.flags : rx.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const letter = (m[1] ?? m[2]).toUpperCase();
    const markStart = m.index + (m[0].length - m[0].trimStart().length);
    all.push({ letter, start: markStart, end: m.index + m[0].length });
    if (m[0].length === 0) re.lastIndex++;
  }
  // try every "A" as a starting point, keep the longest run
  let best: Marker[] | null = null;
  for (let i = 0; i < all.length; i++) {
    if (all[i].letter !== "A") continue;
    const run = [all[i]];
    let j = i + 1;
    while (j < all.length) {
      const expected = LETTERS[run.length];
      if (all[j].letter === expected && all[j].start >= run[run.length - 1].end) run.push(all[j]);
      j++;
    }
    if (!best || run.length > best.length) best = run;
  }
  return best && best.length >= minCount ? best : null;
}

function findOptionMarkers(text: string): Marker[] | null {
  return (
    sequentialMarkers(text, /\(([A-Ja-j])\)\s*/g, 2) ??
    sequentialMarkers(text, /(?:^|\n)\s*\[?([A-Ja-j])\s*[.)\]:]\s+/g, 2) ??
    sequentialMarkers(text, /(?:^|\s)([A-J])[.)]\s+/g, 3)
  );
}

interface ParsedOptions {
  stem: string;
  options: Option[];
  correct: number[];
}

function splitOptions(text: string): ParsedOptions | null {
  const markers = findOptionMarkers(text);
  if (!markers) return null;
  const stem = text.slice(0, markers[0].start);
  const options: Option[] = [];
  const correct: number[] = [];
  markers.forEach((mk, i) => {
    let raw = text.slice(mk.end, i + 1 < markers.length ? markers[i + 1].start : undefined);
    RX_CORRECT_MARK.lastIndex = 0;
    if (RX_CORRECT_MARK.test(raw)) {
      correct.push(i);
      raw = raw.replace(RX_CORRECT_MARK, " ");
    }
    // trailing asterisk as correct marker: "(B) Paris *"
    if (/\*\s*$/.test(raw) && !/\*.*\*/.test(raw)) {
      correct.push(i);
      raw = raw.replace(/\*\s*$/, "");
    }
    options.push({ label: mk.letter, text: norm(raw).replace(/[;,]$/, "") });
  });
  return { stem, options, correct };
}

function lettersToIndexes(letters: string[]): number[] {
  return letters.map((l) => LETTERS.indexOf(l.toUpperCase())).filter((i) => i >= 0);
}

function parseLetterList(first: string, rest: string | undefined): string[] {
  const out = [first.toUpperCase()];
  if (rest) for (const m of rest.matchAll(/[A-Ja-j]/g)) out.push(m[0].toUpperCase());
  return out;
}

interface RawQuestion {
  scope: number;
  number: number;
  lines: string[];
  section: string;
  passage?: Passage;
  page: number;
}

interface BuiltQuestion extends Question {
  scope: number;
}

function buildQuestion(raw: RawQuestion, bankId: string, idx: number): BuiltQuestion | null {
  let text = raw.lines.join("\n");

  // inline "Answer: B" line
  let inlineLetters: string[] | null = null;
  const am = text.match(RX_INLINE_ANSWER);
  if (am && am.index !== undefined) {
    // only accept if it appears after at least one option marker
    const before = text.slice(0, am.index);
    if (findOptionMarkers(before)) {
      inlineLetters = parseLetterList(am[1], am[2]);
      const tail = am[0].replace(/^[\s\S]*?\(?[A-Ja-j]\)?((?:\s*(?:,|&|and)\s*\(?[A-Ja-j]\)?)*)\.?\s*/, "");
      text = before + "\n" + (RX_EXPLANATION.test(tail) ? tail : "") + text.slice(am.index + am[0].length);
    }
  }

  // explanation
  let explanation: string | undefined;
  const em = text.match(RX_EXPLANATION);
  if (em && em.index !== undefined && findOptionMarkers(text.slice(0, em.index))) {
    explanation = norm(text.slice(em.index + em[0].length));
    text = text.slice(0, em.index);
  }

  // multi-blank?
  const blankRx = /Blank\s*\(?\s*([ivx]+|\d+)\s*\)?\s*[:.\-]/gi;
  const blankHits = [...text.matchAll(blankRx)];
  let stem = "";
  const groups: OptionGroup[] = [];
  const inlineCorrect: number[][] = [];

  if (blankHits.length >= 2) {
    stem = text.slice(0, blankHits[0].index);
    for (let i = 0; i < blankHits.length; i++) {
      const start = blankHits[i].index! + blankHits[i][0].length;
      const end = i + 1 < blankHits.length ? blankHits[i + 1].index : undefined;
      const parsed = splitOptions(text.slice(start, end));
      if (!parsed || parsed.options.length < 2) return null;
      groups.push({ label: `Blank (${blankHits[i][1]})`, options: parsed.options });
      inlineCorrect.push(parsed.correct);
    }
  } else {
    const parsed = splitOptions(text);
    if (!parsed || parsed.options.length < 2) return null;
    stem = parsed.stem;
    groups.push({ options: parsed.options });
    inlineCorrect.push(parsed.correct);
  }

  stem = norm(stem);
  if (!stem && !raw.passage) return null;
  if (stem.length > 1500) return null;
  for (const g of groups) {
    if (g.options.some((o) => o.text.length > 400 || !o.text)) return null;
  }

  let answer: number[][] | null = null;
  let kind: QuestionKind = groups.length > 1 ? "blanks" : "single";
  let answerSource: Question["answerSource"];

  if (inlineCorrect.every((c) => c.length > 0)) {
    answer = inlineCorrect;
    answerSource = "inline";
  } else if (inlineLetters) {
    const idxs = lettersToIndexes(inlineLetters);
    answer = groups.length > 1 ? idxs.map((i) => [i]) : [idxs];
    answerSource = "inline";
  }
  if (kind === "single" && answer && answer[0].length > 1) kind = "multi";

  return {
    id: `${bankId}-${raw.scope}-${raw.number}-${idx}`,
    scope: raw.scope,
    number: raw.number,
    section: raw.section,
    stem,
    passage: raw.passage,
    groups,
    answer: answer && validAnswer(answer, groups) ? answer : null,
    kind,
    explanation: explanation || undefined,
    answerSource: answer ? answerSource : undefined,
    page: raw.page,
  };
}

function validAnswer(answer: number[][], groups: OptionGroup[]): boolean {
  if (answer.length !== groups.length) return false;
  return answer.every((a, g) => a.length > 0 && a.every((i) => i >= 0 && i < groups[g].options.length));
}

interface KeyEntry {
  n: number;
  letters: string[];
  start: number;
  end: number;
  answerText?: string;
}

interface AnswerBlock {
  text: string;
  scopes: number[]; // scopes it may apply to, in order
}

const SENTINEL = "\u0000";

const RX_KEY_ENTRY =
  /(?<![\w.\-/])(\d{1,4})\s*(?:[.):]|-(?=\s*\(?[A-J]\b))\s*\(?([A-J])\)?((?:\s*(?:,|&|and)\s*\(?[A-J]\)?(?![A-Za-z]))*)(?![A-Za-z0-9])/g;

function parseAnswerBlock(block: AnswerBlock, byScope: Map<number, Map<number, BuiltQuestion>>) {
  let scopes = block.scopes.filter((s) => byScope.has(s));
  // ignore tiny accidental scopes (e.g. a numbered "how to use" list) when real ones exist
  const big = scopes.filter((s) => byScope.get(s)!.size >= 3);
  if (big.length) scopes = big;
  if (!scopes.length) return;
  const text = block.text;
  const entries: KeyEntry[] = [];
  for (const m of text.matchAll(RX_KEY_ENTRY)) {
    entries.push({ n: +m[1], letters: parseLetterList(m[2], m[3]), start: m.index!, end: m.index! + m[0].length });
  }
  if (!entries.length) return;

  // Pass 1: monotonic acceptance with scope advancing on restart
  let si = 0;
  let last = 0;
  const accepted: { e: KeyEntry; scope: number }[] = [];
  const taken = new Set<string>();
  const minOf = (s: number) => Math.min(...byScope.get(s)!.keys());
  for (const e of entries) {
    if (si + 1 < scopes.length && e.n <= last && e.n === minOf(scopes[si + 1])) {
      si++;
      last = 0;
    }
    const scope = scopes[si];
    const qs = byScope.get(scope)!;
    if (e.n > last && e.n - last <= 25 && qs.has(e.n) && !taken.has(`${scope}:${e.n}`)) {
      accepted.push({ e, scope });
      taken.add(`${scope}:${e.n}`);
      last = e.n;
    }
  }
  // Pass 2: fill gaps with bare (key-style) entries in any order (multi-column keys)
  const acceptedSet = new Set(accepted.map((a) => a.e));
  for (const e of entries) {
    if (acceptedSet.has(e)) continue;
    const after = text.slice(e.end, e.end + 3);
    if (/^\s*[(\-–—]/.test(after) && !/^\s*\d/.test(after)) continue; // looks like an explanation mention
    for (const scope of scopes) {
      const qs = byScope.get(scope)!;
      if (qs.has(e.n) && !taken.has(`${scope}:${e.n}`)) {
        accepted.push({ e, scope });
        taken.add(`${scope}:${e.n}`);
        break;
      }
    }
  }
  accepted.sort((a, b) => a.e.start - b.e.start);

  accepted.forEach(({ e, scope }, i) => {
    const q = byScope.get(scope)!.get(e.n)!;
    let expl = text.slice(e.end, i + 1 < accepted.length ? accepted[i + 1].e.start : undefined);
    const cut = expl.indexOf(SENTINEL);
    if (cut >= 0) expl = expl.slice(0, cut);
    if (i === accepted.length - 1 && accepted.length > 3) {
      // the last explanation in a block can swallow trailing non-answer text; cap it
      const lens = accepted.slice(0, -1).map((a, k) => accepted[k + 1].e.start - a.e.end).sort((x, y) => x - y);
      const cap = Math.max(200, lens[Math.floor(lens.length / 2)] * 3);
      if (expl.length > cap) {
        const end = expl.slice(0, cap).lastIndexOf(". ");
        expl = expl.slice(0, end > 40 ? end + 1 : cap);
      }
    }
    // drop sub-headers that live inside answer keys
    expl = expl
      .split("\n")
      .filter((l) => !/\(\s*Q?\d+\s*(?:to|-|–)\s*Q?\d+\s*\)\s*$/i.test(l) && !RX_PART_HEADER.test(l) && !RX_COUNT_HEADER.test(l))
      .join(" ");
    expl = norm(expl);
    let answerText: string | undefined;
    const at = expl.match(/^\(([^()]{1,160})\)/);
    if (at) {
      answerText = at[1].trim();
      expl = expl.slice(at[0].length).trim();
    }
    const tags: string[] = [];
    expl = expl.replace(/^\s*\[([A-Z]{1,5}-?\d{0,3}[a-z]?)\]\s*/, (_m, t) => {
      tags.push(t);
      return "";
    });
    expl = expl.replace(/^[\s\-–—:.]+/, "").trim();

    const idxs = lettersToIndexes(e.letters);
    let keyAnswer: number[][] | null = null;
    if (q.groups.length > 1) {
      if (idxs.length === q.groups.length) keyAnswer = idxs.map((x) => [x]);
    } else {
      keyAnswer = [idxs];
    }
    if (keyAnswer && validAnswer(keyAnswer, q.groups)) {
      if (!q.answer) {
        q.answer = keyAnswer;
        q.answerSource = "key";
        if (q.groups.length === 1) q.kind = keyAnswer[0].length > 1 ? "multi" : "single";
      } else if (JSON.stringify(q.answer) === JSON.stringify(keyAnswer)) {
        q.answerSource = "both";
      }
    }
    if (answerText) q.answerText = answerText;
    if (tags.length) q.tags = tags;
    if (expl.length > 2) {
      q.explanation = q.explanation && !expl.includes(q.explanation) ? `${q.explanation} ${expl}` : expl;
    }
  });
}

export function parseMcqText(pages: string[], opts: ParseOptions): Omit<Bank, "name" | "fileName" | "createdAt" | "pageCount" | "pagesUsed"> {
  const firstPage = opts.firstPage ?? 1;
  const lines = cleanPages(pages);

  const raws: RawQuestion[] = [];
  const answerBlocks: AnswerBlock[] = [];

  let mode: "q" | "answers" = "q";
  let section = "General";
  let pendingSection: string | null = null;
  let passage: Passage | undefined;
  let collectingPassage = false;
  let current: RawQuestion | null = null;
  let scope = 0;
  let lastN: number | null = null;
  let scopesSinceAnswers = new Set<number>();
  let answerBuf: string[] = [];

  const pushCurrent = () => {
    if (current) raws.push(current);
    current = null;
  };

  const questionStart = (l: string): { n: number; rest: string; prefixed: boolean } | null => {
    let m = l.match(RX_Q_PREFIXED);
    if (m) return { n: +m[1], rest: l.slice(m[0].length), prefixed: true };
    m = l.match(RX_Q_PLAIN);
    if (m) return { n: +m[1], rest: l.slice(m[0].length), prefixed: false };
    return null;
  };

  const acceptNumber = (n: number, prefixed: boolean): boolean => {
    if (lastN === null || n === 1) return true;
    if (prefixed) return n !== lastN;
    return n > lastN && n - lastN <= 5;
  };

  /** Does the question starting at line i have options in the next few lines? */
  const looksLikeQuestionWithOptions = (i: number): boolean => {
    let chunk = lines[i].text;
    for (let k = i + 1; k < Math.min(lines.length, i + 10); k++) {
      if (questionStart(lines[k].text)) break;
      chunk += "\n" + lines[k].text;
    }
    const mk = findOptionMarkers(chunk);
    if (!mk) return false;
    const looksLikeKey = /^\s*\d{1,4}\s*[.)\-:]\s*\(?[A-J]\)?(?:\s*,\s*[A-J])*\s*(?:\(|--|—|–|$)/.test(lines[i].text);
    return mk.length >= 3 || !looksLikeKey;
  };

  const finishAnswers = () => {
    if (answerBuf.length) answerBlocks.push({ text: answerBuf.join("\n"), scopes: [...scopesSinceAnswers].sort((a, b) => a - b) });
    answerBuf = [];
    scopesSinceAnswers = new Set();
  };

  for (let i = 0; i < lines.length; i++) {
    const { text: l, page } = lines[i];

    // ---- answer header -------------------------------------------------
    if (l.length < 60 && (RX_ANSWER_HEADER.test(l) || RX_ANSWER_HEADER_LOOSE.test(l))) {
      pushCurrent();
      if (mode === "answers") finishAnswers();
      mode = "answers";
      passage = undefined;
      collectingPassage = false;
      continue;
    }

    if (mode === "answers") {
      const qs = questionStart(l);
      if (qs && looksLikeQuestionWithOptions(i)) {
        finishAnswers();
        mode = "q";
        if (pendingSection) section = pendingSection;
        pendingSection = null;
        // fall through to question handling
      } else if (RX_PASSAGE.test(l) && i + 1 < lines.length) {
        finishAnswers();
        mode = "q";
        if (pendingSection) section = pendingSection;
        pendingSection = null;
      } else {
        const subKey = /\(\s*Q?\d+\s*(?:to|-|–)\s*Q?\d+\s*\)\s*$/i.test(l);
        const partHdr = (RX_PART_HEADER.test(l) || RX_COUNT_HEADER.test(l)) && l.length < 120 && !subKey;
        const capsHdr = l.length >= 4 && l.length <= 70 && /[A-Z]{3}/.test(l) && l === l.toUpperCase() && /^[A-Z0-9 &:,'()\-–—/]+$/.test(l);
        if (partHdr) pendingSection = cleanSectionName(l);
        const titleHdr = l.length < 70 && /^[A-Z][A-Za-z]*(?:[ :\-–—&]+[A-Z(][A-Za-z)]*){1,8}$/.test(l);
        if (partHdr || subKey || capsHdr || titleHdr) answerBuf.push(SENTINEL);
        answerBuf.push(l);
        continue;
      }
    }

    // ---- section headers ----------------------------------------------
    const qs = questionStart(l);
    const isHeader =
      !qs &&
      l.length < 120 &&
      !/\([A-J]\)/.test(l) &&
      (RX_COUNT_HEADER.test(l) ||
        (RX_PART_HEADER.test(l) && l.length < 90) ||
        (l.length >= 4 && l.length <= 70 && /[A-Z]{3}/.test(l) && l === l.toUpperCase() && /^[A-Z0-9 &:,'()\-–—/]+$/.test(l) && (current === null || (current as RawQuestion).lines.join(" ").length > 0) && !collectingPassage));
    if (isHeader) {
      // Only treat as a header if the question before it already has options (or none is open)
      const cur = current as RawQuestion | null;
      const strong = RX_COUNT_HEADER.test(l) || RX_PART_HEADER.test(l);
      if (!cur || strong || findOptionMarkers(cur.lines.join("\n"))) {
        pushCurrent();
        section = cleanSectionName(l);
        passage = undefined;
        collectingPassage = false;
        continue;
      }
    }

    // ---- passages -------------------------------------------------------
    if (!qs && RX_PASSAGE.test(l)) {
      pushCurrent();
      const m = l.match(/^\s*(?:read\s+the\s+(?:following\s+)?passage(?:\s+(?:below|carefully|and\s+answer[^:]*))?|passage\s*(\d+|[ivx]+)?|comprehension\s+passage|directions?[^:]*)\s*[:.\-–—]?\s*/i);
      const rest = m ? l.slice(m[0].length) : l;
      const isTitle = /^passage/i.test(l) && rest.length < 80 && !/[.!?]$/.test(rest);
      passage = isTitle ? { title: rest.trim() || undefined, text: "" } : { text: rest.trim() };
      collectingPassage = true;
      continue;
    }

    // ---- question start ------------------------------------------------
    if (qs && acceptNumber(qs.n, qs.prefixed)) {
      pushCurrent();
      if (lastN !== null && qs.n <= lastN) scope++;
      lastN = qs.n;
      collectingPassage = false;
      scopesSinceAnswers.add(scope);
      current = {
        scope,
        number: qs.n,
        lines: [qs.rest],
        section,
        passage: passage && passage.text ? { ...passage, text: norm(passage.text) } : undefined,
        page: page + firstPage,
      };
      continue;
    }

    if (collectingPassage && passage) {
      passage.text += (passage.text ? " " : "") + l;
      continue;
    }

    if (current) (current as RawQuestion).lines.push(l);
  }
  pushCurrent();
  if (mode === "answers") finishAnswers();

  // ---- build questions ---------------------------------------------------
  const built: BuiltQuestion[] = [];
  raws.forEach((r, i) => {
    const q = buildQuestion(r, opts.bankId, i);
    if (q) built.push(q);
  });

  const byScope = new Map<number, Map<number, BuiltQuestion>>();
  for (const q of built) {
    if (!byScope.has(q.scope)) byScope.set(q.scope, new Map());
    const m = byScope.get(q.scope)!;
    if (!m.has(q.number)) m.set(q.number, q);
  }
  for (const b of answerBlocks) parseAnswerBlock(b, byScope);

  const questions: Question[] = built.map((b) => {
    const q: Question & { scope?: number } = { ...b };
    delete q.scope;
    return q;
  });
  const sectionMap = new Map<string, number>();
  for (const q of questions) sectionMap.set(q.section, (sectionMap.get(q.section) ?? 0) + 1);
  const sections: SectionInfo[] = [...sectionMap].map(([name, count]) => ({ name, count }));

  return {
    id: opts.bankId,
    questions,
    sections,
    stats: {
      detected: questions.length,
      withAnswer: questions.filter((q) => q.answer).length,
      withoutAnswer: questions.filter((q) => !q.answer).length,
      withExplanation: questions.filter((q) => q.explanation).length,
    },
  };
}
