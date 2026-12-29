// כללי המס כאן הם הנחת עבודה ראשונית וטעונים אימות רו"ח לפני שימוש בפרודקשן.
import { getTaxYearConfig, lossOffsetOrder } from "./config";
import type { InvestmentTaxInput } from "./refund";

export interface AccountTotals {
  year: number;
  foreign: boolean;
  gains: readonly { rate: number; amountIls: number }[];
  losses: number;
  withheld: number;
  dividends: number;
  dividendRate: number;
  dividendWithheld: number; // בישראל: ניכוי נוסף בלבד; בחו"ל: מס בר זיכוי
}

export interface OpeningLosses {
  domestic: number;
  foreign: number;
}

// סעיף 92, חוזר 10/2025 עמ' 7: הפסד חוץ קודם לרווח חוץ.
// https://www.gov.il/BlobFolder/policy/professional-directives-271125-1/he/IncomeTax_professional-directives-271125-1.pdf
export function netPortfolio(accounts: readonly AccountTotals[], opening: OpeningLosses = { domestic: 0, foreign: 0 }) {
  if (!accounts.length || accounts.some(a => a.year !== accounts[0]?.year)) {
    throw new Error("נדרשים דוחות מאותה שנת מס");
  }
  if (![opening.domestic, opening.foreign].every(v => Number.isFinite(v) && v >= 0)) {
    throw new Error("יתרת הפסד לא תקינה");
  }
  const limit = getTaxYearConfig(accounts[0]!.year).capitalGains.individualRate;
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
  // חוזר 10/2025 סעיפים 3.3, 3.8, 6.1: בחירת סדר לאומדן, לא אופטימיזציה.
  // הפסד חוץ שוטף ממצה רווחי חוץ ודיבידנד חוץ לפני מעבר לישראל.
  const dividends = rows.map(a => ({ foreign: a.foreign, amount: a.dividends, rate: a.dividendRate })).sort((a, b) => a.rate - b.rate);
  let dividendOffset = 0;
  let needsReview = false;
  function current(loss: number, foreignOnly: boolean) {
    let left = offset(loss, foreignOnly);
    for (const d of dividends) {
      if (left <= 0 || !d.amount || d.foreign !== foreignOnly) continue;
      // בשיעור גבוה יותר נדרשת הוכחה שההפסד נוצר באותו נייר.
      if (d.rate > limit) {
        needsReview = true;
        continue;
      }
      const used = Math.min(left, d.amount);
      d.amount -= used;
      dividendOffset += used;
      left -= used;
    }
    return left;
  }
  const overseas = current(sum(a => a.foreign ? a.losses : 0), true);
  const foreignRemaining = current(overseas, false);
  // הפסד ישראלי רשאי לפגוש גם דיבידנד חוץ אחרי מיצוי רווחי הון.
  const domesticRemaining = current(current(sum(a => a.foreign ? 0 : a.losses), false), true);
  const remaining = foreignRemaining + domesticRemaining;
  // סעיף 92(ב), טופס 1322 הערה 10: יתרות מ-2006 ואילך רק מול רווח הון.
  const priorForeignLeft = offset(offset(opening.foreign, true), false);
  const priorDomesticLeft = offset(opening.domestic, false);
  const priorUsed = opening.foreign - priorForeignLeft + (opening.domestic - priorDomesticLeft);
  const net = buckets.reduce((s, g) => s + g.amountIls, 0);
  const dividendTaxable = dividends.reduce((s, d) => s + d.amount, 0);
  // סעיף 6.3 לחוזר: זיכוי רק אחרי קיזוז, בתקרת המס על סל דיבידנדים מחו"ל.
  const dividendTax = dividends.reduce((s, d) => s + d.rate * d.amount, 0);
  const foreignTax = dividends.reduce((s, d) => s + (d.foreign ? d.rate * d.amount : 0), 0);
  const foreignCredit = Math.min(foreignTax, sum(a => a.foreign ? a.dividendWithheld : 0));
  const input: InvestmentTaxInput = {
    capitalGainsTaxDueIls: buckets.reduce((s, g) => s + g.rate * g.amountIls, 0),
    capitalGainsTaxWithheldIls: sum(a => a.withheld),
    dividendTaxDueIls: dividendTax - foreignCredit,
    dividendTaxWithheldIls: sum(a => a.foreign ? 0 : a.dividendWithheld),
    taxableIncomeIls: net + dividendTaxable,
  };
  const losses = sum(a => a.losses);
  return { rows, input, net, losses, gross: sum(a => a.gross), used: losses - remaining + priorUsed,
    remaining, foreignRemaining, domesticRemaining, needsReview, opening, priorUsed, priorForeignLeft,
    priorDomesticLeft, dividendOffset, dividendTaxable, dividendGross: sum(a => a.dividends), foreignCredit };
}
