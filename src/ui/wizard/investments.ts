import { computeFrom867, type AnnualTaxResult } from "@/tax-engine";
import { netPortfolio, type AccountTotals } from "@/tax-engine/portfolio";
import type { ImportResult } from "@/ui/import-file";

export interface InvestmentAccount {
  sourceId: string;
  name: string;
  imported: ImportResult;
  flex: AnnualTaxResult | null;
  substantial: boolean;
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

export type Reports = readonly Pick<InvestmentAccount, "imported" | "flex">[];

export function portfolio(accounts: Reports) {
  return netPortfolio(accounts.map(({ imported, flex }): AccountTotals => {
    if (imported.kind === "867") {
      const form = imported.form;
      return { year: form.taxYear, foreign: false, gains: form.gainsByRate,
        losses: form.offsettableLossesIls, withheld: form.capitalGainsTaxWithheldIls,
        dividends: form.dividendGrossIls, dividendNetTax: computeFrom867(form).dividendTaxIls };
    }
    if (!flex) throw new Error("חסר חישוב ברוקר");
    return { year: flex.taxYear, foreign: true,
      gains: [{ rate: flex.capitalGainsRate, amountIls: flex.capitalGains.totalGainsIls }],
      losses: flex.capitalGains.totalLossesIls, withheld: 0,
      dividends: flex.dividends.grossDividendIls, dividendNetTax: flex.dividendNetTaxIls };
  }));
}
