"use client";

import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import type { AnnualTaxResult } from "@/tax-engine";
import type { ImportResult } from "@/ui/import-file";
import { EMPTY_FILING_PROFILE, type FilingProfile } from "@/report/filing-profile";

/**
 * ה-state המרכזי של האשף — דף יחיד מונחה-צעדים (לא ראוטים). שדות קלט נשמרים
 * כמחרוזות (כמו ביתר הקוד) והמרה למספרים נעשית רק בחישוב. השדות נשמרים
 * ב-sessionStorage כדי לשרוד רענון, ונמחקים עם סגירת הלשונית; קבצי השקעות
 * מפורסרים אינם נשמרים וצריך להעלותם מחדש.
 */

export type ProfileId = "employee" | "selfEmployed" | "investor" | "landlord";

export interface EmployerRow {
  name: string;
  income: string;
  withheld: string;
}

export interface ExpenseRow {
  categoryId: string;
  amount: string;
  businessUsePercent: string;
}

export interface WizardFields {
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
  filing: { ...EMPTY_FILING_PROFILE },
  profiles: { employee: false, selfEmployed: false, investor: false, landlord: false },
  taxYear: 2024,
  stepIndex: 0,
  employers: [{ name: "", income: "", withheld: "" }],
  pension: "",
  life: "",
  donations: "",
  creditPoints: "2.25",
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
  | { type: "toggleProfile"; profile: ProfileId }
  | { type: "goToStep"; index: number }
  | { type: "reset" };

function reducer(state: WizardFields, action: WizardAction): WizardFields {
  switch (action.type) {
    case "set":
      return { ...state, ...action.patch };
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
  const steps: StepMeta[] = [{ id: "profile", title: "מי אתם?" }];
  if (profiles.employee) steps.push({ id: "employee", title: "משכורת (טופס 106)" });
  if (profiles.selfEmployed) steps.push({ id: "selfEmployed", title: "עסק והוצאות מוכרות" });
  if (profiles.investor) steps.push({ id: "investor", title: "שוק ההון" });
  if (profiles.landlord) steps.push({ id: "rental", title: "דירה מושכרת" });
  steps.push({ id: "creditPoints", title: "נקודות זיכוי" });
  steps.push({ id: "filing", title: "בדיקת שלמות התיק" });
  steps.push({ id: "results", title: "תוצאה וטפסים" });
  return steps;
}

const STORAGE_KEY = "tax-refund-wizard:v1";

/** טעינה סלחנית: שדות חסרים מקבלים ברירת מחדל, ונתון פגום מתעלם. */
export function restoreFields(raw: string | null): WizardFields | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<WizardFields>;
    if (!saved || typeof saved !== "object") return null;
    return {
      ...initialFields,
      ...saved,
      filing: { ...initialFields.filing, ...saved.filing },
      profiles: { ...initialFields.profiles, ...saved.profiles },
    };
  } catch {
    return null;
  }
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
  reset: () => void;
}

const WizardContext = createContext<WizardContextValue | null>(null);

export function WizardProvider({ children }: { children: ReactNode }) {
  const [fields, dispatch] = useReducer(reducer, initialFields);
  const [imported, setImported] = useState<ImportResult | null>(null);
  const [flexResult, setFlexResult] = useState<AnnualTaxResult | null>(null);
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  // השמירה מתחילה רק אחרי שהשחזור הוחל, כדי לא לדרוס את הנתונים השמורים בערכי ברירת המחדל.
  const [hydrated, setHydrated] = useState(false);

  // שחזור אחרי ה-hydration (לא ב-initializer) כדי שה-HTML מהשרת יתאים לרינדור הראשון.
  useEffect(() => {
    try {
      const saved = restoreFields(window.sessionStorage.getItem(STORAGE_KEY));
      if (saved) dispatch({ type: "set", patch: saved });
    } catch {
      // אחסון חסום (מצב פרטי מחמיר) — ממשיכים בלי שמירה.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fields));
    } catch {
      // ראו למעלה.
    }
  }, [fields, hydrated]);

  const steps = useMemo(() => buildSteps(fields.profiles), [fields.profiles]);
  const stepIndex = Math.min(fields.stepIndex, steps.length - 1);
  const currentStep = steps[stepIndex] ?? steps[0]!;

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
    reset: () => {
      try {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // ראו למעלה.
      }
      setImported(null);
      setFlexResult(null);
      setImportedFileName(null);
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
