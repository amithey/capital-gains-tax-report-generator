// כללי המס כאן הם הנחת עבודה ראשונית וטעונים אימות רו"ח לפני שימוש בפרודקשן.
// טופס 1344 שורות 1–5, סעיף 92(ב) וחוזר 10/2025 סעיף 4.
// מקורות והגבלות: MVP/docs/CERTIFICATES.md. סכומים מחושבים באגורות.
export interface LossRecord {
  year: number;
  field: "openingDomestic" | "openingForeign";
  amount: string;
  opening?: string;
  added?: string;
  used?: string;
  total?: string;
}

const units = (value: string) => Math.round(Number(value.replaceAll(",", "")) * 100);

export function closingBalance(opening: string, added: string, used: string) {
  return (units(opening) + units(added) - units(used)) / 100;
}

// שורת סגירה היא צילום מצב ולא הפסד נוסף. לעולם לא מגשרים על שנה חסרה.
export function reconcileLosses(records: readonly LossRecord[], target: number) {
  const previous = new Map<LossRecord["field"], LossRecord>();
  const errors: string[] = [];
  const rows = [...records].sort((a, b) => a.year - b.year || a.field.localeCompare(b.field)).map(record => {
    const { field, year, amount, opening, added, used, total } = record;
    const last = previous.get(field);
    const prior = last?.year === year - 1 && last.amount ? last.amount : undefined;
    const start = opening ?? prior;
    const label = (field === "openingDomestic" ? "ישראל " : "חו״ל ") + year + ": ";
    if (last?.year === year || year >= target) errors.push(label + "דוח כפול או שנה לא תקינה.");
    if (opening !== undefined && prior !== undefined && units(opening) !== units(prior))
      errors.push(label + "יתרת הפתיחה שונה מהסגירה בשנה הקודמת.");
    const calculated = start !== undefined && added !== undefined && used !== undefined
      ? closingBalance(start, added, used) : undefined;
    const closing = amount || (calculated !== undefined && calculated >= 0 ? String(calculated) : "");
    if (!closing) errors.push(label + "חסרה סגירה תקינה. נדרש דוח לשנה הקודמת או דוח מלא.");
    else if ((calculated !== undefined && Math.round(calculated * 100) !== units(closing)) ||
        (total !== undefined && used !== undefined && units(total) - units(used) !== units(closing)) ||
        (total !== undefined && start !== undefined && added !== undefined && units(start) + units(added) !== units(total)))
      errors.push(label + "היתרה אינה תואמת לסכומים בטופס 1344.");
    previous.set(field, { ...record, amount: closing });
    return { ...record, amount: closing, start, calculated, gap: Boolean(last && prior === undefined) };
  });
  return { rows, errors };
}
