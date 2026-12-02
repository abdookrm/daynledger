# سجل الديون | DaynLedger

**دفتر ديون ومطالبات عربيّ أولاً، يساعد أصحاب الأعمال الصغيرة والأفراد على متابعة الأرصدة والحركات وإشعارات التحويل بأمان ووضوح.** يدعم العربية والإنجليزية، واتجاه RTL، والعمل المحلي دون اتصال، مع مزامنة اختيارية عبر Firebase وGoogle Drive.

[English overview](#english) · [الميزات](#الميزات) · [التشغيل](#التشغيل) · [الإعداد السحابي](#الإعداد-السحابي) · [البنية](#بنية-المشروع)

> **حالة المشروع:** تطبيق Expo / React Native قيد التطوير. ربط OAuth وFirebase وDrive يعتمد على إعدادات حساب المطوّر، ولم يُعتمد اتصال فعلي بحساب خارجي ضمن فحوص المستودع. لا تضع بيانات اعتماد أو أسراراً في Git.

## الميزات

- **لوحة مالية:** صافي الرصيد، إجمالي المستحق لك، إجمالي المطلوب منك، وشريط يوضح توزيع الأرصدة.
- **دفتر زبائن مستقل:** تبويب للزبائن مع مرشحات «الكل»، «لي»، و«علي»، والبحث بالاسم، وسجل تفصيلي لكل حساب.
- **حركات موثّقة:** تسجيل المبالغ المضافة والسداد مع وقت الحركة واسم الجهاز، وتحرير الأسماء والمبالغ، وحذف الأشخاص أو الحركات، وتسوية الحساب بحركة ملاحظة «المبلغ المخلص».
- **إيصالات التحويل:** تصوير الإشعار أو اختيار صورة من الجهاز، وقراءة النص محلياً باستخدام OCR عربي/إنجليزي، ثم مراجعة رقم العملية والمبلغ وتحديد الزبون ونوع الحركة. على Android يُستخدم نموذج العربية مع إعداد كشف أدق للسطر الصغير؛ تظل النتائج احتمالية ويجب التحقق منها يدوياً. يتحقق التطبيق من تكرار رقم العملية قبل إضافة الحركة.
- **أرشيف صور محلي:** حفظ صور الإشعارات داخل مساحة التطبيق على الجهاز.
- **نسخ واستعادة محليان:** استيراد وتصدير دفتر البيانات بصيغة JSON.
- **مزامنة اختيارية:** Firebase Authentication وCloud Firestore لمزامنة سجل المستخدم؛ تخزين محلي يتيح مواصلة الاستخدام عند انقطاع الاتصال.
- **Google Drive اختياري:** مجلد بيانات منفصل وملفّات للصور، مع نسخ واستعادة عبر OAuth PKCE ونطاق `drive.file`. هذا منفصل عن تسجيل Google إلى Firebase.
- **تجربة عربية:** العربية افتراضية مع خيار الإنجليزية، دعم RTL، وضع فاتح/داكن، آلة حاسبة، ومعالجة إدخال النماذج ولوحة المفاتيح.

## التقنية

- Expo SDK 57، React Native، Expo Router، TypeScript.
- Firebase Authentication وCloud Firestore (اختياريان ويتطلبان إعداداً من مالك المشروع).
- AsyncStorage للبيانات المحلية، وExpo SecureStore لحفظ رمز تجديد Google Drive على الجهاز.
- Expo Camera وDocument Picker وOCR محلي للإيصالات.
- pnpm 9.12 لإدارة الاعتماديات والاختبارات.

## التشغيل

المتطلبات: Node.js متوافق مع Expo SDK 57، و`pnpm`، ومحرر يدعم TypeScript. ثبّت الاعتماديات:

```bash
pnpm install
```

لتشغيل معاينة الويب:

```bash
pnpm dev:metro
```

ولتشغيل عميل التطوير حسب المنصة، راجع إعداد Expo في المشروع. الأوامر المتاحة:

```bash
pnpm android
pnpm ios
```

تصدير الويب، فحص الأنواع، lint، والاختبارات:

```bash
pnpm exec expo export --platform web
pnpm run check
pnpm lint
pnpm test
```

إعداد المشاريع الأصلية من إعداد Expo:

```bash
pnpm exec expo prebuild --no-install
```

قد يتطلب اختبار تطبيق الهاتف بناءً أصلياً وإعداد شهادات OAuth للمنصة. لا يُعد نجاح تصدير الويب إثباتاً لعمل الكاميرا أو OAuth الأصلي على هاتف حقيقي.

## التكامل المستمر وبناء Android

يشغّل GitHub Actions الفحوص تلقائياً عند كل `push` إلى `main`، وعند فتح أو تحديث Pull Request يستهدف `main`، ويمكن تشغيله يدوياً من تبويب **Actions**. يتضمن سير العمل تثبيت الاعتماديات المقفلة، وفحص TypeScript، والاختبارات، وlint، وتصدير تطبيق الويب. يعتمد Dependabot تحديثات pnpm وإجراءات GitHub أسبوعياً؛ راجع Pull Requests قبل دمج تحديثات الاعتماديات.

لا يبني Workflow ملف APK. لهذا المشروع المُدار عبر Expo/Manus، اطلب بناء Android APK من إجراء البناء في لوحة المشروع. معاينة Expo Go ليست بديلاً عن APK. يتطلب APK إنتاجي التوقيع بمفتاح إصدار خاص؛ لا ترفع المفتاح أو كلمة مروره إلى GitHub أو المستودع. كما أن هذا المشروع يستخدم Expo SDK 57، وقد يتطلب فتحه عبر Expo Go إصدار SDK أحدث في الهاتف؛ معاينة الويب لا تتأثر.

## الإعداد السحابي

### Firebase وGoogle Sign-In

للمزامنة السحابية، أعد إعداد Firebase وOAuth في بيئة المطوّر وفق [FIREBASE_SETUP.md](FIREBASE_SETUP.md). تشمل إعدادات العميل المطلوبة:

- `EXPO_PUBLIC_FIREBASE_CONFIG` — كائن إعداد عميل Firebase بصيغة JSON.
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`

هذه قيم إعداد عميل عامة. **لا تضف مفاتيح Service Account أو Admin SDK أو أسرار خادم إلى التطبيق أو أي متغير `EXPO_PUBLIC_*`.** قواعد Firestore موجودة في `firestore.rules`؛ وجودها في المستودع لا يعني أنها نُشرت. اختبر صلاحيات الحسابات وقواعد الإنتاج في مشروع Firebase المقصود قبل تفعيل الاستخدام الفعلي.

### Google Drive

إعداد Drive اختياري ويتطلب مشروع Google Cloud، تفعيل Drive API، وإعداد OAuth clients ومعرّفات إعادة التوجيه للمنصات الأصلية. راجع [GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md) للتعليمات التفصيلية. يستخدم التطبيق نطاق `drive.file` ولا يطلب قراءة كامل Drive. لا تضمّن Client Secret في التطبيق. دعم Drive على الويب غير متاح في التدفق الحالي، كما أن القيود والسياسات الحالية لدى Google قد تتطلب إعداداً إضافياً أو مراجعة OAuth.

### متغيرات البيئة

احفظ الإعدادات في مدير الأسرار/البيئة الخاص ببيئة التطوير أو البناء. لا ترفع `.env`, ملفات مفاتيح JSON، رموز OAuth، أو بيانات المستخدمين إلى المستودع. استخدم قيماً تجريبية غير حساسة لملفات الأمثلة، ولا تستبدل أسرار البيئة الحقيقية بملفات committed.

## البيانات والخصوصية

- يعمل السجل محلياً، وقد تتضمن النسخ المصدرة أسماء أشخاص ومبالغ وحركات؛ احفظ ملفات JSON في مكان موثوق ولا تشاركها علناً.
- OCR مخصص للقراءة على الجهاز؛ على Android يختار التطبيق نموذج PaddleOCR العربي ويرفع دقة كشف النصوص الصغيرة. تختلف الدقة حسب وضوح الإشعار وحجم الخط، لذا راجع النص العربي والأرقام يدوياً قبل التسجيل.
- صور الإشعارات قد تحتوي بيانات مصرفية شخصية. تبقى محلياً افتراضياً؛ رفعها إلى Drive يعتمد على اختيار المستخدم وربط حسابه.
- بيانات Firestore مرتبطة بحساب المستخدم وفق قواعد المشروع، لكن يجب التحقق من نشر القواعد عملياً قبل اعتبار الخدمة مؤمنة في الإنتاج.
- Drive لا يندمج تلقائياً مع Firestore؛ تعارض النسخ بين أجهزة متعددة لا يُحل بدمج كل الحركات تلقائياً. احتفظ بنسخة JSON مستقلة عند الحاجة.

## بنية المشروع

```text
app/                  مسارات Expo Router، ومنها الرئيسية وتبويب الزبائن وOAuth callback
components/           مكونات الواجهة، النوافذ، سجل الحساب، التصوير والإيصالات
hooks/                حالة الدفتر والمزامنة وGoogle Auth وGoogle Drive
lib/                  منطق الدفتر، النسخ المحلية، OCR، Firebase وواجهات Drive
assets/               الأيقونات والأصول المحلية
firestore.rules       قواعد الوصول إلى Firestore
 tests/                اختبارات الدفتر والنسخ والمزامنة والإيصالات والقواعد
```

## الفحوص

شغّل `pnpm run check`, `pnpm lint`, `pnpm test` و`pnpm exec expo export --platform web` قبل إرسال التغييرات. بعض اختبارات Firestore تحتاج Emulator وقد تُتخطى إن لم يكن `FIRESTORE_EMULATOR_HOST` مضبوطاً؛ نجاح بقية الاختبارات وحده لا يثبت نشر القواعد أو صلاحيات الإنتاج. فحوص OAuth/Drive الفعلية تتطلب حسابات ومشاريع خارجية مهيأة.

## المساهمة

1. أنشئ فرعاً يصف التغيير.
2. اجعل التعديلات محددة، وحافظ على توافق العربية وRTL وإمكانية الوصول.
3. أضف أو حدّث الاختبارات عند تغيير منطق الدفتر أو النسخ أو التحقق من الإيصالات.
4. شغّل الفحوص المذكورة وافتح Pull Request يشرح التغيير وأي إعداد خارجي مطلوب.
5. لا ترفع بيانات حقيقية أو أسراراً أو صور إيصالات.

## الترخيص

لم يُضف ملف ترخيص إلى المستودع بعد. إلى أن يختار مالك المشروع ترخيصاً ويضيفه، لا تفترض أن إعادة الاستخدام أو التوزيع مسموح بهما.

---

<a id="english"></a>

## English

**DaynLedger** is an Arabic-first debt and receivables ledger for individuals and small businesses. It includes a financial dashboard, a searchable customer tab, dated transaction history, local JSON backup/restore, receipt capture with on-device OCR and duplicate transaction-number checks, optional Firebase sync, and optional Google Drive backup for ledger data and receipt photos.

The app is built with Expo SDK 57, React Native, Expo Router, and TypeScript. Arabic is the default language, with English, RTL support, light/dark themes, and offline-first local storage. Firebase and Google Drive require owner-managed credentials and configuration; see [FIREBASE_SETUP.md](FIREBASE_SETUP.md) and [GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md). Do not commit secrets or real financial/receipt data.

Install with `pnpm install`. Use `pnpm dev:metro` for web preview; run `pnpm run check`, `pnpm lint`, `pnpm test`, and `pnpm exec expo export --platform web` for validation. See the Arabic sections above for setup, security, project structure, and contribution guidance.
