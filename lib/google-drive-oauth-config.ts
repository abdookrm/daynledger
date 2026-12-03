import Constants from "expo-constants";

type DriveOAuthRuntime = {
  googleDriveOAuthClientIds?: { android?: string; ios?: string };
};

const runtime = (Constants.expoConfig?.extra ?? {}) as DriveOAuthRuntime;

export const googleDriveOAuthClientIds = {
  android: runtime.googleDriveOAuthClientIds?.android ?? process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? "",
  ios: runtime.googleDriveOAuthClientIds?.ios ?? process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "",
};
