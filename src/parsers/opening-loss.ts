import { closingBalance, type LossRecord } from "@/tax-engine/loss-history";
import { Form106Error, rowsOf } from "./form-106/parse-106";
import type { TextItem } from "./pdf/text-items";

export type LossForm = "1344" | "1301" | "1324";
export interface LossDraft extends LossRecord {
  form: LossForm;
  derived?: boolean;
}

const reliable = (item: TextItem) => item.confidence === undefined || item.confidence >= 80;
const center = (item: TextItem) => item.x + (item.width ?? 0) / 2;
const fail = () => new Form106Error("לא זוהתה יתרת הון אחת ברורה להעברה. העלו טופס מלא ונפרד או הזינו את היתרה ידנית.");

export function lossForm(items: readonly TextItem[]): LossForm | undefined {
  const top = items.filter(t => t.page === 1 && t.y < 150 && reliable(t)).map(t => t.str).join(" ");
  // טופסי הנספחים מזכירים גם את מספר הדוח הראשי.
  if (/\b1344\b/.test(top) && items.some(t => /מועברים/.test(t.str))) return "1344";
  if (/\b1324\b/.test(top) && items.some(t => /\b466\b/.test(t.str))) return "1324";
  if (/\b1301\b/.test(top) && items.some(t => /\b166\b/.test(t.str))) return "1301";
}

// טפסי רשות המסים: 1344 שורה 5 בעמודה לשדה 166, 1301 סעיף יתרות,
// ונספח 1324 שדה 466. שדה 299 כולל גם הפסדי חוץ שאינם הוניים.
// קישורים וגבולות התמיכה: MVP/docs/CERTIFICATES.md.
export function parseOpeningLoss(items: readonly TextItem[], target: number): LossDraft {
  const form = lossForm(items);
  if (!form) throw fail();
  const rows = rowsOf(items);
  const cells = rows.flatMap(r => r.row);
  const years = new Set(cells.filter(c => c.page === 1 && c.y < 195 && reliable(c))
    .flatMap(c => c.str.match(/(?<![\d./])20[12]\d(?![\d./])/g) ?? []));
  const year = Number([...years][0]);
  if (years.size !== 1 || year >= target) {
    throw new Form106Error("נדרש דוח מלא משנת מס קודמת לשנת " + target + ".");
  }
  const foreign = form === "1324";
  const table = form === "1344";
  const anchors = cells.filter(c => reliable(c) && c.str === (foreign ? "466" : "166") &&
    rows.some(r => r.page === c.page && Math.abs(r.y - c.y) <= 6 &&
      (table ? /שדה/.test(r.text) : /הפסד[י]?\s+הון/.test(r.text))));
  const code = anchors[0];
  if (!code || anchors.length !== 1) throw fail();
  const page = cells.filter(c => c.page === code.page);
  let candidates: TextItem[];
  const changes: Partial<Pick<LossDraft, "opening" | "added" | "used" | "total">> = {};
  if (table) {
    // רוחב העמודה נמדד ביחס לעמודת ההפסדים הישנים, ולא לפי מיקום קבוע בדף.
    const adjacent = page.find(c => c.str === "160" && Math.abs(c.y - code.y) < 5 && c.x < code.x);
    const width = adjacent ? code.x - adjacent.x : 0;
    if (width < 35 || width > 100) throw fail();
    const fifth = page.filter(c => c.str === "5" && reliable(c) && c.x > code.x + 2 * width &&
      code.y - c.y > 12 && code.y - c.y < width);
    const row = fifth[0];
    if (!row || fifth.length !== 1 || !page.some(c => reliable(c) && c.x > code.x + width &&
        Math.abs(c.y - row.y) < 16 && new RegExp("\\b" + (year + 1) + "\\b").test(c.str))) throw fail();
    const column = (y: number) => page.filter(c => Math.abs(c.y - y) <= 13 &&
      center(c) > code.x - width * .08 && center(c) < code.x + width * .92);
    candidates = column(row.y);
    for (const [i, key] of (["opening", "added", "total", "used"] as const).entries()) {
      const labels = page.filter(c => reliable(c) && c.str === String(i + 1) &&
        Math.abs(c.x - row.x) < 9 && c.y < row.y - 22 && c.y > row.y - 235);
      if (labels.length !== 1) continue;
      const values = column(labels[0]!.y);
      if (values.length) changes[key] = readAmount(values);
    }
  } else {
    const heading = rows.filter(r => r.page === code.page && r.y < code.y && code.y - r.y < 125 &&
      /יתרות.*להעברה/.test(r.text));
    if (!heading.some(r => foreign ? /הבאה/.test(r.text) : r.row.some(c => reliable(c) && new RegExp("\\b" + (year + 1) + "\\b").test(c.str)))) throw fail();
    candidates = page.filter(c => Math.abs(c.y - code.y) <= 6 && center(c) < code.x && center(c) >= code.x - 90);
  }
  const { opening, added, used } = changes;
  if (table && !candidates.length && added !== undefined && used !== undefined) {
    if (opening === undefined) return { form, year, field: "openingDomestic", amount: "", derived: true, ...changes };
    const balance = closingBalance(opening, added, used);
    if (balance < 0) throw fail();
    return { form, year, field: "openingDomestic", amount: String(balance), derived: true, ...changes };
  }
  return { form, year, field: foreign ? "openingForeign" : "openingDomestic", amount: readAmount(candidates), ...changes };
}

function readAmount(candidates: TextItem[]) {
  const amounts = candidates.filter(c => !/^(₪|ש["״]ח)$/.test(c.str));
  const cell = amounts[0];
  if (amounts.length !== 1 || !cell || !reliable(cell)) throw fail();
  const amount = cell.str.replace(/₪/g, "").trim();
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,10})(?:\.\d{1,2})?$/.test(amount)) throw fail();
  return amount.replaceAll(",", "");
}
