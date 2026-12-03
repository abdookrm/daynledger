import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import { createWeeklyBackupNow, getWeeklyBackupState, registerWeeklyBackupTask, runWeeklyBackupIfDue, shareLatestWeeklyBackup, syncWeeklyBackupToDrive, type WeeklyBackupState } from "@/lib/weekly-backup";

export function useWeeklyBackup(driveConnected = false) {
  const [state, setState] = useState<WeeklyBackupState>({ lastLocalAt: null, lastLocalName: null, lastDriveAt: null, state: "never" });
  const [busy, setBusy] = useState(false);
  const initializing = useRef(false);
  const refreshStatus = useCallback(async () => setState(await getWeeklyBackupState()), []);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      if (initializing.current) return;
      initializing.current = true;
      try {
        if (Platform.OS !== "web") {
          await registerWeeklyBackupTask();
          await runWeeklyBackupIfDue();
        }
      } catch {
        // Status remains visible as local/error; a later foreground or background run may retry.
      } finally {
        initializing.current = false;
      }
      if (active) await refreshStatus();
    };
    void initialize();
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (active && nextState === "active") void initialize();
    });
    return () => { active = false; subscription.remove(); };
  }, [refreshStatus]);

  useEffect(() => {
    if (!driveConnected || Platform.OS === "web") return;
    let active = true;
    void syncWeeklyBackupToDrive().catch(() => undefined).finally(() => { if (active) void refreshStatus(); });
    return () => { active = false; };
  }, [driveConnected, refreshStatus]);

  const createNow = useCallback(async () => {
    setBusy(true);
    try {
      const next = await createWeeklyBackupNow();
      setState(next);
      return next;
    } catch (error) {
      await refreshStatus();
      throw error;
    } finally {
      setBusy(false);
    }
  }, []);
  const shareLatest = useCallback(async () => shareLatestWeeklyBackup(), []);
  return { state, busy, createNow, shareLatest, refreshStatus };
}
