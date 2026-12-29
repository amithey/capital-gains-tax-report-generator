import { describe, expect, it } from "vitest";
import type { TextItem } from "../pdf/text-items";
import { parse106 } from "./parse-106";

function item(str: string, x: number, y: number, page = 1): TextItem {
  return { str, x, y, page };
}

// מיקומי הכותרות מהטופס הרשמי. כל הסכומים והמעסיקים בדויים.
const header = [item("106", 28, 35), item("שנת מס", 298, 65), item("2025", 248, 66)];
const columns = (page: number) => [item("עבור שנה שוטפת", 173, 177, page), item("עבור שנה קודמת", 95, 180, page)];
const salary = [item("משכורת", 500, 192), item("172/158", 34, 195), item("120,000", 178, 196)];
const tax = [item("בהתאם לחוק ניכיתי ושילמתי מס הכנסה", 391, 289, 2), item("042", 47, 289, 2), item("13,000", 180, 290, 2)];

describe("106 extraction", () => {
  it("reads both pages and keeps prior-year payments, employer deposits and footnotes out", () => {
    const result = parse106([
      ...header, ...columns(1), ...salary, item("777", 110, 196),
      item("הפקדות מעסיק", 410, 301), item("80,000", 178, 301),
      item("סכום זה נכלל בשדה 172/158", 400, 810), item("777", 180, 810),
      ...columns(2), ...tax, item("081/036", 40, 353, 2), item("300", 180, 354, 2),
      item("086/045", 41, 384, 2), item("6,500", 180, 385, 2),
      item("237/037", 40, 438, 2), item("250", 180, 439, 2),
      item("מספר נקודות הזיכוי שניתנו", 434, 547, 2), item("2.75", 391, 548, 2),
    ].reverse());
    expect(result.year).toBe(2025);
    expect(result.amounts).toEqual({ income: "120000", withheld: "13000", pension: "6500", life: "300", donations: "250" });
    expect(result.points).toBe("2.75");
    expect(result.warnings.join(" ")).toContain("קודמת");
  });
  it("handles a payroll provider's single-line labels and explicit zero", () => {
    const result = parse106([item("טופס 106 לשנת המס 2024", 30, 30),
      item("שם המעסיק: חברת דוגמה", 200, 50),
      item("משכורת 158/172 98,765.50", 20, 150), item("מס הכנסה 042 0", 20, 180)]);
    expect(result).toMatchObject({ year: 2024, employer: "חברת דוגמה", amounts: { income: "98765.50", withheld: "0" } });
  });
  it("does not infer a tax year from payment amounts or the date printed", () => {
    const result = parse106([item("טופס 106", 20, 25), item("הודפס 01/01/2026", 50, 26), ...salary, item("2023", 60, 240)]);
    expect(result.year).toBeNull();
  });
  it("leaves a previous-only amount empty", () => {
    const result = parse106([...header, ...columns(1), ...salary.slice(0, 2), item("777", 110, 196), ...tax]);
    expect(result.amounts.income).toBeUndefined();
  });
  it("keeps OCR words on the same line even when the Hebrew baseline differs", () => {
    const content = [
      ...header, item("שוטפת", 173, 175), item("קודמת", 96, 178),
      item("משכורת", 502, 188), item("172/158", 35, 192),
      item("777", 110, 192), item("120,000", 179, 193),
    ].map(it => ({ ...it, confidence: 96 }));
    expect(parse106(content).amounts.income).toBe("120000");
  });
  it("leaves low-confidence OCR money empty", () => {
    expect(parse106([...header, ...salary, ...tax.slice(0, 2), { ...item("12,000", 180, 290, 2), confidence: 55 }]).amounts.withheld).toBeUndefined();
  });
  it("does not sum conflicting amounts", () => {
    const result = parse106([...header, ...salary, ...tax, item("משכורת 158/172 100000", 20, 240)]);
    expect(result.amounts.income).toBeUndefined();
    expect(result.warnings.length).toBe(1);
  });
  it("rejects two different years in the same document", () => {
    expect(() => parse106([...header, ...salary, item("שנת המס 2023", 25, 90)])).toThrow(/שנות מס/);
  });
  it("rejects an empty official template rather than treating codes as money", () => {
    expect(() => parse106([...header, ...columns(1), ...salary.slice(0, 2), ...columns(2), ...tax.slice(0, 2)])).toThrow(/לא נמצאו/);
  });
  it("rejects a different tax form", () => {
    expect(() => parse106([item("טופס 867", 20, 10), ...salary, ...tax])).toThrow(/לא זוהה/);
  });
});
