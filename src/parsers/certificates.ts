import { Form106Error, rowsOf } from "./form-106/parse-106";
import type { TextItem } from "./pdf/text-items";

export const labels = {
  insurance: "אישור ביטוח לאומי",
  pension: "אישור קצבת פנסיה",
  employeeDeposit: "הפקדות עובד לפנסיה",
  businessDeposit: "הפקדות עצמאי לפנסיה",
  donation: "קבלה על תרומה",
};
export type Kind = keyof typeof labels;
export interface Certificate {
  kind: Kind;
  amount: string;
  withheld: string;
  sourceId: string;
}
export function isIncome(kind: Kind) {
  return kind === "insurance" || kind === "pension";
}

// מקורות והנחות: MVP/docs/CERTIFICATES.md. רק סכום יחיד לצד כותרת מוכרת.
// לא מסיקים מס מתוך נטו, לא מסכמים שורות חודשיות ולא מניחים שהברוטו חייב במלואו.
const rules: Record<Kind, [RegExp, RegExp]> = {
  insurance: [/ביטוח (?:ה)?לאומי|לביטוח לאומי/, /(?:סכום|הכנסה|תשלום|תקבולים|גמלה|גמלאות).*חייב|חייב במס|הכנסה חייבת/],
  pension: [/פנסי|קיצבה|קצבה|קצבאות/, /(?:קיצבה|קצבה|קצבאות|פנסיה|סכום|הכנסה).*חייב|חייב במס/],
  employeeDeposit: [/עמית שכיר|תגמולי עובד|הפקדות (?:ה)?עובד|045\s*\/\s*086|086\s*\/\s*045/, /עמית שכיר|תגמולי עובד|הפקדות (?:ה)?עובד|045\s*\/\s*086|086\s*\/\s*045/],
  businessDeposit: [/עמית עצמאי|הפקדות עצמאי|מעמד עצמאי/, /הפקדות.*עצמאי|תגמולי עצמאי|עמית עצמאי/],
  donation: [/תרומ[הות]/, /סכום (?:ה)?תרומ|סה"כ|סך הכל|סך התרומה|התקבל סך|תרומה בסך/],
};
const tax = /מס הכנסה (?:שנוכה|במקור)|ניכוי מס הכנסה|נוכה מס הכנסה|מס שנוכה|^מס הכנסה\s*[:\d]|\b042\b/;

export function parseCertificate(items: readonly TextItem[], kind: Kind, year: number) {
  const rows = rowsOf(items).map(({ text, row }) => ({
    text: text.replace(/["״׳']/g, '"').replace(/קיצבה/g, "קצבה"),
    row,
  }));
  const all = rows.map(r => r.text).join("\n");
  const [identity, label] = rules[kind];
  if (!identity.test(all) || (kind === "donation" && !/קבלה|אישור.*תרומ/.test(all))) {
    throw new Form106Error("לא זוהה " + labels[kind] + ". בדקו את סוג המסמך או הזינו ידנית.");
  }
  if (kind === "donation" && /ביטול|מבוטל|החזר תרומה|זיכוי קבלה|USD|EUR|[$€]/i.test(all)) {
    throw new Form106Error("לא ניתן לייבא קבלה מבוטלת או במטבע זר. נדרשת בדיקה ידנית.");
  }
  const years = new Set<number>();
  const warnings: string[] = [];
  if (kind === "donation" && !/סעיף\s*46/.test(all)) warnings.push("לא זוהה אזכור לסעיף 46. יש לוודא שהתרומה מזכה לפני האישור.");
  function amount(pattern: RegExp) {
    const found: string[] = [];
    for (const { text, row } of rows) {
      if (!pattern.test(text) || (pattern !== tax && tax.test(text)) || /נטו|פטור|מעסיק|מעביד|פיצויים|שנה קודמת|בריאות|אחוז|%/.test(text)) continue;
      if (row.some(it => /\d/.test(it.str) && (it.confidence ?? 100) < 80)) continue;
      const line = text.replace(/\b(?:045|086)\s*\/\s*(?:045|086)\b|\b042\b|סעיף\s*46/g, "");
      if (/[-−()]|\d[./]\d+[./]\d/.test(line)) continue;
      const numbers = line.match(/\d[\d,.]*/g);
      const raw = numbers?.[0];
      if (numbers?.length === 1 && raw && /^(?:\d{1,8}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)) found.push(raw.replaceAll(",", ""));
    }
    if (found.length > 1) throw new Form106Error("נמצאו כמה סכומים אפשריים. בחרו אישור יחיד עם סיכום שנתי או הזינו ידנית.");
    return found[0] ?? "";
  }
  for (const { text } of rows) {
    if (/הפקה|הודפס|הדפסה/.test(text)) continue;
    if (/שנת(?!י)|לשנה/.test(text) || (kind === "donation" && /תאריך|קבלה|תרומה/.test(text))) {
      for (const match of text.matchAll(/\b20\d{2}\b/g)) years.add(Number(match[0]));
    }
  }
  if (years.size > 1 || (years.size && !years.has(year))) throw new Form106Error("שנת האישור אינה תואמת לשנת התיק או שיש כמה שנים במסמך.");
  if (/טופס\s*106/.test(all) && (kind !== "pension" || /משכורת/.test(all))) throw new Form106Error("יש לבחור במסלול טופס 106 לשכר.");
  if (kind === "pension" && /משכורת|שכר חייב/.test(all)) throw new Form106Error("אישור הכולל גם שכר דורש בדיקה ידנית.");
  const value = amount(label);
  const withheld = isIncome(kind) ? amount(tax) : "";
  if (!value && (!withheld || !isIncome(kind) || !/קצבה|פנסיה|אבטלה|מילואים|דמי לידה|דמי פגיעה/.test(all))) throw new Form106Error("לא זוהה סכום חד־משמעי. נסו אישור ברור יותר או הזינו ידנית.");
  return { amount: value, withheld, unknownYear: !years.size, warnings };
}
