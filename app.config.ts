// Load environment variables with proper priority (system > .env)
import "./scripts/load-env.js";
import type { ExpoConfig } from "expo/config";

// Bundle ID format: space.manus.<project_name_dots>.<timestamp>
// e.g., "my-app" created at 2024-01-15 10:30:45 -> "space.manus.my.app.t20240115103045"
// Bundle ID can only contain letters, numbers, and dots
// Android requires each dot-separated segment to start with a letter
const rawBundleId = "space.manus.daynledger.t266163117310721";
const bundleId =
  rawBundleId
    .replace(/[-_]/g, ".") // Replace hyphens/underscores with dots
    .replace(/[^a-zA-Z0-9.]/g, "") // Remove invalid chars
    .replace(/\.+/g, ".") // Collapse consecutive dots
    .replace(/^\.+|\.+$/g, "") // Trim leading/trailing dots
    .toLowerCase()
    .split(".")
    .map((segment) => {
      // Android requires each segment to start with a letter
      // Prefix with 'x' if segment starts with a digit
      return /^[a-zA-Z]/.test(segment) ? segment : "x" + segment;
    })
    .join(".") || "space.manus.app";
// Extract timestamp from bundle ID and prefix with "manus" for deep link scheme
// e.g., "space.manus.my.app.t20240115103045" -> "manus20240115103045"
const timestamp = bundleId.split(".").pop()?.replace(/^t/, "") ?? "";
const schemeFromBundleId = `manus${timestamp}`;
const googleRedirectScheme = (clientId: string | undefined) => {
  if (!clientId) return undefined;
  const clientPrefix = clientId.replace(/\.apps\.googleusercontent\.com$/, "");
  return clientPrefix && clientPrefix !== clientId ? `com.googleusercontent.apps.${clientPrefix}` : undefined;
};
const iosGoogleScheme = googleRedirectScheme(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
const androidGoogleScheme = googleRedirectScheme(process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID);

const firebaseFields = ["apiKey", "authDomain", "projectId", "appId", "messagingSenderId"] as const;
let firebaseClientConfig: Record<string, string> | null = null;
try {
  const candidate = JSON.parse(process.env.EXPO_PUBLIC_FIREBASE_CONFIG ?? "{}") as Record<string, unknown>;
  if (firebaseFields.every((field) => typeof candidate[field] === "string" && candidate[field])) {
    firebaseClientConfig = Object.fromEntries(
      [...firebaseFields, "storageBucket"].flatMap((field) => typeof candidate[field] === "string" && candidate[field] ? [[field, candidate[field] as string]] : []),
    );
  }
} catch {
  firebaseClientConfig = null;
}

const env = {
  // App branding - update these values directly (do not use env vars)
  appName: "سجل الديون",
  appSlug: "daynledger",
  // Durable project branding asset uploaded from the app's square launcher icon.
  logoUrl: "https://files.manuscdn.com/user_upload_by_module/session_file/310519664080686843/xHnvXuqAsXWfeAHX.png",
  scheme: schemeFromBundleId,
  iosBundleId: bundleId,
  androidPackage: bundleId,
};

// Expo serializes this browser-safe subset into native and web bundles. The server-only
// MANUS_API_KEY and MANUS_JWT_SECRET must never enter this object.
const publicRuntime = {
  oauthPortalUrl:
    process.env.MANUS_OAUTH_PORTAL_URL ??
    process.env.VITE_OAUTH_PORTAL_URL ??
    process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL ??
    "",
  oauthServerUrl:
    process.env.MANUS_OAUTH_API_URL ??
    process.env.OAUTH_SERVER_URL ??
    process.env.EXPO_PUBLIC_OAUTH_SERVER_URL ??
    "",
  appId:
    process.env.MANUS_PROJECT_ID ??
    process.env.VITE_APP_ID ??
    process.env.EXPO_PUBLIC_APP_ID ??
    "",
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "",
  firebaseClientConfig,
  googleOAuthClientIds: {
    web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "",
    android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? "",
    ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "",
  },
};

const config: ExpoConfig = {
  name: env.appName,
  slug: env.appSlug,
  version: "1.0.0",
  extra: publicRuntime,
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: [env.scheme, iosGoogleScheme].filter((value): value is string => Boolean(value)),
  userInterfaceStyle: "automatic",
  ios: {
    supportsTablet: true,
    bundleIdentifier: env.iosBundleId,
    "infoPlist": {
        "ITSAppUsesNonExemptEncryption": false,
        "NSCameraUsageDescription": "يحتاج سجل الديون إلى الكاميرا لتصوير إشعارات التحويل البنكي. / Debt Ledger uses the camera to scan bank transfer receipts."
      }
  },
  android: {
    softwareKeyboardLayoutMode: "resize",
    adaptiveIcon: {
      backgroundColor: "#145D49",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    package: env.androidPackage,
    permissions: ["POST_NOTIFICATIONS"],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          {
            scheme: env.scheme,
            host: "*",
          },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
      ...(androidGoogleScheme ? [{
        action: "VIEW",
        data: [{ scheme: androidGoogleScheme, pathPrefix: "/oauth2redirect" }],
        category: ["BROWSABLE", "DEFAULT"],
      }] : []),
    ],
  },
  web: {
    bundler: "metro",
    output: "static",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-asset",
    "expo-router",
    "expo-sharing",
    "./plugins/with-local-receipt-archive",
    ["expo-camera", { cameraPermission: "يحتاج سجل الديون إلى الكاميرا لتصوير إشعارات التحويل البنكي. / Debt Ledger uses the camera to scan bank transfer receipts." }],
    ["react-native-glyph-ocr", { embedPacks: ["arabic"] }],
    [
      "expo-audio",
      {
        microphonePermission: "Allow $(PRODUCT_NAME) to access your microphone.",
      },
    ],
    [
      "expo-video",
      {
        supportsBackgroundPlayback: true,
        supportsPictureInPicture: true,
      },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#ffffff",
        dark: {
          backgroundColor: "#000000",
        },
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          minSdkVersion: 24,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
