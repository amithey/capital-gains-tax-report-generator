import type { TextItem } from "../pdf/text-items";

/**
 * טופס 106, טבלת השכר בעמ' 1 וניכויים וזיכויים בעמ' 2.
 * https://www.gov.il/BlobFolder/service/itc-106/he/Service_Pages_Income_tax_itc106.pdf
 * שני קודים מייצגים אותו שדה בדוח השנתי, לא שני סכומים. אין לסכם אוטומטית
 * תשלומים לשנה קודמת, הפקדות מעסיק, הכנסה מבוטחת או שכר לקרן השתלמות.
 */
export const fields106 = {
  income: { label: "שכר חייב במס", code: "158/172", pattern: /משכורת|שכר חייב|הכנסה חייבת/ },
  withheld: { label: "מס הכנסה שנוכה", code: "042", pattern: /מס הכנסה|מס שנוכה|ניכוי מס/ },
  pension: { label: "הפקדות עובד לפנסיה", code: "045/086", pattern: /עמית שכיר|עובד.*(?:פנסיה|קצבה)|(?:פנסיה|קצבה).*עובד/ },
  life: { label: "ביטוח חיים", code: "036/081", pattern: /ביטוח חיים/ },
  donations: { label: "תרומות", code: "037/237", pattern: /תרומות/ },
} as const;

export type Amount106 = keyof typeof fields106;
export const amountKeys = Object.keys(fields106) as Amount106[];
export interface Form106 {
  year: number | null;
  employer: string;
  amounts: Partial<Record<Amount106, string>>;
  points: string;
  warnings: string[];
}

export class Form106Error extends Error {}

export function rowsOf(items: readonly TextItem[]) {
  const rows: TextItem[][] = [];
  const sorted = [...items].sort((a, b) => a.page - b.page || a.y - b.y);
  for (const item of sorted) {
    const str = item.str.normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
    if (!str) continue;
    const row = rows.at(-1);
    const first = row?.[0];
    // בסריקה גובה האותיות והספרות שונה. סף של שש נקודות שומר על השורה בלי לחבר שורות סמוכות.
    if (row && first && first.page === item.page && item.y - first.y <= (item.confidence === undefined ? 4 : 6)) row.push({ ...item, str });
    else rows.push([{ ...item, str }]);
  }
  return rows.map(row => {
    row.sort((a, b) => b.x - a.x);
    const text = row.map(it => it.str).join(" ").replace(/\s+/g, " ");
    return { row, text, page: row[0]!.page, y: row[0]!.y };
  });
}

