import { Directory, File, Paths } from "expo-file-system";
import { BACKUP_FORMAT, BACKUP_VERSION, createBackupJson, parseBackupJson } from "@/lib/ledger-backup-format";
import type { LedgerData } from "@/lib/ledger";
import type { ReceiptPhoto } from "@/lib/receipt-archive";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DATA_FOLDER = "سجل الديون - البيانات";
const PHOTOS_FOLDER = "سجل الديون - الصور";
const BACKUPS_FOLDER = "سجل الديون - النسخ الأسبوعية";
const DATA_FILE = "daynledger-ledger.json";
export type DriveWorkspace = { dataFolderId: string; photosFolderId: string; backupsFolderId: string; ledgerFileId: string | null };
type DriveFile = { id: string; name: string; mimeType?: string; modifiedTime?: string; appProperties?: Record<string, string> };
export type DriveLedgerSnapshot = { data: LedgerData; updatedAt: number };

async function request<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith("https://") ? path : `${DRIVE_API}${path}`;
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`drive-http-${response.status}${body ? `:${body.slice(0, 220)}` : ""}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
async function findFiles(token: string, query: string, fields = "files(id,name,mimeType,modifiedTime,appProperties)") {
  const params = new URLSearchParams({ q: query, fields, pageSize: "100", spaces: "drive", orderBy: "name" });
  const result = await request<{ files?: DriveFile[] }>(token, `/files?${params.toString()}`);
  return result.files ?? [];
}
function quoteQuery(value: string) { return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'"); }
async function createFolder(token: string, name: string, parentId = "root") {
  const result = await request<DriveFile>(token, "/files?fields=id,name,mimeType", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
  });
  return result.id;
}
async function findOrCreateFolder(token: string, name: string, parentId = "root") {
  const found = await findFiles(token, `name='${quoteQuery(name)}' and mimeType='${FOLDER_MIME}' and '${parentId}' in parents and trashed=false`);
  return found[0]?.id ?? createFolder(token, name, parentId);
}
export async function prepareDriveWorkspace(token: string): Promise<DriveWorkspace> {
  const [dataFolderId, photosFolderId] = await Promise.all([findOrCreateFolder(token, DATA_FOLDER), findOrCreateFolder(token, PHOTOS_FOLDER)]);
  const backupsFolderId = await findOrCreateFolder(token, BACKUPS_FOLDER, dataFolderId);
  const files = await findFiles(token, `'${dataFolderId}' in parents and name='${DATA_FILE}' and trashed=false`);
  return { dataFolderId, photosFolderId, backupsFolderId, ledgerFileId: files[0]?.id ?? null };
}
function encodeMultipart(metadata: unknown, content: string | Uint8Array, mimeType: string) {
  const boundary = `daynledger_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  const prefix = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`;
  const suffix = `\r\n--${boundary}--`;
  const binary = content instanceof Uint8Array ? content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength) as ArrayBuffer : content;
  const body = new Blob([prefix, binary, suffix]);
  return { boundary, body };
}
async function createMultipartFile(token: string, metadata: Record<string, unknown>, content: string | Uint8Array, mimeType: string) {
  const { boundary, body } = encodeMultipart(metadata, content, mimeType);
  return request<DriveFile>(token, "/files?uploadType=multipart&fields=id,name,mimeType,appProperties", {
    method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body,
  });
}
async function getMedia(token: string, fileId: string) {
  const response = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`drive-download-${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}
