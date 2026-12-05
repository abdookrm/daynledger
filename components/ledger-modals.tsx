import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { releaseNotesAsText, type AppRelease } from "@/lib/app-updates";
import { evaluateExpression, formatAmount, formatDateTime, normalizeDigits, type DebtDirection, type EntryKind, type LedgerEntry, type Person } from "@/lib/ledger";
import { normalizeSourceAccountNumber } from "@/lib/transaction-receipts";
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
  const { language, isRTL, t } = useLocale();
  const [accountSearchState, setAccountSearchState] = useState({ personId: person?.id ?? "", query: "" });
  const accountSearch = accountSearchState.personId === person?.id ? accountSearchState.query : "";
  const setAccountSearch = (query: string) => setAccountSearchState({ personId: person?.id ?? "", query });
  const closeHistory = () => { setAccountSearchState({ personId: "", query: "" }); onClose(); };
  const ordered = useMemo(() => {
    const query = normalizeSourceAccountNumber(accountSearch);
    return [...entries]
      .filter((entry) => !query || normalizeSourceAccountNumber(entry.sourceAccountNumber ?? "").includes(query))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }, [entries, accountSearch]);
  return <Sheet visible={visible && !!person} onClose={closeHistory} title="تفاصيل الحساب" palette={palette}>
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
    <View style={[styles.historySearch, { backgroundColor: palette.input, borderColor: palette.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
      <Ionicons name="search-outline" size={18} color={palette.muted} />
      <TextInput
        accessibilityLabel={t("بحث برقم الحساب المحول منه")}
        value={accountSearch}
        onChangeText={setAccountSearch}
        placeholder={t("بحث برقم الحساب المحول منه")}
        placeholderTextColor={palette.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={180}
        returnKeyType="search"
        style={[styles.historySearchInput, { color: palette.text, textAlign: isRTL ? "right" : "left", writingDirection: "ltr" }]}
      />
      {accountSearch ? <Pressable onPress={() => setAccountSearch("")} accessibilityRole="button" accessibilityLabel={t("مسح البحث")} hitSlop={8}><Ionicons name="close-circle" size={19} color={palette.muted} /></Pressable> : null}
    </View>
    <Text style={{ color: palette.muted, fontSize: 10, textAlign: isRTL ? "right" : "left", marginTop: 5, marginBottom: 8 }}>{t("يمكنك إدخال جزء من الرقم؛ تُتجاهل المسافات والشرطات.")}</Text>
    <ScrollView style={{ maxHeight: 330 }} showsVerticalScrollIndicator={false}>
      {ordered.length === 0 ? <View style={styles.emptyHistory}><Ionicons name={entries.length ? "search-outline" : "receipt-outline"} size={24} color={palette.muted} /><Text style={{ color: palette.muted, marginTop: 8, textAlign: "center" }}>{entries.length ? t("لا توجد حركات تطابق رقم الحساب.") : t("لا توجد حركات بعد")}</Text></View> : ordered.map((entry) => <View key={entry.id} style={[styles.historyRow, { borderBottomColor: palette.border }]}>
        <View style={{ flex: 1 }}><Text style={{ color: palette.text, fontWeight: "700", textAlign: "right" }}>{entry.kind === "debt" ? "مبلغ مضاف" : "سداد"}{entry.note ? ` · ${entry.note}` : ""}</Text>{entry.transactionNumber ? <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 3 }}>رقم العملية: {entry.transactionNumber}</Text> : null}{entry.transferDate ? <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 3 }}><Text>تاريخ التحويل</Text>: {entry.transferDate}</Text> : null}{entry.sourceAccountNumber ? <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 3 }}><Text>رقم الحساب المحول منه</Text>: {entry.sourceAccountNumber}</Text> : null}<Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 4 }}>{formatDateTime(entry.occurredAt, language)} · {entry.deviceModel}</Text>{entry.updatedAt && <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 3 }}>عُدلت {formatDateTime(entry.updatedAt, language)} · {entry.updatedByDevice}</Text>}</View>
        <View style={{ alignItems: "flex-end", gap: 7 }}><Text style={{ color: entry.kind === "debt" ? palette.green : palette.red, fontWeight: "800" }}>{entry.kind === "debt" ? "+" : "−"}{formatAmount(entry.amount, language)}</Text><View style={styles.entryActions}><Pressable onPress={() => onEdit(entry)} hitSlop={8} accessibilityLabel="تعديل الحركة"><Ionicons name="create-outline" size={17} color={palette.green} /></Pressable><Pressable onPress={() => onDelete(entry)} hitSlop={8} accessibilityLabel="حذف الحركة"><Ionicons name="trash-outline" size={16} color={palette.muted} /></Pressable></View></View>
      </View>)}
    </ScrollView>
    {balance === 0 ? <View style={[styles.settledBanner, { backgroundColor: palette.paleGreen }]}><Ionicons name="checkmark-circle-outline" size={18} color={palette.green} /><Text style={{ color: palette.green, fontWeight: "700", fontSize: 13 }}>الحساب مسدد بالكامل</Text></View> : <ActionButton title={`تحديد كمسدد · ${formatAmount(Math.abs(balance), language)}`} onPress={onSettle} palette={palette} />}
  </Sheet>;
}

