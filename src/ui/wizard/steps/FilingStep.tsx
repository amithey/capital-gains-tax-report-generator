"use client";
import { total } from "../certificate-input";
import { isIncome } from "@/parsers/certificates";
import { filingQuestions } from "@/report/filing-profile";
import { useWizard, type PartnerFields } from "../wizard-state";
import { LossHistory } from "../LossHistory";
import { Upload106 } from "../Upload106";
import { Field } from "../Field";

function PartnerIncome() {
  const { fields: { partner }, dispatch } = useWizard();
  function update(patch: Partial<PartnerFields>) {
    dispatch({ type: "set", patch: { partner: { ...partner, ...patch } } });
  }
  return <fieldset className="space-y-3 rounded-lg bg-teal-50 p-4 sm:col-span-2">
    <label className="block text-sm font-medium">מה היו מקורות ההכנסה של בן או בת הזוג?
      <select className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2" value={partner.mode}
        onChange={(event) => {
          const mode = event.target.value;
          if (mode === "unknown" || mode === "salary" || mode === "none" || mode === "other") update({ mode });
        }}>
        <option value="unknown">טרם נבדק</option>
        <option value="none">לא הייתה הכנסה</option>
        <option value="salary">שכר בלבד ממקור עבודה נפרד</option>
        <option value="other">עבודה משותפת או הכנסות אחרות</option>
      </select>
    </label>
    {partner.mode === "salary" && <>
      <p className="text-sm">סכמו את כל טופסי 106 של בן או בת הזוג לשנה זו בלבד. הזינו את נקודות הזיכוי השנתיות פעם אחת, גם אם היו כמה מעסיקים.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="שכר שנתי חייב במס" value={partner.income} onChange={(income) => update({ income })} />
        <Field label="מס הכנסה שנוכה (0 אם אין)" value={partner.withheld} onChange={(withheld) => update({ withheld })} />
        <Field label="נקודות זיכוי של בן או בת הזוג" value={partner.creditPoints} onChange={(creditPoints) => update({ creditPoints })} />
        <Field label="הפקדות עובד לפנסיה (רשות)" value={partner.pension} onChange={(pension) => update({ pension })} />
        <Field label="ביטוח חיים (רשות)" value={partner.life} onChange={(life) => update({ life })} />
        <Field label="תרומות מזכות (רשות)" value={partner.donations} onChange={(donations) => update({ donations })} />
      </div>
    </>}
    {partner.mode === "other" && <p className="text-sm">נדרשת בדיקת ייחוס הכנסות. תוכלו להמשיך לרשימת המסמכים ללא אומדן זוגי.</p>}
  </fieldset>;
}

