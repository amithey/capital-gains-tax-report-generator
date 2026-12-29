import { describe, expect, it } from "vitest";
import { initialFields, type WizardFields } from "./wizard-state";
import { apply106, draft106, possibleDuplicate } from "./import-106";
import { buildRefundInput } from "./build-refund-input";

const parsed = {
  year: 2025, employer: "דוגמה", points: "2.75", warnings: [],
  amounts: { income: "120000", withheld: "13000", pension: "6500", life: "300", donations: "250" },
};
const draft = draft106(parsed, "a", 2025, []);
const first: WizardFields = { ...initialFields, ...apply106(initialFields, draft) };

describe("106 import into the annual case", () => {
  it("activates salary, fills the placeholder and never adds employer points", () => {
    expect(first.profiles.employee).toBe(true);
    expect(first.employers).toHaveLength(1);
    expect(first.creditPoints).toBe(initialFields.creditPoints);
    expect(first.employers[0]?.reportedPoints).toBe("2.75");
    expect(buildRefundInput(first, null, null)).toMatchObject({
      employers: [{ employerName: "דוגמה", taxableIncomeIls: 120000, taxWithheldIls: 13000 }],
      credits: { pensionEmployeeIls: 6500, lifeInsuranceIls: 300, donationsIls: 250 },
    });
  });
  it("protects manual data and removes attached credits with a deleted employer", () => {
    const manual = { ...initialFields, employers: [{ name: "", income: "9000", withheld: "0" }], donations: "100" };
    const merged = { ...manual, ...apply106(manual, draft) };
    expect(merged.employers).toHaveLength(2);
    expect(buildRefundInput(merged, null, null).credits?.donationsIls).toBe(350);
    expect(buildRefundInput({ ...merged, employers: manual.employers }, null, null).credits?.donationsIls).toBe(100);
  });
  it("rejects reuploads, including after a manual correction", () => {
    expect(() => draft106(parsed, "a", 2025, first.employers)).toThrow(/כבר/);
    expect(apply106(first, { ...draft, income: "1" })).toEqual({});
    expect(possibleDuplicate({ ...draft, sourceId: "b" }, first.employers)).toBe(true);
  });
  it("rejects an upload for another year and invalidates a stale review", () => {
    expect(() => draft106(parsed, "b", 2024, [])).toThrow(/2024/);
    expect(apply106({ ...initialFields, taxYear: 2024 }, draft)).toEqual({});
  });
  it("requires manual completion of missing withholding", () => {
    const partial = { ...initialFields, ...apply106(initialFields, { ...draft, withheld: "" }) };
    expect(() => buildRefundInput(partial, null, null)).toThrow(/מס שנוכה/);
  });
});
