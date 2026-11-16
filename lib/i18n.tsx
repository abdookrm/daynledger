import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type Language = "ar" | "en";
type Params = Record<string, string | number>;
type LocaleContextValue = { language: Language; isRTL: boolean; setLanguage: (language: Language) => void; toggleLanguage: () => void; t: (key: string, params?: Params) => string };

const LANGUAGE_KEY = "daynledger.language.v1";
const ENGLISH: Record<string, string> = {
  "سجل الديون": "Debt Ledger",
  "جارٍ التحقق من الحساب واستعادة السجل…": "Checking account and restoring ledger…",
  "على حساب": "Account",
  "عُدلت": "Edited",
  "المزامنة عبر Google وFirestore": "Google and Firestore sync",
  "يوجد رقم عملية مكرر داخل السجل المحلي؛ لم تتم مزامنة هذه التغييرات.": "Duplicate transaction numbers were found locally; these changes were not synced.",
  "حفظ الصور محلياً متاح في تطبيق الهاتف فقط.": "Saving local images is available in the mobile app only.",
  "تعذر حفظ الصورة من مصدر غير محلي.": "Could not save the image from a non-local source.",
  "التعرف المحلي على النصوص متاح في إصدار الهاتف فقط. افتح التطبيق على Android أو iPhone.": "On-device text recognition is available only in the mobile app. Open it on Android or iPhone.",
  "دفتر حساباتك اليومي": "Your daily ledger",
  "الكل": "All",
  "لي": "To collect",
  "علي": "To pay",
  "متصفح الويب": "Web browser",
  "جهاز غير معروف": "Unknown device",
  "تعذر الحفظ": "Save failed",
  "جارٍ الحفظ": "Saving",
  "متصل بالسحابة": "Synced to cloud",
  "جارٍ المزامنة": "Syncing",
  "دون اتصال": "Offline",
  "مشكلة مزامنة": "Sync issue",
  "محفوظ محلياً": "Saved on device",
  "تم التصدير": "Export complete",
  "تم تنزيل ملف النسخة الاحتياطية بصيغة JSON.": "The JSON backup file was downloaded.",
  "تعذر التصدير": "Export failed",
  "حدث خطأ أثناء إنشاء الملف.": "An error occurred while creating the file.",
  "اكتمل الاستيراد": "Import complete",
  "تم استعادة {people} شخصاً و{entries} حركة.": "Restored {people} people and {entries} entries.",
  "تعذر استيراد الملف": "Import failed",
  "تحقق من أن الملف نسخة سجل ديون صالحة.": "Check that the file is a valid Debt Ledger backup.",
  "حالة الحفظ والمزامنة": "Storage and sync status",
  "الآلة الحاسبة": "Calculator",
  "تغيير المظهر": "Toggle appearance",
  "تغيير اللغة": "Change language",
  "حسابك بوضوح": "Your balance, clearly",
  "صافي رصيدك": "Net balance",
  "المتبقي لك عند الآخرين": "Others owe you",
  "المتبقي عليك للآخرين": "You owe others",
  "لا يوجد رصيد صافٍ حالياً": "No net balance",
  "عليك": "You owe",
  "لك": "Owed to you",
  "متوازن": "Balanced",
  "مبلغ": "amount",
  "مستحق لي": "Owed to me",
  "أطلبهم": "Receivable",
  "مطلوب مني": "I owe",
  "يطلبون مني": "Payable",
  "توزيع الأرصدة": "Balance breakdown",
  "الأشخاص": "People",
  "حساب": "accounts",
  "إضافة شخص": "Add person",
  "نسخ البيانات": "Back up data",
  "بحث": "Search",
  "لا توجد نتائج": "No results",
  "ابدأ دفتر حساباتك": "Start your ledger",
  "لا يوجد أشخاص في هذا القسم": "No people in this section",
  "جرّب اسماً آخر.": "Try another name.",
  "أضف أول شخص وسجّل المبلغ المستحق أو السداد.": "Add your first person and record an amount or payment.",
  "جرّب تبويباً آخر أو أضف شخصاً جديداً.": "Try another tab or add a person.",
  "حركات": "entries",
  "مسدد": "Settled",
  "لا رصيد": "No balance",
  "اسم الشخص": "Person name",
  "مثال: أحمد محمد": "e.g. Alex Morgan",
  "طبيعة الحساب": "Account type",
  "لي عنده": "They owe me",
  "علي له": "I owe them",
  "يمكنك تسجيل أول حركة بعد إضافة الاسم.": "You can record the first transaction after adding the name.",
  "حفظ الشخص": "Save person",
  "تسجيل حركة": "Record transaction",
  "على حساب {name}": "Account: {name}",
  "إضافة مبلغ": "Add amount",
  "تسجيل سداد": "Record payment",
  "المبلغ": "Amount",
  "ملاحظة (اختياري)": "Note (optional)",
  "سبب الحركة أو تفاصيلها": "Reason or transaction details",
  "سيُحفظ التاريخ والوقت واسم الجهاز تلقائياً.": "The date, time, and device name are saved automatically.",
  "حفظ المبلغ": "Save amount",
  "حفظ السداد": "Save payment",
  "مسح": "Clear",
  "استخدام الناتج": "Use result",
  "تفاصيل الحساب": "Account details",
  "سجل الحركات": "Transaction history",
  "حركة جديدة": "New transaction",
  "مبلغ مضاف": "Amount added",
  "سداد": "Payment",
  "عُدلت {date} · {device}": "Edited {date} · {device}",
  "تعديل الحركة": "Edit transaction",
  "حذف الحركة": "Delete transaction",
  "الحساب مسدد بالكامل": "Account fully settled",
  "تحديد كمسدد · {amount}": "Settle · {amount}",
  "متصل — تمت المزامنة": "Connected — synced",
  "جارٍ تحديث Firestore": "Updating Firestore",
  "دون اتصال — البيانات المحلية متاحة": "Offline — local data is available",
  "تعذر إكمال المزامنة": "Sync could not complete",
  "المزامنة غير مفعّلة": "Cloud sync is off",
  "الحفظ والمزامنة": "Storage and sync",
  "تعذر استعادة أو حفظ السجل المحلي": "Could not restore or save the local ledger",
  "جارٍ حفظ السجل على هذا الجهاز": "Saving the ledger on this device",
  "الحفظ على هذا الجهاز مفعّل": "On-device storage is enabled",
  "تُحفظ التعديلات محلياً أيضاً لاستخدام السجل دون اتصال.": "Changes are also stored locally for offline use.",
  "حساب Google": "Google account",
  "سجّل الدخول لربط دفتر هذا الجهاز بحسابك واستعادته على أجهزتك الأخرى.": "Sign in to link this ledger to your account and restore it on your other devices.",
  "بيانات Firebase أو معرفات OAuth غير مكتملة. راجع FIREBASE_SETUP.md؛ لا تُرفع البيانات قبل نجاح تسجيل الدخول.": "Firebase or OAuth settings are incomplete. See FIREBASE_SETUP.md; data will not upload until sign-in succeeds.",
  "جارٍ تسجيل الخروج…": "Signing out…",
  "تسجيل الخروج": "Sign out",
  "جارٍ التحقق من الجلسة…": "Checking session…",
  "جارٍ الاتصال بـGoogle…": "Connecting to Google…",
  "المتابعة باستخدام Google": "Continue with Google",
  "إغلاق": "Close",
  "حذف الحركة؟": "Delete transaction?",
  "سيُعاد احتساب الرصيد بعد حذف حركة {amount}.": "The balance will be recalculated after deleting the {amount} transaction.",
  "إلغاء": "Cancel",
  "حذف": "Delete",
  "تعديل اسم الشخص": "Edit person name",
  "الاسم الجديد": "New name",
  "حفظ الاسم": "Save name",
  "المبلغ الجديد": "New amount",
  "سيبقى تاريخ الحركة الأصلي محفوظاً، مع تسجيل وقت التعديل والجهاز الذي أجراه.": "The original transaction date is kept; the edit time and device are recorded.",
  "وصف الحركة": "Transaction description",
  "حفظ التعديل": "Save changes",
  "نسخ البيانات واستعادتها": "Back up and restore data",
  "أنشئ ملف JSON لإرساله إلى جهاز آخر أو حفظه في الملفات. قبل الاستيراد سيتحقق التطبيق من الملف ويعرض ملخصه؛ ثم يطلب تأكيد استبدال السجل الحالي.": "Create a JSON file to send to another device or save to Files. Before import, the app validates the file and shows a summary, then asks you to confirm replacing the current ledger.",
  "جارٍ تجهيز الملف…": "Preparing file…",
  "تصدير نسخة إلى ملف": "Export backup to file",
  "جارٍ قراءة الملف…": "Reading file…",
  "استيراد نسخة من ملف": "Import backup from file",
  "النسخة تحتوي أسماء الأشخاص والمبالغ وسجل الحركات؛ احفظها في مكان آمن.": "The backup contains names, amounts, and transaction history; keep it somewhere secure.",
  "حذف الشخص وسجله؟": "Delete person and history?",
  "سيُحذف «{name}» وجميع حركاته من هذا الجهاز. لا يمكن التراجع عن هذا الحذف.": "“{name}” and all their transactions will be deleted from this device. This cannot be undone.",
  "حذف الشخص": "Delete person",
  "تأكيد تسوية الحساب": "Confirm account settlement",
  "سيضيف التطبيق حركة أخيرة بقيمة {amount} بعنوان «المبلغ المخلص» لتصفير حساب «{name}».": "A final transaction of {amount} titled “settlement amount” will clear {name}'s balance.",
  "تسوية الحساب": "Settle account",
  "استيراد النسخة الاحتياطية؟": "Import backup?",
  "الملف: {file}\nيحتوي {people} شخصاً و{entries} حركة. سيستبدل السجل الحالي على هذا الجهاز.": "File: {file}\nContains {people} people and {entries} transactions. It will replace the current ledger on this device.",
  "استبدال السجل": "Replace ledger",
  "الرئيسية": "Home",
  "تصوير إشعار التحويل": "Scan transfer receipt",
  "أرشيف إشعارات التحويل": "Transfer receipt archive",
  "صور الإشعارات": "Receipt images",
  "التقاط صورة": "Take photo",
  "التقاط وحفظ الصورة": "Capture and save photo",
  "افتح الكاميرا لتصوير إشعار التحويل.": "Open the camera to photograph the transfer receipt.",
  "قراءة النص محلياً…": "Reading text on device…",
  "اختر السطر الذي يمثل رقم العملية ثم اربطه بالحقل المناسب.": "Select a recognized line, then assign it to the relevant field.",
  "النصوص المقروءة من الصورة": "Text recognized from image",
  "استخدام كرقم العملية": "Use as transaction number",
  "استخدام كمبلغ": "Use as amount",
  "رقم العملية": "Transaction number",
  "اكتب رقم العملية أو اختره من النص المقروء": "Enter the transaction number or choose it from the recognized text",
  "تم اكتشاف تكرار رقم العملية {number}. لم تُضف الحركة.": "Transaction number {number} is already recorded. The transaction was not added.",
  "لا يمكن التحقق السحابي الآن؛ سيُفحص رقم العملية محلياً على هذا الجهاز فقط.": "Cloud verification is unavailable; this number will only be checked on this device.",
  "حفظ الحركة": "Save transaction",
  "اختر نوع الحركة": "Choose transaction type",
  "التقاط إشعار جديد": "Capture another receipt",
  "أرشيف الإشعارات صور محلية فقط؛ لا تُرفع أو تدخل في النسخة الاحتياطية.": "Receipt images are stored locally only; they are not uploaded or included in backups.",
  "لا توجد صور محفوظة لهذا الشخص.": "No images saved for this person.",
  "حذف الصورة؟": "Delete image?",
  "سيُحذف ملف الصورة من ذاكرة التطبيق.": "The image file will be deleted from app storage.",
  "تعذر تشغيل الكاميرا": "Could not open camera",
  "اسمح للتطبيق باستخدام الكاميرا لتصوير الإشعار.": "Allow the app to use the camera to capture the receipt.",
  "الكاميرا غير متاحة في معاينة الويب؛ استخدم تطبيق الهاتف.": "Camera capture is unavailable in web preview; use the mobile app.",
  "تُحفظ الصورة على هذا الجهاز فقط.": "The image is saved on this device only.",
  "جارٍ حفظ الصورة…": "Saving image…",
  "تم حفظ الإشعار محلياً.": "Receipt image saved locally.",
  "لم يُعثر على نص واضح. يمكنك إدخال رقم العملية والمبلغ يدوياً.": "No clear text was found. You can enter the transaction number and amount manually.",
  "أضف ملاحظة (اختياري)": "Add a note (optional)",
  "لا يمكن تأكيد الحركة دون رقم العملية ومبلغ صحيح.": "A valid transaction number and amount are required.",
  "هذه الصورة لم تُرفع؛ تتم قراءة النص على الهاتف.": "This image is not uploaded; text is read on the phone.",
  "جارٍ تهيئة التعرف على النص…": "Preparing text recognition…",
  "تعذر قراءة الصورة. جرّب صورة أوضح أو أدخل القيم يدوياً.": "Could not read the image. Try a clearer photo or enter the values manually.",
  "الإعدادات": "Settings",
  "اللغة": "Language",
  "العربية": "Arabic",
  "الإنجليزية": "English",
  "عربي": "AR",
  "EN": "EN",
  "مزامنة سحابية لاكتشاف التكرار": "Cloud duplicate check",
  "تحقق سحابي مؤكد": "Cloud verification enabled",
  "فحص محلي فقط": "Local check only",
  "مزامنة سجل الدين غير مكتملة": "Ledger sync is not complete",
  "البيانات المالية متزامنة": "Financial data is synced",
  "لا يمكن التحقق من التكرار أثناء الاتصال بالسحابة.": "A cloud duplicate check is unavailable right now.",
  "يوجد رقم معاملة مكرر في السجل السحابي.": "This transaction number already exists in the cloud ledger.",
  "الصورة المحفوظة محلياً": "Image saved locally",
  "جارٍ التقاط الصورة…": "Taking photo…",
  "ضع إشعار التحويل داخل الإطار لضمان وضوح النص.": "Place the transfer receipt inside the frame to keep the text clear.",
  "فتح صلاحية الكاميرا": "Allow camera access",
  "الصورة جاهزة للمراجعة": "Image ready for review",
  "تُقرأ الصورة على الهاتف فقط. اختر السطر الذي يمثل رقم العملية والسطر الذي يمثل المبلغ، ثم راجع القيم قبل الحفظ.": "The image is read on this phone only. Choose the transaction-number and amount lines, then review the values before saving.",
  "تعذر حفظ الحركة. تحقق من اتصالك ثم حاول مجدداً.": "Could not save the transaction. Check your connection and try again.",
  "تعذر تحميل صور الإشعارات المحلية.": "Could not load local receipt images.",
  "تعذر حذف ملف الصورة.": "Could not delete the image file.",
  "تعذر حفظ الصورة في ذاكرة الهاتف.": "Could not save the image to phone storage.",
  "حذف الصورة": "Delete image",
  "حفظ الصور المحلية متاح في تطبيق الهاتف فقط.": "Saving local images is available in the mobile app only.",
  "تصوير إيصال": "Scan receipt",
  "تعديل الاسم": "Edit name",
  "رقم العملية: ": "Transaction no.: ",
  "{percent}% من الإجمالي": "{percent}% of total",
  "٠٫٠٠": "0.00",
  "إعداد Firebase أو معرفات Google OAuth غير مكتملة.": "Firebase configuration or Google OAuth client IDs are incomplete.",
  "تعذر التحقق من جلسة Google.": "Could not verify the Google session.",
  "تعذر تسجيل الخروج من Google.": "Could not sign out of Google.",
  "تعذر تسجيل الدخول. تحقق من إعداد مزود Google في Firebase ثم أعد المحاولة.": "Could not sign in. Check the Google provider setup in Firebase and try again.",
  "طلب Google غير جاهز بعد.": "The Google sign-in request is not ready yet.",
  "لم يكتمل تسجيل الدخول عبر Google.": "Google sign-in was not completed.",
  "لم يُرجع Google رمز الهوية المطلوب.": "Google did not return the required identity token.",
  "تعذر الاتصال بـFirestore حالياً. سيستمر السجل محلياً وتُستأنف المحاولة عند عودة الاتصال.": "Could not reach Firestore. The ledger remains available locally and will retry when the connection returns.",
  "تعذر قراءة بيانات Firestore؛ لم تُستبدل بيانات الجهاز المحلية.": "Could not read Firestore; the local device data was not replaced.",
  "تعذرت قراءة السجل المحلي القديم؛ صدّر نسخة احتياطية قبل متابعة الربط.": "Could not read the old local ledger. Export a backup before continuing the account link.",
  "تعذرت قراءة النسخة المحلية؛ لم تُنشأ نسخة سحابية فارغة لتفادي فقد البيانات.": "Could not read the local copy, so an empty cloud ledger was not created to avoid data loss.",
  "تعذرت مزامنة السجل الآن؛ ستبقى بياناتك محفوظة محلياً وتُعاد المحاولة تلقائياً.": "The ledger could not sync now. Your data remains saved locally and will retry automatically.",
  "حجم السجل أكبر من الحد الآمن للمزامنة؛ صدّر نسخة احتياطية وقلّل الحركات.": "The ledger exceeds the safe sync size. Export a backup and reduce the number of entries.",
  "رفضت قواعد Firestore الكتابة لهذا الحساب؛ تحقق من نشر firestore.rules وتفعيل Google في Firebase.": "Firestore rules rejected this account's write. Check that firestore.rules is deployed and Google is enabled in Firebase.",
  "رفضت قواعد Firestore قراءة سجل هذا الحساب؛ تحقق من نشر firestore.rules وتفعيل Google في Firebase.": "Firestore rules rejected this account's ledger read. Check that firestore.rules is deployed and Google is enabled in Firebase.",
  "صيغة مستند Firestore غير مدعومة.": "The Firestore document format is not supported.",
  "إعداد عميل Firebase غير مكتمل.": "Firebase client configuration is incomplete.",
  "تعذر تهيئة Firebase. راجع إعدادات التطبيق ثم أعد تشغيله.": "Firebase could not initialize. Check the app configuration and restart it.",
  "الملف ليس JSON صالحاً.": "The file is not valid JSON.",
  "تاريخ «{field}» غير صالح.": "The date for “{field}” is invalid.",
  "قيمة الحقل «{field}» غير صالحة.": "The value for “{field}” is invalid.",
  "توجد حركة مرتبطة بشخص غير موجود في الملف.": "An entry refers to a person that is not in the file.",
  "توجد معرّفات أشخاص مكررة في الملف.": "The file contains duplicate person IDs.",
  "توجد معرّفات حركات مكررة في الملف.": "The file contains duplicate entry IDs.",
  "حجم ملف النسخة الاحتياطية أكبر من الحد المسموح.": "The backup file exceeds the allowed size.",
  "صيغة النسخة غير معروفة أو غير مدعومة.": "The backup format is unknown or unsupported.",
  "قوائم الأشخاص أو الحركات في الملف غير صالحة.": "The people or entries lists in the file are invalid.",
  "مبلغ إحدى الحركات غير صالح.": "An entry has an invalid amount.",
  "ملاحظة الحركة غير صالحة.": "An entry note is invalid.",
  "نوع حركة مالية غير صالح.": "An entry has an invalid transaction type.",
  "نوع حساب شخص غير صالح.": "A person's account type is invalid.",
  "يوجد رقم عملية مكرر في ملف النسخة.": "The backup file contains a duplicate transaction number.",
  "يوجد سجل حركة غير صالح في الملف.": "The file contains an invalid entry.",
  "يوجد سجل شخص غير صالح في الملف.": "The file contains an invalid person record.",
  "المشاركة غير متاحة على هذا الجهاز.": "Sharing is unavailable on this device.",
  "حجم الملف أكبر من الحد المسموح.": "The file exceeds the allowed size.",
  "حفظ أو مشاركة نسخة سجل الديون": "Save or share a Debt Ledger backup",
  "معرّف الشخص": "Person ID",
  "تاريخ إنشاء الشخص": "Person creation date",
  "معرّف الحركة": "Entry ID",
  "صاحب الحركة": "Entry owner",
  "تاريخ الحركة": "Entry date",
  "تاريخ تصدير النسخة": "Backup export date",
  "تاريخ تعديل الحركة": "Entry edit date",
  "جهاز تعديل الحركة": "Editing device",
  "طراز الجهاز": "Device model",
  "لا يمكن القسمة على صفر": "Cannot divide by zero",
  "تعبير غير صالح": "Invalid expression",
  "تعبير غير مكتمل": "Incomplete expression",
  "قوس غير مغلق": "Unclosed parenthesis",
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function translateText(language: Language, key: string, params?: Params) {
  let value = key;
  if (language === "en") {
    value = ENGLISH[key] ?? key;
    if (value === key) {
      for (const [template, translated] of Object.entries(ENGLISH).filter(([source]) => source.includes("{") && source.includes("}"))) {
        const parts = template.split(/(\{\w+\})/g);
        const pattern = `^${parts.map((part) => /^\{\w+\}$/.test(part) ? "(.+?)" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("")}$`;
        const match = key.match(new RegExp(pattern));
        if (!match) continue;
        let capture = 1;
        value = translated.replace(/\{\w+\}/g, () => translateText(language, match[capture++] ?? ""));
        break;
      }
    }
    if (value === key) {
      const fragments = Object.entries(ENGLISH).filter(([source]) => source.length >= 5 && !source.includes("{") && key.includes(source)).sort((a, b) => b[0].length - a[0].length);
      for (const [source, translated] of fragments) value = value.replaceAll(source, translated);
    }
  }
  if (params) value = value.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
  return value;
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("ar");
  useEffect(() => {
    void AsyncStorage.getItem(LANGUAGE_KEY).then((value) => {
      if (value === "ar" || value === "en") setLanguageState(value);
    }).catch(() => undefined);
  }, []);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    void AsyncStorage.setItem(LANGUAGE_KEY, next).catch(() => undefined);
  }, []);
  const toggleLanguage = useCallback(() => setLanguage(language === "ar" ? "en" : "ar"), [language, setLanguage]);
  const t = useCallback((key: string, params?: Params) => translateText(language, key, params), [language]);
  const value = useMemo(() => ({ language, isRTL: language === "ar", setLanguage, toggleLanguage, t }), [language, setLanguage, toggleLanguage, t]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error("useLocale must be used inside LocaleProvider");
  return context;
}

export type { Language };
