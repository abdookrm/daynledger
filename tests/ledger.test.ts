import { describe, expect, it } from "vitest";

import { evaluateExpression, getPersonBalance, type LedgerEntry } from "../lib/ledger";

const entry = (id: string, kind: LedgerEntry["kind"], amount: number): LedgerEntry => ({
  id,
  personId: "person-1",
  kind,
  amount,
  note: "",
  occurredAt: "2026-11-13T10:00:00.000Z",
  deviceModel: "Test device",
});

describe("ledger balance calculations", () => {
  it("adds debt and subtracts recorded payments", () => {
    expect(getPersonBalance("person-1", [entry("a", "debt", 500), entry("b", "payment", 120)])).toBe(380);
  });

  it("returns zero after a full repayment", () => {
    expect(getPersonBalance("person-1", [entry("a", "debt", 250), entry("b", "payment", 250)])).toBe(0);
  });

  it("does not include another person's ledger entries", () => {
    expect(getPersonBalance("person-2", [entry("a", "debt", 100)])).toBe(0);
  });
});

describe("calculator expression evaluation", () => {
  it("respects operator precedence and parentheses", () => {
    expect(evaluateExpression("(12+8)*3/2")).toBe(30);
  });

  it("accepts Arabic and Persian numerals", () => {
    expect(evaluateExpression("١٢٫٥ + ۲٫۵")).toBe(15);
  });

  it("rejects division by zero and invalid input", () => {
    expect(() => evaluateExpression("3/0")).toThrow();
    expect(() => evaluateExpression("2+process.exit()")).toThrow();
  });
});
