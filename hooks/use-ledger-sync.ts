import { useEffect, useRef, useState } from "react";
import { doc, onSnapshot, runTransaction, type DocumentReference } from "firebase/firestore";
import type { User } from "firebase/auth";
import * as Network from "expo-network";

import { parseBackupJson, BACKUP_FORMAT, BACKUP_VERSION } from "@/lib/ledger-backup-format";
import { isTransientFirestoreError, retryFirestoreWrite } from "@/lib/firestore-retry";
import type { EntryKind, LedgerData, LedgerEntry } from "@/lib/ledger";
import { firebaseAuth, firestore } from "@/lib/firebase";
import { readGuestLedgerSnapshot, useLedger } from "@/hooks/use-ledger";
import { DuplicateTransactionError, findDuplicateTransaction } from "@/lib/transaction-receipts";
import { transactionIndexId } from "@/lib/transaction-index";
import { transactionReservationBatches } from "@/lib/transaction-sync";

type LedgerController = ReturnType<typeof useLedger>;
export type CloudSyncStatus = "local" | "syncing" | "synced" | "offline" | "error";
type FirestoreLedgerDocument = { schemaVersion: 1; updatedAt: number; data: LedgerData };
export type ReceiptEntryInput = { personId: string; kind: EntryKind; amount: number; note: string; deviceModel: string; transactionNumber: string; transferDate?: string; sourceAccountNumber?: string };

function parseFirestoreData(value: unknown): LedgerData {
  const synthetic = JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: value,
  });
  return parseBackupJson(synthetic);
}

function approximateDocumentBytes(value: unknown) {
  return JSON.stringify(value).length * 3;
}