const amountPattern = /^(?:\d{1,3}(?:,\d{3})+|\d{1,8})(?:\.\d{1,2})?$/;
const cleaned = (str: string) => str.replace(/₪|ש["״']ח/g, "").trim();
const center = (item: TextItem) => item.x + (item.width ?? 0) / 2;

function fieldCode(key: Amount106) {
  const [a, b] = fields106[key].code.split("/");
  const body = b ? "(?:" + a + "\\s*[/\\\\-]\\s*" + b + "|" + b + "\\s*[/\\\\-]\\s*" + a + "|" + a + "|" + b + ")" : a;
  return new RegExp("(?<![\\d.,/])" + body + "(?![\\d/]|[.,]\\d)");
}

function amountOnLine(row: TextItem[], code: RegExp, column?: { current: number; previous: number }) {
  // כשיש שתי עמודות, גם סכום יחיד עלול להשתייך לשנה הקודמת.
  const cells = row.filter(it => {
    if (!column) return true;
    const radius = Math.abs(column.previous - column.current) / 2;
    return Math.abs(center(it) - column.current) < radius;
  });
  const amounts: string[] = [];
  for (const cell of cells) {
    if (cell.confidence !== undefined && cell.confidence < 80) continue;
    let raw = cleaned(cell.str);
    if (code.test(raw)) {
      // טפסים ממוחשבים עשויים להכיל קוד וסכום באותו מקטע טקסט.
      raw = cleaned(raw.replace(code, " ").replace(/[א-ת"״'():]/g, " "));
    }
    if (amountPattern.test(raw) && !/^0\d/.test(raw)) amounts.push(raw.replaceAll(",", ""));
  }
  return amounts.length === 1 ? amounts[0] : undefined;
}

export function parse106(items: readonly TextItem[]): Form106 {
  const rows = rowsOf(items);
  const heading = rows.filter(line => line.page === 1 && line.y < 220);
  if (!heading.some(({ text }) => /(?:^|\s|טופס|\()106(?:$|[\s):/-])/.test(text)) ||
      !rows.some(({ text }) => /משכורת|שכר|מעסיק|ניכוי|שנת מס|158\s*\/\s*172|172\s*\/\s*158/.test(text))) {
    throw new Form106Error("לא זוהה טופס 106. בחרו אישור שכר שנתי מהמעסיק או הזינו ידנית.");
  }
  const years = new Set<number>();
  // שנת המס עשויה להיות בשדה נפרד, כמה נקודות מתחת לכותרת.
  for (const line of heading) {
    if (!/שנת\s*(?:ה?מס)?|לשנה|שנה\s*[:\-]|טופס\s*106/.test(line.text)) continue;
    for (const near of heading.filter(candidate => Math.abs(candidate.y - line.y) <= 8)) {
      for (const match of near.text.matchAll(/(?<![\d./-])20\d{2}(?![\d./-])/g)) years.add(Number(match[0]));
    }
  }
  let employer = "";
  let points = "";
  const warnings = new Set<string>();
  const candidates = new Map<Amount106, string[]>();
  const columns = new Map<number, { current: number; previous: number }>();
  for (const { row, page } of rows) {
    const current = row.find(a => a.str.includes("שוטפת"));
    if (!current) continue;
    const previous = items.find(a => a.page === page && a.str.includes("קודמת") && Math.abs(a.y - current.y) < 10);
    if (previous && Math.abs(current.x - previous.x) > 20) columns.set(page, { current: center(current), previous: center(previous) });
  }
  for (const { row, text, page, y } of rows) {
    if (page === 1 && y < 180) {
      const name = text.match(/(?:שם\s+(?:מלא\s+)?(?:של\s+)?)?ה?מע(?:סיק|ביד)\s*[:\-]\s*([^:]+)$/)?.[1]?.trim();
      if (name && !/עובד|תיק|כתובת|\d{5}/.test(name) && name.length <= 80) employer = name;
    }
    if (/נקודות (?:ה)?זיכוי|נק['״"]?\s*זיכוי/.test(text)) {
      const values = text.match(/(?<![\d.])\d{1,2}\.\d{1,2}(?!\d)/g);
      if (values?.length === 1) points = values[0]!;
    }
    if (/נכלל בשדה|הופחתו|לשנה קודמת|לקרן השתלמות|הכנסה מבוטחת/.test(text)) continue;
    const matching = amountKeys.filter(key => fieldCode(key).test(text));
    if (matching.length !== 1) continue;
    const key = matching[0]!;
    const { pattern } = fields106[key];
    const code = fieldCode(key);
    const labelMatches = pattern.test(text);
    // אל תפרש מספר מקרי בקובץ כקוד שדה. קוד יחיד דורש גם תיאור תואם.
    if (!labelMatches && !(columns.has(page) && row.some(it => it.x < 85 && code.test(it.str))) && !/\d{3}\s*[/\\-]\s*\d{3}/.test(text)) continue;
    if (/מעסיק|מעביד/.test(text) && key === "pension") continue;
    const column = columns.get(page);
    const value = amountOnLine(row, code, column);
    if (column && row.some(it => amountPattern.test(cleaned(it.str)) && Number(cleaned(it.str).replaceAll(",", "")) > 0 &&
        Math.abs(center(it) - column.previous) < Math.abs(column.current - column.previous) / 2)) {
      warnings.add("נמצאו תשלומים בעמודת שנה קודמת. הם לא נוספו אוטומטית ויש לבדוק אותם בנפרד.");
    }
    if (value !== undefined) {
      const list = candidates.get(key) ?? [];
      list.push(value);
      candidates.set(key, list);
    }
  }
  if (years.size > 1) throw new Form106Error("נמצאו כמה שנות מס. העלו טופס אחד לשנה אחת בכל פעם.");
  const amounts: Form106["amounts"] = {};
  for (const [key, values] of candidates) {
    if (values.length === 1) amounts[key] = values[0]!;
    else warnings.add("נמצאו כמה סכומים עבור " + fields106[key].label + ". יש להשלים ידנית.");
  }
  if (amounts.income === undefined && amounts.withheld === undefined) {
    throw new Form106Error("לא נמצאו סכומי שכר או מס ברורים. ודאו שהטופס מלא וקריא. אפשר גם להזין ידנית.");
  }
  return { year: [...years][0] ?? null, employer, amounts, points, warnings: [...warnings] };
}
