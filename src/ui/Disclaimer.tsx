import { DISCLAIMER_SHORT } from "@/report/disclaimer";

export function DisclaimerBanner() {
  return <p className="text-sm text-slate-600">אומדן בלבד, ללא הגשה לרשות המסים. {DISCLAIMER_SHORT}</p>;
}
