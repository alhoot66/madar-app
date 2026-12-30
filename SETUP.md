# مَدَار — تطبيق متعدد المدارس (نسخة تأسيسية)

يتضمن هذا المشروع تطبيق ويب **Next.js PWA** وتطبيق **Expo React Native** للآيفون والأندرويد، يشتركان في قاعدة Supabase واحدة.

## التشغيل
1. أنشئ مشروع Supabase منفصلًا، ونفذ `supabase/schema.sql` في SQL Editor. **لا تضف بيانات طلاب حقيقية الآن**.
2. جهّز حسابات المدارس والمستخدمين من لوحة إدارة موثوقة، وليس من تطبيق العميل. الجداول الحساسة محجوبة افتراضيًا بسياسات RLS.
3. الويب: `npm install` ثم انسخ `.env.example` إلى `.env.local` وأدخل بيانات Supabase العامة، ثم `npm run dev`.
4. الجوال: `cd mobile && npm install` ثم انسخ `.env.example` إلى `.env`، ثم `npx expo start`.
5. النشر: اختبر الويب بـ `npm run build` ثم انشره على استضافة HTTPS تدعم Next.js. تطبيق الجوال يُبنى على Codemagic (انظر القسم أدناه) بالمعرّف `com.alhoot66.madar`. يتطلب نشر المتاجر حسابات مطور ومراجعات وسياسات خصوصية.

## النطاق madarschool.net
صفحة الهبوط العامة تُعرض من مشروع الإدارة (`madar-admin`) عند الطلب على `madarschool.net` أو `www.madarschool.net`. برنامج الإدارة يبقى على `manager.madarschool.net`، وبرنامج المعلمين على `teacher.madarschool.net`. النطاق `admin.madarschool.net` محجوز ولا يُربط من صفحة الهبوط. الروابط في `lib/sites.ts`، ويمكن تجاوزها بـ `NEXT_PUBLIC_ADMIN_WEB` و`NEXT_PUBLIC_TEACHER_WEB`. بعد ربط النطاق حدّث في Vercel: `NEXT_PUBLIC_ADMIN_WEB=https://manager.madarschool.net` و`NEXT_PUBLIC_TEACHER_WEB=https://teacher.madarschool.net` حتى تشير روابط المدارس واستعادة كلمة المرور إلى النطاق الجديد.

## الأنظمة المدعومة وطريقة الاستخدام
- **Android وiOS/iPadOS:** تطبيق Expo الأصلي؛ استخدم أوامر Expo أعلاه للتطوير، واضبط معرفات التطبيق وEAS قبل إنشاء نسخ التوزيع.
- **Windows وmacOS:** برنامج سطح مكتب أصلي مبني بـ Tauri (`.dmg` للماك و`.exe` للويندوز). انظر قسم «برنامج سطح المكتب» أدناه. ويبقى تثبيت نسخة الويب PWA من المتصفح خيارًا متاحًا.
- **Linux:** نسخة الويب PWA، أو `npm run desktop:build` على جهاز لينكس لبناء `.deb`.
- التثبيت والعمل دون اتصال يعتمدان على المتصفح؛ لا تُخزَّن صفحات الدخول ولوحة التحكم أو بيانات المدرسة للاستخدام دون اتصال.

## الغياب والسلوك
نفّذ `supabase/migrations/007_attendance_behavior.sql` في SQL Editor بعد الملفات السابقة. بعدها يسجل المعلم غياب فصوله وسلوكها من صفحة الفصل، ويرى المدير والوكيل كل المدرسة، ويصدّر تقرير الغياب الشهري Excel أو PDF.

## قراءة الفصول
إذا ظهرت قائمة الفصول فارغة أو فشل إنشاء فصل عند الاستيراد، نفّذ `supabase/migrations/046_classes_read_fix.sql` في SQL Editor. لا يحذف أي بيانات.

## جدول المعلم المعتمد
بعد 046 نفّذ بالترتيب: `047_teacher_own_classes.sql` ثم `048_timetable_realtime.sql` ثم `049_timetable_teacher_readonly.sql`. جدول `timetable` هو الجدول المعتمد. تعديله واعتماده لمدير المدرسة فقط. الوكيل والمعلم يقرآنه ولا يعدّلانه.

