import { createContext, useContext, useMemo } from "react";
import { Platform } from "react-native";
import * as Device from "expo-device";
import type { ReactNode } from "react";

import { useGoogleDrive } from "@/hooks/use-google-drive";
import { useLedger } from "@/hooks/use-ledger";

function useLedgerAppValue() {
  const ledger = useLedger();
  const drive = useGoogleDrive(ledger);
  const deviceModel = Device.modelName || Device.deviceName || (Platform.OS === "web" ? "متصفح الويب" : Device.osName || "جهاز غير معروف");
  return useMemo(() => ({ ledger, drive, deviceModel, ready: ledger.ready }), [ledger, drive, deviceModel]);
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
