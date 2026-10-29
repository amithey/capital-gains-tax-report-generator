import type { TaxYearConfig } from "./types";

/**
 * פרמטרי מס לשנת 2022.
 * ⚠️ ערכים אלה הם הנחת עבודה וטעונים אימות רו"ח. ⚠️
 *
 * מקורות: רשות המסים — מדרגות מס הכנסה ליחיד 2022; ערך נקודת זיכוי 2022 (223 ₪/חודש);
 * פקודת מס הכנסה סעיף 91 (שיעורי רווח הון). תקרות הפנסיה וקרן ההשתלמות לעצמאים הן קירוב.
 */
export const TAX_YEAR_2022: TaxYearConfig = {
  year: 2022,
  capitalGains: {
    individualRate: 0.25,
    substantialShareholderRate: 0.3,
    note:
      "סעיף 91(ב) לפקודת מס הכנסה: 25% ליחיד; 30% ל'בעל מניות מהותי' (מחזיק ≥10%). " +
      "אינו כולל מס יסף (3%) שמחושב ברמת ההכנסה החייבת השנתית הכוללת.",
  },
  creditPointMonthlyValue: 223,
  creditPoints: {
    resident: 2.25,
    womanExtra: 0.5,
    singleParent: 1,
    childBirthYear: 1.5,
    child1to5: 2.5,
    child6to17: 1,
    child18: 0.5,
    newImmigrantEstimate: 1,
    dischargedSoldierEstimate: 1,
    academicDegreeEstimate: 1,
    note:
      "אומדן נק\"ז: תושב 2.25, אישה +0.5, הורה יחיד +1, ילדים לפי גיל (שנת לידה 1.5; 1-5: 2.5; 6-17: 1; גיל 18: 0.5) לכל הורה. " +
      "עולה/חייל משוחרר/תואר — אומדן מפושט. הכללים המלאים מורכבים ותלויי-שנה — טעון אימות רו\"ח.",
  },
  marginalBrackets: [
    { upTo: 77400, rate: 0.1 },
    { upTo: 110880, rate: 0.14 },
    { upTo: 178080, rate: 0.2 },
    { upTo: 247440, rate: 0.31 },
    { upTo: 514920, rate: 0.35 },
    // מס היסף אינו חלק מהמדרגות — הוא מחושב בנפרד (surtax) על ההכנסה הכוללת.
    { upTo: null, rate: 0.47 },
  ],
  salaryCredits: {
    donationCreditRate: 0.35,
    donationMinThreshold: 200,
    lifeInsuranceCreditRate: 0.25,
    pensionCreditRate: 0.35,
    pensionCreditMaxSalaryShare: 0.07,
    donationMaxIncomeShare: 0.3,
    note:
      "שיעורי זיכוי: תרומות 35% (ס'46, מעל סף ~200 ₪ ובכפוף לתקרה), ביטוח חיים 25%, " +
      "הפקדות עובד לקצבה 35% (ס'45א). התקרות מפושטות וטעונות אימות.",
  },
  selfEmployed: {
    pensionDeductionRate: 0.11,
    pensionCreditRate: 0.35,
    pensionCreditDepositRate: 0.055,
    pensionQualifyingIncomeCeilingIls: 217200,
    studyFundDeductionRate: 0.045,
    studyFundIncomeCeilingIls: 271500,
    nationalInsuranceDeductibleShare: 0.52,
    note:
      "ניכוי קצבה לעצמאי עד 11% מההכנסה המזכה (ס'47) וזיכוי 35% על הפקדה של עד 5.5% נוספים (ס'45א); " +
      "תקרת הכנסה מזכה 2022 ~217,200 ₪ (קירוב). קרן השתלמות: ניכוי עד 4.5% מהכנסה קובעת עד ~271,500 ₪ (קירוב). " +
      "52% מדמי ביטוח לאומי (ללא דמי בריאות) מוכרים כניכוי (ס'47א). כל התקרות טעונות אימות רו\"ח.",
  },
  rental: {
    monthlyExemptionCapIls: 5196,
    flatTrackRate: 0.1,
    depreciationRateDefault: 0.02,
    passiveIncomeMinMarginalRate: 0.31,
    note:
      "תקרת פטור חודשית 2022: 5,196 ₪ (חוק מס הכנסה — פטור להשכרת דירת מגורים). מסלול מופחת 10% (ס'122). " +
      "פחת ברירת מחדל 2% משווי המבנה. הכנסה פסיבית למי שטרם מלאו לו 60 ממוסה החל ממדרגת 31% (ס'121). טעון אימות רו\"ח.",
  },
  surtax: {
    thresholdIls: 663240,
    rate: 0.03,
    capitalIncomeExtraRate: 0,
    note:
      "מס יסף (ס'121ב): 3% על חלק ההכנסה החייבת הכוללת (כולל רווחי הון ושכ\"ד חייב) שמעל 663,240 ₪ ב-2022. " +
      "טעון אימות רו\"ח.",
  },
  source: "רשות המסים — מדרגות מס הכנסה 2022 + ערך נקודת זיכוי 2022",
};
