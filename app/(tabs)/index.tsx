import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useEffect, useMemo, useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { Image, Platform, Pressable, ScrollView, StatusBar, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AddEntrySheet, AddPersonSheet, CalculatorSheet, LocalStorageInfoSheet, PersonHistorySheet, ReleaseInfoSheet, SettingsSheet, confirmDelete } from "@/components/ledger-modals";
import { BackupSheet, EditEntrySheet, EditPersonSheet, confirmBackupImport, confirmDeletePerson, confirmSettlement, showNotice } from "@/components/ledger-management";
import { TransactionReceiptSheet } from "@/components/transaction-receipt";
import { ReceiptArchiveSheet } from "@/components/receipt-archive";
import { useLedgerApp } from "@/hooks/use-ledger-app";
import { useWeeklyBackup } from "@/hooks/use-weekly-backup";
import { useAppUpdates } from "@/hooks/use-app-updates";
import type { AppRelease } from "@/lib/app-updates";
import { exportLedgerBackup, pickLedgerBackup } from "@/lib/ledger-backup";
import { exportFullBackup, restoreFullBackup } from "@/lib/full-backup";
import { formatAmount, settlementMovementForBalance, type DebtDirection, type EntryKind, type LedgerEntry, type Person } from "@/lib/ledger";
import { DuplicateTransactionError, findDuplicateTransaction } from "@/lib/transaction-receipts";
import { deleteReceiptArchive } from "@/lib/receipt-archive";
import { useThemeContext } from "@/lib/theme-provider";
import { useLocale } from "@/lib/i18n";
import { Text, TextInput, View } from "@/components/locale-native";

const THEMES = {
  light: { bg: "#F5F6F2", card: "#FFFFFF", text: "#17251F", muted: "#77837C", border: "#E5EAE5", green: "#16745B", deep: "#115B48", paleGreen: "#E6F2EB", red: "#C65D4D", paleRed: "#F9EAE7", input: "#F8F9F7", white: "#FFFFFF", track: "#E9EDE9" },
  dark: { bg: "#111A16", card: "#1A2620", text: "#F1F5F1", muted: "#A0ADA4", border: "#2A3931", green: "#6BC79F", deep: "#173E30", paleGreen: "#203C30", red: "#EF9385", paleRed: "#402923", input: "#202D26", white: "#FFFFFF", track: "#2A3931" },
};

type Filter = "all" | DebtDirection;
const FILTERS: { id: Filter; title: string }[] = [{ id: "all", title: "الكل" }, { id: "receivable", title: "لي" }, { id: "payable", title: "علي" }];