export function LocalStorageInfoSheet({ visible, onClose, storageStatus, legacyLocalSnapshotAvailable, onImportPreviousSnapshot, palette }: { visible: boolean; onClose: () => void; storageStatus: "loading" | "saving" | "saved" | "error"; legacyLocalSnapshotAvailable: boolean; onImportPreviousSnapshot: () => void; palette: Palette }) {
  const { t } = useLocale();
  const storageError = storageStatus === "error";
  const requestPreviousImport = () => {
    const title = t("استيراد النسخة المحلية السابقة؟");
    const message = t("سيُستورد أحدث سجل مخزن محلياً لمستخدم سابق إلى هذا الجهاز. لن يتصل التطبيق بـFirestore؛ وقد تكون نسخة الجهاز السابقة قد تضمنت بيانات نُقلت إليه سابقاً. سيحل الاستيراد محل دفتر الجهاز الحالي.");
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm(`${title}\n\n${message}`)) onImportPreviousSnapshot();
      return;
    }
    Alert.alert(title, message, [
      { text: t("إلغاء"), style: "cancel" },
      { text: t("استيراد"), onPress: onImportPreviousSnapshot },
    ]);
  };
  return <Sheet visible={visible} onClose={onClose} title={t("الحفظ المحلي")} palette={palette}>
    <View style={[styles.syncBanner, { backgroundColor: storageError ? palette.paleRed : palette.paleGreen }]}><Ionicons name={storageError ? "alert-circle-outline" : "phone-portrait-outline"} size={24} color={storageError ? palette.red : palette.green} /><View style={{ flex: 1 }}><Text style={{ color: storageError ? palette.red : palette.green, fontWeight: "800", textAlign: "right" }}>{storageError ? t("تعذر استعادة أو حفظ السجل المحلي") : storageStatus === "saving" ? t("جارٍ حفظ السجل على هذا الجهاز") : t("الحفظ على هذا الجهاز مفعّل")}</Text><Text style={{ color: palette.muted, textAlign: "right", fontSize: 12, marginTop: 4 }}>{t("تُحفظ التعديلات في ذاكرة هذا الجهاز. لا يقرأ التطبيق سجلات Firestore.")}</Text></View></View>
    {legacyLocalSnapshotAvailable ? <View style={[styles.requirementBox, { backgroundColor: palette.card, borderColor: palette.border }]}><Text style={{ color: palette.text, textAlign: "right", fontWeight: "700", lineHeight: 20 }}>{t("عُثر على سجل محلي سابق مرتبط بحساب. لم يُحمّل تلقائياً؛ يمكنك استيراد أحدث نسخة موجودة على هذا الجهاز فقط.")}</Text><ActionButton title={t("استيراد النسخة المحلية السابقة")} onPress={requestPreviousImport} palette={palette} secondary /></View> : null}
    <Text style={[styles.syncCopy, { color: palette.muted }]}>{t("يمكن ربط Google Drive اختيارياً من الإعدادات بتفويض مستقل. هذا لا يعيد تفعيل تسجيل الدخول للتطبيق أو مزامنة Firestore.")}</Text>
    <ActionButton title={t("إغلاق")} onPress={onClose} palette={palette} secondary />
  </Sheet>;
}

