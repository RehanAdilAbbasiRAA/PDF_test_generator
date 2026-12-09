"use client";

import type { Bank } from "./types";
import { extractPages } from "./extract";
import { parseMcqText } from "./parser";

export type ParseStage = "reading" | "extracting" | "analyzing" | "done";

export interface ParseProgress {
  stage: ParseStage;
  done: number;
  total: number;
}

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return m;
    });
  }
  return pdfjsPromise;
}

function makeId() {
  return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

export function prettyName(fileName: string) {
  return fileName
    .replace(/\.pdf$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function parsePdfFile(
  file: File,
  onProgress?: (p: ParseProgress) => void,
  pageRange?: { from?: number; to?: number },
): Promise<Bank> {
  onProgress?.({ stage: "reading", done: 0, total: 1 });
  const buf = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadPdfjs();
  const pages = await extractPages(pdfjs, buf, (done, total) => onProgress?.({ stage: "extracting", done, total }));
  const from = Math.max(1, Math.min(pages.length, pageRange?.from || 1));
  const to = Math.max(from, Math.min(pages.length, pageRange?.to || pages.length));
  onProgress?.({ stage: "analyzing", done: 0, total: 1 });

  const totalChars = pages.join("").replace(/\s/g, "").length;
  if (totalChars < 50) {
    throw new Error("This PDF has no selectable text (it looks scanned). Export it again as a text PDF and try once more.");
  }

  const id = makeId();
  const parsed = parseMcqText(pages.slice(from - 1, to), { bankId: id, firstPage: from });
  if (!parsed.questions.length) {
    throw new Error("No multiple-choice questions were found in this PDF. Questions should be numbered (1. / Q1.) with options like (A) … (D).");
  }
  onProgress?.({ stage: "done", done: 1, total: 1 });
  return {
    ...parsed,
    name: prettyName(file.name),
    fileName: file.name,
    createdAt: Date.now(),
    pageCount: pages.length,
    pagesUsed: [from, to],
  };
}
