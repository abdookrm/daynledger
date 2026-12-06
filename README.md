# سجل الديون | DaynLedger

<p>
  <a href="https://github.com/abdookrm/daynledger/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/abdookrm/daynledger/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/abdookrm/daynledger/actions/workflows/android-release.yml"><img alt="Android APK release workflow status" src="https://github.com/abdookrm/daynledger/actions/workflows/android-release.yml/badge.svg"></a>
  <a href="https://github.com/abdookrm/daynledger/releases"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/abdookrm/daynledger?display_name=tag"></a>
  <a href="https://github.com/abdookrm/daynledger/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/abdookrm/daynledger"></a>
</p>

**دفتر ديون ومطالبات عربيّ أولاً، يساعد أصحاب الأعمال الصغيرة والأفراد على متابعة الأرصدة والحركات وإشعارات التحويل بأمان ووضوح.** يدعم العربية والإنجليزية، واتجاه RTL، والعمل المحلي دون اتصال، مع نسخة احتياطية اختيارية ومستقلة عبر Google Drive.

[English overview](#english) · [الميزات](#الميزات) · [التشغيل](#التشغيل) · [الإعداد السحابي](#الإعداد-السحابي) · [البنية](#بنية-المشروع)

> **حالة المشروع:** تطبيق Expo / React Native قيد التطوير. لا يطلب التطبيق تسجيل دخول Google ولا يتصل بـFirebase Auth أو Cloud Firestore. تبقى سجلات Firestore القديمة وقواعدها في مشروع Firebase، لكنها لا تظهر في هذه النسخة إلا بعد نقلها/استيرادها لاحقاً. Google Drive اختياري ويستخدم OAuth مستقلاً؛ لم يُعتمد اتصال فعلي بحساب خارجي ضمن فحوص المستودع. لا تضع كلمات مرور أو أسراراً في Git.

## الميزات

- **لوحة مالية:** صافي الرصيد، إجمالي المستحق لك، إجمالي المطلوب منك، وشريط يوضح توزيع الأرصدة.
- **دفتر زبائن مستقل:** تبويب للزبائن مع مرشحات «الكل»، «لي»، و«علي»، والبحث بالاسم، وسجل تفصيلي لكل حساب.
- **حركات موثّقة:** تسجيل المبالغ المضافة والسداد مع وقت الحركة واسم الجهاز، وتحرير الأسماء والمبالغ، وحذف الأشخاص أو الحركات، وتسوية الحساب بحركة ملاحظة «المبلغ المخلص».
- **إيصالات التحويل:** تصوير الإشعار أو اختيار صورة من الجهاز، وقراءة النص محلياً باستخدام OCR عربي/إنجليزي، ثم مراجعة رقم العملية والمبلغ وتحديد الزبون ونوع الحركة. على Android يُستخدم نموذج العربية مع إعداد كشف أدق للسطر الصغير؛ تظل النتائج احتمالية ويجب التحقق منها يدوياً. يتحقق التطبيق من تكرار رقم العملية قبل إضافة الحركة.
- **أرشيف صور محلي:** حفظ صور الإشعارات داخل مساحة التطبيق على الجهاز.
- **نسخ واستعادة كاملان:** تصدير/استعادة ZIP يضم دفتر الحسابات وصور الإشعارات المحلية واللغة والمظهر؛ يتضمن اسم الملف تاريخاً ووقتاً، ويمكن مشاركته يدوياً.
- **تخزين محلي:** يحفظ دفتر الحسابات على الجهاز باستخدام AsyncStorage؛ لا تتطلب إضافة الأشخاص والحركات تسجيل دخول أو اتصالاً بالإنترنت.
- **فحص الإيصالات:** يمنع تكرار رقم العملية داخل سجل الجهاز فقط؛ لا يوجد فحص أو حجز مشترك بين الأجهزة.
- **Google Drive اختياري:** مجلد بيانات منفصل وملفات للصور وZIPات النسخ الأسبوعية، مع نسخ واستعادة عبر OAuth PKCE ونطاق `drive.file`، مستقلاً عن Firebase وعن أي تسجيل دخول للتطبيق.
- **نسخ تلقائي أسبوعي:** ينشئ التطبيق ZIP في مساحة الهاتف ويرفعه إلى مجلد «سجل الديون - النسخ الأسبوعية» في Drive عندما يكون الربط متاحاً. يحتفظ بأحدث خمس نسخ في كل وجهة. مهام الخلفية تخضع لجدولة النظام وقد تتأخر؛ يحاول التطبيق تنفيذ النسخة المستحقة عند فتحه أيضاً.
- **تجربة عربية:** العربية افتراضية مع خيار الإنجليزية، دعم RTL، وضع فاتح/داكن، آلة حاسبة، ومعالجة إدخال النماذج ولوحة المفاتيح.
- **تحديثات التطبيق:** يفحص التطبيق أحدث GitHub Release عند فتحه، ويعرض تنبيهاً مرة واحدة لكل إصدار جديد. من الإعدادات يمكن إعادة الفحص يدوياً وفتح ملاحظات الإصدار الحالي أو صفحة GitHub لتنزيل APK.

## لقطات من التطبيق

لقطات فعلية من معاينة التطبيق، بعد إزالة شريط المعاينة. قاعدة البيانات في المعاينة فارغة، لذلك تعرض الصور حالة البداية دون أسماء أشخاص أو معاملات حقيقية.

<p align="center">
  <img src="screenshots/home-dashboard.webp" alt="لوحة المعلومات المالية في DaynLedger" width="49%" />
  <img src="screenshots/customers-empty-state.webp" alt="تبويب الزبائن وحالة الدفتر الفارغ" width="49%" />
</p>

<p align="center">
  <img src="screenshots/settings.webp" alt="إعدادات اللغة والتحديث والنسخ الاحتياطي في DaynLedger" width="70%" />
</p>

## التقنية

- Expo SDK 58، React Native، Expo Router، TypeScript.
- AsyncStorage للبيانات المحلية، وGoogle Drive عبر Expo AuthSession/PKCE كتفويض مستقل اختياري.
- Expo SecureStore لحفظ رمز تجديد Google Drive على الجهاز، وExpo BackgroundTask/TaskManager للنسخ الأسبوعي الأصلي.
- Expo Camera وDocument Picker وOCR محلي للإيصالات.
- pnpm 9.12 لإدارة الاعتماديات والاختبارات.

## التشغيل

المتطلبات: Node.js متوافق مع Expo SDK 58، و`pnpm`، ومحرر يدعم TypeScript. ثبّت الاعتماديات:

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

يُبنى APK إنتاجي موقّع عبر EAS Build عند دفع وسم `v*`، ثم يُرفق تلقائياً بإصدار GitHub المطابق. يمكن أيضاً تشغيل **Android APK Release** يدوياً لإرفاق بناء إلى وسم موجود. قبل أول تشغيل، اربط المشروع بحساب Expo واضبط بيانات اعتماد توقيع Android في EAS، ثم أضف GitHub Actions Secret باسم `EXPO_TOKEN` (رمز وصول Expo). معرّف EAS موجود في إعداد التطبيق العام `app.config.ts` ولا يحتاج متغير GitHub منفصلاً. لا تضع رمز Expo أو مفتاح التوقيع في المستودع؛ يحتفظ EAS ببيانات التوقيع ويستخدمها للبناء. بعد ذلك، إنشاء Release/وسم جديد على GitHub يشغّل البناء، وتظهر حالة التنفيذ في تبويب **Actions** ويُرفق APK بالإصدار عند النجاح. البناء يعتمد خدمة EAS السحابية وحسابها، ولا يبدأ حتى تُضبط بيانات الربط والأسرار المطلوبة.

معاينة Expo Go ليست بديلاً عن APK. يستخدم المشروع الآن Expo SDK 58 لمواءمة إصدار Expo Go الحالي؛ يتطلب تأكيد فتحه الفعلي مسح رمز المعاينة من هاتف، بينما لا تتأثر معاينة الويب.

## التخزين المحلي وGoogle Drive

لا تهيئ النسخة الحالية Firebase Auth أو Firestore، ولا تحتوي واجهة تسجيل الدخول أو مزامنة السجل السحابية. ملفات `firebase.json` و`firestore.rules` ووثيقة [FIREBASE_SETUP.md](FIREBASE_SETUP.md) محفوظة لأغراض المشروع التاريخية فقط، ولا يغير هذا التحديث سجلات Firestore القائمة أو يحذفها. لن تُحمّل تلك السجلات في التطبيق؛ يلزم نقلها أو استيرادها لاحقاً كنسخة محلية.

### النسخ الكامل والجدولة الأسبوعية

ينشئ ZIP الكامل ملفاً مؤرخاً يحتوي على دفتر الحسابات وإعدادات اللغة/المظهر وصور الإشعارات المحلية. النسخ الأسبوعي ينشئ الملف في مجلد التطبيق الخاص، ويرفعه إلى Drive فقط إذا كان OAuth المستقل مربوطاً ورمز الوصول صالحاً؛ الرفع السحابي منفصل عن مزامنة دفتر JSON الحالية. تعرض الإعدادات حالة آخر نسخة ويمكن منها إنشاء نسخة فوراً أو مشاركة أحدث ZIP. يحتفظ التطبيق بأحدث خمس نسخ محلية، ويحذف من مجلد النسخ الأسبوعية في Drive أقدم ZIPات التي أنشأها هو فقط.

يتولى Android/iOS تشغيل مهمة الخلفية وفق سياسات الطاقة والجدولة الخاصة بهما، لذلك لا يمكن ضمان وقت أو يوم تنفيذ دقيق أو التنفيذ بعد إيقاف التطبيق قسرياً. كما يجري فحص الاستحقاق عند فتح التطبيق. اختبار Web لا يثبت تنفيذ مهمة الخلفية أو رفع Drive على هاتف فعلي.

### Google Drive

إعداد Drive اختياري ويتطلب مشروع Google Cloud، تفعيل Drive API، وإعداد OAuth clients ومعرّفات إعادة التوجيه للمنصات الأصلية. راجع [GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md) للتعليمات التفصيلية. يستخدم التطبيق نطاق `drive.file` ولا يطلب قراءة كامل Drive أو كلمة مرور المستخدم. معرّفات العميل العامة ليست بيانات اعتماد شخصية؛ لا تضمّن Client Secret في التطبيق. دعم Drive على الويب غير متاح في التدفق الحالي.

### متغيرات البيئة

احفظ الإعدادات في مدير الأسرار/البيئة الخاص ببيئة التطوير أو البناء. لا ترفع `.env`, ملفات مفاتيح JSON، رموز OAuth، أو بيانات المستخدمين إلى المستودع. استخدم قيماً تجريبية غير حساسة لملفات الأمثلة، ولا تستبدل أسرار البيئة الحقيقية بملفات committed.

## البيانات والخصوصية

- يعمل السجل محلياً، وقد تتضمن النسخ المصدرة أسماء أشخاص ومبالغ وحركات؛ احفظ ملفات JSON في مكان موثوق ولا تشاركها علناً.
- OCR مخصص للقراءة على الجهاز؛ على Android يختار التطبيق نموذج PaddleOCR العربي ويرفع دقة كشف النصوص الصغيرة. تختلف الدقة حسب وضوح الإشعار وحجم الخط، لذا راجع النص العربي والأرقام يدوياً قبل التسجيل.
- صور الإشعارات قد تحتوي بيانات مصرفية شخصية. تبقى محلياً افتراضياً؛ رفع صور الإشعار إلى Drive يعتمد على اختيار المستخدم وربط Drive منفصلاً. تُستثنى مجلدات أرشيف الإشعارات وZIP الأسبوعي من نسخ iCloud وAndroid السحابية/نقل الجهاز حتى لا تُرسل محتويات النسخ إلى وجهة أخرى دون قصد.
- سجلات Firestore وقواعده الحالية لم تُحذف، لكن هذه النسخة لا تتصل بها. بيانات Firestore غير منقولة لن تظهر في دفتر الجهاز.
- Drive نسخة اختيارية مستقلة؛ تعارض النسخ بين أجهزة متعددة لا يُحل بدمج كل الحركات تلقائياً. احتفظ بنسخة JSON مستقلة عند الحاجة.

## بنية المشروع

```text
app/                  مسارات Expo Router، ومنها الرئيسية وتبويب الزبائن وOAuth callback
components/           مكونات الواجهة، النوافذ، سجل الحساب، التصوير والإيصالات
hooks/                حالة الدفتر المحلي وتكامل Drive وفحص الإصدارات
lib/                  منطق الدفتر والنسخ وOCR وتكامل GitHub Releases وDrive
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

**DaynLedger is an offline-first, Arabic-first debt and receivables ledger for individuals and small businesses.** It helps you track who owes you and whom you owe, record payments, and keep transfer receipts alongside the ledger—without requiring an account to use core features.

### Highlights

- **Ledger and history:** A balance dashboard, searchable customer list, and timestamped transaction history with edit, delete, and settlement support.
- **Receipt capture:** Import or photograph a transfer receipt, extract Arabic/English text on-device, review the detected amount and transaction number, and check for duplicates in the current device's ledger.
- **Local-first data:** The ledger works offline and is stored on the device. Export or restore a full ZIP backup that includes local receipt images and app preferences.
- **Optional integrations:** Google Drive backup uses a separate OAuth flow. The app does not provide Google account sign-in or sync the ledger through Firebase Auth or Cloud Firestore.
- **Built for Arabic:** Arabic is the default language, with English, RTL layouts, light/dark themes, and an in-app calculator.
- **Release awareness:** The app checks GitHub Releases for updates and links to release notes and APK downloads.

See the [application screenshots](#لقطات-من-التطبيق) for the dashboard, customer list, and settings. The preview database is intentionally empty, so no real customer or transaction information is shown.

### Tech stack

Expo SDK 58 · React Native · Expo Router · TypeScript · AsyncStorage · Vitest · pnpm

### Get started

Requirements: Node.js 22 and pnpm 9.12.0.

```bash
pnpm install --frozen-lockfile
pnpm dev:metro
```

Run the project checks before opening a pull request:

```bash
pnpm run check
pnpm test
pnpm lint
pnpm exec expo export --platform web
```

### CI and Android releases

The **CI** workflow runs on pushes to `main`, pull requests targeting `main`, and manual dispatch. It installs the locked dependencies, then runs the TypeScript check, tests, lint, and web export. The **Android APK Release** workflow runs when a `v*` tag is pushed or when manually dispatched for an existing tag; it builds a signed production APK with EAS and uploads it to the matching GitHub Release. The APK workflow requires an `EXPO_TOKEN` repository secret and Android signing credentials configured in EAS. The badges at the top link to the workflows and show their latest GitHub Actions status.

### Privacy and contribution notes

The current app is local-first: it does not load historical Firestore records, and duplicate receipt-number checks are limited to the current device. Google Drive is optional and requires owner-managed OAuth configuration; see [GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md). Never commit `.env` files, OAuth tokens, real financial records, or receipt images. Review the Arabic sections above for the full privacy, backup, and contribution guidance. No open-source license has been added yet, so reuse and redistribution are not granted by the repository at this time.
