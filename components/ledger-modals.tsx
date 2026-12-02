import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { evaluateExpression, formatAmount, formatDateTime, normalizeDigits, type DebtDirection, type EntryKind, type LedgerEntry, type Person } from "@/lib/ledger";
import { Text, TextInput, View } from "@/components/locale-native";
import { translateText, useLocale, type Language } from "@/lib/i18n";

type Palette = { bg: string; card: string; text: string; muted: string; border: string; green: string; paleGreen: string; red: string; paleRed: string; input: string; white: string };

function Sheet({ visible, onClose, title, palette, children }: { visible: boolean; onClose: () => void; title: string; palette: Palette; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="إغلاق" />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.sheetWrap}>
          <View style={[styles.sheet, { backgroundColor: palette.bg }]}>
            <View style={styles.grabber} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>{title}</Text>
              <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: palette.card }]}><Ionicons name="close" size={20} color={palette.text} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetContent}>{children}</ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function ActionButton({ title, onPress, palette, disabled = false, secondary = false }: { title: string; onPress: () => void; palette: Palette; disabled?: boolean; secondary?: boolean }) {
  return <Pressable disabled={disabled} onPress={onPress} style={[styles.primaryButton, { backgroundColor: secondary ? palette.card : palette.green, borderColor: palette.border, borderWidth: secondary ? 1 : 0, opacity: disabled ? 0.5 : 1 }]}><Text style={{ color: secondary ? palette.text : "#fff", fontWeight: "700", fontSize: 15 }}>{title}</Text></Pressable>;
}

export function AddPersonSheet({ visible, onClose, onSubmit, palette }: { visible: boolean; onClose: () => void; onSubmit: (name: string, direction: DebtDirection) => void; palette: Palette }) {
  const [name, setName] = useState("");
  const [direction, setDirection] = useState<DebtDirection>("receivable");
  const submit = () => {
    if (!name.trim()) return;
    onSubmit(name.trim(), direction);
    setName("");
    setDirection("receivable");
    onClose();
  };
  return <Sheet visible={visible} onClose={onClose} title="إضافة شخص" palette={palette}>
    <Text style={[styles.fieldLabel, { color: palette.muted }]}>اسم الشخص</Text>
    <TextInput value={name} onChangeText={setName} placeholder="مثال: أحمد محمد" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border }]} textAlign="right" returnKeyType="done" />
    <Text style={[styles.fieldLabel, { color: palette.muted, marginTop: 18 }]}>طبيعة الحساب</Text>
    <View style={styles.choiceRow}>
      {([{ id: "receivable", label: "لي عنده", icon: "arrow-down" }, { id: "payable", label: "علي له", icon: "arrow-up" }] as const).map((item) => {
        const selected = direction === item.id;
        return <Pressable key={item.id} onPress={() => setDirection(item.id)} style={[styles.directionChoice, { borderColor: selected ? palette.green : palette.border, backgroundColor: selected ? palette.paleGreen : palette.card }]}><Ionicons name={item.icon} size={18} color={palette.green} /><Text style={{ color: selected ? palette.green : palette.text, fontWeight: "700" }}>{item.label}</Text></Pressable>;
      })}
    </View>
    <Text style={[styles.helper, { color: palette.muted }]}>يمكنك تسجيل أول حركة بعد إضافة الاسم.</Text>
    <ActionButton title="حفظ الشخص" onPress={submit} palette={palette} disabled={!name.trim()} />
  </Sheet>;
}

