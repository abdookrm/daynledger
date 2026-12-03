import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { Platform } from "react-native";

import type { LedgerData } from "@/lib/ledger";
import { createBackupJson, parseBackupJson } from "@/lib/ledger-backup-format";
import { listReceiptPhotos, type ReceiptPhoto } from "@/lib/receipt-archive";

const FORMAT = "daynledger-full-backup";
const PHOTO_ROOT = "daynledger-receipt-photos";
const WEEKLY_ROOT = "daynledger-weekly-backups";
const APP_KEYS = ["daynledger.language.v1", "daynledger.theme"];
const PHOTO_INDEX_PREFIX = "daynledger.receipt-photos.v1:";
type PhotoRecord = { id: string; personId: string; capturedAt: string; path: string };
type Manifest = { format: typeof FORMAT; version: 1; createdAt: string; ledger: string; settings: Record<string, string | null>; photos: PhotoRecord[] };
const stamp = (date: Date) => date.toISOString().replace(/[:.]/g, "-").replace("T", "_").replace(/Z$/, "Z");
const safeName = (value: string) => encodeURIComponent(value).replace(/%/g, "_");
const root = () => new Directory(Paths.document, PHOTO_ROOT);
const personFolder = (personId: string) => new Directory(root(), encodeURIComponent(personId));
const weeklyFolder = () => new Directory(Paths.document, WEEKLY_ROOT);

async function buildFullBackup(data: LedgerData) {
  const createdAt = new Date();
  const zipEntries: Record<string, Uint8Array> = {};
  const peopleIds = [...new Set(data.people.map((person) => person.id))];
  const photos: PhotoRecord[] = [];
  if (Platform.OS !== "web") {
    for (const personId of peopleIds) {
      const records = await listReceiptPhotos(personId);
      for (const photo of records) {
        const path = `photos/${safeName(personId)}/${safeName(photo.id)}.jpg`;
        zipEntries[path] = await new File(photo.uri).bytes();
        photos.push({ id: photo.id, personId, capturedAt: photo.capturedAt, path });
      }
    }
  }
  const settings = Object.fromEntries(await AsyncStorage.multiGet(APP_KEYS));
  const manifest: Manifest = { format: FORMAT, version: 1, createdAt: createdAt.toISOString(), ledger: createBackupJson(data), settings, photos };
  zipEntries["manifest.json"] = strToU8(JSON.stringify(manifest));
  return { fileName: `daynledger-backup-${stamp(createdAt)}.zip`, zipped: zipSync(zipEntries, { level: 1 }) };
}

export async function createLocalFullBackup(data: LedgerData): Promise<{ fileName: string; uri: string }> {
  const { fileName, zipped } = await buildFullBackup(data);
  const folder = weeklyFolder();
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, fileName);
  file.create({ intermediates: true, overwrite: true });
  file.write(zipped);
  if (!file.exists || file.size !== zipped.byteLength) throw new Error("تعذر التحقق من ملف النسخة المحلية.");
  return { fileName, uri: file.uri };
}

export function getLatestLocalFullBackup(): { fileName: string; uri: string } | null {
  const folder = weeklyFolder();
  if (!folder.exists) return null;
  const files = folder.list().filter((entry): entry is File => entry instanceof File && entry.name.endsWith(".zip")).sort((a, b) => b.name.localeCompare(a.name));
  return files[0] ? { fileName: files[0].name, uri: files[0].uri } : null;
}

export function pruneLocalFullBackups(keep = 5): void {
  const folder = weeklyFolder();
  if (!folder.exists) return;
  const files = folder.list().filter((entry): entry is File => entry instanceof File && entry.name.endsWith(".zip")).sort((a, b) => b.name.localeCompare(a.name));
  files.slice(Math.max(0, keep)).forEach((file) => file.delete());
}

export async function shareLocalFullBackup(uri?: string): Promise<void> {
  const latest = uri ? { uri } : getLatestLocalFullBackup();
  if (!latest) throw new Error("لا توجد نسخة أسبوعية محفوظة على هذا الجهاز بعد.");
  if (!(await Sharing.isAvailableAsync())) throw new Error("المشاركة غير متاحة على هذا الجهاز.");
  await Sharing.shareAsync(latest.uri, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: "مشاركة أحدث نسخة أسبوعية من سجل الديون" });
}

export async function exportFullBackup(data: LedgerData): Promise<string> {
  const { fileName, zipped } = await buildFullBackup(data);
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([zipped], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return fileName;
  }
  const file = new File(Paths.cache, `${Date.now()}-${fileName}`);
  file.create();
  file.write(zipped);
  if (!(await Sharing.isAvailableAsync())) throw new Error("المشاركة غير متاحة على هذا الجهاز.");
  await Sharing.shareAsync(file.uri, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: "حفظ نسخة كاملة من سجل الديون" });
  return fileName;
}

function validateManifest(value: unknown): Manifest {
  if (!value || typeof value !== "object") throw new Error("ملف النسخة غير صالح.");
  const m = value as Partial<Manifest>;
  if (m.format !== FORMAT || m.version !== 1 || typeof m.ledger !== "string" || !Array.isArray(m.photos) || !m.settings || typeof m.settings !== "object") throw new Error("صيغة ملف النسخة غير مدعومة أو تالفة.");
  parseBackupJson(m.ledger);
  for (const p of m.photos) {
    if (!p || typeof p.id !== "string" || typeof p.personId !== "string" || typeof p.capturedAt !== "string" || typeof p.path !== "string" || !p.path.startsWith("photos/") || p.path.includes("..")) throw new Error("بيانات صورة غير صالحة داخل النسخة.");
  }
  return m as Manifest;
}

