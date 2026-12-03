import { useEffect, useState } from "react";
import { Alert, Image, Modal, Platform, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { CameraCaptureSheet } from "@/components/camera-capture";
import { useLocale } from "@/lib/i18n";
import { deleteReceiptPhoto, listReceiptPhotos, saveReceiptPhoto, type ReceiptPhoto } from "@/lib/receipt-archive";
import type { Person } from "@/lib/ledger";
import { Text, View } from "@/components/locale-native";

type Palette = { bg: string; card: string; text: string; muted: string; border: string; green: string; red: string; paleRed: string };

export function ReceiptArchiveSheet({ visible, person, palette, onClose, onPhotoSaved }: { visible: boolean; person: Person | null; palette: Palette; onClose: () => void; onPhotoSaved?: (photo: ReceiptPhoto) => Promise<boolean> }) {
  const { t, isRTL } = useLocale();
  const personId = person?.id;
  const [photos, setPhotos] = useState<ReceiptPhoto[]>([]);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [preview, setPreview] = useState<ReceiptPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  useEffect(() => {
    let active = true;
    if (visible && personId) {
      void Promise.resolve().then(() => {
        if (!active) return null;
        setBusy(true);
        setMessage("");
        setMessageIsError(false);
        return listReceiptPhotos(personId);
      }).then((items) => { if (active && items) setPhotos(items); }).catch(() => {
        if (active) { setMessage(t("تعذر تحميل صور الإشعارات المحلية.")); setMessageIsError(true); }
      }).finally(() => { if (active) setBusy(false); });
    }
    return () => { active = false; };
  }, [visible, personId, t]);

  const saveCaptured = async (uri: string) => {
    if (!person) return;
    setBusy(true);
    setMessage("");
    try {
      const photo = await saveReceiptPhoto(person.id, uri);
      setPhotos((current) => [photo, ...current]);
      const uploadedToDrive = onPhotoSaved ? await onPhotoSaved(photo) : false;
      setMessage(t(uploadedToDrive ? "تم حفظ الإشعار محلياً وعلى Google Drive." : "تم حفظ الإشعار محلياً."));
      setMessageIsError(false);
    } catch {
      setMessage(t("تعذر حفظ الصورة في ذاكرة الهاتف."));
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = (photo: ReceiptPhoto) => {
    const perform = () => {
      void deleteReceiptPhoto(photo.personId, photo.id).then(() => {
        setPhotos((current) => current.filter((item) => item.id !== photo.id));
        if (preview?.id === photo.id) setPreview(null);
      }).catch(() => { setMessage(t("تعذر حذف ملف الصورة.")); setMessageIsError(true); });
    };
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm(`${t("حذف الصورة؟")}\n\n${t("سيُحذف ملف الصورة من ذاكرة التطبيق.")}`)) perform();
      return;
    }
    Alert.alert(t("حذف الصورة؟"), t("سيُحذف ملف الصورة من ذاكرة التطبيق."), [
      { text: t("إلغاء"), style: "cancel" },
      { text: t("حذف"), style: "destructive", onPress: perform },
    ]);
  };

  const close = () => {
    setPreview(null);
    setMessage("");
    setMessageIsError(false);
    onClose();
  };

  return <>
    <Modal visible={visible && !cameraVisible && !preview} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.scrim}>
        <View style={[styles.sheet, { backgroundColor: palette.bg }]}>
          <View style={styles.grabber} />
          <View style={[styles.header, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <View style={{ flex: 1 }}><Text style={[styles.title, { color: palette.text }]}>{t("أرشيف إشعارات التحويل")}</Text><Text style={[styles.subtitle, { color: palette.muted }]}>{person?.name}</Text></View>
            <Pressable onPress={close} accessibilityLabel={t("إغلاق")} style={[styles.close, { backgroundColor: palette.card }]}><Ionicons name="close" size={20} color={palette.text} /></Pressable>
          </View>
          <Text style={[styles.notice, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("تبقى الصور على هذا الجهاز افتراضياً، وقد تُرفع اختيارياً إلى Google Drive إذا كان مربوطاً.")}</Text>
          {Platform.OS === "web" ? <Text style={[styles.empty, { color: palette.muted }]}>{t("حفظ الصور المحلية متاح في تطبيق الهاتف فقط.")}</Text> : <>
            <Pressable disabled={busy} onPress={() => setCameraVisible(true)} style={[styles.capture, { backgroundColor: palette.green, opacity: busy ? 0.55 : 1, flexDirection: isRTL ? "row-reverse" : "row" }]}><Ionicons name="camera-outline" size={19} color="#fff" /><Text style={styles.captureText}>{busy ? t("جارٍ حفظ الصورة…") : t("التقاط وحفظ الصورة")}</Text></Pressable>
            <View style={styles.grid}>
              {photos.map((photo) => <View key={photo.id} style={styles.photoWrap}>
                <Pressable onPress={() => setPreview(photo)}><Image source={{ uri: photo.uri }} style={styles.thumbnail} resizeMode="cover" /></Pressable>
                <Pressable onPress={() => removePhoto(photo)} style={[styles.deleteBadge, { backgroundColor: palette.paleRed }]} accessibilityLabel={t("حذف الصورة")}><Ionicons name="trash-outline" size={15} color={palette.red} /></Pressable>
                <Text style={[styles.date, { color: palette.muted }]}>{new Intl.DateTimeFormat(isRTL ? "ar-EG" : "en-US", { dateStyle: "short", timeStyle: "short" }).format(new Date(photo.capturedAt))}</Text>
              </View>)}
            </View>
            {!photos.length && !busy ? <View style={styles.emptyWrap}><Ionicons name="images-outline" size={29} color={palette.muted} /><Text style={{ color: palette.muted, textAlign: "center" }}>{t("لا توجد صور محفوظة لهذا الشخص.")}</Text></View> : null}
          </>}
          {message ? <Text style={[styles.message, { color: messageIsError ? palette.red : palette.green }]}>{message}</Text> : null}
        </View>
      </View>
    </Modal>
    <Modal visible={Boolean(preview) && !cameraVisible} transparent animationType="fade" onRequestClose={() => setPreview(null)}>
      <Pressable onPress={() => setPreview(null)} style={styles.previewBackdrop}><Pressable onPress={() => undefined} style={styles.previewPanel}>{preview ? <Image source={{ uri: preview.uri }} style={styles.fullImage} resizeMode="contain" /> : null}</Pressable><Pressable onPress={() => setPreview(null)} style={styles.previewClose}><Ionicons name="close" size={24} color="#fff" /></Pressable></Pressable>
    </Modal>
    <CameraCaptureSheet visible={cameraVisible} onClose={() => setCameraVisible(false)} onCaptured={(uri) => { void saveCaptured(uri); }} palette={palette} />
  </>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(9,24,20,0.48)" },
  sheet: { height: "83%", borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24 },
  grabber: { width: 38, height: 4, alignSelf: "center", borderRadius: 3, backgroundColor: "#9AA6A0", marginBottom: 13 },
  header: { alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { fontSize: 18, fontWeight: "800" },
  subtitle: { fontSize: 12, marginTop: 3 },
  close: { width: 37, height: 37, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  notice: { fontSize: 12, lineHeight: 18, marginVertical: 12 },
  capture: { minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 8 },
  captureText: { color: "#fff", fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11, marginTop: 14 },
  photoWrap: { width: "31%", position: "relative" },
  thumbnail: { width: "100%", height: 118, borderRadius: 12, backgroundColor: "#E3E8E5" },
  deleteBadge: { position: "absolute", top: 5, right: 5, width: 27, height: 27, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  date: { fontSize: 9, textAlign: "center", marginTop: 4 },
  emptyWrap: { flex: 1, justifyContent: "center", alignItems: "center", gap: 9 },
  empty: { flex: 1, textAlign: "center", textAlignVertical: "center", lineHeight: 22 },
  message: { textAlign: "center", fontSize: 12, marginTop: 9 },
  previewBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center", alignItems: "center" },
  previewPanel: { width: "92%", height: "78%" },
  fullImage: { width: "100%", height: "100%" },
  previewClose: { position: "absolute", top: 55, right: 24, width: 42, height: 42, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
});