export function AddEntrySheet({ visible, person, onClose, onSubmit, onCalculator, calculatorResult, onClearCalculatorResult, palette }: { visible: boolean; person: Person | null; onClose: () => void; onSubmit: (kind: EntryKind, amount: number, note: string) => void; onCalculator: () => void; calculatorResult?: number; onClearCalculatorResult: () => void; palette: Palette }) {
  const [kind, setKind] = useState<EntryKind>("debt");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const close = () => { setAmount(""); setNote(""); setKind("debt"); onClearCalculatorResult(); onClose(); };
  const submit = () => {
    const value = calculatorResult ?? Number(normalizeDigits(amount));
    if (!Number.isFinite(value) || value <= 0) return;
    onSubmit(kind, value, note);
    close();
  };
  return <Sheet visible={visible && !!person} onClose={close} title="تسجيل حركة" palette={palette}>
    <Text style={[styles.helper, { color: palette.muted, marginTop: 0 }]}>على حساب {person?.name}</Text>
    <View style={styles.choiceRow}>
      {([{ id: "debt", label: "إضافة مبلغ" }, { id: "payment", label: "تسجيل سداد" }] as const).map((item) => <Pressable key={item.id} onPress={() => setKind(item.id)} style={[styles.kindChoice, { borderColor: kind === item.id ? palette.green : palette.border, backgroundColor: kind === item.id ? palette.paleGreen : palette.card }]}><Text style={{ color: kind === item.id ? palette.green : palette.text, fontWeight: "700" }}>{item.label}</Text></Pressable>)}
    </View>
    <Text style={[styles.fieldLabel, { color: palette.muted }]}>المبلغ</Text>
    <View style={[styles.amountInputWrap, { backgroundColor: palette.input, borderColor: palette.border }]}>
      <Pressable onPress={onCalculator} style={[styles.calcMini, { backgroundColor: palette.card }]}><Ionicons name="calculator-outline" size={19} color={palette.green} /></Pressable>
      <TextInput keyboardType="decimal-pad" value={calculatorResult === undefined ? amount : String(calculatorResult)} onChangeText={(value) => { setAmount(value); onClearCalculatorResult(); }} placeholder="٠٫٠٠" placeholderTextColor={palette.muted} style={[styles.amountInput, { color: palette.text }]} textAlign="right" />
      <Text style={{ color: palette.muted, fontWeight: "600", marginHorizontal: 10 }}>مبلغ</Text>
    </View>
    <Text style={[styles.fieldLabel, { color: palette.muted }]}>ملاحظة (اختياري)</Text>
    <TextInput value={note} onChangeText={setNote} placeholder="سبب الحركة أو تفاصيلها" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.input, color: palette.text, borderColor: palette.border }]} textAlign="right" />
    <Text style={[styles.helper, { color: palette.muted }]}>سيُحفظ التاريخ والوقت واسم الجهاز تلقائياً.</Text>
    <ActionButton title={kind === "debt" ? "حفظ المبلغ" : "حفظ السداد"} onPress={submit} palette={palette} disabled={calculatorResult === undefined ? !amount || !Number.isFinite(Number(normalizeDigits(amount))) || Number(normalizeDigits(amount)) <= 0 : calculatorResult <= 0} />
  </Sheet>;
}

