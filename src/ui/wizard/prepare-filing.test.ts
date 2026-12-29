import { parseActivity } from "@/parsers";
import { computeAnnualReturn } from "@/tax-engine";
import { conflict } from "./investments";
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
    const prepared = prepareFiling(fields);
    expect(prepared.issues).toEqual([]);
    expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
    expect(prepared.guide?.route).toBe("135-candidate");
    expect(prepared.guide?.readyToFile).toBe(false);
  });
  it("keeps a document checklist but removes the estimate for unknown facts", () => {
    const prepared = prepareFiling({ ...fields, filing: initialFields.filing });
    expect(prepared.result).toBeNull();
    expect(prepared.guide).not.toBeNull();
    expect(prepared.issues.some((issue) => issue.step === "filing")).toBe(true);
  });
  const married: WizardFields = { ...fields, filing: { ...filing, spouse: "yes" },
    partner: { ...initialFields.partner, mode: "salary", income: "100000", withheld: "0", creditPoints: "2.25" } };
  it.each(["unknown", "other"] as const)("requires review of %s spouse income", (mode) => {
    const prepared = prepareFiling({ ...married, partner: { ...married.partner, mode } });
    expect(prepared.result).toBeNull();
    expect(prepared.guide?.route).toBe("review");
    expect(prepared.guide?.items.some((item) => item.formId === "בן/בת זוג")).toBe(true);
  });
  it("nets a partner debt against a refund using separate brackets and credits", () => {
    const prepared = prepareFiling(married);
    expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
    expect(prepared.household?.partner.refundIls).toBeCloseTo(-4101.2);
    expect(prepared.household?.balance).toBeCloseTo(1797.6);
    const extra = prepareFiling({ ...married, partner: { ...married.partner, creditPoints: "10" } });
    expect(extra.household?.balance).toBeCloseTo(5898.8);
  });
  it.each([{ income: "0" }, { withheld: "" }, { creditPoints: "" }, { donations: "bad" }])("rejects incomplete or inconsistent partner data %o", (patch) => {
    expect(prepareFiling({ ...married, partner: { ...married.partner, ...patch } }).result).toBeNull();
  });
  it("ignores inactive partner inputs and accepts confirmed no income", () => {
    for (const sample of [{ ...married, filing }, { ...married, partner: { ...married.partner, mode: "none" as const } }]) {
      const prepared = prepareFiling(sample);
      expect(prepared.household).toBeNull();
      expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
    }
  });
  it("accepts taxable benefits as the only source", () => {
    const prepared = prepareFiling({ ...initialFields, filing: { ...filing, benefits: "yes" }, otherIncome: "100000", otherWithheld: "10000" });
    expect(prepared.result?.refundIls).toBeCloseTo(5898.8);
  });
  it("flags surtax for route review even when users do not know of a filing duty", () => {
    expect(prepareFiling({ ...fields, employers: [{ name: "", income: "900000", withheld: "0" }] }).guide?.route).toBe("review");
  });
  it("benefits block until their amounts are entered, then join the brackets", () => {
    const withBenefits = { ...fields, filing: { ...filing, benefits: "yes" as const } };
    const blocked = prepareFiling(withBenefits);
    expect(blocked.result).toBeNull();
    expect(blocked.issues.every((issue) => issue.step === "filing")).toBe(true);
    const prepared = prepareFiling({ ...withBenefits, otherIncome: "20000", otherWithheld: "0" });
    expect(prepared.result?.otherTaxableIncomeIls).toBe(20000);
    expect(prepared.result?.totalSalaryIncomeIls).toBe(100000);
  });
  it.each(["propertySale", "carriedLosses", "foreignIncome"] as const)("does not calculate around unsupported %s", (key) => {
    const prepared = prepareFiling({ ...fields, filing: { ...filing, [key]: "yes" } });
    expect(prepared.result).toBeNull();
    expect(prepared.issues).toHaveLength(1);
  });
  it("missing salary remains blocked even when documents were self-confirmed", () => {
    const prepared = prepareFiling({ ...fields, employers: [{ name: "", income: "", withheld: "10000" }] });
    expect(prepared.result).toBeNull();
    expect(prepared.issues[0]?.step).toBe("employee");
  });
  it("never substitutes forms for an unsupported tax year", () => {
    const prepared = prepareFiling({ ...fields, taxYear: 2019 });
    expect(prepared.result).toBeNull();
    expect(prepared.guide).toBeNull();
  });
  it("missing bank evidence affects filing completeness, not arithmetic", () => {
    const prepared = prepareFiling({ ...fields, filing: { ...filing, bankEvidence: "no" } });
    expect(prepared.result).not.toBeNull();
    expect(prepared.guide?.readinessIssues.join(" ")).toContain("בנק");
  });
});