export function useLedgerSync(user: User | null, ledger: LedgerController) {
  const [status, setStatus] = useState<CloudSyncStatus>("local");
  const [error, setError] = useState<string | null>(null);
  const [networkAvailable, setNetworkAvailable] = useState(true);
  const [initialLoadDone, setInitialLoadDone] = useState(true);
  const current = useRef(ledger);
  const statusRef = useRef(status);
  const initializedUid = useRef<string | null>(null);
  const lastHandledRevision = useRef(0);
  const enqueueWrite = useRef<((data: LedgerData, revision: number) => void) | null>(null);
  const appendReceipt = useRef<((input: ReceiptEntryInput) => Promise<LedgerEntry>) | null>(null);
  const networkAvailableRef = useRef(true);

  current.current = ledger;
  statusRef.current = status;

  useEffect(() => {
    let active = true;
    const updateNetwork = (state: Pick<Awaited<ReturnType<typeof Network.getNetworkStateAsync>>, "isConnected" | "isInternetReachable">) => {
      const available = state.isConnected === true && state.isInternetReachable !== false;
      networkAvailableRef.current = available;
      if (active) setNetworkAvailable(available);
    };
    void Network.getNetworkStateAsync().then(updateNetwork).catch(() => undefined);
    const subscription = Network.addNetworkStateListener(updateNetwork);
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid || !firebaseAuth || !firestore || !ledger.ready) {
      initializedUid.current = null;
      enqueueWrite.current = null;
      appendReceipt.current = null;
      setStatus("local");
      setError(null);
      if (!uid || !firebaseAuth || !firestore) setInitialLoadDone(true);
      return;
    }

    let active = true;
    let writeQueue = Promise.resolve();
    let lastEnqueuedRevision = 0;
    let consecutiveFailures = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryTimerRevision = 0;
    const documentRef: DocumentReference = doc(firestore, "users", uid, "ledgers", "primary");
    const database = firestore;
    initializedUid.current = null;
    lastHandledRevision.current = 0;
    setInitialLoadDone(false);
    setStatus("syncing");
    setError(null);

    const push = (data: LedgerData, revision: number) => {
      if (!networkAvailableRef.current) {
        setStatus("offline");
        return;
      }
      if (revision <= lastHandledRevision.current || revision <= lastEnqueuedRevision) return;
      const payload: FirestoreLedgerDocument = { schemaVersion: 1, updatedAt: Math.max(1, revision), data };
      let reservationBatches: ReturnType<typeof transactionReservationBatches>;
      try {
        reservationBatches = transactionReservationBatches(data.entries);
      } catch {
        setStatus("error");
        setError("يوجد رقم عملية مكرر داخل السجل المحلي؛ لم تتم مزامنة هذه التغييرات.");
        return;
      }
      if (approximateDocumentBytes(payload) > 900_000) {
        setStatus("error");
        setError("حجم السجل أكبر من الحد الآمن للمزامنة؛ صدّر نسخة احتياطية وقلّل الحركات.");
        return;
      }

      lastEnqueuedRevision = revision;
      setStatus("syncing");
      setError(null);
      const pendingWrite = writeQueue.catch(() => undefined).then(async () => {
        const reservationEntries = reservationBatches.flat();
        const indexedEntries = await Promise.all(reservationEntries.map(async (entry) => ({
          entry,
          reference: doc(database, "users", uid, "transactionIds", await transactionIndexId(entry.transactionNumber)),
        })));
        const indexedEntriesById = new Map(indexedEntries.map((item) => [item.entry.id, item]));

        if (indexedEntries.length <= 499) {
          return retryFirestoreWrite(() => runTransaction(database, async (transaction) => {
            const [ledgerSnapshot, reservationSnapshots] = await Promise.all([
              transaction.get(documentRef),
              Promise.all(indexedEntries.map(({ reference }) => transaction.get(reference))),
            ]);

            if (ledgerSnapshot.exists()) {
              const remote = ledgerSnapshot.data();
              if (remote.schemaVersion !== 1 || typeof remote.updatedAt !== "number" || !Number.isSafeInteger(remote.updatedAt) || remote.updatedAt < 0) {
                throw new Error("invalid-cloud-ledger");
              }
              const remoteData = parseFirestoreData(remote.data);
              for (const { entry } of indexedEntries) {
                const duplicate = findDuplicateTransaction(remoteData.entries, entry.transactionNumber);
                if (duplicate && duplicate.id !== entry.id) throw new Error("duplicate-transaction");
              }
            }

            for (let index = 0; index < indexedEntries.length; index += 1) {
              const { entry, reference } = indexedEntries[index];
              const reservation = reservationSnapshots[index];
              if (reservation.exists()) {
                if (reservation.data().entryId !== entry.id) throw new Error("duplicate-transaction");
              } else {
                transaction.set(reference, {
                  transactionNumber: entry.transactionNumber,
                  entryId: entry.id,
                  personId: entry.personId,
                  createdAt: entry.occurredAt,
                });
              }
            }

            transaction.set(documentRef, payload);
          }));
        }

        for (const batch of reservationBatches) {
          const batchEntries = batch.map((entry) => {
            const indexed = indexedEntriesById.get(entry.id);
            if (!indexed) throw new Error("missing-transaction-index");
            return indexed;
          });
          await retryFirestoreWrite(() => runTransaction(database, async (transaction) => {
            const [ledgerSnapshot, reservationSnapshots] = await Promise.all([
              transaction.get(documentRef),
              Promise.all(batchEntries.map(({ reference }) => transaction.get(reference))),
            ]);

            if (ledgerSnapshot.exists()) {
              const remote = ledgerSnapshot.data();
              if (remote.schemaVersion !== 1 || typeof remote.updatedAt !== "number" || !Number.isSafeInteger(remote.updatedAt) || remote.updatedAt < 0) {
                throw new Error("invalid-cloud-ledger");
              }
              const remoteData = parseFirestoreData(remote.data);
              for (const { entry } of batchEntries) {
                const duplicate = findDuplicateTransaction(remoteData.entries, entry.transactionNumber);
                if (duplicate && duplicate.id !== entry.id) throw new Error("duplicate-transaction");
              }
            }

            for (let index = 0; index < batchEntries.length; index += 1) {
              const { entry, reference } = batchEntries[index];
              const reservation = reservationSnapshots[index];
              if (reservation.exists()) {
                if (reservation.data().entryId !== entry.id) throw new Error("duplicate-transaction");
              } else {
                transaction.set(reference, {
                  transactionNumber: entry.transactionNumber,
                  entryId: entry.id,
                  personId: entry.personId,
                  createdAt: entry.occurredAt,
                });
              }
            }
          }));
        }

        return retryFirestoreWrite(() => runTransaction(database, async (transaction) => {
          const ledgerSnapshot = await transaction.get(documentRef);
          if (ledgerSnapshot.exists()) {
            const remote = ledgerSnapshot.data();
            if (remote.schemaVersion !== 1 || typeof remote.updatedAt !== "number" || !Number.isSafeInteger(remote.updatedAt) || remote.updatedAt < 0) {
              throw new Error("invalid-cloud-ledger");
            }
            const remoteData = parseFirestoreData(remote.data);
            for (const { entry } of indexedEntries) {
              const duplicate = findDuplicateTransaction(remoteData.entries, entry.transactionNumber);
              if (duplicate && duplicate.id !== entry.id) throw new Error("duplicate-transaction");
            }
          }
          transaction.set(documentRef, payload);
        }));
      });
      writeQueue = pendingWrite;
      void pendingWrite.then(() => {
        if (!active) return;
        lastHandledRevision.current = Math.max(lastHandledRevision.current, revision);
        consecutiveFailures = 0;
        if (retryTimer && revision >= retryTimerRevision) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        if (current.current.updatedAt <= revision) setStatus("synced");
      }).catch((writeError: unknown) => {
        if (!active) return;
        if (lastEnqueuedRevision === revision) lastEnqueuedRevision = lastHandledRevision.current;
        const transient = isTransientFirestoreError(writeError);
        const code = (writeError as { code?: string }).code;
        setStatus(transient ? "offline" : "error");
        setError(code === "duplicate-transaction"
          ? "رُفضت المزامنة لأن رقم عملية موجوداً في سجل آخر على هذا الحساب. راجع سجل الحركات قبل المتابعة."
          : code === "permission-denied" || code === "unauthenticated"
          ? "رفضت قواعد Firestore الكتابة لهذا الحساب؛ تحقق من نشر firestore.rules وتفعيل Google في Firebase."
          : "تعذرت مزامنة السجل الآن؛ ستبقى بياناتك محفوظة محلياً وتُعاد المحاولة تلقائياً.");
        if (transient) {
          const retryDelay = Math.min(60_000, 2_000 * (2 ** Math.min(consecutiveFailures, 5)));
          consecutiveFailures += 1;
          if (retryTimer) clearTimeout(retryTimer);
          retryTimerRevision = revision;
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (!active || !networkAvailableRef.current || current.current.updatedAt !== revision || lastHandledRevision.current >= revision) return;
            push(data, revision);
          }, retryDelay);
        }
      });
    };
    enqueueWrite.current = push;

    appendReceipt.current = async (input) => {
      if (!active || statusRef.current !== "synced" || !networkAvailableRef.current) throw new Error("cloud-not-synced");
      const local = current.current;
      const localDuplicate = findDuplicateTransaction(local.entries, input.transactionNumber);
      if (localDuplicate) throw new DuplicateTransactionError(localDuplicate.personId);
      const indexId = await transactionIndexId(input.transactionNumber);
      const indexRef = doc(database, "users", uid, "transactionIds", indexId);
      const occurredAt = new Date().toISOString();
      const entry: LedgerEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        personId: input.personId,
        kind: input.kind,
        amount: input.amount,
        note: input.note.trim(),
        occurredAt,
        deviceModel: input.deviceModel,
        transactionNumber: input.transactionNumber.trim(),
        ...(input.transferDate?.trim() ? { transferDate: input.transferDate.trim() } : {}),
        ...(input.sourceAccountNumber?.trim() ? { sourceAccountNumber: input.sourceAccountNumber.trim() } : {}),
      };
      const committed = await runTransaction(database, async (transaction) => {
        const [reservation, ledgerSnapshot] = await Promise.all([
          transaction.get(indexRef),
          transaction.get(documentRef),
        ]);
        if (reservation.exists()) throw new DuplicateTransactionError(reservation.data().personId);

        let baseData: LedgerData;
        let baseRevision = 0;
        if (ledgerSnapshot.exists()) {
          const remote = ledgerSnapshot.data();
          if (remote.schemaVersion !== 1 || typeof remote.updatedAt !== "number" || !Number.isSafeInteger(remote.updatedAt) || remote.updatedAt < 0) {
            throw new Error("invalid-cloud-ledger");
          }
          baseData = parseFirestoreData(remote.data);
          baseRevision = remote.updatedAt;
          const duplicate = findDuplicateTransaction(baseData.entries, input.transactionNumber);
          if (duplicate) throw new DuplicateTransactionError(duplicate.personId);
        } else {
          baseData = { people: local.people, entries: local.entries };
          baseRevision = local.updatedAt;
        }

        if (!baseData.people.some((person) => person.id === input.personId)) throw new Error("person-not-found");
        const nextData: LedgerData = { people: baseData.people, entries: [entry, ...baseData.entries] };
        const revision = Math.max(Date.now(), baseRevision + 1, local.updatedAt + 1);
        const payload: FirestoreLedgerDocument = { schemaVersion: 1, updatedAt: revision, data: nextData };
        if (approximateDocumentBytes(payload) > 900_000) throw new Error("ledger-too-large");
        transaction.set(documentRef, payload);
        transaction.set(indexRef, { transactionNumber: input.transactionNumber.trim(), entryId: entry.id, personId: input.personId, createdAt: occurredAt });
        return { data: nextData, revision };
      });

      if (active) {
        lastHandledRevision.current = Math.max(lastHandledRevision.current, committed.revision);
        local.replaceLedger(committed.data, committed.revision);
        setError(null);
        setStatus("synced");
      }
      return entry;
    };

    const unsubscribe = onSnapshot(documentRef, { includeMetadataChanges: true }, (snapshot) => {
      if (!active) return;
      if (snapshot.metadata.fromCache) {
        setStatus("offline");
        if (!snapshot.exists()) return;
        return;
      }
      if (snapshot.metadata.hasPendingWrites) {
        setStatus("syncing");
        return;
      }

      if (!snapshot.exists()) {
        if (current.current.storageStatus === "error") {
          initializedUid.current = uid;
          setInitialLoadDone(true);
          setStatus("error");
          setError("تعذرت قراءة النسخة المحلية؛ لم تُنشأ نسخة سحابية فارغة لتفادي فقد البيانات.");
          return;
        }
        void (async () => {
          const source = current.current;
          let data = { people: source.people, entries: source.entries };
          let revision = source.updatedAt;
          const isEmpty = data.people.length === 0 && data.entries.length === 0;
          if (isEmpty) {
            try {
              const guest = await readGuestLedgerSnapshot();
              const latest = current.current;
              const changedDuringRead = latest.updatedAt !== source.updatedAt || latest.people.length > 0 || latest.entries.length > 0;
              if (changedDuringRead) {
                data = { people: latest.people, entries: latest.entries };
                revision = latest.updatedAt;
              } else if (guest && (guest.data.people.length > 0 || guest.data.entries.length > 0)) {
                revision = guest.updatedAt || Date.now();
                data = guest.data;
                source.replaceLedger(guest.data, revision);
              }
            } catch {
              initializedUid.current = uid;
              setInitialLoadDone(true);
              setError("تعذرت قراءة السجل المحلي القديم؛ صدّر نسخة احتياطية قبل متابعة الربط.");
              setStatus("error");
              return;
            }
          }
          initializedUid.current = uid;
          setInitialLoadDone(true);
          const effectiveRevision = revision || Date.now();
          if (effectiveRevision !== revision) source.replaceLedger(data, effectiveRevision);
          push(data, effectiveRevision);
        })();
        return;
      }

      try {
        const cloudDocument = snapshot.data();
        if (cloudDocument.schemaVersion !== 1 || typeof cloudDocument.updatedAt !== "number" || !Number.isSafeInteger(cloudDocument.updatedAt) || cloudDocument.updatedAt < 0) {
          throw new Error("صيغة مستند Firestore غير مدعومة.");
        }
        const remoteData = parseFirestoreData(cloudDocument.data);
        const local = current.current;
        const localIsEmpty = local.people.length === 0 && local.entries.length === 0;
        const remoteRevision = cloudDocument.updatedAt;
        const remoteIsNewer = localIsEmpty || remoteRevision >= local.updatedAt;
        initializedUid.current = uid;
        setInitialLoadDone(true);
        if (remoteIsNewer) {
          const remotePayload = JSON.stringify(remoteData);
          const localPayload = JSON.stringify({ people: local.people, entries: local.entries });
          lastHandledRevision.current = Math.max(lastHandledRevision.current, remoteRevision);
          lastEnqueuedRevision = Math.max(lastEnqueuedRevision, remoteRevision);
          if (remotePayload !== localPayload || local.updatedAt !== remoteRevision) local.replaceLedger(remoteData, remoteRevision);
          setStatus("synced");
          setError(null);
        } else {
          push({ people: local.people, entries: local.entries }, local.updatedAt);
        }
      } catch {
        initializedUid.current = uid;
        setInitialLoadDone(true);
        setStatus("error");
        setError("تعذر قراءة بيانات Firestore؛ لم تُستبدل بيانات الجهاز المحلية.");
      }
    }, (listenerError) => {
      if (!active) return;
      initializedUid.current = uid;
      setInitialLoadDone(true);
      const permissionFailure = listenerError.code === "permission-denied" || listenerError.code === "unauthenticated";
      setStatus(permissionFailure ? "error" : "offline");
      setError(permissionFailure
        ? "رفضت قواعد Firestore قراءة سجل هذا الحساب؛ تحقق من نشر firestore.rules وتفعيل Google في Firebase."
        : "تعذر الاتصال بـFirestore حالياً. سيستمر السجل محلياً وتُستأنف المحاولة عند عودة الاتصال.");
    });

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      unsubscribe();
      if (enqueueWrite.current === push) enqueueWrite.current = null;
      appendReceipt.current = null;
      initializedUid.current = null;
    };
  }, [user?.uid, ledger.ready]);

  useEffect(() => {
    if (user && !networkAvailable) {
      setInitialLoadDone(true);
      setStatus("offline");
    }
  }, [user?.uid, networkAvailable]);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid || initializedUid.current !== uid || !ledger.ready || !enqueueWrite.current || !networkAvailable) return;
    if (ledger.updatedAt <= lastHandledRevision.current) return;
    enqueueWrite.current({ people: ledger.people, entries: ledger.entries }, ledger.updatedAt);
  }, [user?.uid, ledger.ready, ledger.updatedAt, ledger.people, ledger.entries, networkAvailable]);

  const addReceiptEntry = async (input: ReceiptEntryInput) => {
    if (!user?.uid || !firestore || !appendReceipt.current) throw new Error("cloud-not-synced");
    return appendReceipt.current(input);
  };
  const ready = !user || !firebaseAuth || !firestore || (initialLoadDone && (initializedUid.current === user.uid || !networkAvailable));
  return { status, error, ready, signedIn: Boolean(user), email: user?.email ?? null, displayName: user?.displayName ?? null, addReceiptEntry };
}
