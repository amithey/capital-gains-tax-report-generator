import { reconcileLosses } from "@/tax-engine/loss-history";
import { expect, it } from "vitest";
import { parseOpeningLoss } from "@/parsers/opening-loss";
import { applyOpeningLoss, updateHistory } from "./investments";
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
  expect(parseOpeningLoss(items, 2026).year).toBe(2024);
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

const activity = [...schedule.filter(c => c.str !== "6,700"), cell("1", 530, 280), cell("2", 530, 328), cell("4", 531, 423),
  cell("1200", 366, 280), cell("300", 366, 328), cell("200", 366, 423)];
it("calculates row 5 from complete annual movements, never from a blank", () => {
  expect(() => parseOpeningLoss([...activity, cell("6,700", 375, 420)], 2025)).toThrow();
  const latest = parseOpeningLoss(activity, 2025);
  expect(latest).toMatchObject({ opening: "1200", added: "300", used: "200", amount: "1300", derived: true });
  expect(() => parseOpeningLoss(activity.slice(0, -1), 2025)).toThrow();
  const bad = parseOpeningLoss([...activity, cell("777", 365, 466)], 2025);
  expect(reconcileLosses([bad], 2025).errors).toHaveLength(1);
});
it("chains years by source independently of file order, with no double counting", () => {
  const latest = parseOpeningLoss(activity, 2025);
  const older = { ...latest, year: 2023, opening: "1100", amount: "1200" };
  const foreign = parseOpeningLoss([...annex, cell("40", 275, 497, 2)], 2025);
  let state = { ...initialFields, taxYear: 2025 };
  for (const draft of [latest, older, foreign, older]) {
    state = wizardReducer(state, { type: "set", patch: applyOpeningLoss(state, draft) });
  }
  expect(state.lossHistory).toHaveLength(3);
  expect(state.openingDomestic).toBe("1300");
  expect(state.openingForeign).toBe("40");
  const history = reconcileLosses(state.lossHistory, 2025);
  expect(history.errors).toEqual([]);
  expect(history.rows.map(r => r.calculated)).toEqual([1200, 1300, undefined]);
  expect(reconcileLosses([older, { ...latest, opening: "1000" }], 2025).errors.length).toBeGreaterThan(0);
  expect(reconcileLosses([older, latest, latest], 2025).errors.length).toBeGreaterThan(0);
});
it("does not silently roll a balance over a reporting gap", () => {
  const older = parseOpeningLoss(activity, 2026);
  expect(applyOpeningLoss({ ...initialFields, taxYear: 2026 }, older)).not.toHaveProperty("openingDomestic");
  expect(reconcileLosses([older, { ...older, year: 2026 }], 2027).rows[1]?.gap).toBe(true);
});

it("resolves pending annual movements in reverse order and invalidates dependent balances after removal", () => {
  const pending = parseOpeningLoss(activity.filter(c => c.str !== "1200"), 2025);
  const older = { ...pending, year: 2023 };
  const first = { ...parseOpeningLoss([...annual, cell("1000", 325, 497, 3)], 2025), year: 2022 };
  let state = { ...initialFields, taxYear: 2025 };
  for (const draft of [pending, older, first]) {
    state = wizardReducer(state, { type: "set", patch: applyOpeningLoss(state, draft) });
  }
  expect(state.openingDomestic).toBe("1200");
  expect(reconcileLosses(state.lossHistory, 2025).errors).toEqual([]);
  expect(updateHistory(state, first).openingDomestic).toBe("");
});
