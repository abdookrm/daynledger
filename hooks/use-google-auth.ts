import * as Google from "expo-auth-session/providers/google";
import Constants from "expo-constants";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";

import { firebaseAuth, googleOAuthClientIds, googleOAuthConfigured } from "@/lib/firebase";

export function useGoogleAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [request, , promptAsync] = Google.useIdTokenAuthRequest({
    // Web sign-in uses Firebase's popup; AuthSession still validates client IDs during hook setup.
    webClientId: googleOAuthClientIds.web || "disabled-web-client.apps.googleusercontent.com",
    androidClientId: googleOAuthClientIds.android || "disabled-android-client.apps.googleusercontent.com",
    iosClientId: googleOAuthClientIds.ios || "disabled-ios-client.apps.googleusercontent.com",
    selectAccount: true,
    scopes: ["openid", "profile", "email"],
  }, {
    scheme: Array.isArray(Constants.expoConfig?.scheme)
      ? Constants.expoConfig.scheme[0]
      : Constants.expoConfig?.scheme,
  });

  useEffect(() => {
    if (!firebaseAuth) {
      setReady(true);
      return;
    }
    return onAuthStateChanged(firebaseAuth, (nextUser) => {
      setUser(nextUser);
      setReady(true);
      setError(null);
    }, () => {
      setReady(true);
      setError("تعذر التحقق من جلسة Google.");
    });
  }, []);

  const signIn = async () => {
    setError(null);
    if (!firebaseAuth || !googleOAuthConfigured) {
      setError("إعداد Firebase أو معرفات Google OAuth غير مكتملة.");
      return;
    }
    setBusy(true);
    try {
      if (Platform.OS === "web") {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        await signInWithPopup(firebaseAuth, provider);
      } else {
        if (!request) throw new Error("طلب Google غير جاهز بعد.");
        const result = await promptAsync();
        if (result.type === "cancel" || result.type === "dismiss") return;
        if (result.type !== "success") throw new Error("لم يكتمل تسجيل الدخول عبر Google.");
        const idToken = result.params.id_token;
        if (!idToken) throw new Error("لم يُرجع Google رمز الهوية المطلوب.");
        await signInWithCredential(firebaseAuth, GoogleAuthProvider.credential(idToken));
      }
    } catch {
      setError("تعذر تسجيل الدخول. تحقق من إعداد مزود Google في Firebase ثم أعد المحاولة.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!firebaseAuth) return;
    setError(null);
    setBusy(true);
    try {
      await firebaseSignOut(firebaseAuth);
    } catch {
      setError("تعذر تسجيل الخروج من Google.");
    } finally {
      setBusy(false);
    }
  };

  return { user, ready, busy, error, requestReady: Platform.OS === "web" || Boolean(request), signIn, signOut };
}
