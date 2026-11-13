import { describe, expect, it } from "vitest";

import { evaluateExpression, getPersonBalance, removePersonFromLedger, settlementMovementForBalance, updateLedgerEntry, type LedgerEntry } from "../lib/ledger";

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

describe("account management", () => {
  it("creates an exact final settlement movement for the outstanding difference", () => {
    expect(settlementMovementForBalance(83)).toEqual({ kind: "payment", amount: 83, note: "المبلغ المخلص" });
    expect(settlementMovementForBalance(-12.5)).toEqual({ kind: "debt", amount: 12.5, note: "المبلغ المخلص" });
    expect(settlementMovementForBalance(0)).toBeNull();
  });

  it("keeps the original movement date and device while recording its edit", () => {
    const original = entry("a", "debt", 100);
    const edited = updateLedgerEntry(original, 75, "تحديث", "Tablet", "2026-11-13T11:00:00.000Z");
    expect(edited).toMatchObject({ amount: 75, note: "تحديث", occurredAt: original.occurredAt, deviceModel: original.deviceModel, updatedAt: "2026-11-13T11:00:00.000Z", updatedByDevice: "Tablet" });
  });

  it("removes only the selected person's account and movements", () => {
    const data = {
      people: [{ id: "person-1", name: "سارة", direction: "receivable" as const, createdAt: "2026-11-13T10:00:00.000Z" }, { id: "person-2", name: "خالد", direction: "payable" as const, createdAt: "2026-11-13T10:00:00.000Z" }],
      entries: [entry("a", "debt", 100), { ...entry("b", "debt", 40), personId: "person-2" }],
    };
    expect(removePersonFromLedger(data, "person-1")).toEqual({ people: [data.people[1]], entries: [data.entries[1]] });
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
