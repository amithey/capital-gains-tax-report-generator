import { Form106Error, type Form106 } from "@/parsers/form-106/parse-106";
import { num, type EmployerRow, type WizardFields } from "./wizard-state";

export interface SalaryDraft extends EmployerRow {
  sourceId: string;
  year: number;
}

export function draft106(form: Form106, sourceId: string, year: number, employers: readonly EmployerRow[]): SalaryDraft {
  if (form.year !== null && form.year !== year) {
    throw new Form106Error(`הטופס מתייחס לשנת ${form.year}, והתיק לשנת ${year}. העלו טופס מתאים או בחרו שנה אחרת במסך הראשון.`);
  }
  if (employers.some(row => row.sourceId === sourceId)) throw new Form106Error("הקובץ הזה כבר נוסף לתיק. אפשר לערוך את הנתונים בשלב המשכורת.");
  return {
    sourceId, year, name: form.employer, income: "", withheld: "", ...form.amounts,
    ...(form.points ? { reportedPoints: form.points } : {}),
  };
}

export function possibleDuplicate(draft: SalaryDraft, employers: readonly EmployerRow[]) {
  return employers.some(row => row.income.trim() && row.withheld.trim() &&
    num(row.income) === num(draft.income) && num(row.withheld) === num(draft.withheld));
}

export function apply106(fields: WizardFields, draft: SalaryDraft): Partial<WizardFields> {
  if (fields.taxYear !== draft.year || fields.employers.some(e => e.sourceId === draft.sourceId)) return {};
  const { year, ...row } = draft;
  const employers = [...fields.employers];
  const empty = employers.findIndex(e => Object.values(e).every(value => !value.trim()));
  if (empty < 0) employers.push(row);
  else employers[empty] = row;
  return { employers, profiles: { ...fields.profiles, employee: true } };
}
