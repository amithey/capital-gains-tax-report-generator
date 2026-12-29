import { reconcileLosses } from "@/tax-engine/loss-history";
import type { LossDraft } from "@/parsers/opening-loss";
import { getTaxYearConfig } from "@/tax-engine/config";
import { num, type WizardFields } from "./wizard-state";
import type { AnnualTaxResult } from "@/tax-engine";
import { netPortfolio, type AccountTotals } from "@/tax-engine/portfolio";
import type { ImportResult } from "@/ui/import-file";

export interface InvestmentAccount {
  sourceId: string;
  name: string;
  imported: ImportResult;
  flex: AnnualTaxResult | null;
  substantial: boolean;
  bankDividend?: { withheld: string; verified: boolean };
}

export function conflict(accounts: readonly InvestmentAccount[], incoming: ImportResult, sourceId: string) {
  for (const { imported, sourceId: id } of accounts) {
    if (id === sourceId) return "הקובץ הזה כבר נוסף לתיק.";
    if (incoming.kind === "867" && imported.kind === "867") {
      const a = incoming.form.identity;
      const b = imported.form.identity;
      if (a.taxpayerId && b.taxpayerId && a.taxpayerId !== b.taxpayerId) return "הדוחות שייכים למספרי זהות שונים. בדקו את הטפסים.";
      if (a.accountNumber && a.accountNumber === b.accountNumber && a.withholdingFileId && a.withholdingFileId === b.withholdingFileId)
        return "כבר קיים טופס לאותו חשבון באותו מוסד. להסרת הדוח הקודם עברו לשוק ההון.";
    }
    if (incoming.kind === "flex" && imported.kind === "flex" && incoming.activity.accountId &&
        incoming.activity.accountId === imported.activity.accountId) return "כבר קיים דוח לאותו חשבון IBKR. יש לצרף דוח מלא אחד בלבד.";
  }
}

export type Reports = readonly Pick<InvestmentAccount, "imported" | "flex" | "bankDividend">[];

export function portfolio(accounts: Reports, fields: WizardFields) {
  const opening = fields.filing.carriedLosses === "yes"
    ? { domestic: num(fields.openingDomestic), foreign: num(fields.openingForeign) }
    : undefined;
  return netPortfolio(accounts.map(({ imported, flex, bankDividend }): AccountTotals => {
    if (imported.kind === "867") {
      const form = imported.form;
      return { year: form.taxYear, foreign: false, gains: form.gainsByRate,
        losses: form.offsettableLossesIls, withheld: form.capitalGainsTaxWithheldIls,
        dividends: form.dividendGrossIls, dividendRate: getTaxYearConfig(form.taxYear).capitalGains.individualRate,
        dividendWithheld: form.dividendGrossIls ? num(bankDividend?.withheld) : 0 };
    }
    if (!flex) throw new Error("חסר חישוב ברוקר");
    return { year: flex.taxYear, foreign: true,
      gains: [{ rate: flex.capitalGainsRate, amountIls: flex.capitalGains.totalGainsIls }],
      losses: flex.capitalGains.totalLossesIls, withheld: 0,
      dividends: flex.dividends.grossDividendIls, dividendRate: flex.capitalGainsRate,
      dividendWithheld: flex.dividends.foreignTaxWithheldIls };
  }), opening);
}

// טפסים שונים עשויים לשקף את אותה יתרת סגירה. לעולם לא מחברים אותם.
export function applyOpeningLoss(fields: WizardFields, draft: LossDraft): Partial<WizardFields> {
  if (draft.year >= fields.taxYear) throw new Error("שנת יתרה לא מתאימה");
  return {
    ...updateHistory(fields, draft, true),
    profiles: { ...fields.profiles, investor: true },
    filing: { ...fields.filing, carriedLosses: "yes" },
    openingVerified: false,
  };
}

export function updateHistory(fields: WizardFields, draft: LossDraft, insert = false): Partial<WizardFields> {
  const lossHistory = fields.lossHistory.filter(r => r.field !== draft.field || r.year !== draft.year);
  if (insert) lossHistory.push(draft);
  const latest = lossHistory.find(r => r.field === draft.field && r.year === fields.taxYear - 1);
  const patch: Partial<WizardFields> = { lossHistory, openingVerified: false };
  if (draft.year === fields.taxYear - 1 || latest?.amount === "") {
    const rows = reconcileLosses(lossHistory, fields.taxYear).rows;
    patch[draft.field] = rows.find(r => r.year === fields.taxYear - 1 && r.field === draft.field)?.amount ?? "";
  }
  return patch;
}
