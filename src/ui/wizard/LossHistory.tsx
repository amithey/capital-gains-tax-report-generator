import { updateHistory } from "./investments";
import { reconcileLosses } from "@/tax-engine/loss-history";
import { useWizard } from "./wizard-state";

export function LossHistory({ editable = false }: { editable?: boolean }) {
  const { fields, dispatch } = useWizard();
  if (!fields.profiles.investor || fields.filing.carriedLosses !== "yes" || !fields.lossHistory.length) return null;
  const { rows, errors } = reconcileLosses(fields.lossHistory, fields.taxYear);
  function source(row: typeof rows[number]) {
    return fields.lossHistory.find(v => v.year === row.year && v.field === row.field)!;
  }
  return <section className="min-w-0 space-y-2 text-sm">
    <h3 className="font-semibold">יתרות הפסד לפי שנה (₪)</h3>
    <p>רק סגירת {fields.taxYear - 1} עוברת אוטומטית לתיק. מקף מציין נתון חסר, לא אפס.</p>
    <div className="overflow-x-auto"><table className="w-full text-right text-xs">
      <thead><tr>{["שנה", "מקור", "פתיחה", "חדש", "קוזז", "סגירה", "בסיס", ...(editable ? [""] : [])].map(t => <th className="p-1" key={t}>{t}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr className="border-t border-teal-200" key={r.field + r.year}>
        <th className="p-1">{r.year}</th><td>{r.field === "openingDomestic" ? "ישראל" : "חו״ל"}</td>
        <td>{r.start ?? "-"}</td><td>{r.added ?? "-"}</td><td>{r.used ?? "-"}</td>
        <td className="font-bold">{r.amount || "-"}</td><td>{source(r).form} · {r.calculated === undefined ? "מדווח" : "מחושב"}</td>
        {editable && <td><button type="button" className="p-2 text-rose-800 underline" onClick={() => dispatch({ type: "set", patch: updateHistory(fields, source(r)) })}>הסרה</button></td>}
      </tr>)}</tbody>
    </table></div>
    {rows.some(r => r.gap) && <p>יש פער בין השנים. החישוב מתחדש מהדוח הבא בלי לגרור יתרה דרך הפער.</p>}
    {(["openingDomestic", "openingForeign"] as const).map(key => rows.some(r => r.field === key) &&
      !rows.some(r => r.field === key && r.year === fields.taxYear - 1) &&
      <p key={key}>חסר דוח לשנת {fields.taxYear - 1} ({key === "openingDomestic" ? "ישראל" : "חו״ל"}). העלו אותו או השלימו יתרה מאומתת ידנית.</p>)}
    {errors.map(message => <p key={message} role="alert" className="text-rose-800">{message} הסירו את הדוח השגוי והעלו דוח מתוקן.</p>)}
  </section>;
}
