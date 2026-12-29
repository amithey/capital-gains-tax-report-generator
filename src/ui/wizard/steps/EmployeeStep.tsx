"use client";

import { Upload106 } from "../Upload106";
import { InfoTip } from "@/ui/Tooltip";
import { useWizard, type EmployerRow } from "../wizard-state";
import { Field } from "../Field";

/**
 * שלב השכיר — הזנת טופסי 106. חולץ מ-RefundSection.tsx הישן; ה-state חי
 * ב-wizard-state כדי שמסך התוצאות יוכל לחשב הכול יחד.
 */
export function EmployeeStep() {
  const { fields, dispatch } = useWizard();

  const imported = fields.employers.some(e => e.sourceId) || fields.certificates.some(e => e.kind === "employeeDeposit" || e.kind === "donation");
  function updateEmployer(i: number, patch: Partial<EmployerRow>): void {
    dispatch({
      type: "set",
      patch: { employers: fields.employers.map((e, idx) => (idx === i ? { ...e, ...patch } : e)) },
    });
  }

  return (
    <div className="space-y-5">
      <Upload106 />
      <p className="text-sm text-slate-600">
        העלו טופס אחד לכל מעסיק או הזינו ידנית. אפשר לתקן את הנתונים בכל שלב.{" "}
        <InfoTip label="מה זה טופס 106?">
          טופס 106 הוא סיכום שנתי שכל מעסיק חייב לתת לעובד: כמה הרווחתם וכמה מס נוכה. אם לא קיבלתם —
          בקשו מהמעסיק או הורידו מהאזור האישי באתר רשות המסים.
        </InfoTip>
      </p>

      <div className="space-y-3">
        <p className="text-sm text-slate-600">לא יודעים סכום? השאירו ריק וחזרו להשלימו. אם בטופס הסכום הוא אפס, הזינו 0. מעסיק שלא רלוונטי אפשר להסיר.</p>
        {fields.employers.map((e, i) => (
          <div key={i} className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-3">
            <h3 className="font-semibold md:col-span-3">מעסיק {i + 1}{e.sourceId && <span className="mr-3 text-xs text-teal-800">מילוי מטופס 106</span>}</h3>
            <Field numeric={false} label="שם מעסיק (לא חובה)" value={e.name} onChange={(v) => updateEmployer(i, { name: v })} />
            <Field
              label="הכנסה חייבת"
              hint="סך המשכורת החייבת במס באישור השנתי, לא הנטו שהתקבל בבנק"
              value={e.income}
              onChange={(v) => updateEmployer(i, { income: v })}
            />
            <Field
              label="מס הכנסה שנוכה"
              hint="מס הכנסה שנוכה בפועל לפי האישור השנתי, ללא ביטוח לאומי ודמי בריאות"
              value={e.withheld}
              onChange={(v) => updateEmployer(i, { withheld: v })}
            />
            {e.sourceId && <>
              <Field label="הפקדות עובד לפנסיה" hint="045/086" value={e.pension ?? ""} onChange={pension => updateEmployer(i, { pension })} />
              <Field label="ביטוח חיים" hint="036/081" value={e.life ?? ""} onChange={life => updateEmployer(i, { life })} />
              <Field label="תרומות" hint="037/237" value={e.donations ?? ""} onChange={donations => updateEmployer(i, { donations })} />
            </>}
            {(fields.employers.length > 1 || e.sourceId) && (
              <button
                type="button"
                className="text-xs text-rose-600 hover:underline md:col-span-3 md:text-left"
                onClick={() =>
                  dispatch({ type: "set", patch: { employers: fields.employers.length === 1 ? [{ name: "", income: "", withheld: "" }] : fields.employers.filter((_, idx) => idx !== i) } })
                }
              >
                הסר מעסיק
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="text-sm text-sky-700 hover:underline"
          onClick={() =>
            dispatch({
              type: "set",
              patch: { employers: [...fields.employers, { name: "", income: "", withheld: "" }] },
            })
          }
        >
          + הוספת מעסיק
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {imported && <p className="text-sm font-medium text-teal-900 md:col-span-3">סכומים נוספים בלבד. אל תזינו כאן שוב הפקדות ותרומות שנקלטו באישורים ובשורות המעסיקים.</p>}
        <Field
          label="הפקדות לפנסיה (עובד)"
          hint="שדה 045/086 — זיכוי 45א"
          value={fields.pension}
          onChange={(v) => dispatch({ type: "set", patch: { pension: v } })}
        />
        <Field
          label="ביטוח חיים"
          hint="שדה 036/081"
          value={fields.life}
          onChange={(v) => dispatch({ type: "set", patch: { life: v } })}
        />
        <Field
          label="תרומות למוסד מוכר"
          hint="שדה 037/237 — זיכוי לפי ס'46"
          value={fields.donations}
          onChange={(v) => dispatch({ type: "set", patch: { donations: v } })}
        />
      </div>
    </div>
  );
}
