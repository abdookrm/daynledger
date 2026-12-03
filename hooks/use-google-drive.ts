import * as SecureStore from "expo-secure-store";
import { useAuthRequest, ResponseType, exchangeCodeAsync, refreshAsync, makeRedirectUri } from "expo-auth-session";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { googleDriveOAuthClientIds } from "@/lib/google-drive-oauth-config";
import { prepareDriveWorkspace, reconcileDriveLedger, uploadReceiptPhoto, listDriveReceiptPhotos, restoreDriveReceiptPhoto, deleteDriveFile, type DriveWorkspace } from "@/lib/google-drive";
import { listReceiptPhotos, restoreReceiptPhoto, type ReceiptPhoto } from "@/lib/receipt-archive";
import type { LedgerData } from "@/lib/ledger";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const TOKEN_KEY = "daynledger.google-drive.tokens.v1";
const DISCOVERY = { authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth", tokenEndpoint: "https://oauth2.googleapis.com/token", revocationEndpoint: "https://oauth2.googleapis.com/revoke" };
type SavedTokens = { refreshToken: string; accessToken?: string; expiresAt?: number; clientId: string; email?: string };
export type DriveState = "unavailable" | "disconnected" | "connecting" | "connected" | "syncing" | "error";
type LedgerView = { people: LedgerData["people"]; entries: LedgerData["entries"]; updatedAt: number; ready: boolean; replaceLedger: (data: LedgerData, remoteUpdatedAt?: number) => void };
function reverseClientId(id: string) {
  const prefix = id.replace(/\.apps\.googleusercontent\.com$/, "");
  return `com.googleusercontent.apps.${prefix}`;
}
function errorMessage(error: unknown) {
  if (!(error instanceof Error)) return "تعذر الاتصال بـGoogle Drive.";
  if (error.message.includes("drive-http-401")) return "انتهت صلاحية الوصول إلى Drive. أعد ربط الحساب.";
  if (error.message.includes("drive-http-403")) return "لم يسمح Google Drive بالوصول. تحقق من تفعيل Drive API ونطاق drive.file في Google Cloud.";
  return "تعذرت مزامنة Google Drive الآن؛ بقيت البيانات محفوظة على الهاتف.";
}
export function useGoogleDrive(ledger: LedgerView) {
  const clientId = Platform.OS === "ios" ? googleDriveOAuthClientIds.ios : Platform.OS === "android" ? googleDriveOAuthClientIds.android : "";
  const scheme = clientId ? reverseClientId(clientId) : "com.googleusercontent.apps.daynledger-placeholder";
  const redirectUri = makeRedirectUri({ native: `${scheme}:/oauth2redirect` });
  const [request, , promptAsync] = useAuthRequest({
    clientId: clientId || "disabled-drive-client.apps.googleusercontent.com",
    redirectUri,
    responseType: ResponseType.Code,
    scopes: ["openid", "email", DRIVE_SCOPE],
    usePKCE: true,
    extraParams: { access_type: "offline", prompt: "consent" },
  }, DISCOVERY);
  const [state, setState] = useState<DriveState>(Platform.OS === "web" ? "unavailable" : "disconnected");
  const [message, setMessage] = useState(Platform.OS === "web" ? "ربط Google Drive متاح في تطبيق الهاتف فقط." : "");
  const [accountEmail, setAccountEmail] = useState("");
  const tokens = useRef<SavedTokens | null>(null);
  const workspace = useRef<DriveWorkspace | null>(null);
  const syncedRevision = useRef(-1);
  const ledgerRef = useRef(ledger);
  ledgerRef.current = ledger;
  const refresh = useCallback(async () => {
    const saved = tokens.current;
    if (!saved?.refreshToken) throw new Error("drive-token-missing");
    if (saved.accessToken && (saved.expiresAt ?? 0) > Date.now() + 60_000) return saved.accessToken;
    const renewed = await refreshAsync({ clientId: saved.clientId, refreshToken: saved.refreshToken }, DISCOVERY);
    const accessToken = renewed.accessToken;
    if (!accessToken) throw new Error("drive-refresh-empty");
    const next: SavedTokens = { ...saved, accessToken, expiresAt: Date.now() + (renewed.expiresIn ?? 3600) * 1000 };
    tokens.current = next;
    await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(next));
    return accessToken;
  }, []);
  const reconcile = useCallback(async (accessToken: string, allowRemoteRestore: boolean) => {
    const current = ledgerRef.current;
    const nextWorkspace = await prepareDriveWorkspace(accessToken);
    workspace.current = nextWorkspace;
    const local = { data: { people: current.people, entries: current.entries }, updatedAt: current.updatedAt };
    const result = await reconcileDriveLedger(accessToken, nextWorkspace, local);
    workspace.current = result.workspace;
    syncedRevision.current = result.snapshot.updatedAt;
    if (allowRemoteRestore && result.source === "drive") current.replaceLedger(result.snapshot.data, result.snapshot.updatedAt);
    return result;
  }, []);
  const connect = useCallback(async () => {
    if (Platform.OS === "web") { setState("unavailable"); setMessage("ربط Google Drive متاح في تطبيق الهاتف فقط."); return; }
    if (!ledgerRef.current.ready) { setMessage("انتظر حتى يكتمل تحميل بيانات الجهاز، ثم أعد المحاولة."); return; }
    if (!clientId) { setState("error"); setMessage("معرّف OAuth الأصلي غير مضبوط. راجع GOOGLE_DRIVE_SETUP.md."); return; }
    if (!request) { setMessage("طلب OAuth لم يجهز بعد؛ أعد المحاولة."); return; }
    setState("connecting"); setMessage("");
    try {
      const result = await promptAsync();
      if (result.type === "cancel" || result.type === "dismiss") { setState(tokens.current ? "connected" : "disconnected"); return; }
      if (result.type !== "success" || !result.params.code || !request.codeVerifier) throw new Error("drive-oauth-incomplete");
      const tokenResult = await exchangeCodeAsync({ clientId, code: result.params.code, redirectUri, extraParams: { code_verifier: request.codeVerifier } }, DISCOVERY);
      const accessToken = tokenResult.accessToken;
      if (!accessToken) throw new Error("drive-oauth-token-empty");
      const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
      const profile = profileResponse.ok ? await profileResponse.json() as { email?: string } : {};
      const newTokens: SavedTokens = {
        refreshToken: tokenResult.refreshToken ?? tokens.current?.refreshToken ?? "",
        accessToken,
        expiresAt: Date.now() + (tokenResult.expiresIn ?? 3600) * 1000,
        clientId,
        email: profile.email ?? "",
      };
      if (!newTokens.refreshToken) throw new Error("Google لم يُرجع رمز تجديد؛ ألغِ الإذن وأعد الربط باستخدام الموافقة الكاملة.");
      tokens.current = newTokens;
      await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(newTokens));
      setAccountEmail(newTokens.email ?? "");
      const merged = await reconcile(accessToken, true);
      setState("connected");
      setMessage(merged.source === "drive" ? "استُعيدت نسخة Drive الأحدث." : "تم ربط Drive وتحديث نسخة السجل.");
    } catch (error) {
      setState("error"); setMessage(errorMessage(error));
    }
  }, [clientId, promptAsync, request, redirectUri, reconcile]);
  const disconnect = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
    tokens.current = null; workspace.current = null; syncedRevision.current = -1;
    setAccountEmail(""); setState(Platform.OS === "web" ? "unavailable" : "disconnected"); setMessage("تم فصل ربط Drive من هذا الجهاز. لم تُحذف الملفات من حساب Drive.");
  }, []);
  const forceSync = useCallback(async () => {
    if (!tokens.current) return;
    setState("syncing");
    try { const accessToken = await refresh(); await reconcile(accessToken, true); setState("connected"); setMessage("اكتملت مزامنة السجل مع Drive."); }
    catch (error) { setState("error"); setMessage(errorMessage(error)); }
  }, [refresh, reconcile]);
  useEffect(() => {
    let alive = true;
    if (Platform.OS === "web" || !ledger.ready) return () => { alive = false; };
    void SecureStore.getItemAsync(TOKEN_KEY).then(async (raw) => {
      if (!raw) return;
      const saved = JSON.parse(raw) as SavedTokens;
      if (!saved.refreshToken || !saved.clientId) throw new Error("drive-token-invalid");
      if (!alive) return;
      tokens.current = saved; setAccountEmail(saved.email ?? "");
      const accessToken = await refresh();
      await reconcile(accessToken, true);
      if (alive) setState("connected");
    }).catch((error) => { if (alive && tokens.current) { setState("error"); setMessage(errorMessage(error)); } });
    return () => { alive = false; };
  }, [refresh, reconcile, ledger.ready]);
  useEffect(() => {
    if (state !== "connected" || !tokens.current || !ledger.updatedAt || ledger.updatedAt <= syncedRevision.current) return;
    const timer = setTimeout(() => {
      void (async () => {
        setState("syncing");
        try {
          const current = ledgerRef.current;
          const accessToken = await refresh();
          const driveWorkspace = workspace.current ?? await prepareDriveWorkspace(accessToken);
          const result = await reconcileDriveLedger(accessToken, driveWorkspace, { data: { people: current.people, entries: current.entries }, updatedAt: current.updatedAt });
          workspace.current = result.workspace;
          if (result.source === "drive") current.replaceLedger(result.snapshot.data, result.snapshot.updatedAt);
          syncedRevision.current = result.snapshot.updatedAt;
          setState("connected"); setMessage("تم تحديث نسخة السجل في Drive.");
        } catch (error) { setState("error"); setMessage(errorMessage(error)); }
      })();
    }, 900);
    return () => clearTimeout(timer);
  }, [state, ledger.updatedAt, ledger.people, ledger.entries, refresh]);
  const uploadPhoto = useCallback(async (photo: ReceiptPhoto) => {
    if (Platform.OS === "web" || !tokens.current) return false;
    try {
      const accessToken = await refresh();
      const driveWorkspace = workspace.current ?? await prepareDriveWorkspace(accessToken);
      workspace.current = driveWorkspace;
      await uploadReceiptPhoto(accessToken, driveWorkspace, photo);
      setMessage("حُفظت الصورة في مجلد الإشعارات على Drive.");
      return true;
    } catch (error) { setMessage(errorMessage(error)); return false; }
  }, [refresh]);
  const restorePhotos = useCallback(async () => {
    if (!tokens.current || Platform.OS === "web") throw new Error("drive-not-connected");
    const accessToken = await refresh();
    const driveWorkspace = workspace.current ?? await prepareDriveWorkspace(accessToken);
    workspace.current = driveWorkspace;
    const files = await listDriveReceiptPhotos(accessToken, driveWorkspace);
    let restored = 0;
    for (const item of files) {
      const props = item.appProperties ?? {};
      const personId = props.daynledgerPersonId;
      const photoId = props.daynledgerPhotoId;
      const capturedAt = props.capturedAt;
      if (!personId || !photoId || !capturedAt) continue;
      const existing = await listReceiptPhotos(personId);
      if (existing.some((photo) => photo.id === photoId)) continue;
      const photo = await restoreDriveReceiptPhoto(accessToken, item, personId, photoId, capturedAt);
      await restoreReceiptPhoto(photo);
      restored += 1;
    }
    return restored;
  }, [refresh]);
  const deletePhoto = useCallback(async (photoId: string) => {
    if (!tokens.current || !workspace.current || Platform.OS === "web") return;
    const accessToken = await refresh();
    const files = await listDriveReceiptPhotos(accessToken, workspace.current);
    const match = files.find((item) => item.appProperties?.daynledgerPhotoId === photoId);
    if (match) await deleteDriveFile(accessToken, match.id);
  }, [refresh]);
  return { state, message, accountEmail, connected: state === "connected" || state === "syncing", available: Platform.OS !== "web", requestReady: Boolean(request), connect, disconnect, forceSync, uploadPhoto, restorePhotos, deletePhoto };
}
