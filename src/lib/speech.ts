import type { Question } from "./types";
import type { TestItem } from "./quiz";
import { speakableStem } from "./tts";

const ORD = ["one", "two", "three", "four", "five"];

function listJoin(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
}

/** "Question 3. <stem>" plus the options in the order they are shown. */
export function questionScript(item: TestItem, number: number, withOptions = true): string {
  const q = item.q;
  let s = `Question ${number}. ${speakableStem(q.stem)}`;
  if (!withOptions) return s;
  if (q.kind === "multi") s += ` Choose ${q.answer?.[0].length ?? 2} answers.`;
  q.groups.forEach((g, gi) => {
    if (q.groups.length > 1) s += ` For blank ${ORD[gi] ?? gi + 1}:`;
    s +=
      " " +
      item.order[gi]
        .map((orig, display) => `${"ABCDEFGHIJ"[display]}: ${g.options[orig].text}.`)
        .join(" ");
  });
  return s;
}

/** Only the correct answer, e.g. "Answer: B. Mitochondria." */
export function answerScript(q: Question, letterOf?: (g: number, orig: number) => string): string {
  if (!q.answer) return "";
  const L = (g: number, o: number) => (letterOf ? letterOf(g, o) : "ABCDEFGHIJ"[o]);
  if (q.kind === "blanks") {
    return q.answer.map((a, g) => `Blank ${ORD[g] ?? g + 1}: ${q.groups[g].options[a[0]].text}.`).join(" ");
  }
  const idx = q.answer[0];
  const texts = idx.map((o) => q.groups[0].options[o].text);
  const letters = idx.map((o) => L(0, o));
  return idx.length > 1 ? `Answers: ${listJoin(letters)}. ${listJoin(texts)}.` : `Answer: ${letters[0]}. ${texts[0]}.`;
}

export function explanationScript(q: Question): string {
  return q.explanation ? `Explanation: ${q.explanation}` : "";
}
