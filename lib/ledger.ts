export type DebtDirection = "receivable" | "payable";
export type EntryKind = "debt" | "payment";

export type Person = {
  id: string;
  name: string;
  direction: DebtDirection;
  createdAt: string;
};

export type LedgerEntry = {
  id: string;
  personId: string;
  kind: EntryKind;
  amount: number;
  note: string;
  occurredAt: string;
  deviceModel: string;
  transactionNumber?: string;
  transferDate?: string;
  sourceAccountNumber?: string;
  updatedAt?: string;
  updatedByDevice?: string;
};

export type LedgerData = {
  people: Person[];
  entries: LedgerEntry[];
};

export const EMPTY_LEDGER: LedgerData = { people: [], entries: [] };

export function normalizeDigits(input: string) {
  return input
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, "")
    .replace(/,/g, ".");
}

export function getPersonBalance(personId: string, entries: LedgerEntry[]) {
  return entries
    .filter((entry) => entry.personId === personId)
    .reduce((balance, entry) => balance + (entry.kind === "debt" ? entry.amount : -entry.amount), 0);
}

export function settlementMovementForBalance(balance: number) {
  if (!Number.isFinite(balance) || balance === 0) return null;
  return { kind: balance > 0 ? "payment" as const : "debt" as const, amount: Math.abs(balance), note: "المبلغ المخلص" };
}

export function updateLedgerEntry(entry: LedgerEntry, amount: number, note: string, deviceModel: string, updatedAt = new Date().toISOString()): LedgerEntry {
  return { ...entry, amount, note: note.trim(), updatedAt, updatedByDevice: deviceModel };
}

export function removePersonFromLedger(data: LedgerData, personId: string): LedgerData {
  return {
    people: data.people.filter((person) => person.id !== personId),
    entries: data.entries.filter((entry) => entry.personId !== personId),
  };
}

export function formatAmount(value: number, language: "ar" | "en" = "ar") {
  return new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 2 }).format(value);
}

export function formatDateTime(value: string, language: "ar" | "en" = "ar") {
  const date = new Date(value);
  return new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function evaluateExpression(expression: string): number {
  const source = normalizeDigits(expression).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s/g, "");
  if (!source || !/^[0-9.+\-*/()]+$/.test(source)) throw new Error("تعبير غير صالح");
  let index = 0;
  const parseExpression = (): number => {
    let value = parseTerm();
    while (source[index] === "+" || source[index] === "-") {
      const operator = source[index++];
      const right = parseTerm();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  };
  const parseTerm = (): number => {
    let value = parseFactor();
    while (source[index] === "*" || source[index] === "/") {
      const operator = source[index++];
      const right = parseFactor();
      if (operator === "/" && right === 0) throw new Error("لا يمكن القسمة على صفر");
      value = operator === "*" ? value * right : value / right;
    }
    return value;
  };
  const parseFactor = (): number => {
    if (source[index] === "+" || source[index] === "-") {
      const sign = source[index++] === "-" ? -1 : 1;
      return sign * parseFactor();
    }
    if (source[index] === "(") {
      index++;
      const value = parseExpression();
      if (source[index++] !== ")") throw new Error("قوس غير مغلق");
      return value;
    }
    const match = source.slice(index).match(/^(?:\d+\.?\d*|\.\d+)/);
    if (!match) throw new Error("تعبير غير مكتمل");
    index += match[0].length;
    return Number(match[0]);
  };
  const value = parseExpression();
  if (index !== source.length || !Number.isFinite(value)) throw new Error("تعبير غير صالح");
  return value;
}