export function CalculatorSheet({ visible, onClose, onUse, palette }: { visible: boolean; onClose: () => void; onUse: (value: number) => void; palette: Palette }) {
  const { language } = useLocale();
  const [expression, setExpression] = useState("");
  const [error, setError] = useState(false);
  const result = useMemo(() => {
    if (!expression) return null;
    try { return evaluateExpression(expression); } catch { return null; }
  }, [expression]);
  const buttons = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "0", ".", "⌫", "+"];
  const add = (key: string) => {
    setError(false);
    if (key === "⌫") setExpression((current) => current.slice(0, -1));
    else setExpression((current) => current + key);
  };
  return <Sheet visible={visible} onClose={onClose} title="الآلة الحاسبة" palette={palette}>
    <View style={[styles.calcDisplay, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <Text numberOfLines={1} style={{ color: palette.muted, textAlign: "right", fontSize: 18 }}>{expression || "٠"}</Text>
      <Text style={{ color: error ? palette.red : palette.text, textAlign: "right", fontSize: 30, fontWeight: "800", marginTop: 8 }}>{result === null ? (expression ? "…" : "0") : formatAmount(result, language)}</Text>
    </View>
    <View style={styles.calcGrid}>
      {buttons.map((button) => {
        const op = ["÷", "×", "−", "+"].includes(button);
        return <Pressable key={button} onPress={() => add(button)} style={[styles.calcKey, { backgroundColor: op ? palette.paleGreen : palette.card, borderColor: palette.border }]}><Text style={{ color: op ? palette.green : palette.text, fontSize: 20, fontWeight: "700" }}>{button}</Text></Pressable>;
      })}
    </View>
    <View style={styles.calcActions}>
      <ActionButton title="مسح" onPress={() => { setExpression(""); setError(false); }} palette={palette} secondary />
      <ActionButton title="استخدام الناتج" onPress={() => { if (result !== null) { onUse(result); onClose(); } else setError(true); }} palette={palette} disabled={result === null} />
    </View>
  </Sheet>;
}

export function PersonHistorySheet({ visible, person, entries, balance, onClose, onAdd, onScanReceipt, onArchive, onEdit, onEditName, onDeletePerson, onSettle, onDelete, palette }: { visible: boolean; person: Person | null; entries: LedgerEntry[]; balance: number; onClose: () => void; onAdd: () => void; onScanReceipt: () => void; onArchive: () => void; onEdit: (entry: LedgerEntry) => void; onEditName: () => void; onDeletePerson: () => void; onSettle: () => void; onDelete: (entry: LedgerEntry) => void; palette: Palette }) {
  const { language } = useLocale();
  const ordered = useMemo(() => [...entries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)), [entries]);
  return <Sheet visible={visible && !!person} onClose={onClose} title="تفاصيل الحساب" palette={palette}>
    <View style={[styles.personHero, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={[styles.avatar, { backgroundColor: palette.paleGreen }]}><Text style={{ color: palette.green, fontSize: 18, fontWeight: "800" }}>{person?.name.slice(0, 1) || "؟"}</Text></View>
      <View style={{ flex: 1 }}><Text style={{ color: palette.text, fontSize: 17, fontWeight: "800", textAlign: "right" }}>{person?.name}</Text><Text style={{ color: palette.muted, fontSize: 12, textAlign: "right", marginTop: 5 }}>{person?.direction === "receivable" ? "مستحق لي" : "مطلوب مني"}</Text></View>
      <Text style={{ color: person?.direction === "receivable" ? palette.green : palette.red, fontSize: 16, fontWeight: "800" }}>{formatAmount(balance, language)}</Text>
    </View>
    <View style={styles.personActions}>
      <Pressable onPress={onEditName} style={[styles.personAction, { backgroundColor: palette.card, borderColor: palette.border }]}><Ionicons name="create-outline" size={16} color={palette.green} /><Text style={{ color: palette.text, fontSize: 12, fontWeight: "700" }}>تعديل الاسم</Text></Pressable>
      <Pressable onPress={onDeletePerson} style={[styles.personAction, { backgroundColor: palette.paleRed, borderColor: palette.paleRed }]}><Ionicons name="trash-outline" size={16} color={palette.red} /><Text style={{ color: palette.red, fontSize: 12, fontWeight: "700" }}>حذف الشخص</Text></Pressable>
      <Pressable onPress={onArchive} style={[styles.personAction, { backgroundColor: palette.card, borderColor: palette.border }]}><Ionicons name="images-outline" size={16} color={palette.green} /><Text style={{ color: palette.text, fontSize: 12, fontWeight: "700" }}>صور الإشعارات</Text></Pressable>
    </View>
    <View style={styles.historyHeader}><Text style={{ color: palette.text, fontWeight: "800", fontSize: 15 }}>سجل الحركات</Text><View style={styles.historyActions}><Pressable onPress={onScanReceipt} style={styles.addSmall}><Ionicons name="camera-outline" size={16} color={palette.green} /><Text style={{ color: palette.green, fontWeight: "700" }}>تصوير إيصال</Text></Pressable><Pressable onPress={onAdd} style={styles.addSmall}><Ionicons name="add" size={17} color={palette.green} /><Text style={{ color: palette.green, fontWeight: "700" }}>حركة جديدة</Text></Pressable></View></View>
    <ScrollView style={{ maxHeight: 330 }} showsVerticalScrollIndicator={false}>
      {ordered.length === 0 ? <View style={styles.emptyHistory}><Ionicons name="receipt-outline" size={24} color={palette.muted} /><Text style={{ color: palette.muted, marginTop: 8 }}>لا توجد حركات بعد</Text></View> : ordered.map((entry) => <View key={entry.id} style={[styles.historyRow, { borderBottomColor: palette.border }]}>
        <View style={{ flex: 1 }}><Text style={{ color: palette.text, fontWeight: "700", textAlign: "right" }}>{entry.kind === "debt" ? "مبلغ مضاف" : "سداد"}{entry.note ? ` · ${entry.note}` : ""}</Text>{entry.transactionNumber ? <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 3 }}>رقم العملية: {entry.transactionNumber}</Text> : null}<Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 4 }}>{formatDateTime(entry.occurredAt, language)} · {entry.deviceModel}</Text>{entry.updatedAt && <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 3 }}>عُدلت {formatDateTime(entry.updatedAt, language)} · {entry.updatedByDevice}</Text>}</View>
        <View style={{ alignItems: "flex-end", gap: 7 }}><Text style={{ color: entry.kind === "debt" ? palette.green : palette.red, fontWeight: "800" }}>{entry.kind === "debt" ? "+" : "−"}{formatAmount(entry.amount, language)}</Text><View style={styles.entryActions}><Pressable onPress={() => onEdit(entry)} hitSlop={8} accessibilityLabel="تعديل الحركة"><Ionicons name="create-outline" size={17} color={palette.green} /></Pressable><Pressable onPress={() => onDelete(entry)} hitSlop={8} accessibilityLabel="حذف الحركة"><Ionicons name="trash-outline" size={16} color={palette.muted} /></Pressable></View></View>
      </View>)}
    </ScrollView>
    {balance === 0 ? <View style={[styles.settledBanner, { backgroundColor: palette.paleGreen }]}><Ionicons name="checkmark-circle-outline" size={18} color={palette.green} /><Text style={{ color: palette.green, fontWeight: "700", fontSize: 13 }}>الحساب مسدد بالكامل</Text></View> : <ActionButton title={`تحديد كمسدد · ${formatAmount(Math.abs(balance), language)}`} onPress={onSettle} palette={palette} />}
  </Sheet>;
}

