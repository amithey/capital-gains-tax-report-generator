import { reconcileLosses } from "@/tax-engine/loss-history";
import { isIncome, labels } from "@/parsers/certificates";
import { supportedTaxYears } from "@/tax-engine";
import { hasActivityInYear } from "@/ui/compute-report";
import { portfolio, type Reports } from "./investments";
import type { StepId, WizardFields } from "./wizard-state";

export type NumericEntry = { status: "missing" } | { status: "invalid" } | { status: "entered"; value: number };

/** Empty is unknown, not zero. Only decimal notation with valid thousands groups is accepted. */
export function parseNumericEntry(raw: string): NumericEntry {
  const text = raw.trim();
  if (!text) return { status: "missing" };
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return { status: "invalid" };
  const value = Number(text.replace(/,/g, ""));
  return Number.isFinite(value) && value <= Number.MAX_SAFE_INTEGER
    ? { status: "entered", value }
    : { status: "invalid" };
}

export interface CaseIssue { field: string; step: StepId; message: string }

export function validateCase(fields: WizardFields, accounts: Reports = []): CaseIssue[] {
  const issues: CaseIssue[] = [];
  const add = (field: string, step: StepId, message: string) => issues.push({ field, step, message });
  const check = (field: string, raw: string, label: string, step: StepId, required = true, max?: number, integer = false) => {
    const entry = parseNumericEntry(raw);
    if (entry.status === "missing") {
      if (required) add(field, step, `${label}: חסר נתון. אם הסכום אפס, הזינו 0 במפורש.`);
    } else if (entry.status === "invalid" || (max !== undefined && entry.value > max) || (integer && !Number.isInteger(entry.value))) {
      add(field, step, `${label}: יש להזין מספר תקין שאינו שלילי${max !== undefined ? `, עד ${max}` : ""}.`);
    }
  };
  if (!supportedTaxYears().includes(fields.taxYear)) add("taxYear", "profile", "בחרו שנת מס נתמכת.");
  if (!Object.values(fields.profiles).some(Boolean) && fields.filing.benefits !== "yes") add("profiles", "profile", "בחרו לפחות מקור הכנסה אחד. תחום שלא נבחר לא ייכלל בחישוב.");
  check("creditPoints", fields.creditPoints, "נקודות זיכוי", "creditPoints");
  if (fields.profiles.employee) {
    if (!fields.employers.length) add("employers", "employee", "הוסיפו את נתוני המעסיקים מטופסי 106.");
    fields.employers.forEach((e, i) => {
      check(`employers.${i}.income`, e.income, `מעסיק ${i + 1} - הכנסה חייבת`, "employee");
      check(`employers.${i}.withheld`, e.withheld, `מעסיק ${i + 1} - מס שנוכה`, "employee");
      for (const [key, label] of [["pension", "פנסיה"], ["life", "ביטוח חיים"], ["donations", "תרומות"]] as const) {
        check(`employers.${i}.${key}`, e[key] ?? "", `מעסיק ${i + 1} - ${label}`, "employee", false);
      }
    });
  }
  for (const [key, label] of [["pension", "הפקדות עובד לפנסיה"], ["life", "ביטוח חיים"], ["donations", "תרומות"]] as const) {
    if (fields.profiles.employee) check(key, fields[key], label, "employee", false);
  }
  fields.certificates.forEach((row, i) => {
    check(`certificate.${i}`, row.amount, labels[row.kind], "profile");
    if (isIncome(row.kind)) check(`tax.${i}`, row.withheld, "מס שנוכה", "profile");
    if ((isIncome(row.kind) && fields.filing.benefits !== "yes") ||
        (row.kind === "employeeDeposit" && !fields.profiles.employee) ||
        (row.kind === "businessDeposit" && !fields.profiles.selfEmployed)) {
      add(`inactive.${i}`, "profile", `נוסף ${labels[row.kind]}. בחרו את מקור ההכנסה המתאים או הסירו את האישור.`);
    }
  });
  const manualBenefits = fields.otherIncome.trim() || fields.otherWithheld.trim();
  if (fields.filing.benefits === "yes" && (manualBenefits || !fields.certificates.some(row => isIncome(row.kind)))) {
    check("otherIncome", fields.otherIncome, "קצבאות וביטוח לאומי - סכום חייב", "filing");
    check("otherWithheld", fields.otherWithheld, "קצבאות וביטוח לאומי - מס שנוכה", "filing");
  }
  if (fields.filing.spouse === "yes") {
    const partner = fields.partner;
    if (partner.mode === "unknown") add("partner.mode", "filing", "צריך לציין אילו הכנסות היו לבן או לבת הזוג, גם אם לא הייתה הכנסה.");
    if (partner.mode === "other" || fields.profiles.investor || fields.profiles.landlord || fields.profiles.selfEmployed) {
      add("partner.review", "filing", "בתיק זוגי עם עסק, השקעות, שכירות או מקור הכנסה משותף צריך לבדוק את ייחוס ההכנסות ואת הזכאות לחישוב נפרד.");
    }
    if (partner.mode === "salary") {
      check("partner.income", partner.income, "שכר חייב של בן או בת הזוג", "filing");
      check("partner.withheld", partner.withheld, "מס שנוכה לבן או לבת הזוג", "filing");
      check("partner.creditPoints", partner.creditPoints, "נקודות זיכוי של בן או בת הזוג", "filing");
      const income = parseNumericEntry(partner.income);
      if (income.status === "entered" && income.value === 0) add("partner.zero", "filing", "בשכר בן או בת הזוג הזינו הכנסה חייבת חיובית או בדקו את סוג ההכנסה.");
      for (const [key, label] of [["pension", "הפקדות עובד"], ["life", "ביטוח חיים"], ["donations", "תרומות"]] as const) {
        check(`partner.${key}`, partner[key], `${label} של בן או בת הזוג`, "filing", false);
      }
    }
  }
  if (fields.profiles.selfEmployed) {
    check("seRevenue", fields.seRevenue, "הכנסה מעסק", "selfEmployed");
    check("seAdvances", fields.seAdvances, "מקדמות מס ששולמו", "selfEmployed");
    check("seCustomerWithheld", fields.seCustomerWithheld, "מס שלקוחות ניכו במקור", "selfEmployed");
    for (const key of ["sePensionDeposit", "seStudyFund", "seNationalInsurance"] as const) check(key, fields[key], "הפקדות ותשלומים מהעסק", "selfEmployed", false);
    fields.seExpenses.forEach((e, i) => {
      check(`expenses.${i}.amount`, e.amount, `הוצאה ${i + 1}`, "selfEmployed");
      check(`expenses.${i}.percent`, e.businessUsePercent, `שיעור שימוש עסקי בהוצאה ${i + 1}`, "selfEmployed", false, 100);
    });
  }
  if (fields.profiles.landlord) {
    check("rentMonthly", fields.rentMonthly, "שכר דירה חודשי", "rental");
    check("rentTaxPaid", fields.rentTaxPaid, "מס שכירות ששולם", "rental");
    check("rentMonths", fields.rentMonths, "מספר חודשי השכרה", "rental", true, 12, true);
    if (parseNumericEntry(fields.rentMonths).status === "entered" && Number(fields.rentMonths) === 0) add("rentMonthsZero", "rental", "מספר חודשי השכרה צריך להיות בין 1 ל-12. אם לא השכרתם דירה, הסירו את תחום השכירות.");
    for (const key of ["rentMortgageInterest", "rentRepairs", "rentManagement", "rentInsurance", "rentOther", "rentDepreciationBasis"] as const) check(key, fields[key], "הוצאות ובסיס פחת בשכירות", "rental", false);
  }
  if (fields.profiles.investor) {
    if (fields.filing.carriedLosses === "yes") {
      const history = reconcileLosses(fields.lossHistory, fields.taxYear);
      history.errors.forEach((message, i) => add("history." + i, "filing", message));
      for (const r of history.rows) {
        if (r.year !== fields.taxYear - 1) continue;
        const entry = parseNumericEntry(fields[r.field]);
        if (entry.status === "entered" && entry.value !== Number(r.amount.replaceAll(",", "")))
          add("mismatch." + r.field, "filing", "יתרת הפתיחה אינה תואמת לדוח האחרון. הסירו את הדוח לפני הזנה ידנית אחרת.");
      }
      const balances = [fields.openingDomestic, fields.openingForeign].map(parseNumericEntry);
      if (balances.some(v => v.status !== "entered") || (!fields.lossHistory.length && !balances.some(v => v.status === "entered" && v.value > 0)) || !fields.openingVerified) {
        add("opening", "filing", "השלימו יתרות הפסד מועבר בארץ ובחו״ל (0 אם אין באחד מהם) ואשרו את הדיווח הקודם. יתרה שאינה נתמכת דורשת בדיקה.");
      }
    }
    if (!accounts.length) add("investment", "investor", "בחרתם השקעות: העלו דוח לפני חישוב האומדן.");
    accounts.forEach(({ imported, flex, bankDividend }, index) => {
      const issue = (key: string, message: string) => accounts.length === 1
        ? add(key, "investor", message)
        : add(key + "." + index, "investor", "דוח " + (index + 1) + ": " + message);
      if (imported.kind === "867") {
        if (imported.form.dividendGrossIls > 0) {
          const tax = parseNumericEntry(bankDividend?.withheld ?? "");
          if (!bankDividend?.verified || tax.status !== "entered" || tax.value > imported.form.dividendGrossIls) {
            issue("dividendEvidence", "אשרו בשלב שוק ההון את מקור הדיבידנד בטופס 867 ואת סכום המס הנוסף שנוכה ממנו.");
          }
        }
        if (imported.form.taxYear !== fields.taxYear) issue("investmentYear", `דוח ההשקעות הוא לשנת ${imported.form.taxYear}, אך התיק לשנת ${fields.taxYear}. יש להתאים את השנה או את הדוח.`);
        if (imported.form.warnings.length) issue("investmentWarnings", "דוח ההשקעות כולל אזהרות חילוץ. נדרש אימות הנתונים לפני חישוב מאוחד.");
      } else {
        if (!hasActivityInYear(imported.activity, fields.taxYear)) issue("investmentPeriod", "אין פעילות בדוח הברוקר לשנת התיק. בדקו את השנה ואת הדוח.");
        if (imported.activity.warnings.length) issue("importWarnings", "בדוח הברוקר יש אזהרות קריאה שיש לבדוק לפני חישוב מאוחד.");
        if (!flex) issue("investmentCalculation", "יש להשלים את חישוב דוח הברוקר הזר, כולל שערי החליפין.");
        else {
          if (flex.taxYear !== fields.taxYear) issue("investmentYear", "תוצאת הברוקר הזר שייכת לשנה אחרת. חשבו מחדש לשנת התיק.");
          if (flex.warnings.length) issue("investmentWarnings", "חישוב הברוקר הזר כולל אזהרות שיש לבדוק לפני חישוב מאוחד.");
        }
      }
    });
    if (accounts.length && !issues.some(i => i.step === "investor" || i.field === "opening") && supportedTaxYears().includes(fields.taxYear) && portfolio(accounts, fields).needsReview) {
      add("lossDividend", "investor", "שיעור המס על הדיבידנד מעל השיעור הרגיל. נדרשת בדיקה אם ההפסד נוצר באותו נייר ערך.");
    }
  }
  return issues;
}
