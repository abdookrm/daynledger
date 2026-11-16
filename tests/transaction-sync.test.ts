import { describe, expect, it } from "vitest";
import type { LedgerEntry } from "../lib/ledger";
import { transactionReservationBatches, transactionReservationsForSync } from "../lib/transaction-sync";

const entry = (id: string, transactionNumber?: string): LedgerEntry => ({
  id,
  personId: "person-1",
  kind: "payment",
  amount: 25,
  note: "",
  occurredAt: "2026-11-16T12:00:00.000Z",
  deviceModel: "Pixel",
  ...(transactionNumber ? { transactionNumber } : {}),
});

describe("transaction reservation preparation", () => {
  it("returns only receipt entries and preserves their metadata", () => {
    expect(transactionReservationsForSync([entry("manual"), entry("receipt", " TRX-42 ")])).toEqual([
      { id: "receipt", personId: "person-1", occurredAt: "2026-11-16T12:00:00.000Z", transactionNumber: "TRX-42" },
    ]);
  });

  it("rejects duplicate Arabic/ASCII numbers after normalization", () => {
    expect(() => transactionReservationsForSync([
      entry("receipt-1", "٠٠١-AB ٢٣"),
      entry("receipt-2", "001-ab23"),
    ])).toThrow("duplicate-transaction");
  });

  it("splits large receipt histories into Firestore-safe batches", () => {
    const receipts = Array.from({ length: 801 }, (_, index) => entry(`receipt-${index}`, `TRX-${index}`));
    expect(transactionReservationBatches(receipts).map((batch) => batch.length)).toEqual([400, 400, 1]);
    expect(() => transactionReservationBatches(receipts, 500)).toThrow("invalid-reservation-batch-size");
  });
});
