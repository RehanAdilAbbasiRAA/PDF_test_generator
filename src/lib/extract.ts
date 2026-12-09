/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Turns a PDF into an array of page texts (one string per page, lines separated by "\n").
 * Works with both the browser build and the Node "legacy" build of pdfjs-dist,
 * so the same code is used by the app and by the parser test script.
 */
export async function extractPages(
  pdfjs: any,
  data: Uint8Array,
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> {
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let line = "";
    let lastY: number | null = null;
    let lastXEnd: number | null = null;

    const flush = () => {
      if (line.trim()) lines.push(line.replace(/\s+/g, " ").trim());
      line = "";
      lastXEnd = null;
    };

    for (const item of content.items as any[]) {
      if (typeof item.str !== "string") continue;
      const str: string = item.str;
      const x: number = item.transform?.[4] ?? 0;
      const y: number = item.transform?.[5] ?? 0;
      const h: number = Math.abs(item.height || item.transform?.[3] || 10);

      if (str.trim()) {
        if (lastY !== null && Math.abs(y - lastY) > Math.max(2, h * 0.45)) {
          flush();
        } else if (line && lastXEnd !== null && x - lastXEnd > h * 0.15 && !/\s$/.test(line) && !/^\s/.test(str)) {
          line += " ";
        }
        line += str;
        lastY = y;
        lastXEnd = x + (item.width || 0);
      } else if (str.length) {
        line += " ";
      }
      if (item.hasEOL) flush();
    }
    flush();
    pages.push(lines.join("\n"));
    page.cleanup?.();
    onProgress?.(p, doc.numPages);
  }
  await doc.destroy?.();
  return pages;
}
