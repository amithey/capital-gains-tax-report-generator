"use client";

import { getTaxYearConfig } from "@/tax-engine";
import { EligibilityWizard } from "@/ui/EligibilityWizard";
import { useWizard } from "../wizard-state";
import { Field } from "../Field";

/** שלב נקודות הזיכוי — מארח את בודק הזכאות הקיים ומאפשר עריכה ידנית. */
export function CreditPointsStep() {
  const { fields, dispatch } = useWizard();
  const monthlyPointValue = getTaxYearConfig(fields.taxYear).creditPointMonthlyValue;

  const reported = fields.profiles.employee
    ? fields.employers.flatMap((e, i) => e.reportedPoints ? [{ employer: i + 1, points: e.reportedPoints }] : [])
    : [];

  return (
    <div className="space-y-5">
      <p className="text-sm leading-relaxed text-slate-600">
        נקודות זיכוי הן "הנחה" קבועה במס שמגיעה לכם לפי המצב האישי — כל נקודה שווה{" "}
        {(monthlyPointValue * 12).toLocaleString()} ₪ בשנה. ענו על השאלות והמחשבון יעריך כמה נקודות
        מגיעות לכם.
      </p>

      <EligibilityWizard
        taxYear={fields.taxYear}
        monthlyPointValue={monthlyPointValue}
        profile={fields.eligibility}
        onChange={(eligibility, total) => dispatch({ type: "set", patch: { eligibility, creditPoints: total.toFixed(2) } })}
      />

      {reported.length > 0 && <section className="space-y-2 border-y border-teal-200 py-3 text-sm">
        <h3 className="font-semibold">נקודות שנקראו מטופסי 106</h3>
        <p>אין לחבר נקודות בין מעסיקים. בחרו ערך רק אם הוא מתאים לזכאות השנתית שלכם.</p>
        {reported.map(({ employer, points }) => <button key={employer} type="button"
          className="block rounded-md border border-teal-700 bg-white px-3 py-2 text-teal-800"
          onClick={() => dispatch({ type: "set", patch: { creditPoints: points } })}>
          שימוש ב־{points} נקודות ממעסיק {employer}
        </button>)}
      </section>}
      <div className="max-w-xs">
        <Field
          label="סך נקודות הזיכוי"
          hint="הערך כאן משמש לחישוב. אפשר לתקן ידנית אחרי מילוי השאלון. שינוי תשובה יחשב מחדש."
          value={fields.creditPoints}
          onChange={(v) => dispatch({ type: "set", patch: { creditPoints: v } })}
        />
      </div>
    </div>
  );
}
