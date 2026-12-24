"use client";

import { ReceiptText, ShieldCheck } from "lucide-react";
import { WizardProvider } from "@/ui/wizard/wizard-state";
import { WizardShell } from "@/ui/wizard/WizardShell";

export default function Home() {
  return (
    <main>
      <header className="border-b border-teal-900/10 bg-white print:hidden">
        <div className="app-width flex min-h-16 items-center justify-between gap-3 sm:min-h-20">
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-teal-950 sm:gap-3 sm:text-2xl">
            <span className="rounded-lg bg-teal-700 p-2 text-white"><ReceiptText size={23} aria-hidden /></span>
            מחשבון החזר מס
          </h1>
          <span className="flex items-center gap-1.5 text-xs font-medium text-teal-800 sm:text-sm">
            <ShieldCheck size={18} aria-hidden />עיבוד פרטי בדפדפן
          </span>
        </div>
      </header>
      <WizardProvider>
        <WizardShell />
      </WizardProvider>
    </main>
  );
}
