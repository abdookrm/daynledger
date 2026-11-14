import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import * as FirebaseAuth from "firebase/auth";
import { getAuth, initializeAuth, type Auth, type Persistence } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

type FirebaseClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId: string;
  storageBucket?: string;
};

type PublicRuntime = {
  firebaseClientConfig?: FirebaseClientConfig | null;
  googleOAuthClientIds?: { web?: string; android?: string; ios?: string };
};

const runtime = (Constants.expoConfig?.extra ?? {}) as PublicRuntime;
function parseEnvironmentFirebaseConfig(value: string | undefined): FirebaseClientConfig | null {
  if (!value) return null;
  try {
    const candidate = JSON.parse(value) as Record<string, unknown>;
    const required = ["apiKey", "authDomain", "projectId", "appId", "messagingSenderId"] as const;
    if (!required.every((field) => typeof candidate[field] === "string" && candidate[field])) return null;
    return {
      apiKey: candidate.apiKey as string,
      authDomain: candidate.authDomain as string,
      projectId: candidate.projectId as string,
      appId: candidate.appId as string,
      messagingSenderId: candidate.messagingSenderId as string,
      ...(typeof candidate.storageBucket === "string" ? { storageBucket: candidate.storageBucket } : {}),
    };
  } catch {
    return null;
  }
}

export const firebaseClientConfig = runtime.firebaseClientConfig ?? parseEnvironmentFirebaseConfig(process.env.EXPO_PUBLIC_FIREBASE_CONFIG);
export const googleOAuthClientIds = {
  web: runtime.googleOAuthClientIds?.web || process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "",
  android: runtime.googleOAuthClientIds?.android || process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || "",
  ios: runtime.googleOAuthClientIds?.ios || process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "",
};
export const firebaseConfigured = Boolean(
  firebaseClientConfig?.apiKey &&
  firebaseClientConfig.authDomain &&
  firebaseClientConfig.projectId &&
  firebaseClientConfig.appId &&
  firebaseClientConfig.messagingSenderId,
);
export const googleOAuthConfigured = Boolean(
  googleOAuthClientIds.web && googleOAuthClientIds.android && googleOAuthClientIds.ios,
);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let firestoreInstance: Firestore | null = null;
let initializationError: string | null = null;

if (firebaseConfigured && firebaseClientConfig) {
  try {
    appInstance = getApps().length ? getApp() : initializeApp(firebaseClientConfig);
    if (Platform.OS === "web") {
      authInstance = getAuth(appInstance);
    } else {
      const getReactNativePersistence = (FirebaseAuth as unknown as {
        getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
      }).getReactNativePersistence;
      if (!getReactNativePersistence) throw new Error("React Native Auth persistence is unavailable.");
      try {
        authInstance = initializeAuth(appInstance, {
          persistence: getReactNativePersistence(AsyncStorage),
        });
      } catch (error) {
        if ((error as { code?: string }).code !== "auth/already-initialized") throw error;
        authInstance = getAuth(appInstance);
      }
    }
    firestoreInstance = getFirestore(appInstance);
  } catch {
    initializationError = "تعذر تهيئة Firebase. راجع إعدادات التطبيق ثم أعد تشغيله.";
    appInstance = null;
    authInstance = null;
    firestoreInstance = null;
  }
} else {
  initializationError = "إعداد عميل Firebase غير مكتمل.";
}

export const firebaseApp = appInstance;
export const firebaseAuth = authInstance;
export const firestore = firestoreInstance;
export const firebaseInitializationError = initializationError;
