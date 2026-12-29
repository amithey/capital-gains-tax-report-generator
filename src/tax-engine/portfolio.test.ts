import { expect, it } from "vitest";
import { netPortfolio, type AccountTotals } from "./portfolio";

const account = (change: Partial<AccountTotals> = {}): AccountTotals => ({
  year: 2025, foreign: false, gains: [], losses: 0, withheld: 0, dividends: 0, dividendRate: .25, dividendWithheld: 0, ...change,
});
const bank = account({ gains: [{ rate: .35, amountIls: 1000 }, { rate: .15, amountIls: 1000 }], withheld: 500 });
const foreign = account({ foreign: true, gains: [{ rate: .25, amountIls: 800 }] });

it("nets banks at highest rate first, preserving actual withholding", () => {
  const p = netPortfolio([bank, account({ losses: 1200, withheld: 10 })]);
  expect(p.input).toMatchObject({ capitalGainsTaxDueIls: 120, capitalGainsTaxWithheldIls: 510, taxableIncomeIls: 800 });
});
it("uses foreign losses abroad first, independent of upload order", () => {
  const accounts = [bank, foreign, account({ foreign: true, losses: 900 }), account({ losses: 200 })];
  const p = netPortfolio(accounts);
  expect(p.used).toBe(1100);
  expect(p.input.capitalGainsTaxDueIls).toBeCloseTo(395);
  expect(netPortfolio(accounts.reverse()).input).toEqual(p.input);
});
it("does not turn unused losses into negative tax", () => {
  expect(netPortfolio([foreign, account({ losses: 950 })])).toMatchObject({
    net: 0, remaining: 150, used: 800, input: { taxableIncomeIls: 0, capitalGainsTaxDueIls: 0 },
  });
});
it("offsets eligible foreign dividends before domestic gains and caps credit", () => {
  const dividend = account({ foreign: true, dividends: 100, dividendWithheld: 20 });
  const p = netPortfolio([bank, dividend, account({ foreign: true, losses: 60 })]);
  expect(p).toMatchObject({ dividendOffset: 60, net: 2000, foreignCredit: 10, needsReview: false,
    input: { dividendTaxDueIls: 0, taxableIncomeIls: 2040 } });
  expect(netPortfolio([bank, dividend]).input).toMatchObject({ taxableIncomeIls: 2100, dividendTaxDueIls: 5, dividendTaxWithheldIls: 0 });
});
it("rejects mixed years", () => expect(() => netPortfolio([bank, account({ year: 2024 })])).toThrow());

it("never uses prior losses on dividends and respects foreign priority", () => {
  const p = netPortfolio([bank, foreign, account({ dividends: 500, dividendWithheld: 125 })],
    { domestic: 2500, foreign: 400 });
  expect(p).toMatchObject({ priorUsed: 2800, priorDomesticLeft: 100, dividendOffset: 0,
    input: { taxableIncomeIls: 500, dividendTaxDueIls: 125, dividendTaxWithheldIls: 125 } });
  expect(netPortfolio([bank, foreign], { domestic: 0, foreign: 400 }).input.capitalGainsTaxDueIls).toBe(600);
});
it("exhausts current losses before using a prior balance", () => {
  const p = netPortfolio([bank, account({ losses: 2150, dividends: 200 })], { domestic: 100, foreign: 0 });
  expect(p).toMatchObject({ dividendOffset: 150, priorUsed: 0, priorDomesticLeft: 100, dividendTaxable: 50 });
});
it("allows domestic losses against foreign dividends, without refunding excess foreign withholding", () => {
  expect(netPortfolio([account({ losses: 300 }), account({ foreign: true, dividends: 200, dividendWithheld: 50 })]))
    .toMatchObject({ remaining: 100, foreignCredit: 0, dividendOffset: 200, input: { dividendTaxWithheldIls: 0 } });
});
it("requires evidence for a higher rate and rejects invalid opening losses", () => {
  expect(netPortfolio([account({ dividends: 300, dividendRate: .30, losses: 50 })]).needsReview).toBe(true);
  expect(() => netPortfolio([bank], { domestic: -1, foreign: 0 })).toThrow();
});
