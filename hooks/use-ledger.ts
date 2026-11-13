import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useState } from "react";

import { EMPTY_LEDGER, getPersonBalance, type DebtDirection, type EntryKind, type LedgerData, type LedgerEntry, type Person } from "@/lib/ledger";

const STORAGE_KEY = "daynledger.local-ledger.v1";

export function useLedger() {
  const [data, setData] = useState<LedgerData>(EMPTY_LEDGER);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw && active) {
          const parsed = JSON.parse(raw) as LedgerData;
          if (Array.isArray(parsed.people) && Array.isArray(parsed.entries)) setData(parsed);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => undefined);
  }, [data, ready]);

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

  return { ...data, ready, balances, totals, addPerson, addEntry, deleteEntry };
}
