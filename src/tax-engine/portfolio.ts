// כללי המס כאן הם הנחת עבודה ראשונית וטעונים אימות רו"ח לפני שימוש בפרודקשן.
import { lossOffsetOrder } from "./config";
import type { InvestmentTaxInput } from "./refund";

export interface AccountTotals {
  year: number;
  foreign: boolean;
  gains: readonly { rate: number; amountIls: number }[];
  losses: number;
  withheld: number;
  dividends: number;
  dividendNetTax: number;
}

// סעיף 92, חוזר 10/2025 עמ' 7: הפסד חוץ קודם לרווח חוץ.
// https://www.gov.il/BlobFolder/policy/professional-directives-271125-1/he/IncomeTax_professional-directives-271125-1.pdf
export function netPortfolio(accounts: readonly AccountTotals[]) {
  if (!accounts.length || accounts.some(a => a.year !== accounts[0]?.year)) {
    throw new Error("נדרשים דוחות מאותה שנת מס");
  }
  // ניירות כבר הותאמו בתוך כל חשבון. כאן עובדים בסכומים שנתיים בלבד.
  const rows = accounts.map(a => ({ ...a, gross: a.gains.reduce((sum, g) => sum + g.amountIls, 0) }));
  const sum = (select: (a: typeof rows[number]) => number) => rows.reduce((s, a) => s + select(a), 0);
  const buckets = rows.flatMap(a => a.gains.map(g => ({ ...g, foreign: a.foreign }))).sort(lossOffsetOrder);
  function offset(loss: number, foreignOnly: boolean) {
    for (const bucket of buckets) {
      if (foreignOnly && !bucket.foreign) continue;
      const used = Math.min(loss, bucket.amountIls);
      bucket.amountIls -= used;
      loss -= used;
    }
    return loss;
  }
  const foreignLeft = offset(sum(a => a.foreign ? a.losses : 0), true);
  const remaining = offset(foreignLeft + sum(a => a.foreign ? 0 : a.losses), false);
  const net = buckets.reduce((s, g) => s + g.amountIls, 0);
  const dividends = sum(a => a.dividends);
  // אין לקבוע זכאות לקיזוז מול דיבידנד או לשנות זיכוי מס זר ללא פירוט מתאים.
  const needsReview = (foreignLeft > 0 && rows.some(a => a.foreign && a.dividends > 0)) ||
    (remaining > 0 && dividends > 0);
  const input: InvestmentTaxInput = {
    capitalGainsTaxDueIls: buckets.reduce((s, g) => s + g.rate * g.amountIls, 0),
    capitalGainsTaxWithheldIls: sum(a => a.withheld),
    dividendTaxDueIls: sum(a => a.dividendNetTax),
    dividendTaxWithheldIls: 0, // הזיכוי הזר כבר נכלל במס הדיבידנד נטו
    taxableIncomeIls: net + dividends,
  };
  const losses = sum(a => a.losses);
  return { rows, input, net, losses, gross: sum(a => a.gross), used: losses - remaining, remaining, needsReview };
}
