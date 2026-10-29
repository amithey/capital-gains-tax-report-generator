import { describe, expect, it } from "vitest";
import { getTaxYearConfig, supportedTaxYears } from "./index";
import { annualSource } from "@/report/official-sources";

describe("tax year registry", () => {
  it("covers the six-year refund window 2020–2025", () => {
    expect(supportedTaxYears()).toEqual([2025, 2024, 2023, 2022, 2021, 2020]);
  });

  it.each(supportedTaxYears())("%i: brackets ascend and end at 47%% without surtax", (year) => {
    const c = getTaxYearConfig(year);
    expect(c.year).toBe(year);
    const limits = c.marginalBrackets.map((b) => b.upTo ?? Infinity);
    expect([...limits].sort((a, b) => a - b)).toEqual(limits);
    expect(c.marginalBrackets.at(-1)).toEqual({ upTo: null, rate: 0.47 });
    expect(c.surtax.thresholdIls).toBeGreaterThan(limits.at(-2)!);
    expect(annualSource(year).url).toMatch(/^https:\/\/www\.gov\.il\//);
  });

  it("2023 values: credit point 235, first bracket 81,480, rental cap 5,471", () => {
    const c = getTaxYearConfig(2023);
    expect(c.creditPointMonthlyValue).toBe(235);
    expect(c.marginalBrackets[0]?.upTo).toBe(81480);
    expect(c.rental.monthlyExemptionCapIls).toBe(5471);
  });

  it("rejects years outside the window", () => {
    expect(() => getTaxYearConfig(2019)).toThrow();
  });
});
