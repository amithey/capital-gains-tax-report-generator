import { ils } from "@/ui/format";
import type { netPortfolio } from "@/tax-engine/portfolio";

export type Portfolio = ReturnType<typeof netPortfolio>;

export function PortfolioSummary({ data }: { data: Portfolio }) {
  return <section className="my-4 space-y-3 text-sm">
    <h2 className="text-lg font-bold">קיזוז רווחים והפסדים · {data.rows.length} דוחות</h2>
    <div className="overflow-x-auto">
      <table className="w-full text-right text-xs sm:text-sm">
        <thead><tr><th>דוח</th><th>רווחים</th><th>הפסדים</th><th>מס הון שנוכה בארץ</th></tr></thead>
        <tbody>{data.rows.map((row, i) => <tr key={i} className="border-b border-slate-200">
          <th className="py-2">{i + 1} · {row.foreign ? "IBKR" : "867"}</th>
          <td>{ils(row.gross)}</td><td>{ils(row.losses)}</td><td>{ils(row.withheld)}</td>
        </tr>)}</tbody>
        <tfoot><tr className="font-bold"><th className="py-2">סה״כ</th><td>{ils(data.gross)}</td><td>{ils(data.losses)}</td><td>{ils(data.input.capitalGainsTaxWithheldIls)}</td></tr></tfoot>
      </table>
    </div>
    <p className="rounded-md bg-teal-50 p-3 font-semibold text-teal-950">קוזזו {ils(data.used)} · רווח שנותר חייב במס: {ils(data.net)} · מס רווחי הון לפני זיכויים אישיים: {ils(data.input.capitalGainsTaxDueIls)}</p>
    {data.remaining > 0 && <p>יתרת הפסד שלא נוצלה: {ils(data.remaining)}. לא חושבה העברה לשנה אחרת.</p>}
    <p>האומדן מניח שנכסי IBKR הם נכסי חוץ ושנתוני 867 מתייחסים לנכסים בישראל. במקרה של תמהיל אחר, ריבית או העברת ניירות בין חשבונות נדרשת בדיקה נפרדת.</p>
  </section>;
}
