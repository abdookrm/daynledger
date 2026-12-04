import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";

import { fetchAppReleaseForVersion, fetchLatestAppRelease, isVersionNewer, type AppRelease } from "@/lib/app-updates";

const ANNOUNCED_RELEASE_KEY = "daynledger.last-announced-release.v1";
type CheckState = "idle" | "checking" | "up-to-date" | "available" | "error";
type VersionInfoState = "idle" | "loading" | "loaded" | "unavailable" | "error";

type UseAppUpdatesResult = {
  checkState: CheckState;
  infoState: VersionInfoState;
  latestRelease: AppRelease | null;
  noticeRelease: AppRelease | null;
  dismissNotice: () => void;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  showCurrentVersionInfo: () => Promise<AppRelease | null>;
};

export function useAppUpdates(currentVersion: string, enabled: boolean): UseAppUpdatesResult {
  const [checkState, setCheckState] = useState<CheckState>("idle");
  const [infoState, setInfoState] = useState<VersionInfoState>("idle");
  const [latestRelease, setLatestRelease] = useState<AppRelease | null>(null);
  const [noticeRelease, setNoticeRelease] = useState<AppRelease | null>(null);
  const automaticCheckStarted = useRef(false);

  const checkForUpdates = useCallback(async (manual = true) => {
    setCheckState("checking");
    try {
      const release = await fetchLatestAppRelease();
      setLatestRelease(release);
      if (!release || !isVersionNewer(release.tagName, currentVersion)) {
        setCheckState("up-to-date");
        return;
      }
      setCheckState("available");
      if (manual) {
        setNoticeRelease(release);
        return;
      }
      const announcedTag = await AsyncStorage.getItem(ANNOUNCED_RELEASE_KEY).catch(() => null);
      if (announcedTag !== release.tagName) {
        await AsyncStorage.setItem(ANNOUNCED_RELEASE_KEY, release.tagName).catch(() => undefined);
        setNoticeRelease(release);
      }
    } catch {
      setCheckState("error");
    }
  }, [currentVersion]);

  const showCurrentVersionInfo = useCallback(async () => {
    setInfoState("loading");
    try {
      const release = await fetchAppReleaseForVersion(currentVersion);
      setInfoState(release ? "loaded" : "unavailable");
      return release;
    } catch {
      setInfoState("error");
      return null;
    }
  }, [currentVersion]);

  const dismissNotice = useCallback(() => setNoticeRelease(null), []);

  useEffect(() => {
    if (!enabled || automaticCheckStarted.current) return;
    automaticCheckStarted.current = true;
    void checkForUpdates(false);
  }, [enabled, checkForUpdates]);

  return {
    checkState,
    infoState,
    latestRelease,
    noticeRelease,
    dismissNotice,
    checkForUpdates,
    showCurrentVersionInfo,
  };
}