export function FilingStep() {
  const { fields, dispatch } = useWizard();
  const questions = filingQuestions(fields.profiles.selfEmployed, fields.profiles.landlord);
  return <div className="space-y-6">
    <p className="text-sm text-slate-600">נבדוק מה עוד צריך להיכלל בתיק. אפשר לבחור ״לא בטוח״ ולקבל רשימת השלמות בלי אומדן שמתעלם מהכנסות חסרות.</p>
    {(["income", "filing", "documents"] as const).map((section) => <fieldset key={section} className="space-y-4 border-t border-slate-200 pt-3">
      <legend className="px-1 font-semibold">{section === "income" ? "הכנסות ומצב אישי" : section === "filing" ? "מסלול דיווח" : "מסמכים להגשה"}</legend>
      {questions.filter((q) => q.section === section).map((q) => <div key={q.key} className="grid gap-2 sm:grid-cols-[1fr_10rem] sm:gap-4">
        <div><label htmlFor={`filing-${q.key}`} className="text-sm font-medium">{q.label}</label><p id={`hint-${q.key}`} className="mt-1 text-xs leading-relaxed text-slate-600">{q.hint}</p></div>
        <select id={`filing-${q.key}`} aria-describedby={`hint-${q.key}`} value={fields.filing[q.key]} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" onChange={(event) => {
          const answer = event.target.value;
          if (answer !== "unknown" && answer !== "yes" && answer !== "no") return;
          dispatch({ type: "set", patch: { filing: { ...fields.filing, [q.key]: answer }, ...(q.key === "carriedLosses" ? { openingVerified: false } : {}) } });
        }}><option value="unknown">לא בטוח / טרם נבדק</option><option value="yes">כן</option><option value="no">לא</option></select>
        {q.key === "carriedLosses" && fields.filing.carriedLosses === "yes" && (fields.profiles.investor ?
          <div className="grid gap-3 rounded-lg bg-teal-50 p-4 text-sm sm:col-span-2 sm:grid-cols-2">
            <div className="sm:col-span-2"><Upload106 lossesOnly /></div>
            <div className="min-w-0 sm:col-span-2"><LossHistory editable /></div>
            <p className="sm:col-span-2">מה נשאר בסוף {fields.taxYear - 1}? העתיקו את יתרת הפסדי ההון מניירות ערך מהדוח האחרון או מהשומה, לא את ההפסד המקורי. הזינו סכומים חיוביים בשקלים, או 0 אם אין יתרה באחד המקורות.</p>
            <Field label="הפסד מועבר מנכסים בישראל" value={fields.openingDomestic} onChange={openingDomestic => dispatch({ type: "set", patch: { openingDomestic, openingVerified: false } })} />
            <Field label="הפסד מועבר מנכסים בחו״ל" value={fields.openingForeign} onChange={openingForeign => dispatch({ type: "set", patch: { openingForeign, openingVerified: false } })} />
            <label className="flex items-start gap-2 sm:col-span-2">
              <input type="checkbox" checked={fields.openingVerified} onChange={e => dispatch({ type: "set", patch: { openingVerified: e.target.checked } })} />
              ההפסדים נוצרו משנת 2006 עד {fields.taxYear - 1}, דווחו בדוחות שנתיים בשנות ההפסד ומיציתי את הקיזוזים האפשריים בשנים הקודמות. אין כאן הפסדים מעסק או מהשנה הנוכחית.
            </label>
            <p className="sm:col-span-2">היתרה תקוזז רק מול רווחי הון. יש לדווח גם השנה על הקיזוז ולבדוק את טופס 1344.</p>
          </div> : <p className="sm:col-span-2">לקיזוז הפסדים מניירות ערך יש לבחור בשוק ההון ולהעלות דוח לשנה זו. הפסדים אחרים דורשים בדיקה נפרדת.</p>)}
        {q.key === "spouse" && fields.filing.spouse === "yes" && <PartnerIncome />}
        {q.key === "benefits" && fields.filing.benefits === "yes" && <div className="grid gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 sm:col-span-2 md:grid-cols-2">
          {fields.certificates.some(row => isIncome(row.kind)) && <p className="text-sm font-medium md:col-span-2">מהאישורים נקלטו {total(fields, "benefits")} ₪ הכנסה חייבת ו־{total(fields, "benefits", "withheld")} ₪ מס שנוכה. הזינו כאן רק סכומים נוספים, או השאירו את שני השדות ריקים.</p>}
          <Field label="סכום חייב במס מקצבאות וביטוח לאומי" hint="סך כל האישורים השנתיים (ביטוח לאומי, קרן פנסיה). בלי תשלומים שכבר כלולים ב-106 של המעסיק, כמו מילואים ששולמו דרכו." value={fields.otherIncome} onChange={(v) => dispatch({ type: "set", patch: { otherIncome: v } })} />
          <Field label="מס הכנסה שנוכה מהם" hint="לפי אותם אישורים. אם לא נוכה מס, הזינו 0." value={fields.otherWithheld} onChange={(v) => dispatch({ type: "set", patch: { otherWithheld: v } })} />
        </div>}
      </div>)}
    </fieldset>)}

  </div>;
}
