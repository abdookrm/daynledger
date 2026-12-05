import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BACKUP_FORMAT, BACKUP_VERSION, parseBackupJson } from "@/lib/ledger-backup-format";
import { EMPTY_LEDGER, getPersonBalance, removePersonFromLedger, updateLedgerEntry, type DebtDirection, type EntryKind, type LedgerData, type LedgerEntry, type Person } from "@/lib/ledger";

const LOCAL_STORAGE_KEY = "daynledger.local-ledger.v1";
const USER_STORAGE_PREFIX = "daynledger.user-ledger.v1:";
export type LedgerStorageStatus = "loading" | "saving" | "saved" | "error";
export type LocalLedgerSnapshot = { data: LedgerData; updatedAt: number };

function storageKeyFor(userId: string | null) {
  return userId ? `${USER_STORAGE_PREFIX}${encodeURIComponent(userId)}` : LOCAL_STORAGE_KEY;
}

function parseLocalSnapshot(raw: string): LocalLedgerSnapshot {
  const parsed: unknown = JSON.parse(raw);
  const record = typeof parsed === "object" && parsed !== null ? parsed as Record<string, unknown> : {};
  const candidateData = record.schemaVersion === 1 ? record.data : parsed;
  const syntheticBackup = JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: candidateData,
  });
  const data = parseBackupJson(syntheticBackup);
  const candidateTimestamp = record.schemaVersion === 1 ? record.updatedAt : 0;
  const updatedAt = typeof candidateTimestamp === "number" && Number.isSafeInteger(candidateTimestamp) && candidateTimestamp >= 0 ? candidateTimestamp : 0;
  return { data, updatedAt };
}

export async function readGuestLedgerSnapshot(): Promise<LocalLedgerSnapshot | null> {
  const raw = await AsyncStorage.getItem(LOCAL_STORAGE_KEY);
  if (!raw) return null;
  return parseLocalSnapshot(raw);
}

async function readLatestPreviousUserSnapshot(): Promise<LocalLedgerSnapshot | null> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(USER_STORAGE_PREFIX));
  const snapshots = await Promise.all(keys.map(async (key) => {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    try {
      return parseLocalSnapshot(raw);
    } catch {
      return null;
    }
  }));
  return snapshots.filter((snapshot): snapshot is LocalLedgerSnapshot => snapshot !== null)
    .sort((left, right) => right.updatedAt - left.updatedAt)[0] ?? null;
}

