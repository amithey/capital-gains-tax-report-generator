"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FileCheck2, FileUp, LoaderCircle, PencilLine, X } from "lucide-react";
import { amountKeys, fields106, Form106Error } from "@/parsers/form-106/parse-106";
import { extract, kinds, readBatch, type BatchItem, type DocumentKind } from "./document-batch";
import type { LossDraft } from "@/parsers/opening-loss";
import { applyOpeningLoss, conflict } from "./investments";
import type { ImportResult } from "@/ui/import-file";
import { labels, isIncome, type Certificate } from "@/parsers/certificates";
import { addCertificate } from "./certificate-input";
import { DISCLAIMER_SHORT } from "@/report/disclaimer";
import { Field } from "./Field";
import { apply106, possibleDuplicate, type SalaryDraft } from "./import-106";
import { parseNumericEntry } from "./validate-case";
import { num, useWizard } from "./wizard-state";

interface Review {
  draft: SalaryDraft;
  warnings: string[];
  scanned: boolean;
  unknownYear: boolean;
}

export function Upload106({ start = false, investmentsOnly = false, lossesOnly = false }: { start?: boolean; investmentsOnly?: boolean; lossesOnly?: boolean }) {
  const { fields, dispatch, accounts, setAccounts } = useWizard();
  const fileInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [batch, setBatch] = useState<BatchItem[]>([]);
  const [index, setIndex] = useState(0);
  const [override, setOverride] = useState<DocumentKind | null>(null);
  const [investment, setInvestment] = useState<ImportResult | null>(null);
  const [selectedCount, setSelectedCount] = useState(0);
  const [accepted, setAccepted] = useState(0);
  const current = batch[index];
  const source = current && "source" in current ? current.source : null;
  const [loss, setLoss] = useState<LossDraft | null>(null);
  const prior = loss && fields.lossHistory.find(r => r.year === loss.year && r.field === loss.field);
  const existing = prior?.amount ?? (loss?.year === fields.taxYear - 1 ? fields[loss.field].trim() : "");
  const repeated = Boolean(loss && prior && Boolean(prior.amount) === Boolean(loss.amount) && num(prior.amount) === num(loss.amount) &&
    (prior.form === "1344" && loss.form !== "1344" || prior.form === loss.form &&
      prior.opening === loss.opening && prior.added === loss.added && prior.used === loss.used && prior.total === loss.total));
  const kind = lossesOnly ? "losses" : investmentsOnly ? source?.kind ?? "bank" : start ? override ?? source?.kind : "salary";
  const [extra, setExtra] = useState<(Certificate & Pick<Review, "warnings" | "unknownYear" | "scanned">) | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [addedId, setAddedId] = useState("");
  const [dragging, setDragging] = useState(false);

  useEffect(() => () => request.current?.abort(), []);

  function close() {
    request.current?.abort();
    setBatch([]);
    setInvestment(null);
    setLoss(null);
    setReview(null);
    setExtra(null);
    setMessage("");
    setVerified(false);
    dialog.current?.close();
  }

  async function select(files: FileList | null) {
    if (!files?.length || dialog.current?.open) return;
    dialog.current?.showModal();
    setAddedId("");
    setIndex(0);
    setOverride(null);
    setAccepted(0);
    setSelectedCount(0);
    setBusy(true);
    setMessage("קוראים את המסמך בדפדפן…");
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    try {
      if (files.length > 30) throw new Form106Error("אפשר לבחור עד 30 קבצים בכל פעם.");
      const results = await readBatch(Array.from(files), signal, text => { if (!signal.aborted) setMessage(text); });
      if (!signal.aborted) {
        setSelectedCount(results.length);
        setBatch(results);
      }
    } catch (error) {
      if (!signal.aborted) setMessage(error instanceof Form106Error ? error.message : "לא הצלחנו לקרוא את הקובץ. אפשר להמשיך בהזנה ידנית.");
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    if (!current) return;
    if (dialog.current) dialog.current.scrollTop = 0;
    setVerified(false);
    setReview(null);
    setExtra(null);
    setInvestment(null);
    setLoss(null);
    setMessage("");
    if ("error" in current) return setMessage(current.error);
    const { source } = current;
    if ([...fields.certificates, ...fields.employers].some(row => row.sourceId === source.sourceId)) {
      return setMessage("הקובץ הזה כבר נוסף לתיק.");
    }
    if (investmentsOnly && kind !== "losses" && kind !== "bank" && kind !== "flex") {
      return setMessage("בחרו דוח השקעות לשנה הנוכחית או דוח יתרות משנים קודמות.");
    }
    if (!kind) return setMessage("הסוג לא זוהה בוודאות. בחרו סוג מסמך או דלגו על הקובץ.");
    try {
      const result = extract(source, kind, fields.taxYear);
      if (result.type === "loss") setLoss(result.draft);
      else if (result.type === "salary") setReview(result.review);
      else if (result.type === "certificate") setExtra(result.extra);
      else {
        const problem = conflict(accounts, result.investment, source.sourceId);
        if (problem) setMessage(problem);
        else setInvestment(result.investment);
      }
    } catch (error) {
      setMessage(error instanceof Form106Error ? error.message : "לא ניתן לחלץ את הנתונים מהמסמך. בדקו את הסוג או דלגו.");
    }
  }, [current, kind, fields, accounts]);

  function advance(approved: boolean) {
    setVerified(false);
    if (approved) setAccepted(n => n + 1);
    if (index + 1 >= batch.length) return close();
    setOverride(null);
    setIndex(i => i + 1);
  }

  const overlap = extra && [
    ...fields.certificates.filter(row => row.kind === extra.kind).map(row => row.amount),
    ...(extra.kind === "donation" ? [fields.donations, ...fields.employers.map(e => e.donations)]
      : extra.kind === "employeeDeposit" ? [fields.pension, ...fields.employers.map(e => e.pension)]
      : extra.kind === "businessDeposit" ? [fields.sePensionDeposit] : [fields.otherIncome]),
  ].some(value => value?.trim() && num(value) === num(extra.amount));
  const duplicate = review && possibleDuplicate(review.draft, fields.employers);
  const invalid = loss ? repeated || (!(loss.derived && !loss.amount) && parseNumericEntry(loss.amount).status !== "entered") : extra ? (parseNumericEntry(extra.amount).status !== "entered" || (isIncome(extra.kind) && parseNumericEntry(extra.withheld).status !== "entered")) : review && amountKeys.some(key => {
    const entry = parseNumericEntry(review.draft[key] ?? "");
    return entry.status === "invalid" || (entry.status === "missing" && (key === "income" || key === "withheld"));
  });
  function edit(patch: Partial<SalaryDraft>) {
    if (!review) return;
    setReview({ ...review, draft: { ...review.draft, ...patch } });
    setVerified(false);
  }
  function manual() {
    close();
    if (start) dispatch({ type: "set", patch: { profiles: { ...fields.profiles, employee: true }, stepIndex: 1 } });
  }
  function approve() {
    if (invalid || !verified) return;
    if (loss) {
      dispatch({ type: "set", patch: applyOpeningLoss(fields, loss) });
      advance(true);
      return;
    }
    if (investment && source) {
      setAccounts(previous => [...previous, { imported: investment, sourceId: source.sourceId, name: source.name, flex: null, substantial: false }]);
      dispatch({ type: "set", patch: { profiles: { ...fields.profiles, investor: true } } });
      advance(true);
      return;
    }
    if (extra) {
      const { kind, amount, withheld, sourceId } = extra;
      dispatch({ type: "set", patch: addCertificate(fields, { kind, amount, withheld, sourceId }) });
      advance(true);
      return;
    }
    if (!review) return;
    dispatch({ type: "set", patch: apply106(fields, review.draft) });
    setAddedId(review.draft.sourceId);
    advance(true);
  }

  return <>
    <div className={`flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 sm:px-4 ${dragging ? "border-teal-800 bg-teal-100" : "border-teal-600/60 bg-white/75"}`}
      onDragOver={event => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => { event.preventDefault(); setDragging(false); void select(event.dataTransfer.files); }}>
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-bold text-teal-950">{lossesOnly ? "מילוי יתרות מדוח קודם" : investmentsOnly ? "הוספת דוחות השקעות" : start ? "העלאה וזיהוי אוטומטי" : "טופס 106 מהמעסיק"}</p>
        <p className="text-xs text-slate-600">{lossesOnly ? `טופס 1344, דוח 1301 או נספח 1324 משנים קודמות · קובץ נפרד לכל טופס` : investmentsOnly ? "867 דיגיטלי, IBKR Flex או יתרות משנים קודמות (1344, 1301, 1324)" : start ? "106, ביטוח לאומי, פנסיה, תרומות, 867, IBKR ויתרות הפסד מכמה שנים (1344, 1301, 1324)" : "PDF או צילום JPG / PNG עד 15MB"}</p>
        {start && <p className="text-xs text-slate-600">עד 30 קבצים יחד · PDF, JPG, PNG, XML · עד 15MB לקובץ</p>}
      </div>
      <input multiple ref={fileInput} type="file" hidden aria-label="קובץ להעלאה" accept={investmentsOnly || start ? ".pdf,.jpg,.jpeg,.png,.xml" : ".pdf,.jpg,.jpeg,.png"}
        onChange={event => { void select(event.target.files); event.target.value = ""; }} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
          onClick={() => fileInput.current?.click()}>
          <FileUp size={18} aria-hidden />{start || investmentsOnly || lossesOnly ? "בחירת מסמכים" : fields.employers.some(e => e.sourceId) ? "הוספת טופס 106" : "העלאת טופס 106"}
        </button>
        {start && <button type="button" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-teal-800 hover:underline" onClick={manual}>
          <PencilLine size={16} aria-hidden />הזנת שכר ידנית
        </button>}
      </div>
    </div>
    {(start || investmentsOnly || lossesOnly) && !batch.length && selectedCount > 0 && <p role="status" className="text-sm text-teal-800">נוספו {accepted} מתוך {selectedCount} קבצים. {selectedCount > accepted && "קבצים שלא אושרו לא נכללו בחישוב."}</p>}
    {(start || investmentsOnly) && fields.lossHistory.length > 0 && fields.filing.carriedLosses === "yes" &&
      <p className="text-sm text-teal-800">יתרות שנקלטו לפי שנה ומקור: {fields.lossHistory.length}. פירוט והסרה בשלב בדיקת שלמות התיק.</p>}
    {(start || investmentsOnly) && fields.filing.carriedLosses === "yes" && (fields.openingDomestic || fields.openingForeign) && <p className="text-sm text-teal-800">יתרות פתיחה בשקלים: ישראל {fields.openingDomestic || "טרם הוזן"} · חו״ל {fields.openingForeign || "טרם הוזן"}. השלימו ואשרו בשלב בדיקת שלמות התיק.</p>}
    {start && accounts.length > 0 && <p className="text-sm text-teal-800">דוחות השקעות שנקלטו: {accounts.length}. בדקו אותם בשלב שוק ההון.</p>}
    {start && fields.certificates.map((row, i) => <div key={row.sourceId} className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 py-2 text-sm">
      <span>{labels[row.kind]} · {row.amount} ₪ {isIncome(row.kind) && `· מס שנוכה ${row.withheld} ₪`}</span>
      <button className="text-rose-800 underline" onClick={() => dispatch({ type: "set", patch: { certificates: fields.certificates.filter((_, index) => index !== i) } })}>הסרה</button>
    </div>)}
    {!start && addedId && fields.profiles.employee && fields.employers.some(e => e.sourceId === addedId) && <p role="status" className="flex items-center gap-2 text-sm text-teal-800">
      <FileCheck2 size={18} aria-hidden />הטופס נוסף. אפשר לערוך את הנתונים בשלב המשכורת.
    </p>}
    <dialog ref={dialog} aria-labelledby="review106-title" onCancel={close}
      className="m-auto max-h-[92dvh] w-[min(40rem,94vw)] overflow-y-auto rounded-lg bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/45 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="review106-title" className="text-xl font-bold">{extra ? labels[extra.kind] : review ? "בדיקת נתוני השכר" : "קריאת מסמך"} · {fields.taxYear}</h2>
        <button type="button" aria-label="סיום ללא הוספת יתר הקבצים" title="סיום ללא הוספת יתר הקבצים" className="rounded-md p-2 hover:bg-slate-100" onClick={close}><X size={20} /></button>
      </div>
      {current && <div className="mb-3 space-y-2 text-sm">
        <p aria-live="polite">מסמך {index + 1} מתוך {batch.length} · <bdi className="break-all">{current.name}</bdi></p>
        <progress className="block h-2 w-full accent-teal-700" value={index + 1} max={batch.length} />
        {source && start && <label className="flex flex-wrap items-center gap-2">סוג מסמך
          <select className="min-w-0 rounded-md border bg-white px-2" value={kind ?? ""} disabled={source.kind === "flex"}
            onChange={event => setOverride(event.target.value as DocumentKind)}>
            <option value="" disabled>בחירת סוג</option>
            {Object.entries(kinds).filter(([key]) => key !== "flex" || source.investment).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>}
      </div>}
      {loss && <div className="space-y-3 text-sm">
        <p className="font-bold">טופס {loss.form} לשנת {loss.year} · {loss.form === "1344" ? "שורה 5, עמודה לשדה 166" : loss.form === "1324" ? "שדה 466" : "שדה 166"}</p>
        {source?.scanned && <p>הסכום נקרא בסריקה. בדקו כל ספרה.</p>}
        {loss.derived && !loss.amount && <p>הסגירה תחושב לפי יתרת השנה הקודמת. אם חסר דוח, אפשר להעלות אותו בהמשך או להזין כאן סגירה מאומתת.</p>}
        <Field label={loss.field === "openingDomestic" ? "יתרת הפסד בישראל (₪)" : "יתרת הפסד בחו״ל (₪)"}
          value={loss.amount} onChange={amount => { setLoss({ ...loss, amount }); setVerified(false); }} />
        {loss.form === "1344" && <p>פתיחה: {loss.opening ?? "לא זוהתה"} · הפסד חדש: {loss.added ?? "לא זוהה"} · קוזז: {loss.used ?? "לא זוהה"}{loss.derived && loss.amount && " · הסגירה חושבה מהתנועות"}</p>}
        {repeated ? <p role="alert">יתרה זהה כבר נקלטה לשנה ולמקור האלה. דלגו על הדוח הכפול.</p> : existing && <p role="alert" className="font-semibold text-amber-900">כבר הוזנו {existing} ₪ בשדה הזה. האישור יחליף את הסכום ולא יוסיף לו.</p>}
        <p>נדרשת בדיקה של שני המקורות בשלב שלמות התיק. שדה 299 אינו מספיק לזיהוי הפסדי הון מחו״ל.</p>
        <label className="flex items-start gap-2 bg-teal-50 p-3">
          <input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />
          בדקתי שהדוח שלי ושהסכום להעברה לשנת {loss.year + 1} כוללים רק הפסדי הון מניירות ערך משנת 2006 ואילך. {existing && !repeated && "אני מאשר/ת את החלפת היתרה הקיימת."}
        </label>
        <p className="text-xs">{DISCLAIMER_SHORT}</p>
      </div>}
      {investment && <div className="space-y-3 text-sm">
        <p>{investment.kind === "867" ? `מחזור מכירות: ${investment.form.turnoverIls} ₪ · מס שנוכה: ${investment.form.capitalGainsTaxWithheldIls} ₪` :
          `${investment.activity.trades.length} עסקאות · ${investment.activity.dividends.length} דיבידנדים. יש להשלים חישוב שערים בשלב שוק ההון.`}</p>
        <label className="flex gap-2"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />בדקתי את סוג הדוח והשנה. הדוח שלי, מלא לשנה זו ולא נכלל בדוח אחר.</label>
        <p className="text-xs">{DISCLAIMER_SHORT}</p>
      </div>}
      {message && <p className="mb-4 flex items-center gap-2 text-sm" role={busy ? "status" : "alert"}>
        {busy && <LoaderCircle size={18} className="shrink-0 animate-spin" aria-hidden />}{message}
      </p>}
      {extra && <div className="space-y-3 text-sm">
        {extra.scanned && <p>הנתונים זוהו בסריקה. בדקו כל ספרה.</p>}
        {extra.unknownYear && <p className="text-amber-900">השנה לא זוהתה. בדקו מול האישור.</p>}
        {extra.warnings.map(w => <p key={w} className="text-amber-900">{w}</p>)}
        <Field label={isIncome(extra.kind) ? "סכום חייב במס בשקלים" : "סכום בשקלים"} value={extra.amount} onChange={amount => { setExtra({ ...extra, amount }); setVerified(false); }} />
        {isIncome(extra.kind) && <Field label="מס הכנסה שנוכה" hint="ללא ביטוח לאומי ובריאות. אם אין ניכוי הזינו 0." value={extra.withheld} onChange={withheld => { setExtra({ ...extra, withheld }); setVerified(false); }} />}
        {invalid && <p className="text-amber-900">יש להשלים את כל הסכומים במספרים לא שליליים.</p>}
        {overlap && <p role="alert" className="font-semibold text-amber-900">כבר מופיע סכום זהה בתיק. אם זה אותו תשלום, בטלו את ההוספה.</p>}
        <p>הסכום יתווסף לנתוני התיק. אין להזין שוב סכומים מטופס 106 או מאישור קודם.</p>
        <label className="flex items-start gap-2 bg-teal-50 p-3">
          <input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />
          בדקתי את הסכומים, את סוג האישור ואת שנת {fields.taxYear}. הנתונים שלי ולא הוזנו קודם.
        </label>
        <p className="text-xs">{DISCLAIMER_SHORT}</p>
      </div>}
      {review && <div className="space-y-3">
        <p className="text-sm text-slate-600">הסכומים בשקלים למעסיק אחד של המגיש/ה. אפשר לתקן כל שדה. אם לא נוכה מס יש להזין 0.</p>
        {review.scanned && <p className="text-sm font-medium text-amber-900">הנתונים נקראו מסריקה. בדקו כל ספרה מול המקור.</p>}
        {review.unknownYear && <p className="text-sm font-medium text-amber-900">השנה לא זוהתה. ודאו שהטופס הוא לשנת {fields.taxYear}.</p>}
        {review.warnings.map(warning => <p className="text-sm text-amber-900" key={warning}>{warning}</p>)}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field numeric={false} label="שם המעסיק (רשות)" value={review.draft.name} onChange={name => edit({ name })} />
          {amountKeys.map(key => {
            const required = key === "income" || key === "withheld";
            const value = review.draft[key] ?? "";
            return <Field key={key} label={fields106[key].label + (required ? " (חובה)" : "")} value={value}
              hint={"שדה " + fields106[key].code + (parseNumericEntry(value).status === "invalid" ? " · סכום לא תקין" : "")}
              placeholder={required ? "נדרשת השלמה" : "לא זוהה סכום"} onChange={amount => edit({ [key]: amount })} />;
          })}
        </div>
        {review.draft.reportedPoints && <p className="text-sm">בטופס מופיעות {review.draft.reportedPoints} נקודות זיכוי. את הזכאות השנתית מאשרים פעם אחת בשלב נקודות הזיכוי.</p>}
        {duplicate && <p role="alert" className="text-sm font-semibold text-amber-900">כבר קיימת שורה עם אותו שכר ומס. אם זה אותו מעסיק, בטלו כדי להימנע מכפילות.</p>}
        <label className="flex items-start gap-2 bg-teal-50 p-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={verified} onChange={e => setVerified(e.target.checked)} />
          בדקתי את הסכומים ואת שנת {fields.taxYear}. הטופס שלי והנתונים לא הוזנו קודם.
        </label>
        <p className="text-xs text-slate-600">{DISCLAIMER_SHORT}</p>
      </div>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="min-h-11 px-2 text-sm text-slate-700 hover:underline" onClick={() => advance(false)}>{index + 1 < batch.length ? "דילוג למסמך הבא" : "סגירה"}</button>
        {review || extra || investment || loss ? <button type="button" disabled={Boolean(invalid) || !verified} className="primary-action" onClick={approve}>
          <Check size={18} aria-hidden />אישור ומילוי
        </button> : !busy && batch.length <= 1 && kind === "salary" && <button type="button" className="primary-action" onClick={manual}>להזנה ידנית</button>}
      </div>
    </dialog>
  </>;
}
