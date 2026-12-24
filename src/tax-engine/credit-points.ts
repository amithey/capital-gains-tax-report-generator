// כללי המס כאן הם הנחת עבודה ראשונית וטעונים אימות רו"ח לפני שימוש בפרודקשן.
import { CHILD_BANDS, childPeriod, type ChildBand } from "./config/child-points";
import { getTaxYearConfig } from "./config";

/**
 * ⚠️ אומדן — כללי נקודות הזיכוי מורכבים, תלויי-שנה ומגדר, וטעונים אימות רו"ח. ⚠️
 *
 * מחשב נקודות זיכוי לפי מצב אישי, עם פירוט שקוף (כל רכיב והנמקתו), כדי שהמשתמש —
 * וגם רו"ח — יוכלו לאמת כל מרכיב בנפרד. מכסה מקרים נפוצים; מקרים מיוחדים (נכות,
 * בני זוג, גירושין, חלוקת נקודות בין הורים) אינם ממומשים ב-MVP.
 */
export interface CreditPointsProfile {
  readonly isWoman: boolean;
  readonly singleParent: boolean;
  readonly children: Partial<Record<ChildBand, number>>;
  readonly parentColumn: "first" | "second" | "sole";
  readonly newImmigrant: boolean;
  readonly dischargedSoldier: boolean;
  readonly academicDegree: boolean;
}

export interface CreditPointLine {
  readonly label: string;
  readonly points: number;
}

export interface CreditPointsResult {
  readonly total: number;
  readonly childPoints: number;
  readonly breakdown: readonly CreditPointLine[];
  readonly note: string;
}

export function computeCreditPoints(taxYear: number, profile: CreditPointsProfile): CreditPointsResult {
  const cp = getTaxYearConfig(taxYear).creditPoints;
  const breakdown: CreditPointLine[] = [];

  breakdown.push({ label: "תושב/ת ישראל", points: cp.resident });
  if (profile.isWoman) breakdown.push({ label: "אישה", points: cp.womanExtra });
  if (profile.singleParent) breakdown.push({ label: "הורה במשפחה חד-הורית", points: cp.singleParent });

  let childPoints = 0;
  for (const band of CHILD_BANDS) {
    const count = profile.children[band.key] ?? 0;
    if (!Number.isSafeInteger(count) || count < 0) throw new RangeError("מספר ילדים חייב להיות שלם ולא שלילי");
    if (!count) continue;
    const [first, second] = band[childPeriod(taxYear)];
    // "ילד להורה אחד" כהגדרתו בפקודה מזכה בשתי העמודות, בנפרד מהטבת משפחה חד הורית.
    const perChild = profile.parentColumn === "sole" ? first + second : profile.parentColumn === "first" ? first : second;
    childPoints += count * perChild;
    breakdown.push({ label: `ילדים: ${band.label} (×${count})`, points: count * perChild });
  }

  if (profile.newImmigrant) breakdown.push({ label: "עולה חדש (אומדן)", points: cp.newImmigrantEstimate });
  if (profile.dischargedSoldier) breakdown.push({ label: "חייל/ת משוחרר/ת (אומדן)", points: cp.dischargedSoldierEstimate });
  if (profile.academicDegree) breakdown.push({ label: "סיום תואר אקדמי (אומדן)", points: cp.academicDegreeEstimate });

  const total = breakdown.reduce((s, l) => s + l.points, 0);
  return { total, childPoints, breakdown, note: cp.note };
}