async function downloadLedger(token: string, fileId: string): Promise<DriveLedgerSnapshot> {
  const bytes = await getMedia(token, fileId);
  const text = new TextDecoder().decode(bytes);
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== "object") throw new Error("drive-ledger-invalid");
  const record = parsed as Record<string, unknown>;
  if (!Number.isSafeInteger(record.updatedAt) || typeof record.updatedAt !== "number" || record.updatedAt < 0) throw new Error("drive-ledger-invalid");
  const data = parseBackupJson(JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: typeof record.exportedAt === "string" ? record.exportedAt : new Date().toISOString(), data: record.data }));
  return { data, updatedAt: record.updatedAt };
}
async function updateFileContent(token: string, fileId: string, content: string) {
  return request<DriveFile>(token, `https://upload.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: content,
  });
}
export async function reconcileDriveLedger(token: string, workspace: DriveWorkspace, local: DriveLedgerSnapshot): Promise<{ workspace: DriveWorkspace; snapshot: DriveLedgerSnapshot; source: "drive" | "local" }> {
  let fileId = workspace.ledgerFileId;
  let remote: DriveLedgerSnapshot | null = null;
  if (fileId) remote = await downloadLedger(token, fileId);
  if (!fileId) {
    const candidates = await findFiles(token, `'${workspace.dataFolderId}' in parents and name='${DATA_FILE}' and trashed=false`);
    fileId = candidates[0]?.id ?? null;
    if (fileId) remote = await downloadLedger(token, fileId);
  }
  if (remote && remote.updatedAt > local.updatedAt) {
    return { workspace: { ...workspace, ledgerFileId: fileId }, snapshot: remote, source: "drive" };
  }
  const content = JSON.stringify({ exportedAt: new Date().toISOString(), updatedAt: local.updatedAt, ...JSON.parse(createBackupJson(local.data)) });
  if (fileId) await updateFileContent(token, fileId, content);
  else {
    const created = await createMultipartFile(token, { name: DATA_FILE, mimeType: "application/json", parents: [workspace.dataFolderId] }, content, "application/json; charset=UTF-8");
    fileId = created.id;
  }
  return { workspace: { ...workspace, ledgerFileId: fileId }, snapshot: local, source: "local" };
}
export async function uploadReceiptPhoto(token: string, workspace: DriveWorkspace, photo: ReceiptPhoto): Promise<string> {
  const file = new File(photo.uri);
  if (!file.exists) throw new Error("receipt-file-missing");
  const id = await createMultipartFile(token, {
    name: `receipt-${photo.id}.jpg`, mimeType: "image/jpeg", parents: [workspace.photosFolderId],
    appProperties: { daynledgerPhotoId: photo.id, daynledgerPersonId: photo.personId, capturedAt: photo.capturedAt },
  }, await file.bytes(), "image/jpeg");
  return id.id;
}
export async function uploadScheduledBackup(token: string, workspace: DriveWorkspace, name: string, bytes: Uint8Array): Promise<void> {
  await createMultipartFile(token, {
    name, mimeType: "application/zip", parents: [workspace.backupsFolderId],
    appProperties: { daynledgerBackup: "weekly" },
  }, bytes, "application/zip");
}
export async function pruneScheduledBackups(token: string, workspace: DriveWorkspace, keep = 5): Promise<void> {
  const files = await findFiles(token, `'${workspace.backupsFolderId}' in parents and trashed=false`);
  const backups = files.filter((file) => file.appProperties?.daynledgerBackup === "weekly" && file.name.startsWith("daynledger-backup-") && file.name.endsWith(".zip"))
    .sort((left, right) => (right.modifiedTime ?? "").localeCompare(left.modifiedTime ?? ""));
  await Promise.all(backups.slice(Math.max(0, keep)).map((file) => deleteDriveFile(token, file.id)));
}
export async function removeDriveReceipt(token: string, driveFileId: string) {
  await request<void>(token, `/files/${encodeURIComponent(driveFileId)}`, { method: "DELETE" });
}
export async function listDriveReceiptPhotos(token: string, workspace: DriveWorkspace) {
  return findFiles(token, `'${workspace.photosFolderId}' in parents and trashed=false`, "files(id,name,mimeType,appProperties)");
}
export async function restoreDriveReceiptPhoto(token: string, item: DriveFile, personId: string, photoId: string, capturedAt: string) {
  const bytes = await getMedia(token, item.id);
  const folder = new Directory(Paths.document, "daynledger-receipt-photos", encodeURIComponent(personId));
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, `${photoId}.jpg`);
  file.write(bytes);
  return { id: photoId, personId, uri: file.uri, capturedAt } satisfies ReceiptPhoto;
}
export async function deleteDriveFile(token: string, id: string) {
  await request<void>(token, `/files/${encodeURIComponent(id)}`, { method: "DELETE" });
}
export const GOOGLE_DRIVE_FOLDER_NAMES = { data: DATA_FOLDER, photos: PHOTOS_FOLDER };