## حذف الحساب وسياسة الخصوصية
نفّذ `supabase/migrations/008_delete_account.sql`. صفحة «الحساب» تحذف حساب المستخدم، وإن كان مدير المدرسة فتُحذف المدرسة وبياناتها كاملة. صفحة `/privacy` عامة، استخدم رابطها في المتاجر.

## معلم بلا مدرسة (تجربة مستقلة)
بعد `060_teacher_signup.sql` نفّذ `supabase/migrations/061_solo_teacher.sql` في SQL Editor **قبل** نشر الواجهة التي تقرأ العمود `schools.solo`. الملف آمن للتكرار، ولا يغيّر المدارس أو الحسابات القائمة، ولا يعيد فتح تسجيل المدارس الذي أوقفه `064_close_school_signup.sql`. بعده يستطيع المعلم التسجيل من `/register-solo` في مساحة خاصة لا تظهر في البحث ولا يُطلب الانضمام إليها. إن نُشرت الواجهة قبل 061 يبقى دخول المدارس يعمل، وتظهر رسالة أن التسجيل بدون مدرسة غير مفعّل بعد.

## حدود النسخة
- تسجيل دخول وعرض مدرسة المستخدم والأقسام فقط. **لا يوجد بعد** رصد درجات أو توقيع أو رفع بيانات أو مزامنة سجلات وظيفية؛ المزامنة المهيأة تخص جلسة الهوية وقراءة الملف المدرسي.
- يجب بناء سياسات RLS مفصلة لكل دور، وربط المعلمين بالفصول والمواد، وسجل تدقيق، وتشفير وضوابط خصوصية، واختبارات عزل المدارس، ونسخ احتياطية قبل الاستخدام الفعلي.
- PWA يخبئ الصفحة العامة والأيقونة فقط؛ الصفحات الحساسة لا تُخزّن دون اتصال.
- لا تستخدم مفتاح Supabase service_role في أي تطبيق عميل.
- معرّف تطبيق الجوال وبرنامج سطح المكتب العام هو `com.alhoot66.madar`.
- منصة مستقلة وليست رسمية تابعة لوزارة التعليم.


## برنامج سطح المكتب (ماك وويندوز)

البرنامج يغلّف واجهة الويب نفسها في نافذة مستقلة عبر Tauri، ويتصل بنفس قاعدة Supabase. يُبنى منه برنامجان منفصلان، لكل منهما اسمه وأيقونته، ويُثبَّتان جنبًا إلى جنب:

| البرنامج | لمن | الإعداد | الأيقونات |
|---|---|---|---|
| «مدار للمعلمين» | المعلم فقط | `src-tauri/tauri.teacher.conf.json` | `src-tauri/icons/teacher/` |
| «مدار للإدارة المدرسية» | المدير والوكيل فقط | `src-tauri/tauri.principal.conf.json` | `src-tauri/icons/principal/` |

كل برنامج يفتح مباشرة على صفحة الدخول ثم واجهة دوره (بلا صفحة ترحيب). إذا دخل حساب من الدور الآخر تظهر له رسالة توجّهه إلى البرنامج الصحيح. النسخة تُحدَّد وقت البناء بالمتغير `NEXT_PUBLIC_APP_VARIANT` (`teacher` أو `principal`).

