import { useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { formatAmount, normalizeDigits, type LedgerEntry, type Person } from "@/lib/ledger";
import type { BackupPreview } from "@/lib/ledger-backup";
import { Text, TextInput, View } from "@/components/locale-native";
import { translateText, type Language } from "@/lib/i18n";

type Palette = { bg: string; card: string; text: string; muted: string; border: string; green: string; paleGreen: string; red: string; paleRed: string; input: string };

function Sheet({ visible, onClose, title, palette, children }: { visible: boolean; onClose: () => void; title: string; palette: Palette; children: React.ReactNode }) {
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.scrim}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="إغلاق" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.sheetWrap}>
        <View style={[styles.sheet, { backgroundColor: palette.bg }]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}><Text style={[styles.sheetTitle, { color: palette.text }]}>{title}</Text><Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: palette.card }]}><Ionicons name="close" size={20} color={palette.text} /></Pressable></View>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetContent}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  </Modal>;
}

function ActionButton({ title, onPress, palette, disabled = false, secondary = false }: { title: string; onPress: () => void; palette: Palette; disabled?: boolean; secondary?: boolean }) {
  return <Pressable disabled={disabled} onPress={onPress} style={[styles.button, { backgroundColor: secondary ? palette.card : palette.green, borderColor: palette.border, borderWidth: secondary ? 1 : 0, opacity: disabled ? 0.5 : 1 }]}><Text style={{ color: secondary ? palette.text : "#fff", fontWeight: "700", fontSize: 15 }}>{title}</Text></Pressable>;
}

export function EditPersonSheet({ visible, person, onClose, onSubmit, palette }: { visible: boolean; person: Person | null; onClose: () => void; onSubmit: (name: string) => void; palette: Palette }) {
  const [name, setName] = useState(person?.name ?? "");
  const submit = () => {
    if (!name.trim()) return;
    onSubmit(name.trim());
    onClose();
  };
  return <Sheet visible={visible && !!person} onClose={onClose} title="تعديل اسم الشخص" palette={palette}>
    <Text style={[styles.label, { color: palette.muted }]}>الاسم الجديد</Text>
    <TextInput value={name} onChangeText={setName} placeholder="اسم الشخص" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border }]} textAlign="right" returnKeyType="done" />
    <ActionButton title="حفظ الاسم" onPress={submit} palette={palette} disabled={!name.trim()} />
  </Sheet>;
}

export function EditEntrySheet({ visible, entry, onClose, onSubmit, palette }: { visible: boolean; entry: LedgerEntry | null; onClose: () => void; onSubmit: (amount: number, note: string) => void; palette: Palette }) {
  const [amount, setAmount] = useState(entry ? String(entry.amount) : "");
  const [note, setNote] = useState(entry?.note ?? "");
  const value = Number(normalizeDigits(amount));
  const submit = () => {
    if (!Number.isFinite(value) || value <= 0) return;
    onSubmit(value, note);
    onClose();
  };
  return <Sheet visible={visible && !!entry} onClose={onClose} title="تعديل الحركة" palette={palette}>
    <Text style={[styles.help, { color: palette.muted }]}>سيبقى تاريخ الحركة الأصلي محفوظاً، مع تسجيل وقت التعديل والجهاز الذي أجراه.</Text>
    <Text style={[styles.label, { color: palette.muted }]}>المبلغ الجديد</Text>
    <TextInput keyboardType="decimal-pad" value={amount} onChangeText={setAmount} placeholder="٠٫٠٠" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border }]} textAlign="right" />
    <Text style={[styles.label, { color: palette.muted, marginTop: 15 }]}>ملاحظة (اختياري)</Text>
    <TextInput value={note} onChangeText={setNote} placeholder="وصف الحركة" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border }]} textAlign="right" />
    <ActionButton title="حفظ التعديل" onPress={submit} palette={palette} disabled={!Number.isFinite(value) || value <= 0} />
  </Sheet>;
}

