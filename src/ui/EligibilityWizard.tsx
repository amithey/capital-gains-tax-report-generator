"use client";

import { CHILD_BANDS } from "@/tax-engine/config/child-points";
import { computeCreditPoints, type CreditPointsProfile } from "@/tax-engine";
import { ils } from "./format";

function NumField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className="text-slate-700">{label}</span>
      <input
        type="text"
        inputMode="numeric"
        dir="ltr"
        className="w-20 rounded-md border border-slate-300 px-2 py-1 text-center"
        value={value}
        maxLength={2}
        onChange={(e) => { if (/^\d*$/.test(e.target.value)) onChange(e.target.value); }}
        placeholder="0"
      />
    </label>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function EligibilityWizard({ taxYear, monthlyPointValue, profile, onChange }: {
  taxYear: number;
  monthlyPointValue: number;
  profile: CreditPointsProfile;
  onChange: (profile: CreditPointsProfile, total: number) => void;
}) {
  const result = computeCreditPoints(taxYear, profile);
  const annualValue = result.total * monthlyPointValue * 12;
  function update(patch: Partial<CreditPointsProfile>) {
    const next = { ...profile, ...patch };
    onChange(next, computeCreditPoints(taxYear, next).total);
  }
  return (
    <section className="space-y-5">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">פרטים אישיים בשנת {taxYear}</legend>
        <div className="flex gap-5 text-sm sm:col-span-2">
          <label><input name="gender" type="radio" checked={!profile.isWoman} onChange={() => update({ isWoman: false, parentColumn: profile.parentColumn === "sole" ? "sole" : "second" })} /> גבר</label>
          <label><input name="gender" type="radio" checked={profile.isWoman} onChange={() => update({ isWoman: true, parentColumn: profile.parentColumn === "sole" ? "sole" : "first" })} /> אישה</label>
        </div>
        <Check label="זכאות כהורה במשפחה חד־הורית" checked={profile.singleParent} onChange={(singleParent) => update({ singleParent })} />
        <Check label="זכאות כעולה חדש/ה" checked={profile.newImmigrant} onChange={(newImmigrant) => update({ newImmigrant })} />
        <Check label="זכאות לאחר שירות צבאי או לאומי" checked={profile.dischargedSoldier} onChange={(dischargedSoldier) => update({ dischargedSoldier })} />
        <Check label="זכאות בגין לימודים אקדמיים" checked={profile.academicDegree} onChange={(academicDegree) => update({ academicDegree })} />
      </fieldset>
      <p className="text-sm text-slate-600">עלייה, שירות ולימודים מחושבים בקירוב של נקודה לכל זכאות שסומנה. התקופה והסכום בפועל תלויים באישורים.</p>
      <details className="border-y border-slate-200 py-3">
        <summary className="cursor-pointer font-medium">ילדים עד גיל 18 ({result.childPoints} נקודות)</summary>
        <p className="my-3 text-sm">הזינו את מספר הילדים לפי הגיל שמלא להם בשנת {taxYear}. השאלון מניח אותה חלוקה לכל הילדים וללא דחיית נקודה משנת הלידה.</p>
        <label className="block text-sm">מעמד ההורה לצורך החישוב
          <select className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2" value={profile.parentColumn}
            onChange={(e) => {
              const parentColumn = e.target.value;
              if (parentColumn === "first" || parentColumn === "second" || parentColumn === "sole") update({ parentColumn });
            }}>
            <option value="first">אם נשואה או הורה בחזקה שמקבל קצבת ילדים</option>
            <option value="second">אב נשוי או ההורה השני</option>
            <option value="sole">הורה שני נפטר או אינו רשום במרשם</option>
          </select>
        </label>
        <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {CHILD_BANDS.map(({ key, label }) => <NumField key={key} label={label} value={String(profile.children[key] || "")}
            onChange={(value) => update({ children: { ...profile.children, [key]: Number(value) } })} />)}
        </div>
      </details>

      {/* תוצאה */}
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-slate-600">לפי השאלון</span>
          <span className="text-2xl font-bold text-emerald-700 tabular-nums">{result.total.toFixed(2)} נקודות</span>
        </div>
        <div className="mt-1 text-xs text-slate-500">שווי שנתי משוער: {ils(annualValue)} הפחתה במס</div>
        <ul className="mt-3 space-y-1 text-sm text-slate-600">
          {result.breakdown.map((b, i) => (
            <li key={i} className="flex justify-between">
              <span>{b.label}</span>
              <span className="tabular-nums">{b.points.toFixed(2)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-600">{result.note}</p>
      </div>
    </section>
  );
}
