import { createContext, useContext, useMemo } from "react";
import { Platform } from "react-native";
import * as Device from "expo-device";
import type { ReactNode } from "react";
import { useGoogleAuth } from "@/hooks/use-google-auth";
import { useGoogleDrive } from "@/hooks/use-google-drive";
import { useLedger } from "@/hooks/use-ledger";
import { useLedgerSync } from "@/hooks/use-ledger-sync";
function useLedgerAppValue() {
  const googleAuth = useGoogleAuth();
  const ledger = useLedger(googleAuth.user?.uid ?? null);
  const cloud = useLedgerSync(googleAuth.user, ledger);
  const drive = useGoogleDrive(ledger);
  const deviceModel = Device.modelName || Device.deviceName || (Platform.OS === "web" ? "متصفح الويب" : Device.osName || "جهاز غير معروف");
  return useMemo(() => ({ googleAuth, ledger, cloud, drive, deviceModel, ready: googleAuth.ready && ledger.ready && cloud.ready }), [googleAuth, ledger, cloud, drive, deviceModel]);
}
const LedgerAppContext = createContext<ReturnType<typeof useLedgerAppValue> | null>(null);
export function LedgerAppProvider({ children }: { children: ReactNode }) {
  const value = useLedgerAppValue();
  return <LedgerAppContext.Provider value={value}>{children}</LedgerAppContext.Provider>;
}
export function useLedgerApp() {
  const context = useContext(LedgerAppContext);
  if (!context) throw new Error("useLedgerApp must be used within LedgerAppProvider");
  return context;
}
