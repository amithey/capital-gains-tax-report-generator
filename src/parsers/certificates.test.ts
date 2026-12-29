import { describe, expect, it } from "vitest";
import { parseCertificate, type Kind } from "./certificates";
import { initialFields, type WizardFields } from "@/ui/wizard/wizard-state";
import { addCertificate } from "@/ui/wizard/certificate-input";
import { buildRefundInput } from "@/ui/wizard/build-refund-input";

function read(kind: Kind, ...lines: string[]) {
  return parseCertificate(lines.map((str, i) => ({ str, x: 50, y: 30 * i, page: 1 })), kind, 2025);
}
describe("annual certificates", () => {
  it("separates taxable benefits, withholding, health deductions and net amounts", () => {
    expect(read("insurance", "המוסד לביטוח לאומי", "שנת המס 2025", "דמי אבטלה", "הכנסה חייבת 12,345.67", "מס הכנסה שנוכה 123", "דמי בריאות 53", "נטו 11000"))
      .toMatchObject({ amount: "12345.67", withheld: "123", unknownYear: false });
  });
  it("excludes exempt pension and preserves explicit zero", () => {
    expect(read("pension", "קצבה פטורה 200", "קצבה חייבת 5000", "ניכוי מס הכנסה 0")).toMatchObject({ amount: "5000", withheld: "0" });
  });
  it("never substitutes net or gross for taxable income", () => {
    expect(() => read("insurance", "ביטוח לאומי", "ברוטו 200", "נטו 150")).toThrow();
  });
  it("rejects two separate payments", () => {
    expect(() => read("pension", "קצבה חייבת 200", "קצבה חייבת 400")).toThrow();
  });
  it("excludes employer contributions", () => {
    expect(read("employeeDeposit", "תגמולי עובד 200", "תגמולי מעסיק 300").amount).toBe("200");
    expect(read("businessDeposit", "הפקדות במעמד עצמאי 300").amount).toBe("300");
  });
  it("checks receipt dates, not print dates", () => {
    expect(read("donation", "קבלה על תרומה", "סעיף 46", "תאריך 01/02/2025", "תאריך הפקה 01/02/2026", "סכום התרומה 100")).toMatchObject({ amount: "100", unknownYear: false, warnings: [] });
    expect(() => read("donation", "קבלה על תרומה", "תאריך 01/02/2024", "סכום התרומה 500")).toThrow();
    expect(() => read("donation", "קבלה מבוטלת", "סכום התרומה 500")).toThrow();
  });
  it("combines confirmed documents once with separate manual inputs", () => {
    let fields: WizardFields = initialFields;
    for (const kind of ["insurance", "pension", "donation"] as const) {
      const row = { kind, amount: "1000", withheld: "50", sourceId: kind };
      fields = { ...fields, ...addCertificate(fields, row) };
      expect(addCertificate(fields, row)).toEqual({});
    }
    expect(buildRefundInput(fields, null, null)).toMatchObject({ otherIncome: { taxableIls: 2000, withheldIls: 100 }, credits: { donationsIls: 1000 } });
    expect(buildRefundInput({ ...fields, otherIncome: "200", otherWithheld: "10" }, null, null).otherIncome).toEqual({ taxableIls: 2200, withheldIls: 110 });
    expect(() => buildRefundInput({ ...fields, otherIncome: "500" }, null, null)).toThrow();
  });
});
