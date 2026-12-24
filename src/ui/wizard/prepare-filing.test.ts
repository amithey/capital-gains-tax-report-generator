import { describe, expect, it } from "vitest";
import { prepareFiling } from "./prepare-filing";
import { initialFields, type WizardFields } from "./wizard-state";
import type { FilingProfile } from "@/report/filing-profile";

const filing: FilingProfile = {
  resident: "yes", spouse: "no", benefits: "no", retirement: "no", foreignIncome: "no", carriedLosses: "no",
  propertySale: "no", specialCase: "no", filingDuty: "no", microBusiness: "no", rentsOwnHome: "no", allDocuments: "yes", bankEvidence: "yes",
};
const fields: WizardFields = { ...initialFields, filing, profiles: { ...initialFields.profiles, employee: true }, employers: [{ name: "Synthetic employer", income: "100000", withheld: "10000" }] };

describe("annual filing preparation boundary", () => {
  it("prepares the same estimate and guide for screen and print", () => {
    const prepared = prepareFiling(fields, null, null);
    expect(prepared.issues).toEqual([]);
    expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
    expect(prepared.guide?.route).toBe("135-candidate");
    expect(prepared.guide?.readyToFile).toBe(false);
  });
  it("keeps a document checklist but removes the estimate for unknown facts", () => {
    const prepared = prepareFiling({ ...fields, filing: initialFields.filing }, null, null);
    expect(prepared.result).toBeNull();
    expect(prepared.guide).not.toBeNull();
    expect(prepared.issues.some((issue) => issue.step === "filing")).toBe(true);
  });
  const married: WizardFields = { ...fields, filing: { ...filing, spouse: "yes" },
    partner: { ...initialFields.partner, mode: "salary", income: "100000", withheld: "0", creditPoints: "2.25" } };
  it.each(["unknown", "other"] as const)("requires review of %s spouse income", (mode) => {
    const prepared = prepareFiling({ ...married, partner: { ...married.partner, mode } }, null, null);
    expect(prepared.result).toBeNull();
    expect(prepared.guide?.route).toBe("review");
    expect(prepared.guide?.items.some((item) => item.formId === "בן/בת זוג")).toBe(true);
  });
  it("nets a partner debt against a refund using separate brackets and credits", () => {
    const prepared = prepareFiling(married, null, null);
    expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
    expect(prepared.household?.partner.refundIls).toBeCloseTo(-4101.2);
    expect(prepared.household?.balance).toBeCloseTo(1797.6);
    const extra = prepareFiling({ ...married, partner: { ...married.partner, creditPoints: "10" } }, null, null);
    expect(extra.household?.balance).toBeCloseTo(5898.8);
  });
  it.each([{ income: "0" }, { withheld: "" }, { creditPoints: "" }, { donations: "bad" }])("rejects incomplete or inconsistent partner data %o", (patch) => {
    expect(prepareFiling({ ...married, partner: { ...married.partner, ...patch } }, null, null).result).toBeNull();
  });
  it("ignores inactive partner inputs and accepts confirmed no income", () => {
    for (const sample of [{ ...married, filing }, { ...married, partner: { ...married.partner, mode: "none" as const } }]) {
      const prepared = prepareFiling(sample, null, null);
      expect(prepared.household).toBeNull();
      expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
    }
  });
  it("accepts taxable benefits as the only source", () => {
    const prepared = prepareFiling({ ...initialFields, filing: { ...filing, benefits: "yes" }, otherIncome: "100000", otherWithheld: "10000" }, null, null);
    expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
  });
  it("flags surtax for route review even when users do not know of a filing duty", () => {
    expect(prepareFiling({ ...fields, employers: [{ name: "", income: "900000", withheld: "0" }] }, null, null).guide?.route).toBe("review");
  });
  it("benefits block until their amounts are entered, then join the brackets", () => {
    const withBenefits = { ...fields, filing: { ...filing, benefits: "yes" as const } };
    const blocked = prepareFiling(withBenefits, null, null);
    expect(blocked.result).toBeNull();
    expect(blocked.issues.every((issue) => issue.step === "filing")).toBe(true);
    const prepared = prepareFiling({ ...withBenefits, otherIncome: "20000", otherWithheld: "0" }, null, null);
    expect(prepared.result?.otherTaxableIncomeIls).toBe(20000);
    expect(prepared.result?.totalSalaryIncomeIls).toBe(100000);
  });
  it.each(["propertySale", "carriedLosses", "foreignIncome"] as const)("does not calculate around unsupported %s", (key) => {
    const prepared = prepareFiling({ ...fields, filing: { ...filing, [key]: "yes" } }, null, null);
    expect(prepared.result).toBeNull();
    expect(prepared.issues).toHaveLength(1);
  });
  it("missing salary remains blocked even when documents were self-confirmed", () => {
    const prepared = prepareFiling({ ...fields, employers: [{ name: "", income: "", withheld: "10000" }] }, null, null);
    expect(prepared.result).toBeNull();
    expect(prepared.issues[0]?.step).toBe("employee");
  });
  it("never substitutes forms for an unsupported tax year", () => {
    const prepared = prepareFiling({ ...fields, taxYear: 2019 }, null, null);
    expect(prepared.result).toBeNull();
    expect(prepared.guide).toBeNull();
  });
  it("missing bank evidence affects filing completeness, not arithmetic", () => {
    const prepared = prepareFiling({ ...fields, filing: { ...filing, bankEvidence: "no" } }, null, null);
    expect(prepared.result).not.toBeNull();
    expect(prepared.guide?.readinessIssues.join(" ")).toContain("בנק");
  });
});
