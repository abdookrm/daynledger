import type { LedgerData, LedgerEntry, Person } from "@/lib/ledger";
import { normalizeTransactionNumber } from "./transaction-receipts";

export const BACKUP_FORMAT = "daynledger-backup";
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_CHARACTERS = 12_000_000;

export type BackupPreview = {
  data: LedgerData;
  fileName: string;
};

export function createBackupJson(data: LedgerData, exportedAt = new Date().toISOString()) {
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, data }, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string, maxLength: number) {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new Error(`قيمة الحقل «${field}» غير صالحة.`);
  }
  return value;
}

function optionalText(value: unknown, field: string, maxLength: number) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > maxLength) throw new Error(`قيمة الحقل «${field}» غير صالحة.`);
  return value.trim() || undefined;
}

function validDate(value: unknown, field: string) {
  const date = requiredText(value, field, 80);
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== date) throw new Error(`تاريخ «${field}» غير صالح.`);
  return date;
}

export function parseBackupJson(source: string): LedgerData {
  if (source.length > MAX_BACKUP_CHARACTERS) throw new Error("حجم ملف النسخة الاحتياطية أكبر من الحد المسموح.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error("الملف ليس JSON صالحاً.");
  }
  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT || parsed.version !== BACKUP_VERSION || !isRecord(parsed.data)) {
    throw new Error("صيغة النسخة غير معروفة أو غير مدعومة.");
  }
  validDate(parsed.exportedAt, "تاريخ تصدير النسخة");
  const rawPeople = parsed.data.people;
  const rawEntries = parsed.data.entries;
  if (!Array.isArray(rawPeople) || !Array.isArray(rawEntries) || rawPeople.length > 100_000 || rawEntries.length > 500_000) {
    throw new Error("قوائم الأشخاص أو الحركات في الملف غير صالحة.");
  }

  const people: Person[] = [];
  const personIds = new Set<string>();
  for (const value of rawPeople) {
    if (!isRecord(value)) throw new Error("يوجد سجل شخص غير صالح في الملف.");
    const id = requiredText(value.id, "معرّف الشخص", 160);
    if (personIds.has(id)) throw new Error("توجد معرّفات أشخاص مكررة في الملف.");
    if (value.direction !== "receivable" && value.direction !== "payable") throw new Error("نوع حساب شخص غير صالح.");
    personIds.add(id);
    people.push({ id, name: requiredText(value.name, "اسم الشخص", 240).trim(), direction: value.direction, createdAt: validDate(value.createdAt, "تاريخ إنشاء الشخص") });
  }

  const entries: LedgerEntry[] = [];
  const entryIds = new Set<string>();
  const transactionNumbers = new Set<string>();
  for (const value of rawEntries) {
    if (!isRecord(value)) throw new Error("يوجد سجل حركة غير صالح في الملف.");
    const id = requiredText(value.id, "معرّف الحركة", 160);
    if (entryIds.has(id)) throw new Error("توجد معرّفات حركات مكررة في الملف.");
    const personId = requiredText(value.personId, "صاحب الحركة", 160);
    if (!personIds.has(personId)) throw new Error("توجد حركة مرتبطة بشخص غير موجود في الملف.");
    if (value.kind !== "debt" && value.kind !== "payment") throw new Error("نوع حركة مالية غير صالح.");
    if (typeof value.amount !== "number" || !Number.isFinite(value.amount) || value.amount <= 0 || value.amount > Number.MAX_SAFE_INTEGER) throw new Error("مبلغ إحدى الحركات غير صالح.");
    const noteValue = value.note === undefined ? "" : value.note;
    if (typeof noteValue !== "string" || noteValue.length > 2_000) throw new Error("ملاحظة الحركة غير صالحة.");
    const note = noteValue.trim();
    const deviceModel = requiredText(value.deviceModel, "طراز الجهاز", 240);
    const entry: LedgerEntry = {
      id,
      personId,
      kind: value.kind,
      amount: value.amount,
      note,
      occurredAt: validDate(value.occurredAt, "تاريخ الحركة"),
      deviceModel,
    };
    if (value.transactionNumber !== undefined) {
      const transactionNumber = requiredText(value.transactionNumber, "رقم العملية", 180).trim();
      const normalizedNumber = normalizeTransactionNumber(transactionNumber);
      if (transactionNumbers.has(normalizedNumber)) throw new Error("يوجد رقم عملية مكرر في ملف النسخة.");
      transactionNumbers.add(normalizedNumber);
      entry.transactionNumber = transactionNumber;
    }
    const transferDate = optionalText(value.transferDate, "تاريخ التحويل", 80);
    if (transferDate) entry.transferDate = transferDate;
    const sourceAccountNumber = optionalText(value.sourceAccountNumber, "رقم الحساب المحول منه", 180);
    if (sourceAccountNumber) entry.sourceAccountNumber = sourceAccountNumber;
    if (value.updatedAt !== undefined) {
      entry.updatedAt = validDate(value.updatedAt, "تاريخ تعديل الحركة");
      entry.updatedByDevice = requiredText(value.updatedByDevice, "جهاز تعديل الحركة", 240);
    }
    entryIds.add(id);
    entries.push(entry);
  }
  return { people, entries };
}