export function SyncInfoSheet({ visible, onClose, storageStatus, cloudStatus, cloudError, authReady, firebaseConfigured, googleConfigured, userEmail, userDisplayName, busy, requestReady, authError, onSignIn, onSignOut, palette }: { visible: boolean; onClose: () => void; storageStatus: "loading" | "saving" | "saved" | "error"; cloudStatus: "local" | "syncing" | "synced" | "offline" | "error"; cloudError: string | null; authReady: boolean; firebaseConfigured: boolean; googleConfigured: boolean; userEmail: string | null; userDisplayName: string | null; busy: boolean; requestReady: boolean; authError: string | null; onSignIn: () => void; onSignOut: () => void; palette: Palette }) {
  const storageError = storageStatus === "error";
  const cloudLabel = cloudStatus === "synced" ? "متصل — تمت المزامنة" : cloudStatus === "syncing" ? "جارٍ تحديث Firestore" : cloudStatus === "offline" ? "دون اتصال — البيانات المحلية متاحة" : cloudStatus === "error" ? "تعذر إكمال المزامنة" : "المزامنة غير مفعّلة";
  const cloudColor = cloudStatus === "error" ? palette.red : cloudStatus === "offline" ? palette.muted : palette.green;
  return <Sheet visible={visible} onClose={onClose} title="الحفظ والمزامنة" palette={palette}>
    <View style={[styles.syncBanner, { backgroundColor: storageError ? palette.paleRed : palette.paleGreen }]}><Ionicons name={storageError ? "alert-circle-outline" : "phone-portrait-outline"} size={24} color={storageError ? palette.red : palette.green} /><View style={{ flex: 1 }}><Text style={{ color: storageError ? palette.red : palette.green, fontWeight: "800", textAlign: "right" }}>{storageError ? "تعذر استعادة أو حفظ السجل المحلي" : storageStatus === "saving" ? "جارٍ حفظ السجل على هذا الجهاز" : "الحفظ على هذا الجهاز مفعّل"}</Text><Text style={{ color: palette.muted, textAlign: "right", fontSize: 12, marginTop: 4 }}>تُحفظ التعديلات محلياً أيضاً لاستخدام السجل دون اتصال.</Text></View></View>
    <Text style={[styles.syncTitle, { color: palette.text }]}>المزامنة عبر Google وFirestore</Text>
    <View style={[styles.cloudState, { backgroundColor: palette.card, borderColor: palette.border }]}><View style={[styles.cloudDot, { backgroundColor: cloudColor }]} /><Text style={{ color: cloudColor, textAlign: "right", fontWeight: "800", flex: 1 }}>{cloudLabel}</Text></View>
    {userEmail ? <View style={[styles.requirementBox, { backgroundColor: palette.card, borderColor: palette.border }]}><Text style={{ color: palette.text, textAlign: "right", fontWeight: "700" }}>{userDisplayName || "حساب Google"}</Text><Text style={{ color: palette.muted, textAlign: "right", marginTop: 4, fontSize: 12 }}>{userEmail}</Text></View> : <Text style={[styles.syncCopy, { color: palette.muted }]}>{firebaseConfigured && googleConfigured ? "سجّل الدخول لربط دفتر هذا الجهاز بحسابك واستعادته على أجهزتك الأخرى." : "بيانات Firebase أو معرفات OAuth غير مكتملة. راجع FIREBASE_SETUP.md؛ لا تُرفع البيانات قبل نجاح تسجيل الدخول."}</Text>}
    {cloudError && <Text style={{ color: palette.red, textAlign: "right", fontSize: 12, lineHeight: 19, marginTop: 10 }}>{cloudError}</Text>}
    {authError && <Text style={{ color: palette.red, textAlign: "right", fontSize: 12, lineHeight: 19, marginTop: 10 }}>{authError}</Text>}
    {userEmail ? <ActionButton title={busy ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"} onPress={onSignOut} palette={palette} disabled={busy} secondary /> : firebaseConfigured && googleConfigured ? <ActionButton title={!authReady ? "جارٍ التحقق من الجلسة…" : busy ? "جارٍ الاتصال بـGoogle…" : "المتابعة باستخدام Google"} onPress={onSignIn} palette={palette} disabled={!authReady || !requestReady || busy} /> : <ActionButton title="إغلاق" onPress={onClose} palette={palette} secondary />}
    {userEmail && <ActionButton title="إغلاق" onPress={onClose} palette={palette} secondary />}
  </Sheet>;
}

type DriveSettings = { state: string; message: string; accountEmail: string; available: boolean; requestReady: boolean; busy?: boolean; onConnect: () => void; onDisconnect: () => void; onSync: () => void; onRestorePhotos: () => void };
export function SettingsSheet({ visible, onClose, language, onSelectLanguage, palette, backup, drive }: { visible: boolean; onClose: () => void; language: Language; onSelectLanguage: (language: Language) => void; palette: Palette; backup?: { busy: boolean; onExport: () => void; onImport: () => void }; drive?: DriveSettings }) {
  const { t, isRTL } = useLocale();
  const options: { id: Language; label: string }[] = [{ id: "ar", label: "العربية" }, { id: "en", label: "الإنجليزية" }];
  return <Sheet visible={visible} onClose={onClose} title={t("الإعدادات")} palette={palette}>
    <Text style={[styles.fieldLabel, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("اللغة")}</Text>
    <View style={[styles.languageChoices, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      {options.map((option) => <Pressable key={option.id} onPress={() => { onSelectLanguage(option.id); onClose(); }} style={[styles.languageChoice, { backgroundColor: language === option.id ? palette.paleGreen : palette.card, borderColor: language === option.id ? palette.green : palette.border }]}><Text style={{ color: language === option.id ? palette.green : palette.text, fontWeight: "800" }}>{t(option.label)}</Text>{language === option.id ? <Ionicons name="checkmark-circle" size={17} color={palette.green} /> : null}</Pressable>)}
    </View>
    {backup ? <>
      <Text style={[styles.fieldLabel, { color: palette.muted, textAlign: isRTL ? "right" : "left", marginTop: 20 }]}>{t("نسخ البيانات واستعادتها")}</Text>
      <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 18, textAlign: isRTL ? "right" : "left" }}>{t("احفظ أو استعد ملف JSON محلياً. صور الإشعارات لا تدخل في هذا الملف.")}</Text>
      <ActionButton title={backup.busy ? t("جارٍ تجهيز الملف…") : t("تصدير نسخة إلى ملف")} onPress={backup.onExport} palette={palette} disabled={backup.busy} />
      <ActionButton title={backup.busy ? t("جارٍ قراءة الملف…") : t("استيراد نسخة من ملف")} onPress={backup.onImport} palette={palette} disabled={backup.busy} secondary />
    </> : null}
    {drive ? <>
      <Text style={[styles.fieldLabel, { color: palette.muted, textAlign: isRTL ? "right" : "left", marginTop: 20 }]}>{t("Google Drive")}</Text>
      <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 19, textAlign: isRTL ? "right" : "left" }}>{drive.accountEmail ? `${t("الحساب")}: ${drive.accountEmail}` : drive.available ? t("يربط Drive نسخة بيانات مستقلة وصور الإشعارات على هذا الحساب.") : t("ربط Google Drive متاح في تطبيق الهاتف فقط.")}</Text>
      {drive.message ? <Text style={{ color: drive.state === "error" ? palette.red : palette.green, fontSize: 12, lineHeight: 19, textAlign: isRTL ? "right" : "left", marginTop: 7 }}>{t(drive.message)}</Text> : null}
      {!drive.available ? null : drive.state === "connected" || drive.state === "syncing" ? <>
        <ActionButton title={drive.state === "syncing" || drive.busy ? t("جارٍ تحديث النسخة…") : t("مزامنة الآن")} onPress={drive.onSync} palette={palette} disabled={drive.state === "syncing" || drive.busy} />
        <ActionButton title={drive.busy ? t("جارٍ استعادة الصور…") : t("استعادة صور الإشعارات من Drive")} onPress={drive.onRestorePhotos} palette={palette} secondary disabled={drive.busy} />
        <ActionButton title={t("فصل Drive من هذا الجهاز")} onPress={drive.onDisconnect} palette={palette} secondary />
      </> : <ActionButton title={drive.state === "connecting" ? t("جارٍ الربط…") : t("ربط Google Drive")} onPress={drive.onConnect} palette={palette} disabled={!drive.requestReady || drive.state === "connecting"} />}
      <Text style={{ color: palette.muted, fontSize: 10, lineHeight: 17, textAlign: isRTL ? "right" : "left", marginTop: 8 }}>{t("تحتاج إعداد OAuth الأصلي في Google Cloud؛ راجع GOOGLE_DRIVE_SETUP.md. صور Drive منفصلة عن Firestore والنسخة JSON.")}</Text>
    </> : null}
  </Sheet>;
}

export function confirmDelete(entry: LedgerEntry, onConfirm: () => void, language: Language = "ar") {
  const title = translateText(language, "حذف الحركة؟");
  const message = translateText(language, "سيُعاد احتساب الرصيد بعد حذف حركة {amount}.", { amount: formatAmount(entry.amount, language) });
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: translateText(language, "إلغاء"), style: "cancel" },
    { text: translateText(language, "حذف"), style: "destructive", onPress: onConfirm },
  ]);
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
  fieldLabel: { fontSize: 13, fontWeight: "700", textAlign: "right", marginBottom: 8, marginTop: 12 },
  input: { borderWidth: 1, borderRadius: 15, paddingHorizontal: 15, paddingVertical: 13, fontSize: 15 },
  choiceRow: { flexDirection: "row-reverse", gap: 10, marginTop: 4 },
  directionChoice: { flex: 1, minHeight: 50, borderWidth: 1, borderRadius: 15, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8 },
  kindChoice: { flex: 1, minHeight: 45, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  helper: { textAlign: "right", fontSize: 12, marginTop: 14, marginBottom: 18 },
  primaryButton: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", marginTop: 12 },
  amountInputWrap: { minHeight: 58, borderWidth: 1, borderRadius: 15, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 8 },
  amountInput: { flex: 1, fontSize: 19, fontWeight: "700", paddingHorizontal: 10, paddingVertical: 9 },
  calcMini: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  calcDisplay: { borderRadius: 17, borderWidth: 1, padding: 17, minHeight: 95, justifyContent: "center", marginBottom: 14 },
  calcGrid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  calcKey: { width: "23%", height: 48, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  calcActions: { flexDirection: "row-reverse", gap: 10, marginTop: 12 },
  personHero: { borderRadius: 17, padding: 13, flexDirection: "row-reverse", alignItems: "center", gap: 11, borderWidth: 1 },
  avatar: { width: 43, height: 43, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  historyHeader: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginTop: 21, marginBottom: 8 },
  historyActions: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  addSmall: { flexDirection: "row-reverse", alignItems: "center", gap: 3 },
  historyRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  personActions: { flexDirection: "row-reverse", gap: 6, marginTop: 9 },
  personAction: { flex: 1, minHeight: 38, borderRadius: 12, borderWidth: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  entryActions: { flexDirection: "row-reverse", gap: 11, alignItems: "center" },
  settledBanner: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 14, paddingVertical: 13, marginTop: 12 },
  emptyHistory: { alignItems: "center", padding: 26 },
  syncBanner: { flexDirection: "row-reverse", gap: 13, alignItems: "center", padding: 15, borderRadius: 17, marginBottom: 20 },
  syncTitle: { textAlign: "right", fontWeight: "800", fontSize: 16, marginBottom: 8 },
  syncCopy: { textAlign: "right", fontSize: 13, lineHeight: 22 },
  requirementBox: { borderWidth: 1, borderRadius: 15, padding: 13, marginTop: 17, marginBottom: 9 },
  cloudState: { borderWidth: 1, borderRadius: 14, padding: 13, flexDirection: "row-reverse", alignItems: "center", gap: 8, marginBottom: 15 },
  cloudDot: { width: 8, height: 8, borderRadius: 4 },
  languageChoices: { gap: 10 },
  languageChoice: { flex: 1, minHeight: 49, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
});