type DriveSettings = { state: string; message: string; accountEmail: string; available: boolean; requestReady: boolean; busy?: boolean; onConnect: () => void; onDisconnect: () => void; onSync: () => void; onRestorePhotos: () => void };
type BackupSettings = { busy: boolean; onExport: () => void; onImport: () => void; weekly?: { busy: boolean; state: "never" | "local" | "synced" | "error"; lastLocalAt: number | null; onCreate: () => void; onShare: () => void } };
type UpdateSettings = { version: string; checkState: "idle" | "checking" | "up-to-date" | "available" | "error"; infoState: "idle" | "loading" | "loaded" | "unavailable" | "error"; onCheck: () => void; onShowCurrentVersion: () => void };
export function SettingsSheet({ visible, onClose, language, onSelectLanguage, palette, backup, drive, updates }: { visible: boolean; onClose: () => void; language: Language; onSelectLanguage: (language: Language) => void; palette: Palette; backup?: BackupSettings; drive?: DriveSettings; updates?: UpdateSettings }) {
  const { t, isRTL } = useLocale();
  const confirmRestore = () => {
    const title = t("استعادة نسخة ZIP؟");
    const message = t("ستستبدل هذه النسخة بيانات الدفتر وصور الإشعارات المحلية وإعدادات اللغة والمظهر الحالية.");
    const proceed = () => backup?.onImport();
    if (Platform.OS === "web" && typeof window !== "undefined") { if (window.confirm(`${title}\n\n${message}`)) proceed(); return; }
    Alert.alert(title, message, [{ text: t("إلغاء"), style: "cancel" }, { text: t("استعادة"), style: "destructive", onPress: proceed }]);
  };
  const options: { id: Language; label: string }[] = [{ id: "ar", label: "العربية" }, { id: "en", label: "الإنجليزية" }];
  return <Sheet visible={visible} onClose={onClose} title={t("الإعدادات")} palette={palette}>
    <Text style={[styles.fieldLabel, { color: palette.muted, textAlign: isRTL ? "right" : "left" }]}>{t("اللغة")}</Text>
    <View style={[styles.languageChoices, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      {options.map((option) => <Pressable key={option.id} onPress={() => { onSelectLanguage(option.id); onClose(); }} style={[styles.languageChoice, { backgroundColor: language === option.id ? palette.paleGreen : palette.card, borderColor: language === option.id ? palette.green : palette.border }]}><Text style={{ color: language === option.id ? palette.green : palette.text, fontWeight: "800" }}>{t(option.label)}</Text>{language === option.id ? <Ionicons name="checkmark-circle" size={17} color={palette.green} /> : null}</Pressable>)}
    </View>
    {updates ? <View style={[styles.requirementBox, { backgroundColor: palette.card, borderColor: palette.border, marginTop: 20 }]}>
      <Text style={{ color: palette.text, textAlign: isRTL ? "right" : "left", fontWeight: "800" }}>{t("تحديثات التطبيق")}</Text>
      <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 18, textAlign: isRTL ? "right" : "left", marginTop: 5 }}>{t("يُفحص التحديث عند فتح التطبيق؛ سيظهر هذا التنبيه مرة واحدة لكل إصدار جديد.")}</Text>
      <ActionButton title={updates.checkState === "checking" ? t("جارٍ التحقق من GitHub…") : t("تحقق من وجود تحديث")} onPress={updates.onCheck} palette={palette} disabled={updates.checkState === "checking"} />
      {updates.checkState !== "idle" && updates.checkState !== "checking" ? <Text accessibilityLiveRegion="polite" style={{ color: updates.checkState === "error" ? palette.red : palette.green, fontSize: 12, lineHeight: 18, textAlign: isRTL ? "right" : "left", marginTop: 8 }}>{t(updates.checkState === "up-to-date" ? "هذا أحدث إصدار متاح." : updates.checkState === "available" ? "يتوفر إصدار أحدث على GitHub." : "تعذر التحقق من التحديثات. تحقق من اتصال الإنترنت وحاول مجدداً.")}</Text> : null}
      <ActionButton title={updates.infoState === "loading" ? t("جارٍ تحميل معلومات الإصدار…") : t("معلومات الإصدار الحالي (الإصدار {version})", { version: updates.version })} onPress={updates.onShowCurrentVersion} palette={palette} secondary disabled={updates.infoState === "loading"} />
      {updates.infoState === "unavailable" || updates.infoState === "error" ? <Text style={{ color: updates.infoState === "error" ? palette.red : palette.muted, fontSize: 11, lineHeight: 17, textAlign: isRTL ? "right" : "left", marginTop: 6 }}>{t("ملاحظات الإصدار غير متاحة حالياً.")}</Text> : null}
    </View> : null}
    {backup ? <>
      <Text style={[styles.fieldLabel, { color: palette.muted, textAlign: isRTL ? "right" : "left", marginTop: 20 }]}>{t("نسخ البيانات واستعادتها")}</Text>
      <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 18, textAlign: isRTL ? "right" : "left" }}>{t("ينشئ ZIP يحتوي دفتر الحسابات وصور الإشعارات المحلية وإعدادات اللغة والمظهر، باسم يتضمن تاريخ ووقت النسخ. خزّنه في أي سحابة تختارها.")}</Text>
      <ActionButton title={backup.busy ? t("جارٍ تجهيز النسخة…") : t("تصدير نسخة كاملة ZIP")} onPress={backup.onExport} palette={palette} disabled={backup.busy} />
      <ActionButton title={backup.busy ? t("جارٍ استعادة النسخة…") : t("استعادة نسخة ZIP")} onPress={confirmRestore} palette={palette} disabled={backup.busy} secondary />
      {backup.weekly ? <View style={[styles.requirementBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={{ color: palette.text, textAlign: isRTL ? "right" : "left", fontWeight: "800" }}>{t("النسخ الأسبوعي التلقائي")}</Text>
        <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 19, textAlign: isRTL ? "right" : "left", marginTop: 6 }}>{t("ينشئ ZIP كاملاً ويحفظه على الهاتف، ويرفعه إلى مجلد النسخ الأسبوعية في Drive عند ربطه. تُحفظ أحدث خمس نسخ في كل وجهة.")}</Text>
        <Text style={{ color: palette.muted, fontSize: 11, lineHeight: 18, textAlign: isRTL ? "right" : "left", marginTop: 7 }}>{backup.weekly.lastLocalAt ? t("آخر نسخة محلية: {date}", { date: new Date(backup.weekly.lastLocalAt).toLocaleString(language === "ar" ? "ar-EG" : "en-US") }) : t("لم تُنشأ نسخة أسبوعية بعد.")}</Text>
        <Text style={{ color: backup.weekly.state === "error" ? palette.red : palette.green, fontSize: 11, lineHeight: 18, textAlign: isRTL ? "right" : "left", marginTop: 4 }}>{t(backup.weekly.state === "synced" ? "تم رفع أحدث نسخة إلى Drive." : backup.weekly.state === "error" ? "تعذر رفع النسخة إلى Drive؛ النسخة المحلية محفوظة." : backup.weekly.state === "local" ? "النسخة المحلية محفوظة؛ لم يُؤكد رفعها إلى Drive." : "سيُحفظ أول ZIP عند بدء الجدولة أو فتح التطبيق.")}</Text>
        {Platform.OS === "web" ? <Text style={{ color: palette.muted, fontSize: 11, lineHeight: 18, textAlign: isRTL ? "right" : "left", marginTop: 5 }}>{t("النسخ الأسبوعي التلقائي ومشاركة النسخ المحفوظة متاحان في تطبيق الهاتف فقط.")}</Text> : <>
          <Text style={{ color: palette.muted, fontSize: 10, lineHeight: 17, textAlign: isRTL ? "right" : "left", marginTop: 5 }}>{t("مهام الخلفية خاضعة لسياسات الهاتف؛ قد يؤخرها النظام، لذلك لا يوجد ضمان ليوم أو ساعة محددين. عند فتح التطبيق يحاول تنفيذ النسخة المستحقة أيضاً.")}</Text>
          <ActionButton title={backup.weekly.busy ? t("جارٍ إنشاء النسخة…") : t("إنشاء نسخة الآن")} onPress={backup.weekly.onCreate} palette={palette} disabled={backup.weekly.busy || backup.busy} />
          <ActionButton title={t("مشاركة أحدث نسخة محفوظة")} onPress={backup.weekly.onShare} palette={palette} secondary />
        </>}
      </View> : null}
    </> : null}
    {drive ? <>
      <Text style={[styles.fieldLabel, { color: palette.muted, textAlign: isRTL ? "right" : "left", marginTop: 20 }]}>{t("Google Drive")}</Text>
      <Text style={{ color: palette.muted, fontSize: 12, lineHeight: 19, textAlign: isRTL ? "right" : "left" }}>{drive.accountEmail ? `${t("الحساب")}: ${drive.accountEmail}` : drive.available ? t("Drive خيار مستقل لحفظ نسخة من السجل وصور الإشعارات بتفويض OAuth خاص به.") : t("ربط Google Drive متاح في تطبيق الهاتف فقط.")}</Text>
      {drive.message ? <Text style={{ color: drive.state === "error" ? palette.red : palette.green, fontSize: 12, lineHeight: 19, textAlign: isRTL ? "right" : "left", marginTop: 7 }}>{t(drive.message)}</Text> : null}
      {!drive.available ? null : drive.state === "connected" || drive.state === "syncing" ? <>
        <ActionButton title={drive.state === "syncing" || drive.busy ? t("جارٍ تحديث النسخة…") : t("مزامنة الآن")} onPress={drive.onSync} palette={palette} disabled={drive.state === "syncing" || drive.busy} />
        <ActionButton title={drive.busy ? t("جارٍ استعادة الصور…") : t("استعادة صور الإشعارات من Drive")} onPress={drive.onRestorePhotos} palette={palette} secondary disabled={drive.busy} />
        <ActionButton title={t("فصل Drive من هذا الجهاز")} onPress={drive.onDisconnect} palette={palette} secondary />
      </> : <ActionButton title={drive.state === "connecting" ? t("جارٍ الربط…") : t("ربط Google Drive")} onPress={drive.onConnect} palette={palette} disabled={!drive.requestReady || drive.state === "connecting"} />}
      <Text style={{ color: palette.muted, fontSize: 10, lineHeight: 17, textAlign: isRTL ? "right" : "left", marginTop: 8 }}>{t("يتطلب إعداد OAuth الأصلي في Google Cloud؛ راجع GOOGLE_DRIVE_SETUP.md. لا يستخدم Drive كلمة مرورك ولا يعتمد على Firebase أو Firestore.")}</Text>
    </> : null}
  </Sheet>;
}

