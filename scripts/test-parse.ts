/**
 * Runs the real parser against PDFs from Node, to check what the app will detect.
 *   npx tsx scripts/test-parse.ts file1.pdf [file2.pdf ...] [--dump]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { extractPages } from "../src/lib/extract";
import { parseMcqText } from "../src/lib/parser";

async function main() {
  const args = process.argv.slice(2);
  const dump = args.includes("--dump");
  for (const file of args.filter((a) => !a.startsWith("--"))) {
    const data = new Uint8Array(readFileSync(file));
    const pages = await extractPages(pdfjs, data);
    const bank = parseMcqText(pages, { bankId: "t" });
    console.log(`\n=== ${basename(file)} (${pages.length} pages)`);
    console.log(bank.stats);
    console.log(bank.sections.map((s) => `  ${s.count.toString().padStart(4)}  ${s.name}`).join("\n"));
    const kinds: Record<string, number> = {};
    for (const q of bank.questions) kinds[q.kind] = (kinds[q.kind] ?? 0) + 1;
    console.log("kinds", kinds, "with passage", bank.questions.filter((q) => q.passage).length);
    const noAns = bank.questions.filter((q) => !q.answer).slice(0, 5);
    if (noAns.length) console.log("NO ANSWER samples:", JSON.stringify(noAns, null, 1).slice(0, 2000));
    if (dump) {
      writeFileSync(`${file}.parsed.json`, JSON.stringify(bank, null, 1));
      writeFileSync(`${file}.pages.txt`, pages.map((p, i) => `#### PAGE ${i + 1}\n${p}`).join("\n"));
    }
  }
}
main();
