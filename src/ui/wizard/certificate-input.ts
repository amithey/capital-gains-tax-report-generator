import { isIncome, type Certificate, type Kind } from "@/parsers/certificates";
import { num, type WizardFields } from "./wizard-state";

export function total(fields: WizardFields, kind: Kind | "benefits", key: "amount" | "withheld" = "amount") {
  return fields.certificates.reduce((sum, row) =>
    (kind === "benefits" ? isIncome(row.kind) : row.kind === kind) ? sum + num(row[key]) : sum, 0);
}

export function addCertificate(fields: WizardFields, row: Certificate): Partial<WizardFields> {
  if ([...fields.certificates, ...fields.employers].some(e => e.sourceId === row.sourceId)) return {};
  const profiles = { ...fields.profiles };
  if (row.kind === "employeeDeposit") profiles.employee = true;
  if (row.kind === "businessDeposit") profiles.selfEmployed = true;
  return {
    profiles, certificates: [...fields.certificates, row],
    ...(isIncome(row.kind) ? { filing: { ...fields.filing, benefits: "yes" } } : {}),
  };
}
