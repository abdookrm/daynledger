# إعداد Google Drive لتطبيق سجل الديون

هذا الإعداد اختياري، وهو تفويض Google الوحيد الظاهر في النسخة الحالية للتطبيق. يستخدم OAuth وPKCE خاصين بـDrive ونطاق `https://www.googleapis.com/auth/drive.file`، ولا يعتمد على Firebase Auth أو Firestore. لا يطلب التطبيق كلمة مرور Google، ولا يضمّن بريد المطوّر أو بيانات دخوله في الشيفرة؛ معرّفات OAuth العامة خاصة بتطبيقك وليست أسراراً. لا يطلب Drive صلاحية قراءة كامل Drive، ولا تُرفع صور الإشعارات إلا بعد حفظها محلياً وبموافقة المستخدم عبر ربط Drive. يعمل ربط Drive داخل تطبيق iOS أو Android بعد بناء أصلي؛ معاينة Expo Web لا تنفذ OAuth Drive.

## Google Cloud Console

1. اختر مشروع Google Cloud المستخدم لمعرفات OAuth الحالية أو أنشئ مشروعاً، ثم فعّل **Google Drive API**.
2. أكمل شاشة موافقة OAuth باسم التطبيق وبيانات الدعم المطلوبة. أضف النطاق `.../auth/drive.file` (مع `openid` و`email`) ضمن النطاقات المصرح بها. اختبر بحسابات الاختبار المسجلة أثناء وضع Testing؛ النشر العام أو النطاقات الحساسة قد يحتاج مراجعة Google.
3. أنشئ OAuth Client من النوع **iOS** بمعرّف الحزمة الحالي `space.manus.daynledger.t266163117310721`، وClient من النوع **Android** بالحزمة نفسها مع بصمة SHA-1 للتوقيع الفعلي. سجّل Client ID لكل منصة في إعدادات البيئة الآمنة للتطبيق تحت `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` و`EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`. هذه معرفات عميل عامة، وليست أسراراً؛ لا تضع Client Secret في التطبيق.
4. يسجل البناء مخطط URL iOS المعكوس تلقائياً من iOS Client ID. يطابق عادةً `com.googleusercontent.apps.<معرّف-العميل-قبل-.apps.googleusercontent.com>`، ويجب أن يظهر المخطط المعروض في Google Cloud ضمن إعداد URL Schemes الخاص بالتطبيق.
5. يستخدم Android إعادة توجيه OAuth بمخطط URI مخصص مبني على Android Client ID. توثّق Google أن استخدام مخططات URI المخصصة لعملاء Android الجدد معطل افتراضياً؛ افتح إعداد العميل المتقدم في Google Cloud وفعّل **Custom URI scheme** إذا كان خيار Advanced Settings متاحاً. إن رفضت سياسة Google هذا التدفق، يلزم نقل المصادقة إلى Google Identity Services الأصلي قبل تفعيل الميزة.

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
