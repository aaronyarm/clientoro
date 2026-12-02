import { describe, expect, it } from "vitest";
import { currencyExponent, formatMoney, parseMoney, sumLines, toMoneyInput } from "./money";

describe("money", () => {
  it("knows currency exponents", () => {
    expect(currencyExponent("USD")).toBe(2);
    expect(currencyExponent("JPY")).toBe(0);
    expect(currencyExponent("BHD")).toBe(3);
  });

  it("parses typed amounts into minor units without float errors", () => {
    expect(parseMoney("1,250.50", "USD")).toBe(125050);
    expect(parseMoney("0.1", "USD")).toBe(10);
    expect(parseMoney("19.99", "GBP")).toBe(1999);
    expect(parseMoney("1200", "JPY")).toBe(1200);
    expect(parseMoney("1.5", "JPY")).toBeNull();
    expect(parseMoney("1.234", "USD")).toBeNull();
    expect(parseMoney("-5", "USD")).toBeNull();
    expect(parseMoney("abc", "USD")).toBeNull();
    expect(parseMoney("", "USD")).toBeNull();
  });

  it("round-trips to an input value", () => {
    expect(toMoneyInput(125050, "USD")).toBe("1250.50");
    expect(toMoneyInput(5, "USD")).toBe("0.05");
    expect(toMoneyInput(1200, "JPY")).toBe("1200");
  });

  it("sums lines exactly", () => {
    expect(
      sumLines([
        { quantity: 3, unitAmount: 10 },
        { quantity: 1, unitAmount: 20 },
      ]),
    ).toBe(50);
    expect(formatMoney(250000, "GBP", "en-GB")).toBe("£2,500.00");
  });
});