export function BackupSheet({ visible, onClose, onExport, onImport, busy, palette }: { visible: boolean; onClose: () => void; onExport: () => void; onImport: () => void; busy: boolean; palette: Palette }) {
  return <Sheet visible={visible} onClose={onClose} title="نسخ البيانات واستعادتها" palette={palette}>
    <Text style={[styles.help, { color: palette.muted }]}>أنشئ ملف JSON لإرساله إلى جهاز آخر أو حفظه في الملفات. قبل الاستيراد سيتحقق التطبيق من الملف ويعرض ملخصه؛ ثم يطلب تأكيد استبدال السجل الحالي.</Text>
    <ActionButton title={busy ? "جارٍ تجهيز الملف…" : "تصدير نسخة إلى ملف"} onPress={onExport} palette={palette} disabled={busy} />
    <ActionButton title={busy ? "جارٍ قراءة الملف…" : "استيراد نسخة من ملف"} onPress={onImport} palette={palette} secondary disabled={busy} />
    <View style={[styles.notice, { backgroundColor: palette.card, borderColor: palette.border }]}><Ionicons name="shield-checkmark-outline" size={18} color={palette.green} /><Text style={{ flex: 1, color: palette.muted, textAlign: "right", fontSize: 12, lineHeight: 20 }}>النسخة تحتوي أسماء الأشخاص والمبالغ وسجل الحركات؛ احفظها في مكان آمن.</Text></View>
  </Sheet>;
}

export function confirmDeletePerson(person: Person, onConfirm: () => void, language: Language = "ar") {
  const title = translateText(language, "حذف الشخص وسجله؟");
  const message = translateText(language, "سيُحذف «{name}» وجميع حركاته من هذا الجهاز. لا يمكن التراجع عن هذا الحذف.", { name: person.name });
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: translateText(language, "إلغاء"), style: "cancel" },
    { text: translateText(language, "حذف الشخص"), style: "destructive", onPress: onConfirm },
  ]);
}

export function confirmSettlement(person: Person, balance: number, onConfirm: () => void, language: Language = "ar") {
  if (balance === 0) return;
  const amount = formatAmount(Math.abs(balance), language);
  const title = translateText(language, "تأكيد تسوية الحساب");
  const message = translateText(language, "سيضيف التطبيق حركة أخيرة بقيمة {amount} بعنوان «المبلغ المخلص» لتصفير حساب «{name}».", { amount, name: person.name });
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: translateText(language, "إلغاء"), style: "cancel" },
    { text: translateText(language, "تسوية الحساب"), onPress: onConfirm },
  ]);
}

export function confirmBackupImport(preview: BackupPreview, onConfirm: () => void, language: Language = "ar") {
  const counts = new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 0 });
  const title = translateText(language, "استيراد النسخة الاحتياطية؟");
  const message = translateText(language, "الملف: {file}\nيحتوي {people} شخصاً و{entries} حركة. سيستبدل السجل الحالي على هذا الجهاز.", { file: preview.fileName, people: counts.format(preview.data.people.length), entries: counts.format(preview.data.entries.length) });
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: translateText(language, "إلغاء"), style: "cancel" },
    { text: translateText(language, "استبدال السجل"), style: "destructive", onPress: onConfirm },
  ]);
}

export function showNotice(title: string, message: string, language: Language = "ar") {
  const translatedTitle = translateText(language, title);
  const translatedMessage = translateText(language, message);
  if (Platform.OS === "web" && typeof window !== "undefined") window.alert(`${translatedTitle}\n\n${translatedMessage}`);
  else Alert.alert(translatedTitle, translatedMessage);
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(9,24,20,0.44)" },
  sheetWrap: { width: "100%", maxHeight: "94%" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 22, paddingTop: 10, paddingBottom: 28 },
  sheetContent: { paddingBottom: 18, flexGrow: 0 },
  grabber: { alignSelf: "center", width: 38, height: 4, borderRadius: 3, backgroundColor: "#A7B0AB", opacity: 0.6, marginBottom: 17 },
  sheetHeader: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  sheetTitle: { fontSize: 20, fontWeight: "800" },
  closeButton: { width: 36, height: 36, borderRadius: 18, justifyContent: "center", alignItems: "center" },
  label: { fontSize: 13, fontWeight: "700", textAlign: "right", marginBottom: 8, marginTop: 12 },
  input: { borderWidth: 1, borderRadius: 15, paddingHorizontal: 15, paddingVertical: 13, fontSize: 15 },
  help: { textAlign: "right", fontSize: 12, lineHeight: 20, marginBottom: 11 },
  button: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", marginTop: 12 },
  notice: { borderWidth: 1, borderRadius: 14, marginTop: 16, padding: 12, flexDirection: "row-reverse", gap: 9, alignItems: "center" },
});