export function useLedger(userId: string | null = null) {
  const storageKey = storageKeyFor(userId);
  const [data, setData] = useState<LedgerData>(EMPTY_LEDGER);
  const [readyState, setReadyState] = useState(false);
  const [storageStatus, setStorageStatus] = useState<LedgerStorageStatus>("loading");
  const [canPersist, setCanPersist] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(0);
  const [legacyLocalSnapshotAvailable, setLegacyLocalSnapshotAvailable] = useState(false);
  const revisionClock = useRef(0);
  const loadedKey = useRef<string | null>(null);
  const writeQueue = useRef(Promise.resolve());
  const writeRevision = useRef(0);
  const ready = readyState && loadedKey.current === storageKey;
  const nextRevision = useCallback(() => {
    const revision = Math.max(Date.now(), revisionClock.current + 1);
    revisionClock.current = revision;
    return revision;
  }, []);

  useEffect(() => {
    let active = true;
    loadedKey.current = null;
    setReadyState(false);
    setCanPersist(false);
    setData(EMPTY_LEDGER);
    setUpdatedAt(0);
    setLegacyLocalSnapshotAvailable(false);
    revisionClock.current = 0;
    setStorageStatus("loading");
    AsyncStorage.getItem(storageKey)
      .then(async (raw) => {
        if (!active) return;
        if (userId === null) {
          const keys = await AsyncStorage.getAllKeys().catch(() => [] as string[]);
          if (active) setLegacyLocalSnapshotAvailable(keys.some((key) => key.startsWith(USER_STORAGE_PREFIX)));
        }
        if (!active) return;
        const snapshot = raw ? parseLocalSnapshot(raw) : { data: EMPTY_LEDGER, updatedAt: 0 };
        setData(snapshot.data);
        setUpdatedAt(snapshot.updatedAt);
        revisionClock.current = snapshot.updatedAt;
        setCanPersist(true);
        loadedKey.current = storageKey;
        setStorageStatus("saved");
      })
      .catch(() => {
        if (active) setStorageStatus("error");
      })
      .finally(() => {
        if (active) setReadyState(true);
      });
    return () => { active = false; };
  }, [storageKey, userId]);

  useEffect(() => {
    if (!ready || !canPersist) return;
    const snapshot = JSON.stringify({ schemaVersion: 1, updatedAt, data });
    const revision = ++writeRevision.current;
    setStorageStatus("saving");
    writeQueue.current = writeQueue.current
      .catch(() => undefined)
      .then(() => AsyncStorage.setItem(storageKey, snapshot))
      .then(() => { if (revision === writeRevision.current) setStorageStatus("saved"); })
      .catch(() => { if (revision === writeRevision.current) setStorageStatus("error"); });
  }, [data, updatedAt, ready, canPersist, storageKey]);

  const addPerson = useCallback((name: string, direction: DebtDirection) => {
    const person: Person = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: name.trim(), direction, createdAt: new Date().toISOString() };
    setUpdatedAt(nextRevision());
    setData((current) => ({ ...current, people: [person, ...current.people] }));
    return person;
  }, [nextRevision]);

  const addEntry = useCallback((personId: string, kind: EntryKind, amount: number, note: string, deviceModel: string, transactionNumber?: string, transferDate?: string, sourceAccountNumber?: string) => {
    const entry: LedgerEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      personId,
      kind,
      amount,
      note: note.trim(),
      occurredAt: new Date().toISOString(),
      deviceModel,
      ...(transactionNumber?.trim() ? { transactionNumber: transactionNumber.trim() } : {}),
      ...(transferDate?.trim() ? { transferDate: transferDate.trim() } : {}),
      ...(sourceAccountNumber?.trim() ? { sourceAccountNumber: sourceAccountNumber.trim() } : {}),
    };
    setUpdatedAt(nextRevision());
    setData((current) => ({ ...current, entries: [entry, ...current.entries] }));
  }, [nextRevision]);

  const deleteEntry = useCallback((entryId: string) => {
    setUpdatedAt(nextRevision());
    setData((current) => ({ ...current, entries: current.entries.filter((entry) => entry.id !== entryId) }));
  }, [nextRevision]);

  const updatePersonName = useCallback((personId: string, name: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setUpdatedAt(nextRevision());
    setData((current) => ({ ...current, people: current.people.map((person) => person.id === personId ? { ...person, name: cleanName } : person) }));
  }, [nextRevision]);

  const updateEntry = useCallback((entryId: string, amount: number, note: string, deviceModel: string) => {
    const modifiedAt = new Date().toISOString();
    setUpdatedAt(nextRevision());
    setData((current) => ({
      ...current,
      entries: current.entries.map((entry) => entry.id === entryId
        ? updateLedgerEntry(entry, amount, note, deviceModel, modifiedAt)
        : entry),
    }));
  }, [nextRevision]);

  const deletePerson = useCallback((personId: string) => {
    setUpdatedAt(nextRevision());
    setData((current) => removePersonFromLedger(current, personId));
  }, [nextRevision]);

  const replaceLedger = useCallback((next: LedgerData, remoteUpdatedAt?: number) => {
    const nextData = { people: [...next.people], entries: [...next.entries] };
    const revision = remoteUpdatedAt ?? nextRevision();
    revisionClock.current = Math.max(revisionClock.current, revision);
    setCanPersist(true);
    setUpdatedAt(revision);
    setData(nextData);
  }, [nextRevision]);

  const importPreviousLocalSnapshot = useCallback(async () => {
    const snapshot = await readLatestPreviousUserSnapshot();
    if (!snapshot) {
      setLegacyLocalSnapshotAvailable(false);
      return false;
    }
    replaceLedger(snapshot.data, snapshot.updatedAt || undefined);
    setLegacyLocalSnapshotAvailable(false);
    return true;
  }, [replaceLedger]);

  const balances = useMemo(() => {
    const result = new Map<string, number>();
    data.people.forEach((person) => result.set(person.id, getPersonBalance(person.id, data.entries)));
    return result;
  }, [data]);

  const totals = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    data.people.forEach((person) => {
      const balance = balances.get(person.id) ?? 0;
      if (person.direction === "receivable") receivable += balance;
      else payable += balance;
    });
    return { receivable, payable, net: receivable - payable };
  }, [data.people, balances]);

  return { ...data, ready, storageKey, updatedAt, storageStatus, legacyLocalSnapshotAvailable, importPreviousLocalSnapshot, balances, totals, addPerson, addEntry, updatePersonName, updateEntry, deleteEntry, deletePerson, replaceLedger };
}
