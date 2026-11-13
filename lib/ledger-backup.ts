import { Platform } from "react-native";
import { File as ExpoFile, Paths } from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";

import type { LedgerData } from "@/lib/ledger";
import { createBackupJson, MAX_BACKUP_CHARACTERS, parseBackupJson, type BackupPreview } from "@/lib/ledger-backup-format";

export { createBackupJson, parseBackupJson } from "@/lib/ledger-backup-format";
export type { BackupPreview } from "@/lib/ledger-backup-format";

function backupFileName() {
  return `daynledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

export async function exportLedgerBackup(data: LedgerData) {
  const fileName = backupFileName();
  const json = createBackupJson(data);
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    return;
  }
  const file = new ExpoFile(Paths.cache, `${Date.now()}-${fileName}`);
  file.create();
  file.write(json);
  if (!(await Sharing.isAvailableAsync())) throw new Error("المشاركة غير متاحة على هذا الجهاز.");
  await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: "حفظ أو مشاركة نسخة سجل الديون" });
}

export async function pickLedgerBackup(): Promise<BackupPreview | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "application/json", copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  if (asset.size !== undefined && asset.size > MAX_BACKUP_CHARACTERS * 4) throw new Error("حجم الملف أكبر من الحد المسموح.");
  const source = asset.file ? await asset.file.text() : await new ExpoFile(asset.uri).text();
  return { data: parseBackupJson(source), fileName: asset.name };
}
