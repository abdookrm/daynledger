import { useCallback, useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Ionicons } from "@expo/vector-icons";

import { CameraCaptureSheet } from "@/components/camera-capture";
import { useLocale } from "@/lib/i18n";
import { amountCandidateFromOcr, DuplicateTransactionError, duplicateTransactionCustomerName, findDuplicateTransaction, validateReceiptFields } from "@/lib/transaction-receipts";
import { recognizeReceiptLines } from "@/lib/receipt-ocr";
import type { EntryKind, LedgerEntry, Person } from "@/lib/ledger";
import { Text, TextInput, View } from "@/components/locale-native";

type Palette = { bg: string; card: string; text: string; muted: string; border: string; green: string; paleGreen: string; red: string; paleRed: string; input: string };

type Props = {
  visible: boolean;
  person: Person | null;
  people: Person[];
  initialImageUri?: string;
  entries: LedgerEntry[];
  palette: Palette;
  onClose: () => void;
  onSubmit: (personId: string, kind: EntryKind, amount: number, note: string, transactionNumber: string, imageUri: string, transferDate: string, sourceAccountNumber: string) => Promise<void>;
};

export function TransactionReceiptSheet({ visible, person, people, initialImageUri, entries, palette, onClose, onSubmit }: Props) {
  const { t, isRTL } = useLocale();
  const [personId, setPersonId] = useState(person?.id ?? "");
  const [personPickerOpen, setPersonPickerOpen] = useState(false);
  const [kind, setKind] = useState<EntryKind>("payment");
  const [amount, setAmount] = useState("");
  const [transactionNumber, setTransactionNumber] = useState("");
  const [transferDate, setTransferDate] = useState("");
  const [sourceAccountNumber, setSourceAccountNumber] = useState("");
  const [note, setNote] = useState("");
  const [imageUri, setImageUri] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [selectedLine, setSelectedLine] = useState("");
  const [cameraVisible, setCameraVisible] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  const receivePhoto = useCallback((uri: string) => {
    setImageUri(uri);
    setLines([]);
    setSelectedLine("");
    setMessage(t("جارٍ تهيئة التعرف على النص…"));
    setMessageIsError(false);
    setReading(true);
    void recognizeReceiptLines(uri).then((recognized) => {
      setLines(recognized);
      setMessage(recognized.length ? "" : t("لم يُعثر على نص واضح. يمكنك إدخال رقم العملية والمبلغ يدوياً."));
      setMessageIsError(false);
    }).catch(() => {
      setLines([]);
      setMessage(t("تعذر قراءة الصورة. جرّب صورة أوضح أو أدخل القيم يدوياً."));
      setMessageIsError(true);
    }).finally(() => setReading(false));
  }, [t]);

  useEffect(() => { if (!initialImageUri) return; const timer = setTimeout(() => receivePhoto(initialImageUri), 0); return () => clearTimeout(timer); }, [initialImageUri, receivePhoto]);
  const chooseImage = async () => { const r = await DocumentPicker.getDocumentAsync({ type: ["image/*"], copyToCacheDirectory: true }); if (!r.canceled && r.assets[0]) receivePhoto(r.assets[0].uri); };

  const assignSelected = (field: "number" | "amount" | "transferDate" | "sourceAccountNumber") => {
    if (!selectedLine) return;
    if (field === "number") setTransactionNumber(selectedLine.trim());
    else if (field === "amount") setAmount(amountCandidateFromOcr(selectedLine));
    else if (field === "transferDate") setTransferDate(selectedLine.trim());
    else setSourceAccountNumber(selectedLine.trim());
  };

  const duplicateMessage = (number: string, duplicatePersonId?: string) => {
    const duplicate = findDuplicateTransaction(entries, number);
    const customerName = (duplicatePersonId ? people.find((item) => item.id === duplicatePersonId)?.name : undefined)
      ?? duplicateTransactionCustomerName(duplicate, people)
      ?? t("زبون غير معروف");
    return t("رقم العملية {number} مسجل مسبقاً باسم الزبون {person}. لم تُضف الحركة.", { number, person: customerName });
  };

  const submit = async () => {
    const validated = validateReceiptFields(transactionNumber, amount);
    if (!validated.ok) {
      setMessage(t("لا يمكن تأكيد الحركة دون رقم العملية ومبلغ صحيح."));
      setMessageIsError(true);
      return;
    }
    const duplicate = findDuplicateTransaction(entries, validated.transactionNumber);
    if (duplicate) {
      setMessage(duplicateMessage(validated.transactionNumber, duplicate.personId));
      setMessageIsError(true);
      return;
    }
    if (!personId || saving) return;
    setSaving(true);
    setMessage("");
    setMessageIsError(false);
    try {
      await onSubmit(personId, kind, validated.amount, note, validated.transactionNumber, imageUri, transferDate.trim(), sourceAccountNumber.trim());
      onClose();
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "duplicate-transaction") setMessage(duplicateMessage(validated.transactionNumber, error instanceof DuplicateTransactionError ? error.personId : undefined));
      else setMessage(t("تعذر حفظ الحركة على هذا الجهاز. حاول مجدداً."));
      setMessageIsError(true);
    } finally {
      setSaving(false);
    }
  };

  const fieldStatus = t("فحص محلي فقط");
  const fieldStatusColor = palette.muted;
  const selectedPerson = people.find((item) => item.id === personId);
  const valid = validateReceiptFields(transactionNumber, amount).ok && !!personId;

  return <>
    <Modal visible={visible && !cameraVisible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.wrap}>
          <View style={[styles.sheet, { backgroundColor: palette.bg }]}>
            <View style={styles.grabber} />
            <View style={[styles.header, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
              <View style={{ flex: 1 }}><Text style={[styles.title, { color: palette.text }]}>{t("تصوير إشعار التحويل")}</Text><Text style={[styles.subtitle, { color: palette.muted }]}>{person?.name}</Text></View>
              <Pressable onPress={onClose} style={[styles.close, { backgroundColor: palette.card }]} accessibilityLabel={t("إغلاق")}><Ionicons name="close" size={20} color={palette.text} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
              <View style={[styles.info, { backgroundColor: palette.card, borderColor: palette.border, flexDirection: isRTL ? "row-reverse" : "row" }]}><Ionicons name="shield-checkmark-outline" size={18} color={fieldStatusColor} /><Text style={{ color: fieldStatusColor, fontWeight: "700", flex: 1, textAlign: isRTL ? "right" : "left" }}>{fieldStatus}</Text></View>
              <Text style={[styles.warning, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("يُفحص تكرار رقم العملية ضمن سجل هذا الجهاز فقط؛ لا يوجد تحقق بين الأجهزة.")}</Text>
              <Text style={[styles.help, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("تُقرأ الصورة على الهاتف فقط. اختر السطر الذي يمثل رقم العملية أو المبلغ أو تاريخ التحويل أو رقم الحساب المحول منه، ثم راجع القيم قبل الحفظ.")}</Text>
              {imageUri ? <View style={[styles.preview, { borderColor: palette.border, flexDirection: isRTL ? "row-reverse" : "row" }]}><Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" /><View style={{ flex: 1 }}><Text style={{ color: palette.text, fontWeight: "700", textAlign: isRTL ? "right" : "left" }}>{reading ? t("قراءة النص محلياً…") : t("الصورة جاهزة للمراجعة")}</Text><Text style={{ color: palette.muted, fontSize: 11, marginTop: 5, textAlign: isRTL ? "right" : "left" }}>{t("هذه الصورة لم تُرفع؛ تتم قراءة النص على الهاتف.")}</Text></View></View> : null}
              <View style={{flexDirection:"row-reverse",gap:8,marginTop:8}}><Pressable onPress={() => setCameraVisible(true)} style={[styles.cameraButton,{flex:1,backgroundColor:palette.card,borderColor:palette.border,flexDirection:"row-reverse"}]}><Ionicons name="camera-outline" size={20} color={palette.green}/><Text style={{color:palette.green,fontWeight:"800"}}>تصوير</Text></Pressable><Pressable onPress={()=>{void chooseImage()}} style={[styles.cameraButton,{flex:1,backgroundColor:palette.card,borderColor:palette.border,flexDirection:"row-reverse"}]}><Ionicons name="folder-open-outline" size={20} color={palette.green}/><Text style={{color:palette.green,fontWeight:"800"}}>اختيار صورة</Text></Pressable></View>
              {lines.length ? <View style={[styles.linesBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("النصوص المقروءة من الصورة")}</Text>
                <Text style={[styles.subHint, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("اختر السطر المقروء ثم اربطه برقم العملية أو المبلغ أو تاريخ التحويل أو رقم الحساب المحول منه.")}</Text>
                {lines.map((line, index) => <Pressable key={`${index}-${line}`} onPress={() => setSelectedLine(line)} style={[styles.ocrLine, { backgroundColor: selectedLine === line ? palette.paleGreen : palette.bg, borderColor: selectedLine === line ? palette.green : palette.border }]}><Text style={{ color: palette.text, textAlign: isRTL ? "right" : "left" }}>{line}</Text></Pressable>)}
                <View style={[styles.assignRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                  <Pressable disabled={!selectedLine} onPress={() => assignSelected("number")} style={[styles.assignButton, { borderColor: palette.border, opacity: selectedLine ? 1 : 0.5 }]}><Text style={{ color: palette.text, fontWeight: "700", textAlign: "center" }}>{t("استخدام كرقم العملية")}</Text></Pressable>
                  <Pressable disabled={!selectedLine} onPress={() => assignSelected("amount")} style={[styles.assignButton, { borderColor: palette.border, opacity: selectedLine ? 1 : 0.5 }]}><Text style={{ color: palette.text, fontWeight: "700", textAlign: "center" }}>{t("استخدام كمبلغ")}</Text></Pressable>
                </View>
                <View style={[styles.assignRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                  <Pressable disabled={!selectedLine} onPress={() => assignSelected("transferDate")} style={[styles.assignButton, { borderColor: palette.border, opacity: selectedLine ? 1 : 0.5 }]}><Text style={{ color: palette.text, fontWeight: "700", textAlign: "center" }}>{t("استخدام كتاريخ التحويل")}</Text></Pressable>
                  <Pressable disabled={!selectedLine} onPress={() => assignSelected("sourceAccountNumber")} style={[styles.assignButton, { borderColor: palette.border, opacity: selectedLine ? 1 : 0.5 }]}><Text style={{ color: palette.text, fontWeight: "700", textAlign: "center" }}>{t("استخدام كرقم الحساب المحول منه")}</Text></Pressable>
                </View>
              </View> : null}

              <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("اختر الزبون")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: personPickerOpen }}
                onPress={() => setPersonPickerOpen((open) => !open)}
                style={[styles.personPicker, { backgroundColor: palette.input, borderColor: palette.border, flexDirection: isRTL ? "row-reverse" : "row" }]}
              >
                <Text style={{ color: selectedPerson ? palette.text : palette.muted, flex: 1, textAlign: isRTL ? "right" : "left" }}>
                  {selectedPerson?.name ?? t("اختر الزبون")}
                </Text>
                <Ionicons name={personPickerOpen ? "chevron-up" : "chevron-down"} size={18} color={palette.muted} />
              </Pressable>
              {personPickerOpen ? (
                <View style={[styles.personDropdown, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 190 }}>
                    {people.length ? people.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() => { setPersonId(item.id); setPersonPickerOpen(false); }}
                        style={[styles.personOption, { borderBottomColor: palette.border, flexDirection: isRTL ? "row-reverse" : "row" }]}
                      >
                        <Text style={{ color: item.id === personId ? palette.green : palette.text, flex: 1, textAlign: isRTL ? "right" : "left" }}>{item.name}</Text>
                        {item.id === personId ? <Ionicons name="checkmark" size={18} color={palette.green} /> : null}
                      </Pressable>
                    )) : <Text style={{ color: palette.muted, padding: 12, textAlign: isRTL ? "right" : "left" }}>{t("لا يوجد زبائن")}</Text>}
                  </ScrollView>
                </View>
              ) : null}
              <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("اختر نوع الحركة")}</Text>
              <View style={[styles.row, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                {([{ id: "debt", text: "إضافة/خصم مبلغ" }, { id: "payment", text: "سداد دين" }] as const).map((option) => <Pressable key={option.id} onPress={() => setKind(option.id)} style={[styles.kind, { borderColor: kind === option.id ? palette.green : palette.border, backgroundColor: kind === option.id ? palette.paleGreen : palette.card }]}><Text style={{ color: kind === option.id ? palette.green : palette.text, fontWeight: "800" }}>{t(option.text)}</Text></Pressable>)}
              </View>
              <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("رقم العملية")}</Text>
              <TextInput value={transactionNumber} onChangeText={setTransactionNumber} maxLength={180} autoCapitalize="characters" placeholder={t("اكتب رقم العملية أو اختره من النص المقروء")} placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border, textAlign: isRTL ? "right" : "left" }]} returnKeyType="next" />
              <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("المبلغ")}</Text>
              <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border, textAlign: isRTL ? "right" : "left" }]} />
              <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("تاريخ التحويل (اختياري)")}</Text>
              <TextInput value={transferDate} onChangeText={setTransferDate} maxLength={80} placeholder={t("اختر التاريخ من النص المقروء أو اكتبه") } placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border, textAlign: isRTL ? "right" : "left", writingDirection: "ltr" }]} returnKeyType="next" />
              <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("رقم الحساب المحول منه (اختياري)")}</Text>
              <TextInput value={sourceAccountNumber} onChangeText={setSourceAccountNumber} maxLength={180} autoCapitalize="characters" placeholder={t("اختر الرقم من النص المقروء أو اكتبه") } placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border, textAlign: isRTL ? "right" : "left", writingDirection: "ltr" }]} returnKeyType="next" />
              <Text style={[styles.label, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("ملاحظة (اختياري)")}</Text>
              <TextInput value={note} onChangeText={setNote} placeholder={t("سبب الحركة أو تفاصيلها")} placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border, textAlign: isRTL ? "right" : "left" }]} returnKeyType="done" />
              {message ? <Text style={[styles.message, { color: messageIsError ? palette.red : palette.muted, textAlign: isRTL ? "right" : "left" }]}>{message}</Text> : null}
              <Pressable disabled={!valid || saving || reading} onPress={() => { void submit(); }} style={[styles.save, { backgroundColor: palette.green, opacity: !valid || saving || reading ? 0.5 : 1 }]}><Text style={styles.saveText}>{saving ? t("جارٍ الحفظ") : t("حفظ الحركة")}</Text></Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
    <CameraCaptureSheet visible={cameraVisible} onClose={() => setCameraVisible(false)} onCaptured={receivePhoto} palette={palette} />
  </>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(9,24,20,0.48)", justifyContent: "flex-end" },
  wrap: { maxHeight: "96%", width: "100%" },
  sheet: { maxHeight: "95%", borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 25 },
  grabber: { width: 38, height: 4, alignSelf: "center", borderRadius: 3, backgroundColor: "#9AA6A0", opacity: 0.65, marginBottom: 13 },
  header: { alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: "800" },
  subtitle: { fontSize: 12, marginTop: 3 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  content: { paddingBottom: 20 },
  info: { padding: 11, borderRadius: 13, borderWidth: 1, alignItems: "center", gap: 8 },
  warning: { fontSize: 11, lineHeight: 17, marginTop: 5 },
  help: { fontSize: 12, lineHeight: 19, marginTop: 9, marginBottom: 4 },
  preview: { borderWidth: 1, borderRadius: 14, padding: 8, alignItems: "center", gap: 10, marginTop: 8 },
  previewImage: { width: 58, height: 68, borderRadius: 8, backgroundColor: "#DDD" },
  cameraButton: { minHeight: 45, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 8, marginTop: 9 },
  linesBox: { borderWidth: 1, borderRadius: 14, padding: 10, marginTop: 10 },
  personPicker: { minHeight: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, alignItems: "center", gap: 10 },
  personDropdown: { borderWidth: 1, borderRadius: 13, overflow: "hidden", marginTop: 5 },
  personOption: { minHeight: 44, alignItems: "center", paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 8 },
  label: { fontSize: 12, fontWeight: "800", marginTop: 12, marginBottom: 6 },
  subHint: { fontSize: 11, marginBottom: 7 },
  ocrLine: { borderWidth: 1, borderRadius: 9, padding: 9, marginBottom: 6 },
  assignRow: { gap: 8, marginTop: 4 },
  assignButton: { flex: 1, minHeight: 40, borderWidth: 1, borderRadius: 10, justifyContent: "center", paddingHorizontal: 6 },
  row: { gap: 9 },
  kind: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14 },
  message: { fontSize: 12, lineHeight: 19, marginTop: 10 },
  save: { minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 15, marginTop: 13 },
  saveText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