export async function restoreFullBackup(onRestoreLedger: (data: LedgerData, settings: Record<string, string | null>) => void): Promise<{ fileName: string; people: number; entries: number; photos: number; settings: Record<string, string | null> }> {
  const picked = await DocumentPicker.getDocumentAsync({ type: ["application/zip", "application/x-zip-compressed", "application/octet-stream"], copyToCacheDirectory: true, multiple: false });
  if (picked.canceled || !picked.assets[0]) throw new Error("لم يتم اختيار ملف.");
  const asset = picked.assets[0];
  if (asset.size !== undefined && asset.size > 250 * 1024 * 1024) throw new Error("حجم النسخة يتجاوز الحد المسموح (250 ميغابايت).");
  const contents = unzipSync(await new File(asset.uri).bytes());
  const manifestBytes = contents["manifest.json"];
  if (!manifestBytes) throw new Error("لا يحتوي الملف على manifest.json.");
  const manifest = validateManifest(JSON.parse(strFromU8(manifestBytes)));
  const ledger = parseBackupJson(manifest.ledger);
  const staged: { photo: ReceiptPhoto; bytes: Uint8Array; target: File }[] = [];
  for (const record of manifest.photos) {
    const bytes = contents[record.path];
    if (!bytes) throw new Error(`ملف صورة مفقود داخل النسخة: ${record.path}`);
    const folder = personFolder(record.personId);
    folder.create({ intermediates: true, idempotent: true });
    const target = new File(folder, `restore-${Date.now()}-${safeName(record.id)}.jpg`);
    staged.push({ photo: { id: record.id, personId: record.personId, uri: target.uri, capturedAt: record.capturedAt }, bytes, target });
  }
  // Stage and verify every image before changing indexes or the ledger.
  for (const item of staged) item.target.write(item.bytes);
  if (staged.some((item) => !item.target.exists || item.target.size !== item.bytes.byteLength)) throw new Error("تعذر تجهيز إحدى صور النسخة على الجهاز.");

  const allKeys = await AsyncStorage.getAllKeys();
  const oldPhotoKeys = allKeys.filter((key) => key.startsWith(PHOTO_INDEX_PREFIX));
  const oldPhotoPairs = await AsyncStorage.multiGet(oldPhotoKeys);
  const oldSettings = await AsyncStorage.multiGet(APP_KEYS);
  const grouped = new Map<string, ReceiptPhoto[]>();
  for (const item of staged) grouped.set(item.photo.personId, [...(grouped.get(item.photo.personId) ?? []), item.photo]);
  const photoPairs: [string, string][] = [...grouped].map(([personId, records]) => [`${PHOTO_INDEX_PREFIX}${encodeURIComponent(personId)}`, JSON.stringify(records)]);
  const settingsPairs: [string, string][] = APP_KEYS.flatMap((key) => typeof manifest.settings[key] === "string" ? [[key, manifest.settings[key] as string]] : []);
  const missingSettings = APP_KEYS.filter((key) => typeof manifest.settings[key] !== "string");
  const newPhotoKeys = new Set(photoPairs.map(([key]) => key));
  const restoreOldIndexes = async () => {
    const oldMap = new Map(oldPhotoPairs.filter((pair): pair is [string, string] => pair[1] !== null));
    const originalSettings = new Map(oldSettings.filter((pair): pair is [string, string] => pair[1] !== null));
    const current = await AsyncStorage.getAllKeys();
    const keysToRemove = current.filter((key) => key.startsWith(PHOTO_INDEX_PREFIX) && !oldMap.has(key));
    await AsyncStorage.multiRemove([...keysToRemove, ...APP_KEYS.filter((key) => !originalSettings.has(key))]).catch(() => undefined);
    if (oldMap.size) await AsyncStorage.multiSet([...oldMap]).catch(() => undefined);
    if (originalSettings.size) await AsyncStorage.multiSet([...originalSettings]).catch(() => undefined);
  };
  try {
    if (photoPairs.length) await AsyncStorage.multiSet(photoPairs);
    if (settingsPairs.length) await AsyncStorage.multiSet(settingsPairs);
    const writtenPhotos = photoPairs.length ? await AsyncStorage.multiGet(photoPairs.map(([key]) => key)) : [];
    const writtenSettings = settingsPairs.length ? await AsyncStorage.multiGet(settingsPairs.map(([key]) => key)) : [];
    if (writtenPhotos.some((pair, index) => pair[1] !== photoPairs[index][1]) || writtenSettings.some((pair, index) => pair[1] !== settingsPairs[index][1])) throw new Error("تعذر التحقق من مؤشرات الصور أو الإعدادات بعد كتابتها.");
    await AsyncStorage.multiRemove(oldPhotoKeys.filter((key) => !newPhotoKeys.has(key)));
    if (missingSettings.length) await AsyncStorage.multiRemove(missingSettings);
  } catch (error) {
    await restoreOldIndexes();
    throw error;
  }
  onRestoreLedger(ledger, manifest.settings);
  return { fileName: asset.name, people: ledger.people.length, entries: ledger.entries.length, photos: staged.length, settings: manifest.settings };
}