**البناء الآلي من GitHub (ما يحتاج جهاز ماك):**
1. في المستودع: Settings ← Secrets and variables ← Actions، أضف `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. من تبويب Actions اختر «برنامج سطح المكتب» ثم Run workflow.
3. بعد ما يخلص، نزّل `madar-teachers-windows` و`madar-school-admin-windows` من أسفل صفحة التشغيل. لنسخ الماك فعّل خيار «ابنِ نسخ ماك أيضًا» عند Run workflow.
4. لإصدار رسمي: ارفع وسمًا مثل `v0.1.0` فتنشأ مسودة Release فيها الملفات.

**البناء على جهازك:** ثبّت Rust من rustup.rs، ثم `npm ci`، واضبط `NEXT_PUBLIC_APP_VARIANT` على `teacher` أو `principal`، ثم `npx tauri build --config src-tauri/tauri.teacher.conf.json` (أو `tauri.principal.conf.json`). وللتجربة أثناء التطوير: `npm run desktop:dev`.

**ملاحظات:**
- النسخ غير موقّعة. في الماك يفتحها المستخدم أول مرة بالضغط بالزر الأيمن ← فتح. وفي ويندوز يظهر تنبيه SmartScreen فيختار «تشغيل على أي حال». التوقيع يحتاج حساب Apple Developer (99 دولار سنويًا) وشهادة توقيع لويندوز.
- المعرّف في `src-tauri/tauri.conf.json` هو `com.alhoot66.madar`؛ غيّره قبل أي نشر رسمي لو تبغى معرّفًا آخر.
- صفحة الفصل صار رابطها `/classes/view?id=…` بدل `/classes/<id>` حتى تشتغل بدون خادم.

## بناء تطبيق الجوال على Codemagic (بدون ماك)

الإعداد في `codemagic.yaml` بجذر المستودع، وفيه عمليات البناء التالية:

| العملية | الناتج | يحتاج |
|---|---|---|
| `android-apk` | ملف APK يُثبَّت مباشرة على جوال أندرويد للتجربة | لا شيء |
| `android-play` | حزمة AAB موقّعة بمفتاح الرفع لمتجر Google Play | مفتاح رفع في Codemagic باسم `madar_upload` |
| `ios-simulator` | نسخة للمحاكي فقط (للتأكد أن مشروع iOS سليم) | لا شيء |
| `ios-testflight` | نسخة iPhone حقيقية على TestFlight | حساب Apple Developer |

**الخطوات:**
1. سجّل في codemagic.io بحساب GitHub، واضغط Add application ← اختر `madar-app` ← نوع المشروع React Native.
2. Teams ← Global variables and secrets: أنشئ مجموعة اسمها `supabase` فيها `EXPO_PUBLIC_SUPABASE_URL` و`EXPO_PUBLIC_SUPABASE_ANON_KEY` (المفتاح العام فقط).
3. اختر العملية من Start new build ← Workflow، ثم نزّل الملف من صفحة البناء بعد انتهائه.

**لنسخة iPhone الحقيقية (TestFlight):**
1. اشترك في Apple Developer Program.
2. في App Store Connect أنشئ تطبيقًا بالمعرّف `com.alhoot66.madar`.
3. في App Store Connect ← Users and Access ← Integrations أنشئ مفتاح API بصلاحية App Manager.
4. في Codemagic ← Team integrations ← Developer Portal أضف المفتاح باسم `madar_asc`.
5. شغّل `ios-testflight`، وبعد المعالجة يظهر التطبيق في تطبيق TestFlight على الآيفون.

**لنسخة Google Play:**
1. أنشئ مفتاح رفع (upload keystore) واحفظ نسخة خاصة منه. لا ترفعه إلى Git.
2. في Codemagic ← Team settings ← codemagic.yaml settings ← Code signing identities ← Android keystores ارفع الملف، وأدخل كلمة مرور المخزن والاسم المستعار وكلمة مرور المفتاح، واجعل **Reference name** هو `madar_upload`.
3. شغّل العملية `android-play`. رقم `versionCode` يساوي رقم بناء Codemagic، و`versionName` من `mobile/app.json`. نزّل ملف `.aab` من artifacts.
4. في Google Play Console أنشئ تطبيقًا بالمعرّف `com.alhoot66.madar`. أول رفع يجب أن يتم يدويًا من ملف AAB.
5. بعد أول رفع يدوي، يمكن الرفع التلقائي: أنشئ حساب خدمة Google، امنحه صلاحية الإصدارات في Play Console، ثم في Codemagic أضف متغيرًا سريًا اسمه `GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS` وقيمته محتوى ملف JSON. إن لم يُضبط هذا المتغير ينجح البناء ويبقى ملف AAB قابلًا للتنزيل.

## الكتابة الذكية بمساعدة Claude

في صفحة الفصل، بجانب كل طالب زر «ملاحظة». يكتب المعلم نقاطًا قصيرة عن الطالب، ويختار «تعليق للشهادة» أو «رسالة لولي الأمر»، فيكتب Claude نصًّا مرتبًا. يعدّل المعلم النص ثم ينسخه.

**في تطبيق الجوال:** من الشاشة الرئيسية «فصولي وملاحظات الطلاب» ← الفصل ← الطالب. وفيه أيضًا تسجيل الغياب والسلوك وتقرير الغياب الشهري وطلب الاعتماد وحذف الحساب. وبعد كتابة النص يفتح زر «مشاركة أو نسخ النص» قائمة المشاركة، فيرسله المعلم مباشرة عبر واتساب أو الرسائل، أو ينسخه.

**كيف يعمل:** الطلب يذهب إلى دالة على خوادم Supabase في `supabase/functions/student-comment`، وليس إلى Claude مباشرة. لذلك تعمل الميزة في الويب وبرنامج سطح المكتب بالطريقة نفسها، ومفتاح Claude لا يصل إلى أي جهاز. تتحقق الدالة أولًا أن المستخدم مسجّل الدخول وأن له صلاحية على الطالب، فالمعلم لا يكتب إلا عن طلاب فصوله.

**الخصوصية:** لا يُرسل إلى Claude اسم الطالب ولا اسم المدرسة. يُرسل فقط ما كتبه المعلم من نقاط، ونوع الملاحظة، وهل المدرسة بنين أم بنات لصياغة المذكر والمؤنث. قبل الإرسال تحذف الدالة من النقاط اسم الطالب إن كتبه المعلم، والبريد الإلكتروني والروابط وأرقام الجوال، وأي رقم متصل من 6 خانات فأكثر مثل الهوية (`redact.ts`). أسماء الأشخاص الآخرين لا تُكتشف تلقائيًا، لذلك تنبّه الواجهة المعلم ألا يكتب أي أسماء. لا يُحفظ النص في قاعدة البيانات.

**التفعيل (مرة واحدة):**
1. أنشئ مفتاح API من platform.claude.com، ثم Settings ثم API keys. أضف رصيدًا من Settings ثم Billing.
2. ثبّت Supabase CLI واربطه بمشروعك: `supabase link --project-ref <معرّف المشروع>`.
3. احفظ المفتاح سرًّا على Supabase: `supabase secrets set ANTHROPIC_API_KEY=<المفتاح>`.
4. انشر الدالة: `supabase functions deploy student-comment`.

يمكن أيضًا إضافة المفتاح من لوحة Supabase: Edge Functions ثم Secrets. لا تضع المفتاح في ملفات `.env` الخاصة بالواجهة ولا في GitHub.

**التكلفة:** كل ملاحظة طلب قصير، وتكلفته جزء صغير من السنت. تابع الاستهلاك من صفحة Billing في Claude Console، ويمكنك ضبط حد شهري للإنفاق من هناك.

## مساعد مدار (زر «مساعد» على جانب الشاشة)

لا يظهر لأحد حتى يُضبط المتغير `SUPPORT_ASSISTANT` في Vercel، مشروع `madar-teachers`، ثم إعادة النشر:

- `ready`: إجابات جاهزة من `supabase/functions/assistant/help.ts`. بلا خدمة خارجية ولا تكلفة.
- `ai`: يجيب Claude من الدليل نفسه، والإجابات الجاهزة احتياط عند تعذره. قبل اختيارها:
  1. نفّذ `supabase/migrations/070_assistant_usage.sql`.
  2. انشر الدالة: `supabase functions deploy assistant --no-verify-jwt`.
  3. في Supabase ← Edge Functions ← Secrets أضف `ASSISTANT_API_KEY` (مفتاح مستقل، برصيد مدفوع مقدمًا وبلا شحن تلقائي). واختياريًا `ASSISTANT_MODEL`، والافتراضي `claude-haiku-5-5` لأنه الأرخص، و`claude-opus-5-6` أقوى وأغلى.
  4. أضف `SUPPORT_ASSISTANT=ai` في مشروع `madar-admin` أيضًا، لتظهر فقرة المساعد في سياسة الخصوصية هناك.

للإيقاف فورًا: احذف `ASSISTANT_API_KEY`. الحد اليومي 150 سؤالًا لمن دخل بحسابه (20 للشخص) و50 لمن لم يدخل (8 للشخص)، في أول `assistant/index.ts`.
