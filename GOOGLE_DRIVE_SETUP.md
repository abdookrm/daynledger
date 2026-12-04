# إعداد Google Drive لتطبيق سجل الديون

هذا الإعداد اختياري، وهو تفويض Google الوحيد الظاهر في النسخة الحالية للتطبيق. يستخدم OAuth وPKCE خاصين بـDrive ونطاق `https://www.googleapis.com/auth/drive.file`، ولا يعتمد على Firebase Auth أو Firestore. لا يطلب التطبيق كلمة مرور Google، ولا يضمّن بريد المطوّر أو بيانات دخوله في الشيفرة؛ معرّفات OAuth العامة خاصة بتطبيقك وليست أسراراً. لا يطلب Drive صلاحية قراءة كامل Drive، ولا تُرفع صور الإشعارات إلا بعد حفظها محلياً وبموافقة المستخدم عبر ربط Drive. يعمل ربط Drive داخل تطبيق iOS أو Android بعد بناء أصلي؛ معاينة Expo Web لا تنفذ OAuth Drive.

## Google Cloud Console

1. اختر مشروع Google Cloud المستخدم لمعرفات OAuth الحالية أو أنشئ مشروعاً، ثم فعّل **Google Drive API**.
2. أكمل شاشة موافقة OAuth باسم التطبيق وبيانات الدعم المطلوبة. أضف النطاق `.../auth/drive.file` (مع `openid` و`email`) ضمن النطاقات المصرح بها. اختبر بحسابات الاختبار المسجلة أثناء وضع Testing؛ النشر العام أو النطاقات الحساسة قد يحتاج مراجعة Google.
3. أنشئ OAuth Client من النوع **iOS** بمعرّف الحزمة الحالي `space.manus.daynledger.t266163117310721`، وClient من النوع **Android** بالحزمة نفسها مع بصمة SHA-1 لشهادة التوقيع التي ستُستخدم فعلياً (لإصدار EAS الإنتاجي، استخدم شهادة Android المسجلة في EAS). لكل منصة معرّف مستقل: iOS يستخدم `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`، وAndroid يستخدم `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`. هذه Client IDs عامة تُضمّن في التطبيق، وليست أسراراً؛ لا تنشئ أو تضع Client Secret داخل تطبيق الهاتف.
4. يسجل البناء مخطط URL iOS المعكوس تلقائياً من iOS Client ID. يطابق عادةً `com.googleusercontent.apps.<معرّف-العميل-قبل-.apps.googleusercontent.com>`، ويجب أن يظهر المخطط المعروض في Google Cloud ضمن إعداد URL Schemes الخاص بالتطبيق.
5. يستخدم Android إعادة توجيه OAuth بمخطط URI مخصص مبني على Android Client ID. توثّق Google أن استخدام مخططات URI المخصصة لعملاء Android الجدد معطل افتراضياً؛ افتح إعداد العميل المتقدم في Google Cloud وفعّل **Custom URI scheme** إذا كان خيار Advanced Settings متاحاً. إن رفضت سياسة Google هذا التدفق، يلزم نقل المصادقة إلى Google Identity Services الأصلي قبل تفعيل الميزة.

## تمرير معرّفات OAuth إلى البناء

رسالة **«معرّف OAuth الأصلي غير مضبوط»** تعني أن التطبيق المثبّت لا يحتوي Client ID للمنصة التي يعمل عليها. تُقرأ المعرفات أثناء تقييم إعداد Expo وتُضمّن في إعداد التطبيق الأصلي؛ لذلك لا يكفي تسجيلها في Google Cloud وحده، كما أن تحديث متغيرات البيئة لا يغيّر APK سبق بناؤه.

### بناء EAS الإنتاجي وGitHub Actions

