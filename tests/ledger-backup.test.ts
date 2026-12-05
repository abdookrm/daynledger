import { describe, expect, it } from "vitest";

import { createBackupJson, parseBackupJson } from "../lib/ledger-backup-format";
import type { LedgerData } from "../lib/ledger";

const sample: LedgerData = {
  people: [{ id: "person-1", name: "سارة", direction: "receivable", createdAt: "2026-11-13T10:00:00.000Z" }],
  entries: [{
    id: "entry-1",
    personId: "person-1",
    kind: "debt",
    amount: 125.5,
    note: "مبلغ مضاف",
    occurredAt: "2026-11-13T10:05:00.000Z",
    deviceModel: "Google Pixel",
    transactionNumber: "TRX-2026-001",
    transferDate: "١٣/١١/٢٠٢٦",
    sourceAccountNumber: "SA0380000000608010167519",
    updatedAt: "2026-11-13T11:00:00.000Z",
    updatedByDevice: "Samsung Galaxy",
  }],
};

describe("portable ledger backups", () => {
  it("round-trips people, entries and edit audit information", () => {
    expect(parseBackupJson(createBackupJson(sample, "2026-11-13T12:00:00.000Z"))).toEqual(sample);
  });

  it("accepts an empty optional movement note", () => {
    const withoutNote = { ...sample, entries: [{ ...sample.entries[0], note: "" }] };
    expect(parseBackupJson(createBackupJson(withoutNote)).entries[0].note).toBe("");
  });

  it("accepts legacy entries without transfer metadata", () => {
    const legacy = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    delete legacy.data.entries[0].transferDate;
    delete legacy.data.entries[0].sourceAccountNumber;
    const restored = parseBackupJson(JSON.stringify(legacy));
    expect(restored.entries[0].transferDate).toBeUndefined();
    expect(restored.entries[0].sourceAccountNumber).toBeUndefined();
  });

  it("rejects unknown backup formats and malformed JSON", () => {
    expect(() => parseBackupJson("not json")).toThrow("JSON");
    expect(() => parseBackupJson(JSON.stringify({ format: "other", version: 1, data: sample }))).toThrow("غير معروفة");
  });

  it("rejects invalid amounts and movements without a person", () => {
    const invalidAmount = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    invalidAmount.data.entries[0].amount = -1;
    expect(() => parseBackupJson(JSON.stringify(invalidAmount))).toThrow("مبلغ");

    const unsafeAmount = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    unsafeAmount.data.entries[0].amount = Number.MAX_SAFE_INTEGER + 1;
    expect(() => parseBackupJson(JSON.stringify(unsafeAmount))).toThrow("مبلغ");

    const orphan = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    orphan.data.entries[0].personId = "missing-person";
    expect(() => parseBackupJson(JSON.stringify(orphan))).toThrow("غير موجود");

    const invalidDate = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    invalidDate.data.people[0].createdAt = "2026";
    expect(() => parseBackupJson(JSON.stringify(invalidDate))).toThrow("تاريخ");
  });

  it("rejects duplicate person and movement IDs", () => {
    const duplicatePerson = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    duplicatePerson.data.people.push({ ...duplicatePerson.data.people[0] });
    expect(() => parseBackupJson(JSON.stringify(duplicatePerson))).toThrow("مكررة");

    const duplicateEntry = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    duplicateEntry.data.entries.push({ ...duplicateEntry.data.entries[0] });
    expect(() => parseBackupJson(JSON.stringify(duplicateEntry))).toThrow("مكررة");
  });

  it("rejects repeated transaction numbers even when digits and letter case differ", () => {
    const duplicateNumber = JSON.parse(createBackupJson(sample)) as { data: LedgerData };
    duplicateNumber.data.entries.push({ ...duplicateNumber.data.entries[0], id: "entry-2", transactionNumber: "trx-٢٠٢٦-٠٠١" });
    expect(() => parseBackupJson(JSON.stringify(duplicateNumber))).toThrow("رقم عملية مكرر");
  });
});
