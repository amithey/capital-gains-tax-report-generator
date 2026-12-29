"use client";

import { useEffect, useRef, useState } from "react";
import { parseManualRatesCsv } from "@/rates";
import { computeFrom867, type Form867TaxResult } from "@/tax-engine";
import { Field } from "../Field";
import { Upload106 } from "../Upload106";
import type { InvestmentAccount } from "../investments";
import { computeReport } from "@/ui/compute-report";
import { ActivityTables } from "@/ui/ActivityTables";
import { ReportView } from "@/ui/ReportView";
import { ReportView867 } from "@/ui/ReportView867";
import { useWizard } from "../wizard-state";

export function InvestorStep() {
  const { accounts, setAccounts } = useWizard();
  return <div className="space-y-5">
    <p>בחרו יחד את כל הדוחות שלכם לאותה שנה. צרפו דוח מלא אחד לכל חשבון, כולל היסטוריית הקניות ב־IBKR. הקבצים נשארים בדפדפן.</p>
    <Upload106 investmentsOnly />
    {accounts.length > 0 && <p className="text-sm">החישובים כאן נפרדים לכל חשבון. הקיזוז בין החשבונות יוצג בתוצאה השנתית. השלימו חישוב שערים לכל דוח זר.</p>}
    {accounts.map((account, index) => <section key={account.sourceId} className="space-y-3 border-t border-slate-300 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 break-all font-bold">דוח {index + 1} · {account.imported.kind === "867" ? "867" : "IBKR"} · <bdi>{account.name}</bdi></h3>
        <button type="button" className="text-rose-800 underline" onClick={() => setAccounts(rows => rows.filter(r => r.sourceId !== account.sourceId))}>הסרה</button>
      </div>
      <AccountReport account={account} />
    </section>)}
    <p className="text-xs">אינו מהווה ייעוץ מס; יש לאמת מול רואה חשבון</p>
  </div>;
}

function AccountReport({ account }: { account: InvestmentAccount }) {
  const { fields, setAccounts } = useWizard();
  const { imported, flex: flexResult } = account;
  function patch(change: Partial<Pick<InvestmentAccount, "flex" | "substantial" | "bankDividend">>) {
    setAccounts(rows => rows.map(r => r.sourceId === account.sourceId ? { ...r, ...change } : r));
  }
  // החלפת קובץ או יציאה מהשלב מבטלות תוצאה שעדיין בתהליך עיבוד.
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  const [computing, setComputing] = useState(false);
  const [computeError, setComputeError] = useState<string | null>(null);
  const [needManualRates, setNeedManualRates] = useState(false);

  const form867Result: Form867TaxResult | null =
    imported?.kind === "867" ? computeFrom867(imported.form) : null;

  async function runCompute(manualFile?: File): Promise<void> {
    if (imported?.kind !== "flex") return;
    const id = ++request.current;
    patch({ flex: null });
    setComputing(true);
    setComputeError(null);
    try {
      const manualRates = manualFile ? parseManualRatesCsv(await manualFile.text()) : undefined;
      const r = await computeReport(imported.activity, {
        taxYear: fields.taxYear,
        substantialShareholder: account.substantial,
        ...(manualRates ? { manualRates } : {}),
      });
      if (id !== request.current) return;
      patch({ flex: r });
      setNeedManualRates(false);
    } catch (e) {
      if (id !== request.current) return;
      setComputeError(e instanceof Error ? e.message : "שגיאה בחישוב.");
      setNeedManualRates(true);
    } finally {
      if (id === request.current) setComputing(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* מסלול 867 — ברוקר ישראלי */}
      {imported?.kind === "867" && form867Result && (
        <>
          <ReportView867 form={imported.form} result={form867Result} />
          {imported.form.dividendGrossIls > 0 && <div className="space-y-3 rounded-lg bg-teal-50 p-4 text-sm">
            <Field label="מס נוסף שנוכה בישראל מהדיבידנד (₪)" value={account.bankDividend?.withheld ?? ""}
              hint="רק ניכוי שלא נכלל במס שנקלט למעלה. אם כל המס כבר נכלל או שלא נוכה מס, הזינו 0."
              onChange={withheld => patch({ bankDividend: { withheld, verified: false } })} />
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={account.bankDividend?.verified ?? false}
                onChange={e => patch({ bankDividend: { withheld: account.bankDividend?.withheld ?? "", verified: e.target.checked } })} />
              בדקתי מול 867: כל הדיבידנדים כאן מניירות ישראליים בשיעור רגיל של 25%, לא מעסק. הברוטו וההפסדים לפני קיזוז נכונים, ואין כפל ניכוי או מס זר.
            </label>
            <p>אם הפרטים שונים, השאירו את הסימון ריק. נדרשת בדיקה נפרדת.</p>
          </div>}
        </>
      )}

      {/* מסלול Flex — ברוקר זר */}
      {imported?.kind === "flex" && (
        <>
          <ActivityTables activity={imported.activity} />

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold">חישוב הדוח לשנת {fields.taxYear}</h3>
            <div className="flex flex-wrap items-end gap-4">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={account.substantial}
                  disabled={computing}
                  onChange={(e) => {
                    patch({ flex: null, substantial: e.target.checked });
                  }}
                />
                בעל מניות מהותי (≥10%) — שיעור 30%
              </label>
              <button
                type="button"
                onClick={() => void runCompute()}
                disabled={computing}
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {computing ? "מחשב…" : "משוך שערים מבנק ישראל וחשב"}
              </button>
            </div>
            <p className="text-xs text-slate-400">
              השערים נמשכים מבנק ישראל (שער יציג ליום העסקה) דרך שרת-ביניים. אם המשיכה נכשלת — ניתן להעלות קובץ שערים ידני.
            </p>

            {computeError && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">{computeError}</div>
            )}

            {needManualRates && (
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-slate-600">העלאת שערים ידנית (CSV: תאריך,מטבע,שער)</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void runCompute(f);
                  }}
                />
              </label>
            )}
          </section>

          {flexResult && <ReportView result={flexResult} />}
        </>
      )}

    </div>
  );
}
