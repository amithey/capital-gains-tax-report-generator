import { lossForm, parseOpeningLoss } from "@/parsers/opening-loss";
import { labels, parseCertificate, type Kind } from "@/parsers/certificates";
import { Form106Error, parse106, rowsOf } from "@/parsers/form-106/parse-106";
import { parse867, type TextItem } from "@/parsers/form-867";
import { readDocument } from "@/parsers/pdf/read-document";
import { hasActivityInYear } from "@/ui/compute-report";
import { importFile, type ImportResult } from "@/ui/import-file";
import { draft106 } from "./import-106";

export const kinds = { losses: "יתרות הפסד · 1344 / 1301 / 1324", salary: "טופס 106 משכורת", ...labels, bank: "טופס 867", flex: "דוח IBKR Flex" };
export type DocumentKind = keyof typeof kinds;

export function identify(items: readonly TextItem[]): DocumentKind | null {
  if (lossForm(items)) return "losses";
  const rows = rowsOf(items);
  const text = rows.map(r => r.text).join("\n");
  const heading = rows.filter(r => r.page === 1 && r.y < 220).map(r => r.text).join("\n");
  const is106 = /(?:^|\s|טופס|\()106(?:$|[\s):/-])/.test(heading) && /משכורת|שכר|158\s*\/\s*172|172\s*\/\s*158/.test(text);
  const is867 = items.some(i => i.page === 1 && i.str.trim() === "867") &&
    /רווח הון|ניירות ערך|25%|35%|040/.test(text);
  if (is106 && is867) return null;
  if (is106) return "salary";
  if (is867) return "bank";

  const matches: Kind[] = [];
  if (/תרומ/.test(text) && /קבלה|אישור.*תרומ/.test(text)) matches.push("donation");
  if (/ביטוח (?:ה)?לאומי|לביטוח לאומי/.test(text)) matches.push("insurance");
  if (/עמית עצמאי|הפקדות עצמאי|מעמד עצמאי/.test(text)) matches.push("businessDeposit");
  if (/עמית שכיר|תגמולי עובד|הפקדות (?:ה)?עובד|045\s*\/\s*086|086\s*\/\s*045/.test(text)) matches.push("employeeDeposit");
  if (/פנסי|קיצבה|קצבה|קצבאות/.test(text) && /חייב|ניכוי מס|מס הכנסה שנוכה/.test(text) &&
      !matches.includes("insurance") && !matches.some(k => k.endsWith("Deposit"))) matches.push("pension");
  return matches.length === 1 ? matches[0]! : null;
}

export interface Source {
  name: string;
  sourceId: string;
  items: TextItem[];
  scanned: boolean;
  kind: DocumentKind | null;
  investment?: ImportResult;
}

export async function readSource(file: File, signal: AbortSignal, status: (text: string) => void): Promise<Source> {
  if (file.size > 15 * 1024 * 1024) throw new Form106Error("גודל הקובץ חורג מ־15MB.");
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  signal.throwIfAborted();
  const sourceId = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  const name = file.name;
  if (/\.xml$/i.test(name)) {
    const investment = await importFile(file);
    return { name, sourceId, items: [], scanned: false, kind: "flex", investment };
  }
  const data = await readDocument(file, signal, status);
  return { ...data, name, sourceId, kind: identify(data.items) };
}

export function extract(source: Source, kind: DocumentKind, year: number) {
  const { items, scanned, sourceId } = source;
  if (kind === "losses") return { type: "loss" as const, draft: parseOpeningLoss(items, year) };
  if (kind === "bank" || kind === "flex") {
    if (scanned) throw new Form106Error("לטופס 867 נדרש PDF דיגיטלי.");
    const investment: ImportResult | undefined = kind === "bank" ? { kind: "867", form: parse867(items) } : source.investment;
    if (!investment || (investment.kind === "867" ? investment.form.taxYear !== year : !hasActivityInYear(investment.activity, year))) {
      throw new Form106Error("דוח ההשקעות אינו מתאים לשנת התיק.");
    }
    return { type: "investment" as const, investment };
  }
  if (kind === "salary") {
    const form = parse106(items);
    const draft = draft106(form, sourceId, year, []);
    return { type: "salary" as const, review: { draft, scanned, warnings: form.warnings, unknownYear: form.year === null } };
  }
  return { type: "certificate" as const, extra: { ...parseCertificate(items, kind, year), kind, scanned, sourceId } };
}

export type BatchItem = { name: string; source: Source } | { name: string; error: string };

// Sequential OCR keeps at most one worker alive. A failed file does not discard its neighbours.
export async function readBatch(files: File[], signal: AbortSignal, status: (text: string) => void, reader = readSource) {
  const batch: BatchItem[] = [];
  for (const [index, file] of files.entries()) {
    signal.throwIfAborted();
    const report = (text: string) => status("קובץ " + (index + 1) + " מתוך " + files.length + " · " + text);
    report("קריאה וזיהוי");
    try {
      batch.push({ name: file.name, source: await reader(file, signal, report) });
    } catch (error) {
      signal.throwIfAborted();
      batch.push({ name: file.name, error: error instanceof Form106Error ? error.message : "קריאת הקובץ נכשלה. בדקו את הפורמט." });
    }
  }
  return batch;
}
