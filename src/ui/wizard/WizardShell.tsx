"use client";

import { ArrowLeft, ArrowRight, Check, RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { DisclaimerBanner } from "@/ui/Disclaimer";
import { useWizard } from "./wizard-state";
import { ProfileSelectStep } from "./steps/ProfileSelectStep";
import { EmployeeStep } from "./steps/EmployeeStep";
import { SelfEmployedStep } from "./steps/SelfEmployedStep";
import { InvestorStep } from "./steps/InvestorStep";
import { RentalStep } from "./steps/RentalStep";
import { CreditPointsStep } from "./steps/CreditPointsStep";
import { ResultsStep } from "./steps/ResultsStep";
import { FilingStep } from "./steps/FilingStep";

/**
 * מעטפת האשף: פס התקדמות, תוכן הצעד הנוכחי, וניווט קדימה/אחורה.
 * ניהול פוקוס: בכל מעבר צעד הפוקוס עובר לכותרת הצעד (נגישות).
 */
export function WizardShell() {
  const { fields, steps, currentStep, next, back, dispatch, reset } = useWizard();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [currentStep.id]);

  const stepIndex = steps.findIndex((s) => s.id === currentStep.id);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const anyProfile = Object.values(fields.profiles).some(Boolean) || fields.filing.benefits === "yes";
  const nextDisabled = currentStep.id === "profile" && !anyProfile;

  return (
    <div className="app-width wizard-layout">
      {/* פס התקדמות */}
      <nav aria-label="שלבי האשף" className="min-w-0 print:hidden">
        <div className="flex items-center gap-3">
          <p className="text-sm font-semibold text-teal-800">שלב {stepIndex + 1} מתוך {steps.length}</p>
          <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-teal-900/10 md:hidden">
            <div className="h-full bg-teal-700" style={{ width: `${100 * (stepIndex + 1) / steps.length}%` }} />
          </div>
        </div>
        <ol className="mt-3 hidden md:block">
          {steps.map((s, i) => {
            const state = i < stepIndex ? "done" : i === stepIndex ? "current" : "todo";
            return (
              <li key={s.id} className="min-w-0">
                <button
                  type="button"
                  disabled={i > stepIndex}
                  onClick={() => dispatch({ type: "goToStep", index: i })}
                  aria-current={state === "current" ? "step" : undefined}
                  className="step-link"
                >
                  <span aria-hidden className="step-number">{state === "done" ? <Check size={17} /> : i + 1}</span>
                  <span>{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="wizard-content">
      <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold text-teal-950 outline-none sm:text-3xl print:hidden">
        {isFirst ? "אילו הכנסות היו לכם?" : currentStep.title}
      </h2>

      {/* תוכן הצעד */}
      {currentStep.id === "profile" && <ProfileSelectStep />}
      {currentStep.id === "employee" && <EmployeeStep />}
      {currentStep.id === "selfEmployed" && <SelfEmployedStep />}
      {currentStep.id === "investor" && <InvestorStep />}
      {currentStep.id === "rental" && <RentalStep />}
      {currentStep.id === "creditPoints" && <CreditPointsStep />}
      {currentStep.id === "filing" && <FilingStep />}
      {currentStep.id === "results" && <ResultsStep />}

      {/* ניווט */}
      <div className="flex items-center justify-between border-t border-slate-200 pt-4 print:hidden">
        <button
          type="button"
          onClick={back}
          disabled={isFirst}
          className="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-white disabled:invisible"
        >
          <ArrowRight size={18} aria-hidden /> הקודם
        </button>
        {!isLast && (
          <button
            type="button"
            onClick={next}
            disabled={nextDisabled}
            className="primary-action"
          >
            {currentStep.id === "filing" ? "לתוצאה ולמסמכים" : "המשך"} <ArrowLeft size={19} aria-hidden />
          </button>
        )}
      </div>

      <footer className="space-y-2 print:hidden">
        <DisclaimerBanner />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <p>רענון הדף או סגירתו ימחקו את נתוני התיק.</p>
          <button type="button" className="flex items-center gap-1 hover:text-rose-800 hover:underline"
            onClick={() => { if (window.confirm("למחוק את כל הנתונים שהוזנו ולהתחיל מחדש?")) reset(); }}>
            <RotateCcw size={15} aria-hidden />איפוס התיק
          </button>
        </div>
      </footer>
      </div>
    </div>
  );
}
