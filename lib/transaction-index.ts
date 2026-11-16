import * as Crypto from "expo-crypto";

import { normalizeTransactionNumber } from "@/lib/transaction-receipts";

export async function transactionIndexId(transactionNumber: string) {
  const normalized = normalizeTransactionNumber(transactionNumber);
  if (!normalized) throw new Error("transaction-number-empty");
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, normalized);
}
