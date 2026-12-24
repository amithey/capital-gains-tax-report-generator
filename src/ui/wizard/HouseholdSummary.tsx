import type { RefundResult } from "@/tax-engine";
import { ils } from "@/ui/format";

export interface Household {
  partner: RefundResult;
  balance: number;
}

export function HouseholdSummary({ result, household }: { result: RefundResult; household: Household }) {
  const { partner, balance } = household;
  const label = (value: number) => value > 0 ? "החזר" : value < 0 ? "לתשלום" : "ללא הפרש";
  return <section className="my-4 space-y-3 border-y border-teal-200 py-4 text-sm">
    <h2 className="text-xl font-bold">אומדן לשניכם יחד: {label(balance)} <bdi>{ils(Math.abs(balance))}</bdi></h2>
    <p>המס חושב בנפרד לכל אחד מכם. היתרה היא סכום ההחזרים בניכוי חובות, ללא העברת נקודות זיכוי ביניכם.</p>
    {([["המגיש/ה", result], ["בן או בת הזוג", partner]] as const).map(([title, data]) =>
      <div key={title}>
        <h3 className="font-semibold">{title}: {label(data.refundIls)} <bdi>{ils(Math.abs(data.refundIls))}</bdi></h3>
        <p>שכר חייב {ils(data.totalSalaryIncomeIls)} · הכנסות נוספות {ils(data.otherTaxableIncomeIls)} · מס מחושב {ils(data.totalLiabilityIls)} · נוכה {ils(data.totalWithheldIls)}</p>
        <p>שווי נקודות {ils(data.creditPointsValueIls)} · זיכויים נוספים {ils(data.otherCreditsIls)}</p>
      </div>)}
  </section>;
}
