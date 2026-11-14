import { useEffect, useRef, useState } from "react";
import { doc, onSnapshot, setDoc, type DocumentReference } from "firebase/firestore";
import type { User } from "firebase/auth";
import * as Network from "expo-network";

import { parseBackupJson, BACKUP_FORMAT, BACKUP_VERSION } from "@/lib/ledger-backup-format";
import { isTransientFirestoreError, retryFirestoreWrite } from "@/lib/firestore-retry";
import type { LedgerData } from "@/lib/ledger";
import { firebaseAuth, firestore } from "@/lib/firebase";
import { readGuestLedgerSnapshot, useLedger } from "@/hooks/use-ledger";

type LedgerController = ReturnType<typeof useLedger>;
export type CloudSyncStatus = "local" | "syncing" | "synced" | "offline" | "error";
type FirestoreLedgerDocument = { schemaVersion: 1; updatedAt: number; data: LedgerData };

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
  const initializedUid = useRef<string | null>(null);
  const lastHandledRevision = useRef(0);
  const enqueueWrite = useRef<((data: LedgerData, revision: number) => void) | null>(null);
  const networkAvailableRef = useRef(true);

  current.current = ledger;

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
      if (approximateDocumentBytes(payload) > 900_000) {
        setStatus("error");
        setError("حجم السجل أكبر من الحد الآمن للمزامنة؛ صدّر نسخة احتياطية وقلّل الحركات.");
        return;
      }

      lastEnqueuedRevision = revision;
      setStatus("syncing");
      setError(null);
      const pendingWrite = writeQueue.catch(() => undefined).then(() => retryFirestoreWrite(() => setDoc(documentRef, payload)));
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
        setError(code === "permission-denied" || code === "unauthenticated"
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

  const ready = !user || !firebaseAuth || !firestore || (initialLoadDone && (initializedUid.current === user.uid || !networkAvailable));
  return { status, error, ready, signedIn: Boolean(user), email: user?.email ?? null, displayName: user?.displayName ?? null };
}