function broker(id: string, sell: number) {
  const activity = parseActivity("test.xml", `<FlexQueryResponse><FlexStatements><FlexStatement accountId="${id}"><Trades>
    <Trade buySell="BUY" symbol="A" tradeDate="20250101" quantity="1" tradePrice="1000" proceeds="-1000" currency="ILS" ibCommission="0" />
    <Trade buySell="SELL" symbol="A" tradeDate="20250201" quantity="-1" tradePrice="${sell}" proceeds="${sell}" currency="ILS" ibCommission="0" />
  </Trades></FlexStatement></FlexStatements></FlexQueryResponse>`);
  return { imported: { kind: "flex" as const, activity },
    flex: computeAnnualReturn({ ...activity, taxYear: 2025, rates: { base: "ILS", observations: {} } }) };
}
const investor = { ...fields, taxYear: 2025, profiles: { ...fields.profiles, investor: true } };
const bank = { imported: { kind: "867" as const, form: {
  taxYear: 2025, identity: { accountNumber: "123456", withholdingFileId: "123456789" },
  gainsByRate: [{ amountIls: 1000, rate: .25 }], offsettableLossesIls: 0,
  turnoverIls: 5000, transactionsCount: 1, capitalGainsTaxWithheldIls: 250,
  dividendGrossIls: 0, warnings: [],
} }, flex: null };
it("nets two brokers with a bank in the actual annual estimate", () => {
  const p = prepareFiling(investor, [bank, broker("U1", 400), broker("U2", 1200)]);
  expect(p.issues).toEqual([]);
  expect(p.investments?.net).toBe(600);
  expect(p.result?.investmentTaxWithheldIls).toBe(250);
  expect(p.result!.refundIls - prepareFiling(investor, [bank]).result!.refundIls).toBeCloseTo(100);
  expect(prepareFiling(investor, [bank, { ...broker("U3", 800), flex: null }]).result).toBeNull();
});
it("rejects duplicate files and account identifiers, not distinct institutions", () => {
  const other = broker("U1", 900);
  const meta = { sourceId: "one", name: "a", substantial: false };
  const accounts = [{ ...bank, ...meta }, { ...other, ...meta, sourceId: "two" }];
  expect(conflict(accounts, bank.imported, "three")).toBeTruthy();
  expect(conflict(accounts, other.imported, "three")).toBeTruthy();
  expect(conflict(accounts, broker("U2", 800).imported, "one")).toBeTruthy();
  expect(conflict(accounts, { kind: "867", form: { ...bank.imported.form,
    identity: { accountNumber: "123456", withholdingFileId: "999999999" } } }, "three")).toBeUndefined();
});

it("requires verified prior balances and applies them only when selected", () => {
  const carried = { ...investor, filing: { ...filing, carriedLosses: "yes" as const },
    openingDomestic: "600", openingForeign: "0", openingVerified: true };
  const base = prepareFiling(investor, [bank]);
  const p = prepareFiling(carried, [bank]);
  expect(p.result!.refundIls - base.result!.refundIls).toBeCloseTo(150);
  expect(p.investments?.priorUsed).toBe(600);
  for (const patch of [{ openingVerified: false }, { openingForeign: "" }, { openingDomestic: "-1" }, { openingDomestic: "0" }]) {
    expect(prepareFiling({ ...carried, ...patch }, [bank]).result).toBeNull();
  }
  expect(prepareFiling({ ...carried, filing }, [bank]).result).toEqual(base.result);
});
it("requires 867 confirmation and includes only additional Israeli withholding", () => {
  const report = { imported: { ...bank.imported, form: { ...bank.imported.form,
    dividendGrossIls: 500, offsettableLossesIls: 1200 } }, flex: null };
  expect(prepareFiling(investor, [report]).result).toBeNull();
  const p = prepareFiling(investor, [{ ...report, bankDividend: { verified: true, withheld: "125" } }]);
  expect(p.investments?.dividendOffset).toBe(200);
  expect(p.result?.investmentTaxWithheldIls).toBe(375);
  expect(p.result?.investmentTaxLiabilityIls).toBe(75);
});
