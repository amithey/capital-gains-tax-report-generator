"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FileCheck2, FileUp, LoaderCircle, PencilLine, X } from "lucide-react";
import { amountKeys, fields106, Form106Error, parse106 } from "@/parsers/form-106/parse-106";
import { readDocument } from "@/parsers/pdf/read-document";
import { labels, isIncome, parseCertificate, type Kind, type Certificate } from "@/parsers/certificates";
import { addCertificate } from "./certificate-input";
import { DISCLAIMER_SHORT } from "@/report/disclaimer";
import { Field } from "./Field";
import { apply106, draft106, possibleDuplicate, type SalaryDraft } from "./import-106";
import { parseNumericEntry } from "./validate-case";
import { num, useWizard } from "./wizard-state";

interface Review {
  draft: SalaryDraft;
  warnings: string[];
  scanned: boolean;
  unknownYear: boolean;
}

export function Upload106({ start = false }: { start?: boolean }) {
  const { fields, dispatch } = useWizard();
  const fileInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [kind, setKind] = useState<"salary" | Kind>("salary");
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
    setReview(null);
    setExtra(null);
    setMessage("");
    setVerified(false);
    dialog.current?.close();
  }

  async function select(files: FileList | null) {
    const file = files?.[0];
    if (!file || dialog.current?.open) return;
    dialog.current?.showModal();
    setAddedId("");
    setBusy(true);
    setMessage("קוראים את המסמך בדפדפן…");
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    try {
      if (files.length !== 1) throw new Form106Error("בחרו קובץ אחד בכל פעם. לאחר האישור תוכלו להוסיף מסמך נוסף.");
      const fileData = await readDocument(file, signal, text => { if (!signal.aborted) setMessage(text); });
      // מזהה מקומי בלבד, ללא שם הקובץ או מספרי זהות. מאפשר לזהות גם עותק ששמו השתנה.
      const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      if (signal.aborted) return;
      const sourceId = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
      if (fields.certificates.some(row => row.sourceId === sourceId) || fields.employers.some(row => row.sourceId === sourceId)) {
        throw new Form106Error("הקובץ הזה כבר נוסף לתיק.");
      }
      if (kind !== "salary") {
        const data = parseCertificate(fileData.items, kind, fields.taxYear);
        setExtra({ ...data, kind, scanned: fileData.scanned, sourceId });
        setMessage("");
        return;
      }
      const form = parse106(fileData.items);
      const draft = draft106(form, sourceId, fields.taxYear, fields.employers);
      setReview({ draft, scanned: fileData.scanned, warnings: form.warnings, unknownYear: form.year === null });
      setMessage("");
    } catch (error) {
      if (!signal.aborted) setMessage(error instanceof Form106Error ? error.message : "לא הצלחנו לקרוא את הקובץ. אפשר להמשיך בהזנה ידנית.");
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  const overlap = extra && [
    ...fields.certificates.filter(row => row.kind === extra.kind).map(row => row.amount),
    ...(extra.kind === "donation" ? [fields.donations, ...fields.employers.map(e => e.donations)]
      : extra.kind === "employeeDeposit" ? [fields.pension, ...fields.employers.map(e => e.pension)]
      : extra.kind === "businessDeposit" ? [fields.sePensionDeposit] : [fields.otherIncome]),
  ].some(value => value?.trim() && num(value) === num(extra.amount));
  const duplicate = review && possibleDuplicate(review.draft, fields.employers);
  const invalid = extra ? (parseNumericEntry(extra.amount).status !== "entered" || (isIncome(extra.kind) && parseNumericEntry(extra.withheld).status !== "entered")) : review && amountKeys.some(key => {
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
    if (extra) {
      const { kind, amount, withheld, sourceId } = extra;
      dispatch({ type: "set", patch: addCertificate(fields, { kind, amount, withheld, sourceId }) });
      close();
      return;
    }
    if (!review) return;
    dispatch({ type: "set", patch: apply106(fields, review.draft) });
    setAddedId(review.draft.sourceId);
    close();
  }

  return <>
    <div className={`flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 sm:px-4 ${dragging ? "border-teal-800 bg-teal-100" : "border-teal-600/60 bg-white/75"}`}
      onDragOver={event => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => { event.preventDefault(); setDragging(false); void select(event.dataTransfer.files); }}>
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-bold text-teal-950">{start ? "מילוי אוטומטי ממסמך" : "טופס 106 מהמעסיק"}</p>
        <p className="text-xs text-slate-600">PDF או צילום JPG / PNG עד 15MB</p>
      </div>
      {start && <select aria-label="סוג מסמך" className="rounded-md border border-teal-700/30 bg-white px-2 text-sm"
        value={kind} onChange={e => setKind(e.target.value as Kind | "salary")}>
        <option value="salary">טופס 106 משכורת</option>
        {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select>}
      <input ref={fileInput} type="file" hidden aria-label="קובץ להעלאה" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        onChange={event => { void select(event.target.files); event.target.value = ""; }} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
          onClick={() => fileInput.current?.click()}>
          <FileUp size={18} aria-hidden />{kind !== "salary" ? "העלאת אישור" : fields.employers.some(e => e.sourceId) ? "הוספת טופס 106" : "העלאת טופס 106"}
        </button>
        {start && kind === "salary" && <button type="button" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-teal-800 hover:underline" onClick={manual}>
          <PencilLine size={16} aria-hidden />הזנה ידנית
        </button>}
      </div>
    </div>
    {start && fields.certificates.map((row, i) => <div key={row.sourceId} className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 py-2 text-sm">
      <span>{labels[row.kind]} · {row.amount} ₪ {isIncome(row.kind) && `· מס שנוכה ${row.withheld} ₪`}</span>
      <button className="text-rose-800 underline" onClick={() => dispatch({ type: "set", patch: { certificates: fields.certificates.filter((_, index) => index !== i) } })}>הסרה</button>
    </div>)}
    {addedId && fields.profiles.employee && fields.employers.some(e => e.sourceId === addedId) && <p role="status" className="flex items-center gap-2 text-sm text-teal-800">
      <FileCheck2 size={18} aria-hidden />הטופס נוסף. אפשר לערוך את הנתונים בשלב המשכורת.
    </p>}
    <dialog ref={dialog} aria-labelledby="review106-title" onCancel={close}
      className="m-auto max-h-[92dvh] w-[min(40rem,94vw)] overflow-y-auto rounded-lg bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/45 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="review106-title" className="text-xl font-bold">{extra ? labels[extra.kind] : review ? "בדיקת נתוני השכר" : "קריאת מסמך"} · {fields.taxYear}</h2>
        <button type="button" aria-label="סגירה ללא שמירה" title="סגירה ללא שמירה" className="rounded-md p-2 hover:bg-slate-100" onClick={close}><X size={20} /></button>
      </div>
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
        <button type="button" className="min-h-11 px-2 text-sm text-slate-700 hover:underline" onClick={close}>ביטול</button>
        {review || extra ? <button type="button" disabled={Boolean(invalid) || !verified} className="primary-action" onClick={approve}>
          <Check size={18} aria-hidden />אישור ומילוי
        </button> : !busy && kind === "salary" && <button type="button" className="primary-action" onClick={manual}>להזנה ידנית</button>}
      </div>
    </dialog>
  </>;
}