export function ReleaseInfoSheet({ visible, onClose, release, palette, currentVersion }: { visible: boolean; onClose: () => void; release: AppRelease | null; palette: Palette; currentVersion: string }) {
  const { t, language, isRTL } = useLocale();
  if (!release) return null;
  const version = release.tagName.startsWith("v") ? release.tagName : `v${release.tagName}`;
  const notes = releaseNotesAsText(release.body) || t("لم تُنشر ملاحظات لهذا الإصدار.");
  const publishedDate = release.publishedAt
    ? new Date(release.publishedAt).toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", { year: "numeric", month: "long", day: "numeric" })
    : null;
  const isCurrentVersion = version.replace(/^v/, "") === currentVersion.replace(/^v/, "");
  const openRelease = () => { void Linking.openURL(release.htmlUrl).catch(() => undefined); };
  return <Sheet visible={visible} onClose={onClose} title={isCurrentVersion ? t("معلومات الإصدار الحالي (الإصدار {version})", { version }) : t("الإصدار {version} متاح الآن", { version })} palette={palette}>
    <Text style={{ color: palette.text, fontSize: 16, fontWeight: "800", textAlign: isRTL ? "right" : "left" }}>{release.name}</Text>
    {publishedDate ? <Text style={{ color: palette.muted, fontSize: 11, marginTop: 5, textAlign: isRTL ? "right" : "left" }}>{t("نُشر في {date}", { date: publishedDate })}</Text> : null}
    <ScrollView style={{ maxHeight: 330, marginTop: 14 }} showsVerticalScrollIndicator>
      <Text selectable style={{ color: palette.text, fontSize: 13, lineHeight: 21, textAlign: isRTL ? "right" : "left" }}>{notes}</Text>
    </ScrollView>
    <ActionButton title={t("عرض الإصدار وتنزيل APK من GitHub")} onPress={openRelease} palette={palette} />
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
  historySearch: { minHeight: 46, borderWidth: 1, borderRadius: 13, alignItems: "center", gap: 9, paddingHorizontal: 12 },
  historySearchInput: { flex: 1, minHeight: 44, paddingVertical: 8, fontSize: 13 },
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
