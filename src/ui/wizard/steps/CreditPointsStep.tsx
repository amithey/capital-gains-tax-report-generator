"use client";

import { getTaxYearConfig } from "@/tax-engine";
import { EligibilityWizard } from "@/ui/EligibilityWizard";
import { useWizard } from "../wizard-state";
import { Field } from "../Field";

/** שלב נקודות הזיכוי — מארח את בודק הזכאות הקיים ומאפשר עריכה ידנית. */
export function CreditPointsStep() {
  const { fields, dispatch } = useWizard();
  const monthlyPointValue = getTaxYearConfig(fields.taxYear).creditPointMonthlyValue;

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
