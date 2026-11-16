import { useRef, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import type { CameraCapturedPicture } from "expo-camera";
import { Ionicons } from "@expo/vector-icons";

import { useLocale } from "@/lib/i18n";
import { Text, View } from "@/components/locale-native";

type Palette = { bg: string; card: string; text: string; muted: string; border: string; green: string; red: string };

export function CameraCaptureSheet({ visible, onClose, onCaptured, palette }: { visible: boolean; onClose: () => void; onCaptured: (uri: string) => void; palette: Palette }) {
  const { t, isRTL } = useLocale();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    setCameraReady(false);
    setBusy(false);
    setError("");
    onClose();
  };

  const capture = async () => {
    if (!camera.current || !cameraReady || busy) return;
    setBusy(true);
    setError("");
    try {
      const picture: CameraCapturedPicture | undefined = await camera.current.takePictureAsync({ quality: 0.9, exif: false });
      if (!picture?.uri) throw new Error(t("تعذر قراءة الصورة. جرّب صورة أوضح أو أدخل القيم يدوياً."));
      setBusy(false);
      close();
      onCaptured(picture.uri);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("تعذر تشغيل الكاميرا"));
      setBusy(false);
    }
  };

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
    <View style={styles.scrim}>
      <View style={[styles.sheet, { backgroundColor: palette.bg }]}>
        <View style={[styles.header, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <Text style={[styles.title, { color: palette.text }]}>{t("التقاط صورة")}</Text>
          <Pressable onPress={close} accessibilityLabel={t("إغلاق")} style={[styles.close, { backgroundColor: palette.card }]}><Ionicons name="close" size={21} color={palette.text} /></Pressable>
        </View>
        {Platform.OS === "web" ? <View style={[styles.message, { backgroundColor: palette.card }]}><Ionicons name="phone-portrait-outline" size={30} color={palette.green} /><Text style={[styles.messageText, { color: palette.text }]}>{t("الكاميرا غير متاحة في معاينة الويب؛ استخدم تطبيق الهاتف.")}</Text></View> : !permission?.granted ? <View style={[styles.message, { backgroundColor: palette.card }]}><Ionicons name="camera-outline" size={30} color={palette.green} /><Text style={[styles.messageText, { color: palette.text }]}>{t("اسمح للتطبيق باستخدام الكاميرا لتصوير الإشعار.")}</Text><Pressable onPress={() => { void requestPermission(); }} style={[styles.primary, { backgroundColor: palette.green }]}><Text style={styles.primaryText}>{t("فتح صلاحية الكاميرا")}</Text></Pressable></View> : <>
          <View style={styles.preview}>
            <CameraView ref={camera} facing="back" style={StyleSheet.absoluteFill} onCameraReady={() => setCameraReady(true)} onMountError={(event) => setError(event.message)} />
            <View pointerEvents="none" style={styles.documentFrame} />
          </View>
          <Text style={[styles.hint, { color: palette.muted }]}>{t("ضع إشعار التحويل داخل الإطار لضمان وضوح النص.")}</Text>
          {error ? <Text style={[styles.error, { color: palette.red }]}>{error}</Text> : null}
          <Pressable disabled={!cameraReady || busy} onPress={() => { void capture(); }} style={[styles.primary, { backgroundColor: palette.green, opacity: !cameraReady || busy ? 0.55 : 1 }]}><Ionicons name="camera" size={19} color="#fff" /><Text style={styles.primaryText}>{busy ? t("جارٍ التقاط الصورة…") : t("التقاط صورة")}</Text></Pressable>
        </>}
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(9,24,20,0.58)" },
  sheet: { width: "100%", height: "92%", borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 28 },
  header: { alignItems: "center", justifyContent: "space-between", marginBottom: 13 },
  title: { fontSize: 18, fontWeight: "800" },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  preview: { flex: 1, overflow: "hidden", borderRadius: 22, backgroundColor: "#111" },
  documentFrame: { position: "absolute", top: "19%", bottom: "19%", left: "6%", right: "6%", borderWidth: 2, borderColor: "rgba(255,255,255,0.88)", borderRadius: 16 },
  hint: { textAlign: "center", fontSize: 12, marginVertical: 12 },
  primary: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 9 },
  primaryText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  error: { textAlign: "center", fontSize: 12, marginBottom: 10 },
  message: { flex: 1, borderRadius: 18, alignItems: "center", justifyContent: "center", padding: 26, gap: 16 },
  messageText: { fontSize: 15, fontWeight: "600", lineHeight: 23, textAlign: "center" },
});
