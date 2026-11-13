import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { EMPTY_LEDGER, getPersonBalance, removePersonFromLedger, updateLedgerEntry, type DebtDirection, type EntryKind, type LedgerData, type LedgerEntry, type Person } from "@/lib/ledger";

const STORAGE_KEY = "daynledger.local-ledger.v1";
export type LedgerStorageStatus = "loading" | "saving" | "saved" | "error";

export function useLedger() {
  const [data, setData] = useState<LedgerData>(EMPTY_LEDGER);
  const [ready, setReady] = useState(false);
  const [storageStatus, setStorageStatus] = useState<LedgerStorageStatus>("loading");
  const [canPersist, setCanPersist] = useState(false);
  const writeQueue = useRef(Promise.resolve());
  const writeRevision = useRef(0);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw && active) {
          const parsed = JSON.parse(raw) as LedgerData;
          if (!Array.isArray(parsed.people) || !Array.isArray(parsed.entries)) throw new Error("سجل محلي غير صالح");
          setData(parsed);
        }
        if (active) setCanPersist(true);
      })
      .catch(() => { if (active) setStorageStatus("error"); })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (ready && canPersist) {
      const snapshot = JSON.stringify(data);
      const revision = ++writeRevision.current;
      setStorageStatus("saving");
      writeQueue.current = writeQueue.current
        .catch(() => undefined)
        .then(() => AsyncStorage.setItem(STORAGE_KEY, snapshot))
        .then(() => { if (revision === writeRevision.current) setStorageStatus("saved"); })
        .catch(() => { if (revision === writeRevision.current) setStorageStatus("error"); });
    }
  }, [data, ready, canPersist]);

  const addPerson = useCallback((name: string, direction: DebtDirection) => {
    const person: Person = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name: name.trim(), direction, createdAt: new Date().toISOString() };
    setData((current) => ({ ...current, people: [person, ...current.people] }));
    return person;
  }, []);

  const addEntry = useCallback((personId: string, kind: EntryKind, amount: number, note: string, deviceModel: string) => {
    const entry: LedgerEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      personId,
      kind,
      amount,
      note: note.trim(),
      occurredAt: new Date().toISOString(),
      deviceModel,
    };
    setData((current) => ({ ...current, entries: [entry, ...current.entries] }));
  }, []);

  const deleteEntry = useCallback((entryId: string) => {
    setData((current) => ({ ...current, entries: current.entries.filter((entry) => entry.id !== entryId) }));
  }, []);

  const updatePersonName = useCallback((personId: string, name: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setData((current) => ({ ...current, people: current.people.map((person) => person.id === personId ? { ...person, name: cleanName } : person) }));
  }, []);

  const updateEntry = useCallback((entryId: string, amount: number, note: string, deviceModel: string) => {
    const updatedAt = new Date().toISOString();
    setData((current) => ({
      ...current,
      entries: current.entries.map((entry) => entry.id === entryId
        ? updateLedgerEntry(entry, amount, note, deviceModel, updatedAt)
        : entry),
    }));
  }, []);

  const deletePerson = useCallback((personId: string) => {
    setData((current) => removePersonFromLedger(current, personId));
  }, []);

  const replaceLedger = useCallback((next: LedgerData) => {
    setCanPersist(true);
    setData({ people: [...next.people], entries: [...next.entries] });
  }, []);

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

  return { ...data, ready, storageStatus, balances, totals, addPerson, addEntry, updatePersonName, updateEntry, deleteEntry, deletePerson, replaceLedger };
}
