import { describe, expect, it } from "vitest";
import { computeCreditPoints } from "./credit-points";

const base = {
  isWoman: false,
  singleParent: false,
  children: {},
  parentColumn: "first" as const,
  newImmigrant: false,
  dischargedSoldier: false,
  academicDegree: false,
};

describe("computeCreditPoints (2024)", () => {
  it("תושב בסיס = 2.25", () => {
    expect(computeCreditPoints(2024, base).total).toBeCloseTo(2.25, 2);
  });

  it("אישה = 2.75", () => {
    expect(computeCreditPoints(2024, { ...base, isWoman: true }).total).toBeCloseTo(2.75, 2);
  });

  it("אם לשני ילדים בני 4-5 = 2.25 + 0.5 + 2×2.5 = 7.75", () => {
    const r = computeCreditPoints(2024, { ...base, isWoman: true, children: { fourFive: 2 } });
    expect(r.total).toBeCloseTo(7.75, 2);
  });

  it("מפיק פירוט שקוף לכל רכיב", () => {
    const r = computeCreditPoints(2024, { ...base, isWoman: true, children: { oneTwo: 1 }, singleParent: true });
    const labels = r.breakdown.map((b) => b.label);
    expect(labels.some((l) => l.includes("תושב"))).toBe(true);
    expect(labels.some((l) => l.includes("אישה"))).toBe(true);
    expect(labels.some((l) => l.includes("חד-הורית"))).toBe(true);
    expect(labels.some((l) => l.includes("1–2"))).toBe(true);
  });

  it("עולה/חייל/תואר מתווספים", () => {
    const r = computeCreditPoints(2024, { ...base, newImmigrant: true, dischargedSoldier: true, academicDegree: true });
    // 2.25 + 1 + 1 + 1 = 5.25
    expect(r.total).toBeCloseTo(5.25, 2);
  });
});

describe("child credit bands", () => {
  it.each([
    [2020, 11.5, 9], [2021, 11.5, 9], [2022, 12.5, 10], [2023, 12.5, 10], [2024, 17.5, 15], [2025, 17.5, 15],
  ] as const)("applies both columns in %i", (year, first, second) => {
    const children = { birth: 1, oneTwo: 1, three: 1, fourFive: 1, sixTwelve: 1, teens: 1, eighteen: 1 };
    const points = (parentColumn: "first" | "second" | "sole") => computeCreditPoints(year, { ...base, parentColumn, children }).childPoints;
    expect(points("first")).toBe(first);
    expect(points("second")).toBe(second);
    expect(points("sole")).toBe(first + second);
  });
  it("distinguishes toddlers and three-year-olds in 2025", () => {
    expect(computeCreditPoints(2025, { ...base, children: { oneTwo: 2, three: 1 } }).childPoints).toBe(12.5);
    expect(() => computeCreditPoints(2025, { ...base, children: { birth: -1 } })).toThrow();
  });
});
