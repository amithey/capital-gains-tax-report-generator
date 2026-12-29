"use client";

import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import type { AnnualTaxResult, CreditPointsProfile } from "@/tax-engine";
import type { ImportResult } from "@/ui/import-file";
import { EMPTY_FILING_PROFILE, type FilingProfile } from "@/report/filing-profile";

/** נתוני התיק נשמרים בזיכרון בלבד עד רענון הדף או איפוס. */

export type ProfileId = "employee" | "selfEmployed" | "investor" | "landlord";

export interface EmployerRow {
  name: string;
  income: string;
  withheld: string;
  pension?: string;
  life?: string;
  donations?: string;
  reportedPoints?: string;
  sourceId?: string;
}

export interface ExpenseRow {
  categoryId: string;
  amount: string;
  businessUsePercent: string;
}

export interface PartnerFields {
  mode: "unknown" | "none" | "salary" | "other";
  income: string;
  withheld: string;
  creditPoints: string;
  pension: string;
  life: string;
  donations: string;
}

export interface WizardFields {
  certificates: import("@/parsers/certificates").Certificate[];
  partner: PartnerFields;
  filing: FilingProfile;
  profiles: Record<ProfileId, boolean>;
  taxYear: number;
  stepIndex: number;
  // שכיר
  employers: EmployerRow[];
  pension: string;
  life: string;
  donations: string;
  // נקודות זיכוי
  creditPoints: string;
  eligibility: CreditPointsProfile;
  // קצבאות / ביטוח לאומי (כשנענה "כן" בבדיקת התיק)
  otherIncome: string;
  otherWithheld: string;
  // עצמאי
  seRevenue: string;
  seExpenses: ExpenseRow[];
  sePensionDeposit: string;
  seStudyFund: string;
  seNationalInsurance: string;
  seAdvances: string;
  seCustomerWithheld: string;
  // דירה מושכרת
  rentMonthly: string;
  rentMonths: string;
  rentMortgageInterest: string;
  rentRepairs: string;
  rentManagement: string;
  rentInsurance: string;
  rentOther: string;
  rentDepreciationBasis: string;
  rentAge60: boolean;
  rentTaxPaid: string;
  /** "auto" = המסלול המומלץ. */
  rentChosenTrack: "auto" | "exempt" | "flat10" | "marginal";
  // משקיע
  substantialShareholder: boolean;
}

export const initialFields: WizardFields = {
  certificates: [],
  filing: { ...EMPTY_FILING_PROFILE },
  partner: { mode: "unknown", income: "", withheld: "", creditPoints: "", pension: "", life: "", donations: "" },
  profiles: { employee: false, selfEmployed: false, investor: false, landlord: false },
  taxYear: 2025,
  stepIndex: 0,
  employers: [{ name: "", income: "", withheld: "" }],
  pension: "",
  life: "",
  donations: "",
  creditPoints: "2.25",
  eligibility: {
    isWoman: false, singleParent: false, parentColumn: "second", children: {},
    newImmigrant: false, dischargedSoldier: false, academicDegree: false,
  },
  otherIncome: "",
  otherWithheld: "",
  seRevenue: "",
  seExpenses: [],
  sePensionDeposit: "",
  seStudyFund: "",
  seNationalInsurance: "",
  seAdvances: "",
  seCustomerWithheld: "",
  rentMonthly: "",
  rentMonths: "12",
  rentMortgageInterest: "",
  rentRepairs: "",
  rentManagement: "",
  rentInsurance: "",
  rentOther: "",
  rentDepreciationBasis: "",
  rentAge60: false,
  rentTaxPaid: "",
  rentChosenTrack: "auto",
  substantialShareholder: false,
};

export type WizardAction =
  | { type: "set"; patch: Partial<WizardFields> }
  | { type: "changeYear"; year: number }
  | { type: "toggleProfile"; profile: ProfileId }
  | { type: "goToStep"; index: number }
  | { type: "reset" };

export function wizardReducer(state: WizardFields, action: WizardAction): WizardFields {
  switch (action.type) {
    case "set":
      return { ...state, ...action.patch };
    case "changeYear":
      // מעבירים רק את בחירת סוגי ההכנסות. סכומים, זכאויות ומסמכים שייכים לשנה אחת.
      return { ...initialFields, taxYear: action.year, profiles: state.profiles,
        filing: { ...initialFields.filing, benefits: state.filing.benefits === "yes" ? "yes" : "unknown" } };
    case "toggleProfile":
      return {
        ...state,
        profiles: { ...state.profiles, [action.profile]: !state.profiles[action.profile] },
      };
    case "goToStep":
      return { ...state, stepIndex: action.index };
    case "reset":
      return initialFields;
  }
}

