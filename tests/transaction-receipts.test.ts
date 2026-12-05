import { describe, expect, it } from "vitest";

import { amountCandidateFromOcr, duplicateTransactionCustomerName, findDuplicateTransaction, normalizeSourceAccountNumber, normalizeTransactionNumber, validateReceiptFields } from "../lib/transaction-receipts";
import type { LedgerEntry, Person } from "../lib/ledger";

const entry: LedgerEntry = {
  id: "e1",
  personId: "p1",
  kind: "payment",
  amount: 125,
  note: "",
  occurredAt: "2026-11-14T10:00:00.000Z",
  deviceModel: "Pixel",
  transactionNumber: " ٠٠١-AB ٢٣ ",
};

const people: Person[] = [
  { id: "p1", name: "سارة", direction: "receivable", createdAt: "2026-11-14T09:00:00.000Z" },
  { id: "p2", name: "عمر", direction: "payable", createdAt: "2026-11-14T09:00:00.000Z" },
];

describe("transaction receipt values", () => {
  it("normalizes Arabic digits, spacing and case for duplicate matching", () => {
    expect(normalizeTransactionNumber("001-ab 23")).toBe("001-AB23");
    expect(findDuplicateTransaction([entry], "001-AB23")?.id).toBe("e1");
    expect(findDuplicateTransaction([entry], "001-AB24")).toBeUndefined();
  });

  it("normalizes source account numbers for partial Arabic and Latin searches", () => {
    expect(normalizeSourceAccountNumber(" SA ٠٣٨-۰۰۰ ٠٠٦ ")).toBe("SA038000006");
    expect(normalizeSourceAccountNumber("sa038")).toBe("SA038");
    expect(normalizeSourceAccountNumber("SA٠٣٨-٠٠٠").includes(normalizeSourceAccountNumber("sa 038"))).toBe(true);
  });

  it("resolves the customer attached to the first matching transaction", () => {
    const laterDuplicate = { ...entry, id: "e2", personId: "p2", occurredAt: "2026-11-15T10:00:00.000Z" };
    const duplicate = findDuplicateTransaction([laterDuplicate, entry], "001-AB23");
    expect(duplicateTransactionCustomerName(duplicate, people)).toBe("سارة");
  });

  it("reads Arabic decimal and thousands separators", () => {
    expect(amountCandidateFromOcr("المبلغ ١٬٢٣٤٫٥٠ ر.س")).toBe("1234.5");
    expect(amountCandidateFromOcr("SAR 1,234.50")).toBe("1234.5");
  });

  it("handles common English and Arabic amount formats", () => {
    expect(amountCandidateFromOcr("Transfer amount: 450.75" )).toBe("450.75");
    expect(amountCandidateFromOcr("المبلغ ٢٥٠")).toBe("250");
    expect(amountCandidateFromOcr("لا يوجد مبلغ")).toBe("");
  });

  it("requires a transaction number and a positive finite amount", () => {
    expect(validateReceiptFields("TRX-1", "١٢٫٥٠")).toEqual({ ok: true, transactionNumber: "TRX-1", amount: 12.5 });
    expect(validateReceiptFields("", "20").ok).toBe(false);
    expect(validateReceiptFields("TRX-1", "0").ok).toBe(false);
  });
});
