import type { LedgerEntry, Person } from "@/lib/ledger";

export class DuplicateTransactionError extends Error {
  constructor(readonly personId?: string) {
    super("duplicate-transaction");
    this.name = "DuplicateTransactionError";
  }
}

export function duplicateTransactionCustomerName(entry: LedgerEntry | undefined, people: Pick<Person, "id" | "name">[]) {
  return entry ? people.find((person) => person.id === entry.personId)?.name : undefined;
}

export function normalizeTransactionNumber(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\s\u200e\u200f\u061c]+/g, "")
    .toLocaleUpperCase("en-US");
}

export function normalizeSourceAccountNumber(value: string) {
  return normalizeTransactionNumber(value).replace(/-/g, "");
}

export function findDuplicateTransaction(entries: LedgerEntry[], transactionNumber: string) {
  const normalized = normalizeTransactionNumber(transactionNumber);
  if (!normalized) return undefined;
  return entries
    .filter((entry) => entry.transactionNumber && normalizeTransactionNumber(entry.transactionNumber) === normalized)
    .reduce<LedgerEntry | undefined>((earliest, entry) => !earliest || entry.occurredAt < earliest.occurredAt ? entry : earliest, undefined);
}

function normalizeOcrDigits(value: string) {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٬/g, ",")
    .replace(/٫/g, ".");
}

export function amountCandidateFromOcr(value: string): string {
  const source = normalizeOcrDigits(value);
  let candidate = source.match(/\d(?:[\d.,]*\d)?/g)?.[0] ?? "";
  if (!candidate) return "";

  const lastDot = candidate.lastIndexOf(".");
  const lastComma = candidate.lastIndexOf(",");
  const lastSeparator = Math.max(lastDot, lastComma);
  const separator = lastSeparator >= 0 ? candidate[lastSeparator] : "";
  const digitsAfter = separator ? candidate.length - lastSeparator - 1 : 0;
  const hasOtherSeparator = separator === "." ? candidate.includes(",") : candidate.includes(".");

  if (hasOtherSeparator) {
    const decimalIndex = lastSeparator;
    const integer = candidate.slice(0, decimalIndex).replace(/[.,]/g, "");
    const fraction = candidate.slice(decimalIndex + 1).replace(/[.,]/g, "");
    candidate = fraction ? `${integer}.${fraction}` : integer;
  } else if (separator && (candidate.match(new RegExp(`\\${separator}`, "g")) ?? []).length > 1) {
    const pieces = candidate.split(separator);
    const fraction = pieces.pop() ?? "";
    const integer = pieces.join("");
    candidate = fraction.length > 0 && fraction.length <= 2 ? `${integer}.${fraction}` : `${integer}${fraction}`;
  } else if (separator && digitsAfter === 3) {
    candidate = candidate.replace(/[.,]/g, "");
  } else if (separator && separator === ",") {
    candidate = candidate.replace(",", ".");
  }

  const parsed = Number(candidate);
  return Number.isFinite(parsed) && parsed > 0 ? String(parsed) : "";
}

export function validateReceiptFields(transactionNumber: string, amountText: string) {
  const cleanNumber = transactionNumber.trim();
  const amount = Number(amountCandidateFromOcr(amountText));
  if (!cleanNumber || cleanNumber.length > 180 || !normalizeTransactionNumber(cleanNumber)) return { ok: false as const, reason: "transaction-number" as const };
  if (!Number.isFinite(amount) || amount <= 0 || amount > Number.MAX_SAFE_INTEGER) return { ok: false as const, reason: "amount" as const };
  return { ok: true as const, transactionNumber: cleanNumber, amount };
}
