import { normalizeTransactionNumber } from "./transaction-receipts";
import type { LedgerEntry } from "./ledger";

export type TransactionReservationCandidate = Pick<LedgerEntry, "id" | "personId" | "occurredAt" | "transactionNumber"> & { transactionNumber: string };

export function transactionReservationsForSync(entries: LedgerEntry[]): TransactionReservationCandidate[] {
  const seen = new Set<string>();
  const reservations: TransactionReservationCandidate[] = [];

  for (const entry of entries) {
    const transactionNumber = entry.transactionNumber?.trim();
    if (!transactionNumber) continue;

    const normalized = normalizeTransactionNumber(transactionNumber);
    if (!normalized) throw new Error("invalid-transaction-number");
    if (seen.has(normalized)) throw new Error("duplicate-transaction");
    seen.add(normalized);
    reservations.push({ id: entry.id, personId: entry.personId, occurredAt: entry.occurredAt, transactionNumber });
  }

  return reservations;
}

export function transactionReservationBatches(entries: LedgerEntry[], batchSize = 400): TransactionReservationCandidate[][] {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 499) throw new Error("invalid-reservation-batch-size");
  const reservations = transactionReservationsForSync(entries);
  const batches: TransactionReservationCandidate[][] = [];
  for (let index = 0; index < reservations.length; index += batchSize) {
    batches.push(reservations.slice(index, index + batchSize));
  }
  return batches;
}