export type StepId =
  | "profile"
  | "employee"
  | "selfEmployed"
  | "investor"
  | "rental"
  | "creditPoints"
  | "filing"
  | "results";

export interface StepMeta {
  id: StepId;
  title: string;
}

/** רצף הצעדים נבנה דינמית לפי הפרופילים שנבחרו. */
export function buildSteps(profiles: Record<ProfileId, boolean>): StepMeta[] {
  const steps: StepMeta[] = [{ id: "profile", title: "מקורות הכנסה" }];
  if (profiles.employee) steps.push({ id: "employee", title: "משכורת (טופס 106)" });
  if (profiles.selfEmployed) steps.push({ id: "selfEmployed", title: "עסק והוצאות מוכרות" });
  if (profiles.investor) steps.push({ id: "investor", title: "שוק ההון" });
  if (profiles.landlord) steps.push({ id: "rental", title: "דירה מושכרת" });
  steps.push({ id: "creditPoints", title: "נקודות זיכוי" });
  steps.push({ id: "filing", title: "בדיקת שלמות התיק" });
  steps.push({ id: "results", title: "תוצאה וטפסים" });
  return steps;
}

interface WizardContextValue {
  fields: WizardFields;
  dispatch: (action: WizardAction) => void;
  steps: StepMeta[];
  currentStep: StepMeta;
  next: () => void;
  back: () => void;
  // נתוני משקיע (לא ניתנים לסריאליזציה — קובץ מפורסר ותוצאת חישוב שערים)
  imported: ImportResult | null;
  setImported: (r: ImportResult | null) => void;
  flexResult: AnnualTaxResult | null;
  setFlexResult: (r: AnnualTaxResult | null) => void;
  importedFileName: string | null;
  setImportedFileName: (s: string | null) => void;
  /** מחיקת כל הנתונים מהדפדפן וחזרה להתחלה. */
  changeYear: (year: number) => void;
  reset: () => void;
}

const WizardContext = createContext<WizardContextValue | null>(null);

export function WizardProvider({ children }: { children: ReactNode }) {
  const [fields, dispatch] = useReducer(wizardReducer, initialFields);
  const [imported, setImported] = useState<ImportResult | null>(null);
  const [flexResult, setFlexResult] = useState<AnnualTaxResult | null>(null);
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  useEffect(() => {
    // ניקוי חד-פעמי של נתונים מגרסה קודמת, ללא קריאה או כתיבה מחדש.
    try {
      window.sessionStorage.removeItem("tax-refund-wizard:v1");
    } catch {
      // אחסון דפדפן חסום.
    }
  }, []);

  const steps = useMemo(() => buildSteps(fields.profiles), [fields.profiles]);
  const stepIndex = Math.min(fields.stepIndex, steps.length - 1);
  const currentStep = steps[stepIndex] ?? steps[0]!;

  function clearFiles() {
    setImported(null);
    setFlexResult(null);
    setImportedFileName(null);
  }

  const value: WizardContextValue = {
    fields,
    dispatch,
    steps,
    currentStep,
    next: () => dispatch({ type: "goToStep", index: Math.min(stepIndex + 1, steps.length - 1) }),
    back: () => dispatch({ type: "goToStep", index: Math.max(stepIndex - 1, 0) }),
    imported,
    setImported,
    flexResult,
    setFlexResult,
    importedFileName,
    setImportedFileName,
    changeYear: (year) => {
      const { taxYear, profiles, filing, ...details } = fields;
      if (taxYear === year) return;
      const hasData = importedFileName || Object.entries(details).some(([k, v]) => v !== initialFields[k as keyof typeof details])
        || Object.entries(filing).some(([k, v]) => k !== "benefits" && v !== "unknown");
      if (hasData && !window.confirm("החלפת שנת המס תמחק את הסכומים, התשובות והקבצים של השנה הנוכחית. להמשיך?")) return;
      clearFiles();
      dispatch({ type: "changeYear", year });
    },
    reset: () => {
      clearFiles();
      dispatch({ type: "reset" });
    },
  };

  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>;
}

export function useWizard(): WizardContextValue {
  const ctx = useContext(WizardContext);
  if (!ctx) throw new Error("useWizard חייב לרוץ בתוך WizardProvider");
  return ctx;
}

/** המרת מחרוזת קלט למספר (פסיקים נסבלים). */
export function num(s: string | undefined): number {
  const v = Number(String(s ?? "").replace(/,/g, ""));
  return Number.isFinite(v) ? v : 0;
}