export default function HomeScreen() {
  const { language, setLanguage, t } = useLocale();
  const { colorScheme, setColorScheme } = useThemeContext();
  const dark = colorScheme === "dark";
  const palette = dark ? THEMES.dark : THEMES.light;
  const { ledger, drive, deviceModel } = useLedgerApp();
  const weeklyBackup = useWeeklyBackup(drive.connected);
  const appVersion = Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? "1.1.0";
  const appUpdates = useAppUpdates(appVersion, ledger.ready);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [addPersonVisible, setAddPersonVisible] = useState(false);
  const [entryPerson, setEntryPerson] = useState<Person | null>(null);
  const [historyPerson, setHistoryPerson] = useState<Person | null>(null);
  const [calculatorVisible, setCalculatorVisible] = useState(false);
  const [calculatorSession, setCalculatorSession] = useState(0);
  const [calculatorFromEntry, setCalculatorFromEntry] = useState(false);
  const [calculatorResult, setCalculatorResult] = useState<number | undefined>();
  const [storageInfoVisible, setStorageInfoVisible] = useState(false);
  const [backupVisible, setBackupVisible] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [releaseDialog, setReleaseDialog] = useState<AppRelease | null>(null);
  const [receiptPerson, setReceiptPerson] = useState<Person | null>(null);
  const [receiptImageUri, setReceiptImageUri] = useState("");
  const [archivePerson, setArchivePerson] = useState<Person | null>(null);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);

  useEffect(() => {
    AsyncStorage.getItem("daynledger.theme").then((value) => {
      if (value === "light" || value === "dark") setColorScheme(value);
    }).catch(() => undefined);
  }, [setColorScheme]);

  const showCurrentVersionInfo = async () => {
    const release = await appUpdates.showCurrentVersionInfo();
    if (release) setReleaseDialog(release);
  };

  const peopleWithBalance = useMemo(() => ledger.people
    .filter((person) => filter === "all" || person.direction === filter)
    .filter((person) => !search.trim() || person.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => Math.abs(ledger.balances.get(b.id) ?? 0) - Math.abs(ledger.balances.get(a.id) ?? 0)), [ledger.people, ledger.balances, filter, search]);

  const gross = ledger.totals.receivable + ledger.totals.payable;
  const receivablePct = gross > 0 ? (ledger.totals.receivable / gross) * 100 : 50;
  const amount = (value: number) => formatAmount(value, language);
  const today = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-US", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const statusText = ledger.legacyLocalSnapshotAvailable && !ledger.people.length ? "عُثر على نسخة محلية سابقة" : ledger.storageStatus === "error" ? "تعذر الحفظ" : ledger.storageStatus === "saving" ? "جارٍ الحفظ" : "محفوظ محلياً";
  const statusColor = ledger.storageStatus === "error" ? palette.red : palette.green;

  const addPerson = (name: string, direction: DebtDirection) => ledger.addPerson(name, direction);
  const addEntry = (kind: EntryKind, amount: number, note: string) => {
    if (entryPerson) ledger.addEntry(entryPerson.id, kind, amount, note, deviceModel);
  };
  const addReceiptEntry = async (personId: string, kind: EntryKind, value: number, note: string, transactionNumber: string, imageUri: string, transferDate: string, sourceAccountNumber: string) => {
    const selectedPerson = ledger.people.find((item) => item.id === personId);
    if (!selectedPerson) return;
    const duplicate = findDuplicateTransaction(ledger.entries, transactionNumber);
    if (duplicate) throw new DuplicateTransactionError(duplicate.personId);
    ledger.addEntry(selectedPerson.id, kind, value, note, deviceModel, transactionNumber, transferDate, sourceAccountNumber);
  };
  const openCalculator = (fromEntry: boolean) => {
    setCalculatorSession((current) => current + 1);
    setCalculatorFromEntry(fromEntry);
    setCalculatorVisible(true);
  };
  const changeTheme = () => {
    const next = dark ? "light" : "dark";
    setColorScheme(next);
    AsyncStorage.setItem("daynledger.theme", next).catch(() => undefined);
  };
  const exportBackup = async () => {
    setBackupBusy(true);
    try {
      await exportLedgerBackup({ people: ledger.people, entries: ledger.entries });
      if (Platform.OS === "web") showNotice("تم التصدير", "تم تنزيل ملف النسخة الاحتياطية بصيغة JSON.", language);
    } catch (error) {
      showNotice("تعذر التصدير", error instanceof Error ? error.message : "حدث خطأ أثناء إنشاء الملف.", language);
    } finally {
      setBackupBusy(false);
    }
  };
  const importBackup = async () => {
    setBackupBusy(true);
    try {
      const preview = await pickLedgerBackup();
      if (preview) confirmBackupImport(preview, () => {
        ledger.replaceLedger(preview.data);
        setBackupVisible(false);
        const counts = new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 0 });
        showNotice("اكتمل الاستيراد", `تم استعادة ${counts.format(preview.data.people.length)} شخصاً و${counts.format(preview.data.entries.length)} حركة.`, language);
      }, language);
    } catch (error) {
      showNotice("تعذر استيراد الملف", error instanceof Error ? error.message : "تحقق من أن الملف نسخة سجل ديون صالحة.", language);
    } finally {
      setBackupBusy(false);
    }
  };
  const exportFullZip = async () => {
    setBackupBusy(true);
    try { const fileName = await exportFullBackup({ people: ledger.people, entries: ledger.entries }); showNotice("تم التصدير", `تم تجهيز النسخة الكاملة: ${fileName}`, language); }
    catch (error) { showNotice("تعذر التصدير", error instanceof Error ? error.message : "تعذر إنشاء ملف النسخة.", language); }
    finally { setBackupBusy(false); }
  };
  const restoreFullZip = async () => {
    setBackupBusy(true);
    try { const result = await restoreFullBackup((data, settings) => { ledger.replaceLedger(data); if (settings["daynledger.language.v1"] === "ar" || settings["daynledger.language.v1"] === "en") setLanguage(settings["daynledger.language.v1"]); if (settings["daynledger.theme"] === "light" || settings["daynledger.theme"] === "dark") setColorScheme(settings["daynledger.theme"]); }); showNotice("اكتملت الاستعادة", `تمت استعادة ${result.people} شخصاً و${result.entries} حركة و${result.photos} صورة.`, language); }
    catch (error) { if (!(error instanceof Error && error.message === "لم يتم اختيار ملف.")) showNotice("تعذرت الاستعادة", error instanceof Error ? error.message : "تعذر قراءة ملف النسخة.", language); }
    finally { setBackupBusy(false); }
  };
  const createWeeklyZip = async () => {
    try {
      const result = await weeklyBackup.createNow();
      const message = result.state === "synced" ? "أُنشئت النسخة وحُفظت على الهاتف ورُفعت إلى Drive." : result.state === "error" ? "أُنشئت النسخة محلياً؛ تعذر رفعها إلى Drive وسيعاد المحاولة لاحقاً." : "أُنشئت النسخة وحُفظت على الهاتف. اربط Drive لرفع نسخة سحابية.";
      showNotice("اكتمل النسخ الأسبوعي", message, language);
    } catch (error) {
      showNotice("تعذر إنشاء النسخة الأسبوعية", error instanceof Error ? error.message : "تعذر إنشاء النسخة.", language);
    }
  };
  const shareWeeklyZip = async () => {
    try { await weeklyBackup.shareLatest(); }
    catch (error) { showNotice("تعذرت مشاركة النسخة", error instanceof Error ? error.message : "تعذرت مشاركة الملف.", language); }
  };

  if (!ledger.ready) {
    return <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}><View style={styles.loading}><Text style={{ color: palette.muted, marginTop: 12 }}>{t("جارٍ استعادة السجل من ذاكرة هذا الجهاز…")}</Text></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={["top", "left", "right"]}>
      <StatusBar barStyle={dark ? "light-content" : "dark-content"} />
      <View style={styles.page}>
        <View style={styles.topBar}>
          <View style={styles.brandGroup}>
            <View style={[styles.brandMark, { backgroundColor: palette.paleGreen }]}>{Platform.OS === "web" ? <Image source={{ uri: "/manus-storage/async-images/CqYXUVYYqQ9kB3d9T9LQs0/image-1.webp" }} style={styles.brandImage} /> : <Image source={require("../../assets/images/icon.png")} style={styles.brandImage} />}</View>
            <View><Text style={[styles.brandName, { color: palette.text }]}>سجل الديون</Text><Text style={[styles.brandSub, { color: palette.muted }]}>دفتر حساباتك اليومي</Text></View>
          </View>
          <View style={styles.topActions}>
            <Pressable onPress={() => setStorageInfoVisible(true)} style={[styles.iconButton, { backgroundColor: palette.card, borderColor: palette.border }]} accessibilityLabel={t("حالة الحفظ المحلي")}><Ionicons name="phone-portrait-outline" size={19} color={palette.muted} /></Pressable>
            <Pressable onPress={() => openCalculator(false)} style={[styles.iconButton, { backgroundColor: palette.card, borderColor: palette.border }]} accessibilityLabel={t("الآلة الحاسبة")}><Ionicons name="calculator-outline" size={19} color={palette.green} /></Pressable>
            <Pressable onPress={changeTheme} style={[styles.iconButton, { backgroundColor: palette.card, borderColor: palette.border }]} accessibilityLabel={t("تغيير المظهر")}><Ionicons name={dark ? "sunny-outline" : "moon-outline"} size={19} color={palette.text} /></Pressable>
            <Pressable onPress={() => setSettingsVisible(true)} style={[styles.iconButton, { backgroundColor: palette.card, borderColor: palette.border }]} accessibilityLabel={t("الإعدادات")}><Ionicons name="settings-outline" size={19} color={palette.text} /></Pressable>
          </View>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.greetingRow}>
            <View><Text style={[styles.greeting, { color: palette.text }]}>حسابك بوضوح</Text><Text style={[styles.dateText, { color: palette.muted }]}>{today}</Text></View>
            <View style={[styles.localBadge, { backgroundColor: statusColor === palette.red ? palette.paleRed : palette.paleGreen }]}><View style={[styles.dot, { backgroundColor: statusColor }]} /><Text style={{ color: statusColor, fontSize: 11, fontWeight: "700" }}>{statusText}</Text></View>
          </View>

          <View style={[styles.netCard, { backgroundColor: dark ? "#173E30" : "#145D49" }]}>
            <View style={styles.netTopLine}><Text style={styles.netCaption}>صافي رصيدك</Text><View style={styles.netIcon}><Ionicons name="swap-vertical-outline" size={16} color="#D3EEE1" /></View></View>
            <Text style={styles.netAmount}>{amount(Math.abs(ledger.totals.net))}<Text style={styles.amountUnit}>  مبلغ</Text></Text>
            <View style={styles.netFoot}>
              <Text style={styles.netDescription}>{ledger.totals.net > 0 ? "المتبقي لك عند الآخرين" : ledger.totals.net < 0 ? "المتبقي عليك للآخرين" : "لا يوجد رصيد صافٍ حالياً"}</Text>
              <View style={styles.netTag}><Text style={styles.netTagText}>{ledger.totals.net < 0 ? "عليك" : ledger.totals.net > 0 ? "لك" : "متوازن"}</Text></View>
            </View>
            <View pointerEvents="none" style={styles.cardDecoration} />
          </View>

          <View style={styles.summaryRow}>
            <View style={[styles.summaryCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <View style={styles.summaryHead}><View style={[styles.summaryIcon, { backgroundColor: palette.paleGreen }]}><Ionicons name="arrow-down" size={16} color={palette.green} /></View><Text style={[styles.summaryLabel, { color: palette.muted }]}>مستحق لي</Text></View>
              <Text style={[styles.summaryValue, { color: palette.text }]}>{amount(ledger.totals.receivable)}</Text><Text style={[styles.summaryFoot, { color: palette.muted }]}>أطلبهم</Text>
            </View>
            <View style={[styles.summaryCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <View style={styles.summaryHead}><View style={[styles.summaryIcon, { backgroundColor: palette.paleRed }]}><Ionicons name="arrow-up" size={16} color={palette.red} /></View><Text style={[styles.summaryLabel, { color: palette.muted }]}>مطلوب مني</Text></View>
              <Text style={[styles.summaryValue, { color: palette.text }]}>{amount(ledger.totals.payable)}</Text><Text style={[styles.summaryFoot, { color: palette.muted }]}>يطلبون مني</Text>
            </View>
          </View>

          <View style={[styles.chartCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.chartHeader}><Text style={[styles.sectionTitle, { color: palette.text }]}>توزيع الأرصدة</Text><Text style={[styles.chartPercent, { color: palette.green }]}>{gross > 0 ? new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-US", { style: "percent", maximumFractionDigits: 0 }).format(receivablePct / 100) : "—"}</Text></View>
            <View style={[styles.progressTrack, { backgroundColor: palette.track }]}>
              <View style={[styles.progressReceivable, { width: `${gross > 0 ? receivablePct : 50}%`, backgroundColor: palette.green }]} />
              <View style={[styles.progressPayable, { width: `${gross > 0 ? 100 - receivablePct : 50}%`, backgroundColor: palette.red }]} />
            </View>
            <View style={styles.legendRow}><View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: palette.green }]} /><Text style={[styles.legendText, { color: palette.muted }]}>لي {amount(ledger.totals.receivable)}</Text></View><View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: palette.red }]} /><Text style={[styles.legendText, { color: palette.muted }]}>علي {amount(ledger.totals.payable)}</Text></View></View>
          </View>

          <View style={[styles.peopleLink,{backgroundColor:palette.card,borderColor:palette.border}]}><Ionicons name="people-outline" size={21} color={palette.green}/><View style={{flex:1}}><Text style={{color:palette.text,fontWeight:"800",textAlign:"right"}}>إدارة الزبائن</Text><Text style={{color:palette.muted,fontSize:11,textAlign:"right",marginTop:3}}>عرض الحسابات والحركات المسجلة</Text></View><Text style={{color:palette.green,fontWeight:"800"}}>{ledger.people.length}</Text></View>
          <View style={styles.footerSpace} />
        </ScrollView>
      </View>

      <View style={[styles.actionDock,{backgroundColor:palette.bg,borderTopColor:palette.border}]}><Pressable onPress={()=>setAddPersonVisible(true)} style={[styles.dockButton,{backgroundColor:palette.green}]}><Ionicons name="person-add-outline" size={18} color="#fff"/><Text style={{color:"#fff",fontWeight:"800"}}>إضافة زبون</Text></Pressable><Pressable onPress={()=>setReceiptPerson(ledger.people[0] ?? null)} style={[styles.dockButton,{backgroundColor:palette.card,borderColor:palette.border,borderWidth:1}]}><Ionicons name="camera-outline" size={18} color={palette.green}/><Text style={{color:palette.text,fontWeight:"800"}}>تصوير إشعار</Text></Pressable><Pressable onPress={()=>{void (async()=>{const result=await DocumentPicker.getDocumentAsync({type:["image/*"],copyToCacheDirectory:true});if(!result.canceled&&result.assets[0]){setReceiptImageUri(result.assets[0].uri);setReceiptPerson(ledger.people[0]??null)}})()}} style={[styles.dockButton,{backgroundColor:palette.card,borderColor:palette.border,borderWidth:1}]}><Ionicons name="folder-open-outline" size={18} color={palette.green}/><Text style={{color:palette.text,fontWeight:"800"}}>اختيار صورة</Text></Pressable></View>
      <AddPersonSheet visible={addPersonVisible} onClose={() => setAddPersonVisible(false)} onSubmit={addPerson} palette={palette} />
      <AddEntrySheet visible={!!entryPerson} person={entryPerson} onClose={() => { setEntryPerson(null); setCalculatorResult(undefined); }} onSubmit={addEntry} onCalculator={() => openCalculator(true)} calculatorResult={calculatorResult} onClearCalculatorResult={() => setCalculatorResult(undefined)} palette={palette} />
      <CalculatorSheet key={calculatorSession} visible={calculatorVisible} onClose={() => setCalculatorVisible(false)} onUse={(value) => { if (calculatorFromEntry) setCalculatorResult(value); }} palette={palette} />
      <PersonHistorySheet
        visible={!!historyPerson}
        person={historyPerson}
        entries={ledger.entries.filter((entry) => entry.personId === historyPerson?.id)}
        balance={historyPerson ? ledger.balances.get(historyPerson.id) ?? 0 : 0}
        onClose={() => setHistoryPerson(null)}
        onAdd={() => { setEntryPerson(historyPerson); setHistoryPerson(null); }}
        onScanReceipt={() => { setReceiptPerson(historyPerson); setHistoryPerson(null); }}
        onArchive={() => { setArchivePerson(historyPerson); setHistoryPerson(null); }}
        onEdit={(entry) => { setEditingEntry(entry); setHistoryPerson(null); }}
        onEditName={() => { setEditingPerson(historyPerson); setHistoryPerson(null); }}
        onDeletePerson={() => { if (historyPerson) confirmDeletePerson(historyPerson, () => { void deleteReceiptArchive(historyPerson.id).catch(() => undefined); ledger.deletePerson(historyPerson.id); setHistoryPerson(null); }, language); }}
        onSettle={() => { if (historyPerson) { const balance = ledger.balances.get(historyPerson.id) ?? 0; const movement = settlementMovementForBalance(balance); if (movement) confirmSettlement(historyPerson, balance, () => ledger.addEntry(historyPerson.id, movement.kind, movement.amount, movement.note, deviceModel), language); } }}
        onDelete={(entry) => confirmDelete(entry, () => ledger.deleteEntry(entry.id), language)}
        palette={palette}
      />
      <EditPersonSheet key={editingPerson?.id ?? "no-person"} visible={!!editingPerson} person={editingPerson} onClose={() => setEditingPerson(null)} onSubmit={(name) => { if (editingPerson) ledger.updatePersonName(editingPerson.id, name); }} palette={palette} />
      <EditEntrySheet key={editingEntry?.id ?? "no-entry"} visible={!!editingEntry} entry={editingEntry} onClose={() => setEditingEntry(null)} onSubmit={(amount, note) => { if (editingEntry) ledger.updateEntry(editingEntry.id, amount, note, deviceModel); }} palette={palette} />
      <BackupSheet visible={backupVisible} onClose={() => setBackupVisible(false)} onExport={exportBackup} onImport={importBackup} busy={backupBusy} palette={palette} />
      <SettingsSheet visible={settingsVisible} onClose={() => setSettingsVisible(false)} language={language} onSelectLanguage={setLanguage} palette={palette} updates={{ version: appVersion, checkState: appUpdates.checkState, infoState: appUpdates.infoState, onCheck: () => { void appUpdates.checkForUpdates(); }, onShowCurrentVersion: () => { void showCurrentVersionInfo(); } }} backup={{ busy: backupBusy, onExport: () => { void exportFullZip(); }, onImport: () => { void restoreFullZip(); }, weekly: { busy: weeklyBackup.busy, state: weeklyBackup.state.state, lastLocalAt: weeklyBackup.state.lastLocalAt, onCreate: () => { void createWeeklyZip(); }, onShare: () => { void shareWeeklyZip(); } } }} drive={{ state: drive.state, message: drive.message, accountEmail: drive.accountEmail, available: drive.available, requestReady: drive.requestReady, busy: drive.state === "syncing", onConnect: () => { void drive.connect(); }, onDisconnect: () => { void drive.disconnect(); }, onSync: () => { void drive.forceSync(); }, onRestorePhotos: () => { void drive.restorePhotos().catch(() => showNotice("تعذر استعادة الصور", "تعذر استعادة صور الإشعارات من Google Drive.", language)); } }} />
      <ReleaseInfoSheet visible={!!releaseDialog || !!appUpdates.noticeRelease} onClose={() => { setReleaseDialog(null); appUpdates.dismissNotice(); }} release={releaseDialog ?? appUpdates.noticeRelease} palette={palette} currentVersion={appVersion} />
      <LocalStorageInfoSheet visible={storageInfoVisible} onClose={() => setStorageInfoVisible(false)} storageStatus={ledger.storageStatus} legacyLocalSnapshotAvailable={ledger.legacyLocalSnapshotAvailable} onImportPreviousSnapshot={() => { void ledger.importPreviousLocalSnapshot(); }} palette={palette} />
      {receiptPerson ? <TransactionReceiptSheet key={receiptPerson?.id ?? "new-receipt"} visible={Boolean(receiptPerson)} person={receiptPerson} people={ledger.people} initialImageUri={receiptImageUri || undefined} entries={ledger.entries} palette={palette} onClose={() => {setReceiptPerson(null);setReceiptImageUri("")}} onSubmit={addReceiptEntry} /> : null}
      <ReceiptArchiveSheet visible={!!archivePerson} person={archivePerson} palette={palette} onClose={() => setArchivePerson(null)} onPhotoSaved={drive.uploadPhoto} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  page: { flex: 1, width: "100%", maxWidth: 560, alignSelf: "center" },
  topBar: { minHeight: 66, paddingHorizontal: 21, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  brandGroup: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  brandMark: { width: 41, height: 41, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  brandImage: { width: 29, height: 29, borderRadius: 9 },
  brandName: { fontSize: 15, fontWeight: "800", textAlign: "right" },
  brandSub: { fontSize: 10, marginTop: 2, textAlign: "right" },
  topActions: { flexDirection: "row-reverse", gap: 8 },
  iconButton: { width: 39, height: 39, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 20, paddingTop: 9, paddingBottom: 26 },
  greetingRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  greeting: { fontSize: 20, fontWeight: "800", textAlign: "right" },
  dateText: { fontSize: 11, marginTop: 3, textAlign: "right" },
  localBadge: { flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 20 },
  dot: { width: 6, height: 6, borderRadius: 4 },
  netCard: { borderRadius: 23, paddingVertical: 19, paddingHorizontal: 19, minHeight: 151, overflow: "hidden", marginBottom: 13 },
  netTopLine: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  netCaption: { color: "#D8EEE4", fontSize: 13, fontWeight: "700" },
  netIcon: { width: 31, height: 31, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  netAmount: { color: "#FFFFFF", fontSize: 35, fontWeight: "800", textAlign: "right", marginTop: 8, letterSpacing: 0.2 },
  amountUnit: { color: "#C4DED2", fontSize: 13, fontWeight: "500" },
  netFoot: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginTop: 7 },
  netDescription: { color: "#C7E1D4", fontSize: 11 },
  netTag: { borderRadius: 10, backgroundColor: "rgba(255,255,255,0.16)", paddingVertical: 5, paddingHorizontal: 10 },
  netTagText: { color: "#FFFFFF", fontWeight: "700", fontSize: 11 },
  cardDecoration: { width: 145, height: 145, borderRadius: 80, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)", position: "absolute", left: -74, top: 38 },
  summaryRow: { flexDirection: "row-reverse", gap: 11, marginBottom: 13 },
  summaryCard: { flex: 1, borderRadius: 18, borderWidth: 1, padding: 14, minHeight: 112 },
  summaryHead: { flexDirection: "row-reverse", alignItems: "center", gap: 7 },
  summaryIcon: { width: 28, height: 28, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  summaryLabel: { fontSize: 11, fontWeight: "600" },
  summaryValue: { textAlign: "right", fontSize: 22, fontWeight: "800", marginTop: 8 },
  summaryFoot: { textAlign: "right", fontSize: 10, marginTop: 1 },
  chartCard: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 14, marginBottom: 21 },
  chartHeader: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 13 },
  sectionTitle: { fontSize: 15, fontWeight: "800", textAlign: "right" },
  chartPercent: { fontSize: 12, fontWeight: "800" },
  progressTrack: { height: 9, borderRadius: 6, flexDirection: "row-reverse", overflow: "hidden" },
  progressReceivable: { height: 9, borderTopRightRadius: 6, borderBottomRightRadius: 6 },
  progressPayable: { height: 9, borderTopLeftRadius: 6, borderBottomLeftRadius: 6 },
  legendRow: { flexDirection: "row-reverse", justifyContent: "space-between", marginTop: 11 },
  legendItem: { flexDirection: "row-reverse", alignItems: "center", gap: 6 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontSize: 10 },
  sectionHeading: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginBottom: 11 },
  countText: { fontSize: 11 },
  actionRow: { flexDirection: "row-reverse", gap: 9, marginBottom: 15 },
  addPersonButton: { flex: 1, minHeight: 47, borderRadius: 15, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7 },
  addPersonText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  secondaryAction: { minWidth: 115, minHeight: 47, borderRadius: 15, borderWidth: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7 },
  secondaryActionText: { fontSize: 13, fontWeight: "700" },
  filterRow: { flexDirection: "row-reverse", gap: 7, alignItems: "center", marginBottom: 12 },
  filterPill: { paddingHorizontal: 14, height: 36, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  searchBox: { flex: 1, height: 36, borderWidth: 1, borderRadius: 12, flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingHorizontal: 9 },
  searchInput: { flex: 1, paddingVertical: 0, fontSize: 12 },
  personCard: { minHeight: 72, borderRadius: 17, borderWidth: 1, marginBottom: 8, flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 12, gap: 10 },
  personAvatar: { width: 42, height: 42, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  personInfo: { flex: 1, alignItems: "flex-end", minWidth: 0 },
  personName: { fontSize: 13, fontWeight: "700", maxWidth: "100%" },
  personMeta: { flexDirection: "row-reverse", gap: 5, alignItems: "center", marginTop: 5 },
  miniDot: { width: 5, height: 5, borderRadius: 3 },
  personBalance: { alignItems: "flex-end", minWidth: 64 },
  emptyState: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 22, paddingVertical: 23, alignItems: "center" },
  emptyIcon: { width: 55, height: 55, borderRadius: 19, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptyCopy: { textAlign: "center", fontSize: 12, lineHeight: 19, marginTop: 6, maxWidth: 270 },
  emptyButton: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9, marginTop: 15 },
  footerSpace: { height: 18 },
  peopleLink:{minHeight:66,borderWidth:1,borderRadius:17,paddingHorizontal:14,flexDirection:"row-reverse",alignItems:"center",gap:10,marginTop:4},
  actionDock:{flexDirection:"row-reverse",gap:7,paddingHorizontal:12,paddingTop:10,paddingBottom:10,borderTopWidth:1},
  dockButton:{flex:1,minHeight:47,borderRadius:14,alignItems:"center",justifyContent:"center",flexDirection:"row-reverse",gap:5,paddingHorizontal:4},
});
