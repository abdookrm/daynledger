import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
export type ReceiptPhoto = { id: string; personId: string; uri: string; capturedAt: string };
const INDEX_PREFIX = "daynledger.receipt-photos.v1:";
const ROOT_NAME = "daynledger-receipt-photos";
function indexKey(personId: string) { return `${INDEX_PREFIX}${encodeURIComponent(personId)}`; }
function personFolder(personId: string) { return new Directory(new Directory(Paths.document, ROOT_NAME), encodeURIComponent(personId)); }
function parsePhotos(raw: string | null, personId: string): ReceiptPhoto[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const folderUri = personFolder(personId).uri;
    return parsed.filter((value): value is ReceiptPhoto => {
      if (typeof value !== "object" || value === null) return false;
      const item = value as Partial<ReceiptPhoto>;
      return typeof item.id === "string" && item.personId === personId && typeof item.uri === "string" && item.uri.startsWith(folderUri) && typeof item.capturedAt === "string" && Number.isFinite(Date.parse(item.capturedAt));
    });
  } catch { return []; }
}
export async function listReceiptPhotos(personId: string): Promise<ReceiptPhoto[]> {
  if (Platform.OS === "web") return [];
  const raw = await AsyncStorage.getItem(indexKey(personId));
  return parsePhotos(raw, personId).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)).filter((photo) => new File(photo.uri).exists);
}
export async function saveReceiptPhoto(personId: string, sourceUri: string): Promise<ReceiptPhoto> {
  if (Platform.OS === "web") throw new Error("حفظ الصور محلياً متاح في تطبيق الهاتف فقط.");
  if (!sourceUri.startsWith("file://")) throw new Error("تعذر حفظ الصورة من مصدر غير محلي.");
  const folder = personFolder(personId);
  folder.create({ intermediates: true, idempotent: true });
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const destination = new File(folder, `${id}.jpg`);
  await new File(sourceUri).copy(destination);
  const photo: ReceiptPhoto = { id, personId, uri: destination.uri, capturedAt: new Date().toISOString() };
  try {
    const current = await listReceiptPhotos(personId);
    await AsyncStorage.setItem(indexKey(personId), JSON.stringify([photo, ...current]));
  } catch (error) {
    if (destination.exists) destination.delete();
    throw error;
  }
  return photo;
}
export async function restoreReceiptPhoto(photo: ReceiptPhoto): Promise<void> {
  if (Platform.OS === "web") throw new Error("استعادة الصور متاحة في تطبيق الهاتف فقط.");
  const file = new File(photo.uri);
  if (!file.exists) throw new Error("ملف الصورة المستعادة غير موجود.");
  const current = await listReceiptPhotos(photo.personId);
  const withoutDuplicate = current.filter((item) => item.id !== photo.id);
  await AsyncStorage.setItem(indexKey(photo.personId), JSON.stringify([photo, ...withoutDuplicate]));
}
export async function deleteReceiptPhoto(personId: string, photoId: string): Promise<void> {
  const current = await listReceiptPhotos(personId);
  const target = current.find((photo) => photo.id === photoId);
  if (!target) return;
  const file = new File(target.uri);
  if (file.exists) file.delete();
  const remaining = current.filter((photo) => photo.id !== photoId);
  if (remaining.length) await AsyncStorage.setItem(indexKey(personId), JSON.stringify(remaining));
  else await AsyncStorage.removeItem(indexKey(personId));
}
export async function deleteReceiptArchive(personId: string): Promise<void> {
  if (Platform.OS === "web") return;
  const current = await listReceiptPhotos(personId);
  current.forEach((photo) => { const file = new File(photo.uri); if (file.exists) file.delete(); });
  await AsyncStorage.removeItem(indexKey(personId));
  const folder = personFolder(personId);
  if (folder.exists) folder.delete();
}
