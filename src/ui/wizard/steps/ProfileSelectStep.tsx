"use client";

import { BriefcaseBusiness, Building2, CalendarDays, ChartNoAxesCombined, CircleHelp, HandCoins, Store, type LucideIcon } from "lucide-react";
import { Upload106 } from "../Upload106";
import { supportedTaxYears } from "@/tax-engine";
import { useWizard, type ProfileId } from "../wizard-state";

const SOURCES: { id: ProfileId | "benefits"; title: string; description: string; icon: LucideIcon; color: string }[] = [
  { id: "employee", title: "משכורת", description: "טופס 106 מכל מעסיק", icon: BriefcaseBusiness, color: "bg-teal-100 text-teal-800" },
  { id: "selfEmployed", title: "עסק עצמאי", description: "הכנסות, הוצאות ומקדמות", icon: Store, color: "bg-orange-100 text-orange-800" },
  { id: "investor", title: "שוק ההון", description: "דוח 867 או דוח IBKR", icon: ChartNoAxesCombined, color: "bg-blue-100 text-blue-700" },
  { id: "landlord", title: "שכר דירה", description: "השכרת דירת מגורים בישראל", icon: Building2, color: "bg-violet-100 text-violet-700" },
  { id: "benefits", title: "פנסיה וביטוח לאומי", description: "למשל קצבה, דמי לידה, מילואים או דמי אבטלה", icon: HandCoins, color: "bg-rose-100 text-rose-700" },
];

export function ProfileSelectStep() {
  const { fields, dispatch, changeYear } = useWizard();
  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-slate-600">אפשר לבחור כמה מקורות הכנסה.</p>
        <label className="flex items-center gap-2 text-sm font-medium text-teal-950">
          <CalendarDays size={18} aria-hidden />שנת מס
          <select className="rounded-md border border-slate-300 bg-white px-3 text-base font-semibold"
            value={fields.taxYear} onChange={(event) => changeYear(Number(event.target.value))}>
            {supportedTaxYears().map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
      </div>
      <Upload106 key={fields.taxYear} start />
      {fields.taxYear === 2020 && <p className="text-sm text-amber-900" role="status">לפי רשות המסים, המועד האחרון לבקשת החזר לשנת 2020 הוא 31.12.2026.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {SOURCES.map(({ id, title, description, icon: Icon, color }) => {
          const selected = id === "benefits" ? fields.filing.benefits === "yes" : fields.profiles[id];
          return (
            <label key={id} className="source-option">
              <span className={`source-icon ${color}`}><Icon size={24} strokeWidth={1.8} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold">{title}</span>
                <span className="block text-sm text-slate-600">{description}</span>
              </span>
              <input type="checkbox" checked={selected} onChange={() => {
                if (id === "benefits") dispatch({ type: "set", patch: { filing: { ...fields.filing, benefits: selected ? "no" : "yes" } } });
                else dispatch({ type: "toggleProfile", profile: id });
              }} className="h-5 w-5 shrink-0" />
            </label>
          );
        })}
      </div>
      <details className="text-sm">
        <summary className="flex w-fit cursor-pointer items-center gap-2 font-semibold text-teal-800 hover:underline">
          <CircleHelp size={18} aria-hidden />אילו מסמכים כדאי להכין?
        </summary>
        <dl className="mt-3 space-y-3 leading-6 text-slate-600">
          <div><dt className="font-bold">שכר, עסק ושכירות</dt><dd>אפשר להעלות טופס 106 לכל מעסיק של המגיש/ה או להזין ידנית. נתוני בן או בת הזוג, עסק ושכירות מוזנים ידנית. לזוג עם שכר ממקורות נפרדים מכינים את טופסי שני בני הזוג.</dd></div>
          <div><dt className="font-bold">שוק ההון</dt><dd>אפשר לשלב כמה טופסי 867 נתמכים ב־PDF ודוחות IBKR Flex ב־XML. דוח מלא אחד לכל חשבון. אין תמיכה ב־Activity CSV.</dd></div>
          <div><dt className="font-bold">פנסיה וביטוח לאומי</dt><dd>בשלב בדיקת התיק מזינים סכומים חייבים ומס שנוכה מאישורי השנה, בלי לספור שוב תשלום שנכלל במשכורת.</dd></div>
          <div><dt className="font-bold">מקרים שדורשים בדיקה</dt><dd>פרישה, הפסדים שאינם מניירות ערך או שנוצרו לפני 2006, מס שבח והכנסות חוץ נוספות מחייבים בדיקה נפרדת. תקבלו רשימת מסמכים בלי אומדן כולל.</dd></div>
        </dl>
      </details>
    </div>
  );
}
