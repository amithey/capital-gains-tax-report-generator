import type { TaxYearConfig } from "./types";

/**
 * פרמטרי מס לשנת 2020.
 * ⚠️ ערכים אלה הם הנחת עבודה וטעונים אימות רו"ח. ⚠️
 *
 * מקורות: רשות המסים — מדרגות מס הכנסה ליחיד 2020; ערך נקודת זיכוי 2020 (219 ₪/חודש);
 * פקודת מס הכנסה סעיף 91 (שיעורי רווח הון). תקרות הפנסיה וקרן ההשתלמות לעצמאים הן קירוב.
 */
export const TAX_YEAR_2020: TaxYearConfig = {
  year: 2020,
  capitalGains: {
    individualRate: 0.25,
    substantialShareholderRate: 0.3,
    note:
      "סעיף 91(ב) לפקודת מס הכנסה: 25% ליחיד; 30% ל'בעל מניות מהותי' (מחזיק ≥10%). " +
      "אינו כולל מס יסף (3%) שמחושב ברמת ההכנסה החייבת השנתית הכוללת.",
  },
  creditPointMonthlyValue: 219,
  creditPoints: {
    resident: 2.25,
    womanExtra: 0.5,
    singleParent: 1,
    childBirthYear: 1.5,
    child1to5: 2,
    child6to17: 1,
    child18: 0.5,
    newImmigrantEstimate: 1,
    dischargedSoldierEstimate: 1,
    academicDegreeEstimate: 1,
    note:
      "אומדן נק\"ז: תושב 2.25, אישה +0.5, הורה יחיד +1, ילדים לפי גיל (שנת לידה 1.5; 1-5: 2; 6-17: 1; גיל 18: 0.5) לכל הורה. " +
      "עולה/חייל משוחרר/תואר — אומדן מפושט. הכללים המלאים מורכבים ותלויי-שנה — טעון אימות רו\"ח.",
  },
  marginalBrackets: [
    { upTo: 75960, rate: 0.1 },
    { upTo: 108960, rate: 0.14 },
    { upTo: 174960, rate: 0.2 },
    { upTo: 243120, rate: 0.31 },
    { upTo: 505920, rate: 0.35 },
    // מס היסף אינו חלק מהמדרגות — הוא מחושב בנפרד (surtax) על ההכנסה הכוללת.
    { upTo: null, rate: 0.47 },
  ],
  salaryCredits: {
    donationCreditRate: 0.35,
    donationMinThreshold: 190,
    lifeInsuranceCreditRate: 0.25,
    pensionCreditRate: 0.35,
    pensionCreditMaxSalaryShare: 0.07,
    donationMaxIncomeShare: 0.3,
    note:
      "שיעורי זיכוי: תרומות 35% (ס'46, מעל סף ~190 ₪ ובכפוף לתקרה), ביטוח חיים 25%, " +
      "הפקדות עובד לקצבה 35% (ס'45א). התקרות מפושטות וטעונות אימות.",
  },
  selfEmployed: {
    pensionDeductionRate: 0.11,
    pensionCreditRate: 0.35,
    pensionCreditDepositRate: 0.055,
    pensionQualifyingIncomeCeilingIls: 211200,
    studyFundDeductionRate: 0.045,
    studyFundIncomeCeilingIls: 263000,
    nationalInsuranceDeductibleShare: 0.52,
    note:
      "ניכוי קצבה לעצמאי עד 11% מההכנסה המזכה (ס'47) וזיכוי 35% על הפקדה של עד 5.5% נוספים (ס'45א); " +
      "תקרת הכנסה מזכה 2020 ~211,200 ₪ (קירוב). קרן השתלמות: ניכוי עד 4.5% מהכנסה קובעת עד ~263,000 ₪ (קירוב). " +
      "52% מדמי ביטוח לאומי (ללא דמי בריאות) מוכרים כניכוי (ס'47א). כל התקרות טעונות אימות רו\"ח.",
  },
  rental: {
    monthlyExemptionCapIls: 5100,
    flatTrackRate: 0.1,
    depreciationRateDefault: 0.02,
    passiveIncomeMinMarginalRate: 0.31,
    note:
      "תקרת פטור חודשית 2020: 5,100 ₪ (חוק מס הכנסה — פטור להשכרת דירת מגורים). מסלול מופחת 10% (ס'122). " +
      "פחת ברירת מחדל 2% משווי המבנה. הכנסה פסיבית למי שטרם מלאו לו 60 ממוסה החל ממדרגת 31% (ס'121). טעון אימות רו\"ח.",
  },
  surtax: {
    thresholdIls: 651600,
    rate: 0.03,
    capitalIncomeExtraRate: 0,
    note:
      "מס יסף (ס'121ב): 3% על חלק ההכנסה החייבת הכוללת (כולל רווחי הון ושכ\"ד חייב) שמעל 651,600 ₪ ב-2020. " +
      "טעון אימות רו\"ח.",
  },
  source: "רשות המסים — מדרגות מס הכנסה 2020 + ערך נקודת זיכוי 2020",
};
