import { expect, it } from "vitest";
import { parseOpeningLoss } from "@/parsers/opening-loss";
import { applyOpeningLoss } from "./investments";
import { identify, extract } from "./document-batch";
import { initialFields, wizardReducer } from "./wizard-state";

const cell = (str: string, x: number, y: number, page = 1) => ({ str, x, y, page });
const header = (form: string) => [cell(form, 30, 30), cell("2024", 52, 50)];
// מיקומי השדות בטפסים הרשמיים לשנת 2024; הסכומים פיקטיביים.
const schedule = [...header("1344"), cell("הפסדים מועברים", 230, 113),
  cell("5", 531, 466), cell("2025", 485, 476), cell("166", 359, 495), cell("שדה", 370, 495),
  cell("160", 295, 495), cell("6,700", 375, 420), cell("999", 313, 465), cell("700", 440, 465)];
const annual = [...header("1301"), cell("יתרות להעברה לשנת מס", 476, 453, 3), cell("2025", 461, 453, 3),
  cell("הפסדי הון שלא קוזזו", 448, 499, 3), cell("166", 385, 497, 3), cell("299", 385, 532, 3),
  cell("9000", 325, 532, 3), cell("69", 280, 495, 3)];
const annex = [...header("1324"), cell("1301", 337, 128), cell("יתרות הפסדים להעברה לשנה הבאה", 430, 412, 2),
  cell("466", 333, 497, 2), cell("הפסד הון", 519, 498, 2), cell("481", 334, 474, 2), cell("450", 280, 474, 2)];

it.each([
  [schedule, cell("1,250", 370, 466), "1344", "openingDomestic"],
  [annual, cell("1,250", 320, 497, 3), "1301", "openingDomestic"],
  [annex, cell("1,250", 275, 497, 2), "1324", "openingForeign"],
] as const)("selects only the closing capital loss", (blank, value, form, field) => {
  const items = [...blank, value];
  expect(identify(items)).toBe("losses");
  expect(extract({ items, scanned: false, name: "x.pdf", sourceId: "x", kind: "losses" }, "losses", 2025))
    .toEqual({ type: "loss", draft: { year: 2024, amount: "1250", form, field } });
  expect(() => parseOpeningLoss(blank, 2025)).toThrow();
  expect(() => parseOpeningLoss(items, 2024)).toThrow();
  expect(() => parseOpeningLoss(items, 2026)).toThrow();
  expect(() => parseOpeningLoss([...items, value], 2025)).toThrow();
  expect(() => parseOpeningLoss([...blank, { ...value, confidence: 42 }], 2025)).toThrow();
});

it("replaces overlapping domestic reports without doubling and keeps the foreign balance", () => {
  let state = { ...initialFields, taxYear: 2025, openingVerified: true };
  for (const items of [[...schedule, cell("1250", 370, 466)], [...annex, cell("300", 275, 497, 2)],
    [...annual, cell("1250", 320, 497, 3)]]) {
    state = wizardReducer(state, { type: "set", patch: applyOpeningLoss(state, parseOpeningLoss(items, 2025)) });
  }
  expect(state).toMatchObject({ openingDomestic: "1250", openingForeign: "300", openingVerified: false,
    profiles: { investor: true }, filing: { carriedLosses: "yes" } });
  expect(wizardReducer(state, { type: "changeYear", year: 2024 })).toMatchObject({ openingDomestic: "", openingForeign: "" });
});
