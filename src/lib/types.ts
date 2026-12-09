export interface Option {
  label: string; // "A", "B", ...
  text: string;
}

export interface OptionGroup {
  /** e.g. "Blank (i)" for multi-blank questions; undefined for normal MCQs */
  label?: string;
  options: Option[];
}

export type QuestionKind = "single" | "multi" | "blanks";

export interface Passage {
  title?: string;
  text: string;
}

export interface Question {
  id: string;
  number: number;
  section: string;
  stem: string;
  passage?: Passage;
  groups: OptionGroup[];
  /**
   * Correct option indexes. One array per group.
   * - single: [[i]]
   * - multi (choose N): [[i, j]]
   * - blanks: [[i], [j], [k]]
   */
  answer: number[][] | null;
  kind: QuestionKind;
  explanation?: string;
  /** Short text shown in the key next to the letter, e.g. "(hollow)" */
  answerText?: string;
  /** Rule tags like ART-1 */
  tags?: string[];
  answerSource?: "inline" | "key" | "both";
  page: number;
}

export interface SectionInfo {
  name: string;
  count: number;
}

export interface Bank {
  id: string;
  name: string;
  fileName: string;
  createdAt: number;
  pageCount: number;
  pagesUsed: [number, number];
  questions: Question[];
  sections: SectionInfo[];
  stats: {
    detected: number;
    withAnswer: number;
    withoutAnswer: number;
    withExplanation: number;
  };
}

export interface ParseOptions {
  bankId: string;
  /** 1-based page index of the first page in `pages` */
  firstPage?: number;
}