1. افتح مشروع Expo `@abdookrm/daynledger` في لوحة Expo، ثم **Project settings → Environment variables**.
2. أضف `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` و`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` إلى بيئة **production**، والصق في كل متغير Client ID المطابق الذي أنشأته في Google Cloud. أضفهما أيضاً إلى `preview` أو `development` إذا كنت تبني من تلك البيئات.
3. سير عمل `.github/workflows/android-release.yml` يبني باستخدام ملف EAS `production`؛ لذلك يجب وجود متغير Android في بيئة EAS الإنتاجية. السر `EXPO_TOKEN` في GitHub Actions يتيح للسير وركفلو استدعاء EAS فقط، ولا ينقل تلقائياً Client IDs الموجودة في GitHub إلى بيئة البناء السحابي في EAS.
4. بعد حفظ المتغيرات، أعد بناء التطبيق وثبّت النسخة الجديدة. للبناء اليدوي من GitHub، شغّل سير عمل **Android APK Release** بعد ضبط `EXPO_TOKEN` وبيانات توقيع Android في EAS. لا يلزم وضع Client IDs في GitHub Secrets لهذا التدفق.

### البناء المحلي

للتطوير/البناء المحلي، يمكن تمرير المتغيرين إلى بيئة الطرفية قبل تشغيل أوامر Expo، أو حفظهما في ملف `.env` بجذر المشروع:

```dotenv
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=<Android-client-id>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<iOS-client-id>.apps.googleusercontent.com
```

ملف `.env` المحلي مستثنى من Git. لا ترفعه إلى المستودع، ولا تخلط بين معرف Android ومعرف iOS أو تستخدم Web Client ID بدلاً من معرف العميل الأصلي. يستخدم التطبيق `android` على Android و`ios` على iOS؛ إذا كانت قيمة المنصة فارغة في بيئة بناء ذلك التطبيق، سيظهر تنبيه عدم ضبط المعرف.

في هذا المستودع، تتضمن إعدادات Expo العامة المتولدة معرفَي Android وiOS عند توفر متغيرات البيئة في بيئة البناء. إذا استمر التنبيه في نسخة مثبّتة، فتحقق من متغير البيئة المطابق في EAS للـprofile المستخدم، ثم أعد البناء والتثبيت. لا تشارك مخرجات إعداد Expo كاملة عند طلب الدعم لأنها قد تعرض معرفات OAuth العامة.

## ما الذي يحفظه Drive؟

بعد ربط الحساب ينشئ التطبيق في My Drive مجلدين: `سجل الديون - البيانات` ويحتوي ملف JSON واحداً يُحدّث بعد الإدخال، و`سجل الديون - الصور` ويحتوي صور الإشعارات المرفوعة. يحتفظ الهاتف بصور الأرشيف أيضاً في مساحة التطبيق؛ عند تغيير الهاتف، سجّل الدخول إلى Drive من التطبيق واستعد الدفتر والصور من الإعدادات. تتم المطابقة ببيانات الصورة الوصفية التي كتبها التطبيق مع معرّفات الأشخاص. لا يحذف التطبيق نسخة Drive عند فصل الحساب محلياً.

تعتمد فضّ التعارضات على قيمة `updatedAt`: إذا كانت نسخة Drive أحدث منها تُستعاد؛ وإلا تُرفع النسخة المحلية، وعند التعادل تكون نسخة الجهاز هي المرجع. هذا سلوك «آخر تعديل يفوز» ولا يدمج حركتين متزامنتين تلقائياً. احتفظ بنسخة JSON مستقلة عند العمل على أكثر من جهاز.

رمز التجديد يحفظ عبر Android Keystore/iOS Keychain من `expo-secure-store`. إذا ألغى المستخدم إذن Google أو انتهى رمز التجديد، أعد الربط. عدم توفر الشبكة أو رفض OAuth يترك البيانات المحلية دون تغيير ويظهر رسالة خطأ. لا تعتبر واجهة النجاح إثباتاً للنشر أو الاختبار ما لم يُجرّب الربط فعلياً بحساب Google.

## مراجع رسمية

- [OAuth للتطبيقات الأصلية وPKCE](https://developers.google.com/identity/protocols/oauth2/native-app)
- [إعداد Google Sign-In على iOS ومخطط العميل المعكوس](https://developers.google.com/identity/sign-in/ios/start-integrating)
- [سياسة Google لمخططات URI المخصصة على Android](https://developers.googleblog.com/improving-user-safety-in-oauth-flows-through-new-oauth-custom-uri-scheme-restrictions/)
- [نطاقات Google Drive والتخزين الآمن لرمز التجديد](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [إنشاء مجلد وملفات داخله باستخدام Drive API](https://developers.google.com/drive/api/guides/folder)
- [Expo AuthSession](https://docs.expo.dev/versions/latest/sdk/auth-session/)
