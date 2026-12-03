# تكامل Firebase القديم (غير مستخدم في النسخة الحالية)

> **تنبيه:** أُزيل تسجيل الدخول عبر Google ومزامنة Cloud Firestore من التطبيق. لا تهيئ النسخة الحالية Firebase Auth ولا تقرأ أو تكتب سجلات Firestore. لا تُحذف بيانات Firestore أو قواعد `firestore.rules` بهذا التغيير؛ تبقى في مشروع Firebase كما هي، لكن لن تظهر في التطبيق ما لم تُنقل أو تُستورد لاحقاً. لا تستخدم الخطوات أدناه لتفعيل تسجيل الدخول في النسخة الحالية.

## ما يضمّنه التطبيق

كانت النسخ السابقة تقرأ إعداد عميل Firebase ومعرّفات OAuth العامة من متغيرات البيئة التالية:

- `EXPO_PUBLIC_FIREBASE_CONFIG`: كائن JSON يحتوي على `apiKey`, `authDomain`, `projectId`, `appId`, `messagingSenderId`، و`storageBucket` اختيارياً.
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`

هذه إعدادات عميل عامة وليست أسرار إدارة؛ تُضمّن في حزمة التطبيق كما هو معتاد في Firebase. **لا** تضع مفتاح Service Account أو مفتاح Admin أو أي سر خاص بالخادم في `EXPO_PUBLIC_*` أو التطبيق.

## إعداد النسخ السابقة (للمرجع فقط)

1. في Firebase Console أنشئ/اختر المشروع وأضف تطبيق Web وإعداد Firebase client، ثم فعّل Google من **Authentication → Sign-in method** وأدخل بريد الدعم.
2. أنشئ OAuth clients المناسبة في Google Cloud Console. اربط Android بمعرّف الحزمة الحالي في `app.config.ts` وببصمة شهادة التوقيع المناسبة، وiOS بمعرّف الحزمة المسجل؛ أضف النطاقات/عناوين إعادة التوجيه المطلوبة لعميل الويب والمصادقة في Firebase. معرّفات OAuth التي تختلف حسب المنصة مطلوبة في متغيراتها أعلاه.
3. أنشئ Firestore Database في المشروع. الحساب لا يفعّل Firestore تلقائياً بمجرد وجود إعداد العميل.
4. انشر قواعد `firestore.rules` إلى قاعدة البيانات نفسها، بعد التأكد من أن Firebase CLI يشير إلى مشروع Firebase المقصود: `firebase deploy --only firestore:rules`.
5. أعد تشغيل خادم Expo بعد حفظ متغيرات البيئة؛ يتطلب التطبيق إعادة بناء عميل iOS/Android عند تغيير إعدادات أصلية أو OAuth redirect/scheme.

## نموذج السجل القديم وقواعد الوصول

كل حساب Firebase Auth يقرأ ويكتب مستنداً واحداً عند `users/{uid}/ledgers/primary`. القواعد تسمح بذلك للمستخدم الذي يساوي `request.auth.uid` فقط وترفض بقية مسارات Firestore. يظل AsyncStorage هو النسخة المحلية، وتستمر عمليات التحرير دون اتصال. بعد عودة الاتصال يعيد Firebase listener محاولة القراءة، ويُرسل التطبيق التغييرات المحلية التي تحمل مراجعة أحدث. عند أول تسجيل دخول إلى حساب لا يملك مستنداً بعد، يستورد التطبيق سجل الجهاز المحلي المجهول مرة واحدة إلى ذلك الحساب؛ وإذا كان للمستخدم مستند سحابي قائم فيُستعاد بدلاً من استبداله بسجل جهاز آخر.

ملف القواعد في المصدر **ليس دليلاً على أنه نُشر**. تحقق من مخرجات Firebase CLI/Console واختبر القراءة والكتابة بحسابين مختلفين قبل اعتبار الأمان السحابي مُعتمداً. لا تملك هذه الجلسة صلاحية Admin Firebase أو حساب Firebase CLI، لذلك لا تُرفع القواعد تلقائياً ولا يُدّعى اجتيازها على المشروع الفعلي.


## اختبار قواعد العزل محلياً

يحتوي `tests/firestore.rules.test.ts` اختبارات للمستخدم المالك، ومستخدم آخر، والضيف، والمستند غير الأساسي. بعد تثبيت Firebase CLI في بيئة التطوير وتشغيل Emulator استخدم:

```sh
firebase emulators:exec --project demo-daynledger-rules --only firestore 'FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 pnpm exec vitest run tests/firestore.rules.test.ts'
```

اختبارات المحاكي تتخطى نفسها عمداً إذا لم يُضبط `FIRESTORE_EMULATOR_HOST`، لذلك نجاح `pnpm test` دون المحاكي لا يثبت صحة القواعد. هذا الأمر يختبر القواعد محلياً ولا ينشرها إلى مشروع Firebase.
