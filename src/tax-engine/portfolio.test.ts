import { expect, it } from "vitest";
import { netPortfolio, type AccountTotals } from "./portfolio";

const account = (change: Partial<AccountTotals> = {}): AccountTotals => ({
  year: 2025, foreign: false, gains: [], losses: 0, withheld: 0, dividends: 0, dividendNetTax: 0, ...change,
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
it("flags potential foreign dividend offsets even with sufficient domestic gains", () => {
  const dividend = account({ foreign: true, dividends: 100, dividendNetTax: 5 });
  expect(netPortfolio([bank, dividend, account({ foreign: true, losses: 200 })]).needsReview).toBe(true);
  expect(netPortfolio([bank, dividend]).input).toMatchObject({ taxableIncomeIls: 2100, dividendTaxDueIls: 5, dividendTaxWithheldIls: 0 });
});
it("rejects mixed years", () => expect(() => netPortfolio([bank, account({ year: 2024 })])).toThrow());
