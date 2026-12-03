import AsyncStorage from "@react-native-async-storage/async-storage";
import * as BackgroundTask from "expo-background-task";
import { refreshAsync } from "expo-auth-session";
import { Directory, File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { createLocalFullBackup, pruneLocalFullBackups, shareLocalFullBackup } from "@/lib/full-backup";
import { prepareDriveWorkspace, pruneScheduledBackups, uploadScheduledBackup } from "@/lib/google-drive";
import { readGuestLedgerSnapshot } from "@/hooks/use-ledger";

export const WEEKLY_BACKUP_TASK = "daynledger-weekly-full-backup";
const STATE_KEY = "daynledger.weekly-backup.state.v1";
const TOKEN_KEY = "daynledger.google-drive.tokens.v1";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const KEEP_COUNT = 5;
const DRIVE_DISCOVERY = { authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth", tokenEndpoint: "https://oauth2.googleapis.com/token", revocationEndpoint: "https://oauth2.googleapis.com/revoke" };
type SavedTokens = { refreshToken: string; accessToken?: string; expiresAt?: number; clientId: string; email?: string };
export type WeeklyBackupState = { lastLocalAt: number | null; lastLocalName: string | null; lastDriveAt: number | null; state: "never" | "local" | "synced" | "error"; error?: string };
const EMPTY_STATE: WeeklyBackupState = { lastLocalAt: null, lastLocalName: null, lastDriveAt: null, state: "never" };

async function readState(): Promise<WeeklyBackupState> {
  const raw = await AsyncStorage.getItem(STATE_KEY);
  if (!raw) return EMPTY_STATE;
  try {
    const parsed = JSON.parse(raw) as Partial<WeeklyBackupState>;
    return {
      lastLocalAt: typeof parsed.lastLocalAt === "number" ? parsed.lastLocalAt : null,
      lastLocalName: typeof parsed.lastLocalName === "string" ? parsed.lastLocalName : null,
      lastDriveAt: typeof parsed.lastDriveAt === "number" ? parsed.lastDriveAt : null,
      state: parsed.state === "local" || parsed.state === "synced" || parsed.state === "error" ? parsed.state : "never",
      ...(typeof parsed.error === "string" ? { error: parsed.error } : {}),
    };
  } catch {
    return EMPTY_STATE;
  }
}
async function writeState(value: WeeklyBackupState) {
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify(value));
}
async function getDriveToken(): Promise<string | null> {
  const raw = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!raw) return null;
  const saved = JSON.parse(raw) as SavedTokens;
  if (!saved.refreshToken || !saved.clientId) return null;
  if (saved.accessToken && (saved.expiresAt ?? 0) > Date.now() + 60_000) return saved.accessToken;
  const renewed = await refreshAsync({ clientId: saved.clientId, refreshToken: saved.refreshToken }, DRIVE_DISCOVERY);
  if (!renewed.accessToken) throw new Error("لم يرجع Drive رمز وصول صالحاً.");
  const next: SavedTokens = { ...saved, accessToken: renewed.accessToken, expiresAt: Date.now() + (renewed.expiresIn ?? 3600) * 1000 };
  await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(next));
  return renewed.accessToken;
}

async function performWeeklyBackup(forceNewLocal: boolean): Promise<WeeklyBackupState> {
  let current = await readState();
  const due = !current.lastLocalAt || Date.now() - current.lastLocalAt >= WEEK_MS;
  if (forceNewLocal || due || !current.lastLocalName) {
    const snapshot = await readGuestLedgerSnapshot();
    if (!snapshot) throw new Error("لا يوجد دفتر محلي محفوظ لإنشاء النسخة الأسبوعية.");
    const saved = await createLocalFullBackup(snapshot.data);
    current = { ...current, lastLocalAt: Date.now(), lastLocalName: saved.fileName, state: "local", error: undefined };
    await writeState(current);
    pruneLocalFullBackups(KEEP_COUNT);
  }

  try {
    const token = await getDriveToken();
    if (!token) {
      current = { ...current, state: "local", error: undefined };
      await writeState(current);
      return current;
    }
    if (!current.lastLocalName) throw new Error("ملف النسخة المحلية غير موجود.");
    const file = new File(new Directory(Paths.document, "daynledger-weekly-backups"), current.lastLocalName);
    if (!file.exists) throw new Error("ملف النسخة الأسبوعية غير موجود على الجهاز.");
    const workspace = await prepareDriveWorkspace(token);
    await uploadScheduledBackup(token, workspace, current.lastLocalName, await file.bytes());
    await pruneScheduledBackups(token, workspace, KEEP_COUNT);
    current = { ...current, lastDriveAt: Date.now(), state: "synced", error: undefined };
    await writeState(current);
    return current;
  } catch (error) {
    current = { ...current, state: "error", error: error instanceof Error ? error.message : "تعذر رفع النسخة إلى Drive." };
    await writeState(current);
    throw error;
  }
}

TaskManager.defineTask(WEEKLY_BACKUP_TASK, async () => {
  if (Platform.OS === "web") return BackgroundTask.BackgroundTaskResult.Success;
  try {
    await performWeeklyBackup(false);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerWeeklyBackupTask(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false;
  await BackgroundTask.registerTaskAsync(WEEKLY_BACKUP_TASK, { minimumInterval: 7 * 24 * 60 });
  return TaskManager.isTaskRegisteredAsync(WEEKLY_BACKUP_TASK);
}

export async function runWeeklyBackupIfDue(): Promise<WeeklyBackupState> {
  if (Platform.OS === "web") return readState();
  const state = await readState();
  const localDue = !state.lastLocalAt || Date.now() - state.lastLocalAt >= WEEK_MS;
  const cloudPending = state.state === "error" && Boolean(state.lastLocalName && (!state.lastDriveAt || state.lastDriveAt < (state.lastLocalAt ?? 0)));
  if (!localDue && !cloudPending) return state;
  return performWeeklyBackup(false);
}

export async function syncWeeklyBackupToDrive(): Promise<WeeklyBackupState> {
  if (Platform.OS === "web") return readState();
  return performWeeklyBackup(false);
}

export async function createWeeklyBackupNow(): Promise<WeeklyBackupState> {
  if (Platform.OS === "web") throw new Error("النسخ الأسبوعي التلقائي متاح في تطبيق الهاتف فقط.");
  try {
    return await performWeeklyBackup(true);
  } catch (error) {
    const state = await readState();
    if (state.lastLocalName) return state;
    throw error;
  }
}

export async function getWeeklyBackupState(): Promise<WeeklyBackupState> {
  return readState();
}

export async function shareLatestWeeklyBackup(): Promise<void> {
  const state = await readState();
  if (state.lastLocalName) {
    const file = new File(new Directory(Paths.document, "daynledger-weekly-backups"), state.lastLocalName);
    if (file.exists) return shareLocalFullBackup(file.uri);
  }
  return shareLocalFullBackup();
}
