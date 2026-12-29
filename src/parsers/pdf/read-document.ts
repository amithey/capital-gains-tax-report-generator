import type { Worker } from "tesseract.js";
import { extractTextItems } from "../pdf/extract-pdf";
import type { TextItem } from "../pdf/text-items";
import { Form106Error } from "../form-106/parse-106";

const MAX_PAGES = 6;
const MAX_BYTES = 15 * 1024 * 1024;

export async function readDocument(file: File, signal: AbortSignal, status: (text: string) => void) {
  if (file.size > MAX_BYTES) throw new Form106Error("הקובץ גדול מ־15MB. בחרו קובץ קטן יותר.");
  const pdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  if (!pdf && !["image/png", "image/jpeg"].includes(file.type)) {
    throw new Form106Error("בחרו PDF, צילום JPG או תמונת PNG של האישור.");
  }

  let worker: Worker | undefined;
  let activePage = 0;
  let lossReport = false;
  const stop = () => { void worker?.terminate(); worker = undefined; };
  signal.addEventListener("abort", stop, { once: true });
  async function scan(image: HTMLCanvasElement, page: number, scale: number) {
    signal.throwIfAborted();
    activePage = page;
    status("זיהוי טקסט בעברית בעמוד " + page + ". הסריקה מתבצעת בדפדפן.");
    if (!worker) {
      const { createWorker, OEM, PSM } = await import("tesseract.js");
      const base = window.location.origin + "/ocr";
      // המודל העברי לבדו מבלבל בין אותיות לספרות. הקדמת המודל הלטיני משפרת זיהוי קודים וסכומים.
      worker = await createWorker("eng+heb", OEM.LSTM_ONLY, {
        workerPath: base + "/worker.min.js",
        corePath: base + "/tesseract-core-lstm.wasm.js",
        langPath: base,
        workerBlobURL: false,
        cacheMethod: "none",
        logger: ({ status: phase, progress }) => {
          if (phase === "recognizing text") status(`זיהוי טקסט בעמוד ${activePage} · ${Math.round(progress * 100)}%`);
        },
        errorHandler: () => {},
      });
      signal.throwIfAborted();
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    }
    const { data } = await worker.recognize(image, {}, { blocks: true, text: false });
    const words: TextItem[] = [];
    for (const block of data.blocks ?? []) {
      for (const paragraph of block.paragraphs) {
        for (const line of paragraph.lines) {
          for (const word of line.words) {
            words.push({
              str: word.text,
              confidence: word.confidence,
              x: word.bbox.x0 / scale,
              width: (word.bbox.x1 - word.bbox.x0) / scale,
              y: (line.bbox.y0 + line.bbox.y1) / (2 * scale),
              page,
            });
          }
        }
      }
    }
    return words;
  }

  try {
    const items = pdf ? await extractTextItems(await file.arrayBuffer(), {
      maxPages: MAX_PAGES,
      async readPage(page, text) {
        signal.throwIfAborted();
        const viewport = page.getViewport({ scale: 1 });
        // ערכים שנשמרו בשדות טופס עשויים לא להיכלל בשכבת הטקסט המודפסת.
        // טפסים ממשלתיים שטוחים ממולאים לעתים בהוספת טקסט, בלי שדות טופס.
        if (page.pageNumber === 1) lossReport = text.some(t => t.y < 150 && /\b(?:1344|1301|1324)\b/.test(t.str));
        for (const field of await page.getAnnotations({ intent: "display" })) {
          const value: unknown = field.subtype === "Widget" && field.fieldType === "Tx" ? field.fieldValue
            : lossReport && field.subtype === "FreeText" ? field.contentsObj?.str : undefined;
          if (typeof value !== "string" || !value.trim()) continue;
          const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(field.rect);
          if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined) continue;
          text.push({ str: value.trim(), page: page.pageNumber, x: Math.min(x1, x2), width: Math.abs(x2 - x1), y: (y1 + y2) / 2 + 3 });
        }
        if (text.reduce((size, it) => size + it.str.length, 0) >= 30) return text;
        const canvas = document.createElement("canvas");
        const scale = Math.min(220 / 72, 2600 / Math.max(viewport.width, viewport.height));
        canvas.width = Math.ceil(viewport.width * scale);
        canvas.height = Math.ceil(viewport.height * scale);
        const context = canvas.getContext("2d");
        if (!context) throw new Form106Error("הדפדפן לא הצליח להציג את הסריקה.");
        try {
          await page.render({ canvasContext: context, viewport: page.getViewport({ scale }) }).promise;
          return await scan(canvas, page.pageNumber, scale);
        } finally {
          canvas.width = canvas.height = 0;
        }
      },
    }) : await scanImage(file, scan);
    signal.throwIfAborted();
    return { items, scanned: Boolean(worker) };
  } catch (error) {
    if (error instanceof Form106Error) throw error;
    if (error instanceof Error && error.name === "PasswordException") throw new Form106Error("הקובץ מוגן בסיסמה. בחרו עותק לא נעול או הזינו ידנית.");
    if (error instanceof RangeError && error.message === "page-limit") throw new Form106Error("העלו מסמך אחד בכל קובץ, עד שישה עמודים.");
    throw new Form106Error("קריאת הקובץ נכשלה. נסו קובץ ברור אחר או הזינו ידנית.");
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}

async function scanImage(file: File, scan: (image: HTMLCanvasElement, page: number, scale: number) => Promise<TextItem[]>) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const ratio = Math.min(1, 2500 / Math.max(image.width, image.height));
    canvas.width = Math.round(image.width * ratio);
    canvas.height = Math.round(image.height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Form106Error("לא ניתן לקרוא תמונה בדפדפן הזה.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await scan(canvas, 1, canvas.width / 595);
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}
