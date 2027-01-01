# STUDY PORTAL — دليل تفسيري شامل لأي مساعد ذكاء اصطناعي قادم

> اقرأ هذا الملف كاملاً قبل أي تعديل. يشرح المشروع، طريقة العمل، ما أُنجز،
> ما لم يُنجز، والقواعد التي يجب اتباعها.


---

## 1) نظرة عامة

**Study Portal** تطبيق ويب (PWA) لتنظيم الدراسة، عربي أولاً (RTL)، لطالب
جزائري في السنة الثانية ثانوي علوم. المستخدم ينشئ **حساباً رئيسياً**، وتحته
عدة **ملفات مستخدمين** (مثلاً لكل ابن/طالب). كل مستخدم له بياناته المعزولة.

المزايا الحالية:
- 13 تبويباً: قائمة المراجعة، جدول الأوقات، الواجبات، الإحصائيات، دروس
  خصوصية، التقدم، النتائج، التحضير، السلاسل، الملاحظات، الامتحانات، الآلة الحاسبة، التقارير.
- مساعد ذكي (AI chat)، مؤقت تركيز (Pomodoro) + شريط عائم، وضع امتحان.
- لوحة ولي أمر، لوحة مدير (4 تبويبات)، محادثة مستخدم ↔ مدير، إعلان عام.
- 44 شارة، نقاط و Streak، تصدير/استيراد JSON، 3 لغات (ar/fr/en)،
  وضع ليلي، 6 ألوان، جولة تعليمية (17 خطوة)، PWA + Service Worker.

---

## 2) التقنيات والاستضافة

| الجزء | التقنية |
|---|---|
| الخادم | Node.js + Express (ملف واحد `server.js`) |
| قاعدة البيانات | PostgreSQL على Supabase عبر مكتبة `pg` (`db.js`) |
| المصادقة | JWT في cookies httpOnly (`jsonwebtoken`) + `bcryptjs` للتشفير |
| الواجهة | HTML واحد + Vanilla JS (بدون build step) + CSS واحد |
| التنسيق | Tailwind CSS عبر CDN (`cdn.tailwindcss.com`، إصدار 3.4) + متغيرات CSS |
| الرسوم | Chart.js 4.4.0 (CDN) |
| الأيقونات | Font Awesome 6.4.0 (CDN) |
| الاستضافة | Render (`render.yaml`)، والنطاق `study.js.org` (`public/CNAME`) |
| AI | Cloudflare Workers AI (متغيرات بيئة اختيارية) |

**لا يوجد build step.** أي تعديل على ملفات `public/` يظهر مباشرة بعد الرفع.

### متغيرات البيئة المطلوبة على Render
- `DATABASE_URL` — رابط Supabase (بدونه `db.js` يخرج فوراً).
- `JWT_SECRET` — 32 حرفاً على الأقل (بدونه `server.js` يخرج فوراً).
- اختيارية للذكاء الاصطناعي: `CLOUDFLARE_ACCOUNT_ID`، `CLOUDFLARE_EMAIL`، `CLOUDFLARE_API_KEY`.
- لرفع الملفات (المرحلة 6): حتى 3 حسابات Cloudinary عبر `CLOUDINARY_CLOUD_NAME_1`/`CLOUDINARY_API_KEY_1`/`CLOUDINARY_API_SECRET_1` ثم `_2` ثم `_3` (والأسماء المفردة القديمة `CLOUDINARY_CLOUD_NAME`... ما زالت مدعومة كحساب إضافي). `getCloudinaryAccounts()` تبني القائمة، والرفع بالتناوب (round-robin) مع الانتقال للحساب التالي عند الفشل، والبيانات تُمرَّر لكل طلب في options (بدون تغيير config العام)؛ الحذف يجرب الحسابات واحداً واحداً. بعضوية حساب واحد فقط على الأقل يعمل الرفع. بدون أي حساب يرجع `/api/upload` الرمز 503 بالخطأ `cloudinary_not_configured`.

### تشغيل محلي
لا يمكن تشغيل التطبيق كاملاً محلياً بدون `DATABASE_URL` و`JWT_SECRET`.
لاختبار الواجهة فقط (شاشة الدخول والـ DOM) يمكن تقديم مجلد `public`:
`python -m http.server 8126 --bind 127.0.0.1 --directory public`
(طلبات API ستفشل بـ 404/501 وهذا متوقع).
لاختبار منطق JS يمكن حقن `appState` وهمي في كونسول المتصفح واستدعاء
الدوال مباشرة (مثال: `renderSubjects()` مع `saveState = function(){}`).

---

## 3) بنية الملفات

```
/ (جذر المستودع)
├── server.js            ~2340 سطر: كل مسارات API + middleware المصادقة
├── db.js                ~1560 سطر: pool الاتصال + كل استعلامات SQL
├── package.json         الاعتماديات: express, pg, bcryptjs, jsonwebtoken, cookie-parser
├── render.yaml          إعداد نشر Render (اسم الخدمة studyportal + CSP)
├── dev-plan.html        قائمة التطوير بصرياً مع علامات ✓ للبنود المنجزة (56 بنداً)
├── AI_GUIDE.md          هذا الملف
└── public/
    ├── index.html       ~3080 سطر: كل الشاشات والمودالات (SPA واحدة)
    ├── css/main.css     ~2270 سطر: أنماط مخصصة + Tailwind إضافات + استجابات الهاتف
    ├── js/i18n.js       الترجمات UI (ar/fr/en) + قاموس ترجمة أسماء المواد
    ├── js/defaults.js   المواد الافتراضية + الجدول الافتراضي (20 حصة)
    ├── js/state.js      كائن appState + المتغيرات العامة + DAY_KEYS + TIME_COLUMNS
    ├── js/utils.js      دوال مساعدة (escapeHtml, t, displayName, إلخ)
    ├── js/app.js        ~10600 سطر: كل منطق الواجهة (380+ دالة عامة)
    ├── service-worker.js  تخزين مؤقت PWA (CACHE_NAME = study-portal-v67)
    ├── manifest.json / icon-192.png / icon-512.png / icon-maskable-512.png
    ├── CNAME / robots.txt / sitemap.xml / google0c83c81fdc4df478.html
```

**ترتيب تحميل السكربتات في `index.html` مهم جداً:**
`i18n.js` → `defaults.js` → `state.js` → `utils.js` → `app.js`.
كل شيء على شكل دوال عامة (global functions) تُستدعى من `onclick` في HTML.

> ⚠️ **لا تقسّم `app.js` ولا `index.html` سطحياً.** يوجد نمط `_orig` (دوال
> تُستبدل/تُغلّف بعد تعريفها) وترتيب التعريفات مهم. أي إعادة هيكلة يجب أن
> تحافظ على الترتيب وسلوك الدوال العامة.

---

## 4) قاعدة البيانات (جداول Supabase/Postgres)

الجداول مستخدمة في `db.js` (المخطط نفسه أُنشئ يدوياً على Supabase وليس في الكود):

| الجدول | الاستخدام |
|---|---|
| `accounts` | الحسابات الرئيسية: `id, username, password, role ('user'/'admin')` |
| `users` | الملفات تحت الحساب: `id, account_id, name, password, avatar, grade, term, exam_type, school_year, disabled, created_at` |
| `user_data` | بيانات المستخدم الكبيرة: `user_id, subjects, timetable, homework, preparation, prep_checked, extras, lang, dark_mode, updated_at` (أغلبها JSON/JSONB) |
| `user_stats` | `user_id, points, current_streak, longest_streak, last_completed_day, repair_cost, repair_count, last_repair_day` |
| `daily_progress` | `user_id, day, goal_type, goal_value, current_value, goal_met, completed_at` |
| `exam_results` | `user_id, subject_id, subject_name, exam_type, exam_date, score, max_score, coefficient, note` |
| (لا جدول جديد للمرفقات) | المرفقات تُخزَّن كـ `file: {url, publicId, resourceType, format, name, bytes}` داخل حقول `user_data` الموجودة (الواجبات/الملاحظات/السلاسل/عناصر المواد) |
| `exam_schedule` | توزيع الفروض: `id, user_id, subject_id, subject_name, exam_type, exam_date (DATE), time_start, time_end, room, note, created_at, updated_at` (تُنشأ يدوياً) |
| `subject_coefficients` | `user_id, subject_id, coefficient` |
| `tutoring_sessions` | `user_id, subject_id, name, schedule_type, week_day, interval_days, start_date, end_date, time_start, time_end, room, add_to_timetable` |
| `tutoring_items` | `session_id, session_date, label, checked, note` |
| `focus_sessions` | `user_id, subject_id, subject_name, goal, session_type, planned_minutes, started_at, ended_at, actual_minutes, completed, counted_as_task` |
| `parent_accounts` | `id, email, password, name, phone` |
| `parent_children` | `parent_id, user_id, confirmed` (0 = طلب معلق، 1 = مؤكد) |
| `parent_link_codes` | `user_id, code (6 أرقام), expires_at (24 ساعة), used` |
| `user_badges` | `user_id, badge_id, unlocked_at` (قيد فريد `(user_id, badge_id)`) |
| `messages` | `user_id, sender ('user'/'admin'), body, is_read, created_at` |
| `app_settings` | مفاتيح عامة، حالياً `announcement` فقط |
| `terms` | الثلاثيات: `id, term_number (UNIQUE), name, start_date, end_date, updated_at` (تُنشأ يدوياً) |

### شكل البيانات داخل `user_data`
- `subjects`: مصفوفة مواد. كل مادة:
  - `{ id, name: {ar, fr, en}, examDate, items: [...] }` للمواد العادية،
  - أو `{ id, name, examDate, sections: [{key, labelKey, badgeKey, items}] }` لمواد بأقسام (الرياضيات: مراقبة 1 و2)،
  - أو `{ id, name, examDate, type: 'memorization', items: [...] }` لمادة حفظ.
  - **العنصر (item)** في المواد العادية: `{ code, checked, note, link, corrige, teacher, exercises: {label, items: [{n, text, checked}]} }`.
  - **العنصر في مادة الحفظ**: `{ code (اسم الدرس), note, link, status: 'none'|'learning'|'memorized', checked }`
    مع `checked = (status === 'memorized')` للحفاظ على التوافق مع الإحصائيات.
    الدالة `getMemStatus(item)` تُرجع الحالة الافتراضية للمواد القديمة.
- `timetable`: `{ monday: [{subjectId, room, start, end, week: 'A'|'B'|'AB'}], ... }` (6 أيام: monday..saturday، 10 أعمدة ساعات 08:00–17:00).
- `homework`: مصفوفة واجبات `{ id, subjectId, title, due, completed, ... }` (الحذف التلقائي بعد 72 ساعة في `purgeOldHomework`).
- `preparation`: `{ [subjectId]: [{ id, label, ... }] }` أدوات التحضير.
- `prep_checked`: `{ date: 'YYYY-MM-DD', checked: { [toolId]: true } }` (تصفير يومي).
- `extras`: `{ series: [], notes: [], tutorial: {}, notifications: {}, exams: [], theme: 'orange', holidays: [], rewards: {} }`. `rewards`: `{ lastBoxDay, boosts: [], boxesOpened, purchases, history: [] }` لحالة المكافآت (المرحلة 10). `holidays`: `[{ start: 'YYYY-MM-DD', end: 'YYYY-MM-DD', name }]` فترات العطل المدرسية لكل مستخدم؛ `currentWeekLetter()` في `utils.js` تطرح أيامها من الأيام المنقضية فتتجمّد أسابيع A/B خلالها.
- `lang`: 'ar' | 'fr' | 'en'، `dark_mode`: 0/1.

---

## 5) المصادقة والصلاحيات

ثلاثة أنواع من رموز JWT (مدة 30 يوماً، سرّ واحد `JWT_SECRET`):

| الرمز | الكوكي | الحقل | Middleware | الاستخدام |
|---|---|---|---|---|
| حساب | `account_token` | `type:'account'`, `accountId`, `role` | `accountAuthRequired` | إدارة المستخدمين تحت الحساب |
| مستخدم | `user_token` | `type:'user'`, `userId`, `accountId`, `name` | `userAuthRequired` | كل بيانات المستخدم |
| ولي أمر | `parent_token` | `type:'parent'`, `parentId` | `parentAuthRequired` | لوحة ولي الأمر |

- `adminRequired` يغلّف `accountAuthRequired` ثم **يقرأ الدور من قاعدة البيانات**
  (`findAccountByIdWithRole`) ويتأكد `role === 'admin'`.
- كل مسارات المستخدم تستخدم `req.userId`، وكل استعلامات `db.js` تتحقق من
  الملكية (`WHERE user_id = $n` أو ربط عبر `tutoring_sessions.user_id`).
- مسارات ولي الأمر تتحقق أن العلاقة في `parent_children` **مؤكدة** (`confirmed=1`).
- `GET /api/me` يطرد المستخدم المحذوف أو المعطّل: يمسح `user_token` ويرجع 401،
  والواجهة (`loadUserData`) ترجع لشاشة المستخدمين.
- ملاحظة أمنية متبقية: من يملك رمز مستخدم قديماً (30 يوماً) ولم يفتح `/api/me`
  يمكنه نظرياً استدعاء مسارات API مباشرة حتى بعد التعطيل. مقترح معالجته في
  بند الأمان (ثانياً/29) بإضافة فحص في `userAuthRequired` أو تقصير عمر الرمز.
- كل المسارات محمية إلا: `/api/account/register`, `/api/account/login`,
  `/api/parent/register`, `/api/parent/login`, `/api/announcement` (عام)،
  والملفات الساكنة + `app.get('*')` التي ترجع `index.html`.

---

## 6) تدفق العمل في الواجهة

1. عند التحميل: `DOMContentLoaded` (في `app.js`) → `applyDirection()` ثم
   استرجاع الحساب من `localStorage.acc_token` عبر `/api/account/me`.
2. تسجيل دخول المستخدم عبر `POST /api/users/:userId/login` → `enterUserApp()`
   → `loadUserData()` → `GET /api/me` → يملأ `appState` → `applyDirection()`
   → `applyTheme()` → `applyThemeColor()` → `applyLanguage()` → `renderApp()`.
3. أي تعديل في الواجهة يعدّل `appState` ثم يستدعي `saveState()` (Debounced)
   التي ترسل `PUT /api/me` بالحقول المتغيرة.
4. `renderApp()` يستدعي: `updateProgress()`, `renderCountdown()`,
   `renderSubjects()`, `renderSmartAssistant()`, `switchTab(currentTab)`,
   `updateHwBadge()`, `renderWeekToggle()`.
5. ملفات JSON: `openExportModal()` يبني 14 خيار تصدير، و`importJSON()` يقرأ
   الملف ويستورد ويستدعي `migrateSubjectItems()` ثم `saveState()`.

---

## 7) واجهة قائمة المراجعة (تفاصيل مهمة)

- `renderSubjects()` تبني بطاقات المواد داخل `#subjectsContainer`، مع بحث
  (`#searchInput`) وفلتر (`#filterSelect`: all / pending / completed).
- منذ آخر تحديث:
  - `itemMatchesFilter(item, search, filter)` دالة موحدة للبحث/الفلتر (تبحث في
    `code`, `note`, `teacher`, `exercises.label`).
  - البحث يطابق أيضاً **اسم المادة** (تُعرض كل عناصرها).
  - إذا كان هناك بحث/فلتر ولم يطابق أي عنصر، تُخفى بطاقة المادة.
  - الفلتر `pending` = غير مكتمل (وفي مواد الحفظ يشمل «لم يُحفظ» + «قيد الحفظ»)،
    `completed` = «تم الحفظ ✓» في مواد الحفظ.
- `renderItemRow(...)` للمواد العادية (checkbox، كود، ملاحظة، رابط، حل، أستاذ، تمارين، حذف).
- **مواد الحفظ** (`subject.type === 'memorization'`، بدون أقسام):
  - تُضاف من مودال المادة عبر مربع اختيار `#subjectMemorizationToggle`
    (دالة `toggleSubjectItemsLabel()` تغيّر العنوان والـ placeholder).
  - كل درس يُعرض بـ `renderMemorizationItemRow`: زر حالة يتبدل بالنقر
    (`cycleMemorizationStatus`): «لم يُحفظ» → «قيد الحفظ» → «تم الحفظ ✓» → «لم يُحفظ»،
    مع حقل اسم الدرس (يُخزَّن في `item.code`) وملاحظة اختيارية وزر حذف.
  - شريط التقدم وبادج `done/total` في رأس البطاقة يحسبان «تم الحفظ ✓» فقط
    (لأن `checked` مرتبط بالحالة `memorized`)، وكذلك حلقة التقدم العامة.
  - الإضافة السريعة `quickAddItem` تكتشف مادة الحفظ وتعرض placeholder «اسم الدرس...»
    وبطول أقصى 120 حرفاً (بدل 20).
  - عند التعديل: لا يمكن تحويل مادة بأقسام (الرياضيات) إلى مادة حفظ (المربع معطّل).
- دوال العناصر: `getItemsContainer(sid, secKey)`، `toggleItem`، `updateItemCode`،
  `updateItemNote`، `deleteItem`، `toggleItemCorrige`، `updateItemTeacher`،
  نافذة التمارين (`openExercisesModal`…)، الإضافة السريعة (`quickAddItem`/`saveQuickAdd`).
- `migrateSubjectItems()` / `migrateItemFields(item)` تضيف الحقول الجديدة للأوراق
  القديمة (`corrige`, `teacher`, `exercises`). لا تحذف شيئاً من بيانات المستخدم.

---

## 8) RTL/LTR والتصميم

- `<html lang="ar" dir="rtl">` افتراضياً. `applyDirection()` في `app.js` تضبط
  `lang` و`dir` من `appState.lang`: `ar → rtl`، `fr/en → ltr`.
  تُستدعى في: بداية التشغيل، `loadUserData`، `changeLanguage`، الاستيراد.
- استخدم **الخصائص المنطقية** دائماً في Tailwind: `ms-*/me-*`، `ps-*/pe-*`،
  `start-*/end-*`، `text-start/text-end`، `border-s-*/border-e-*`،
  وفي CSS: `margin-inline-*`, `padding-inline-*`, `margin-inline-end`…
  لا تستخدم `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`
  إلا لمواضع فيزيائية مقصودة (أزرار عائمة، تمركز `left-1/2 -translate-x-1/2`،
  شعارات Google Play/App Store الإنجليزية، الآلة الحاسبة).
- استثناءات فيزيائية مقصودة: زر AI العائم (`right-4`)، مؤشر الحفظ (`left-4`)،
  الشريط العائم للتركيز (`right: 20px`)، شاشة الامتحان (خروج يسار/ساعة يمين)،
  نقاط الإشعارات (`-right-1`).
- CSS الهاتف في `main.css` كانت تحتوي حشواً فيزيائياً لحقول الدخول/البحث؛
  حُوّل إلى `padding-block` + `padding-inline`. انتبه لأي `!important` هناك
  لأنه يتغلب على أصناف Tailwind.

---

## 9) PWA وService Worker

- `public/service-worker.js` يخزّن `urlsToCache` (الصفحة الرئيسية، manifest،
  الأيقونات، `css/main.css`، و5 ملفات JS) ويستخدم **cache-first** للملفات
  الساكنة و**network-first** للتنقل.
- **قاعدة إلزامية:** عند أي تعديل على ملفات `public/` الساكنة ارفع
  `CACHE_NAME` (حالياً `study-portal-v42`). بدون ذلك سيبقى المستخدم على النسخة القديمة.
- بعد الرفع: Hard Refresh / إعادة تحميل الصفحة مرتين.

---

## 10) Git وسير العمل مع المستخدم

- المستودع: `https://github.com/ayoub3mk/studyportal`، الفرع `main`، clone محلي
  في مجلد المشروع (workspace). الهوية المحلية: `ayoub3mk <...@users.noreply.github.com>`.
- **الرفع إلى GitHub ممكن عندما يزود المستخدم رمزاً (token).** بدون رمز نكتفي بـ commits محلية، والمستخدم **يرفع يدوياً** من موقع
  GitHub (سحب وإفلات الملفات). لذلك:
  - اعمل commits محلية فقط، لا `git push`.
  - بعد كل مهمة، أخبر المستخدم بالملفات التي يجب رفعها (داخل `public/` و/أو
    جذر المستودع مثل `server.js`, `db.js`, `render.yaml`).
  - عند رفع المستخدم، قد يتقدم `origin/main`. للتحقق: `git fetch origin main`
    ثم مقارنة الأشجار قبل أي `git reset --hard` (لا تفعل reset إلا إذا كانت
    الشجرة البعيدة تطابق ما رفعناه).
- **قاعدة العمل:** بند واحد في كل مرة من قائمة المستخدم، ثم اختبار، ثم تحديث
  `dev-plan.html`، ثم commit محلي، ثم تقرير قصير بالعربية.
- الردود للمستخدم بالعربية، بجمل قصيرة وبسيطة.
- `dev-plan.html` في جذر المشروع، ونسخة مطابقة له في `public/devplan.html` (تُعرض على رابط التطبيق `/devplan.html`) — **حدّث الملفين معاً بعد كل بند**:
  يعرض 56 بنداً (4 عاجلة + 30 ميزة + 2 إضافية + 20 مرحلة) مع ✓ الأخضر وشريط
  تقدم. حدّثه بعد كل بند: أضف `done` بدل `pending`، غيّر الحالة إلى «منجز»،
  وحدّث العداد والنسبة المئوية وعدد «ثانياً/x من 30» وسطر الحالة السفلي.
- بناء commits: رسالة إنجليزية قصيرة + توقيع
  `🤖 Generated with Freebuff` و`Co-Authored-By: Freebuff <noreply@freebuff.com>`.

---

## 11) ما أُنجز (سجل الأعمال)

| commit | المحتوى |
|---|---|
| `f0b8d99` | تقسيم `index.html` القديم إلى `css/main.css` و`js/*.js` (منجز سابقاً، مرفوع) |
| `119403d` | **أولاً/1-3 عاجلة:** حذف زر `openMyParentsModal` المكرر/المكسور في `mobileMenu`، إضافة `</button>` الناقص بعد `#hwBadge`، إعادة تسمية `render.ymal` → `render.yaml`. **إضافات ظهرت أثناء الفحص:** حذف زر `openChangePasswordModal` المكرر + div مكرر في مودال الإعدادات، حذف قسم `tab-results` مكرر (67 سطراً)، حذف `</div>` و`</section>` زائدين بعد `tab-progress`. |
| `5541ee0` | **أولاً/4 RTL/LTR:** إضافة `applyDirection()` واستدعاؤها في التحميل/الدخول/الاستيراد/تغيير اللغة؛ تحويل العشرات من أصناف Tailwind الفيزيائية إلى منطقية (`me-`, `ms-`, `ps-`, `pe-`, `start-`, `text-start`, `text-end`, `border-e-2`) في `index.html` و`app.js`؛ تحويل حشو حقول الدخول/البحث في `main.css` إلى `padding-block/inline`؛ `tutorial-tip i` إلى `margin-inline-end`؛ رفع SW إلى v6. |
| `cb9ab8e` | **ثانياً/1 الحسابات والمستخدمون:** مراجعة العزل (سليمة). `deleteUser` في `db.js` صار يحذف داخل معاملة واحدة كل صفوف المستخدم (tutoring_items عبر sessions، tutoring_sessions، exam_results، subject_coefficients، daily_progress، user_stats، user_badges، focus_sessions، messages، parent_link_codes، parent_children، user_data) ثم `users`. `DELETE /api/users/:userId` يمسح `aiChats[userId]`. `/api/me` يطرد المستخدم المحذوف/المعطّل (يمسح الكوكي ويرجع 401). |
| (آخر commit) | **ثانياً/2 مواد الحفظ + هذا الدليل:** نوع المادة `memorization`، مربع اختيار في مودال المادة، 3 حالات لكل درس مع زر تبديل، شريط تقدم وبادج، بحث/فلتر محسّنان (اسم المادة + إخفاء البطاقات الفارغة + دالة `itemMatchesFilter` موحدة)، إضافة سريعة باسم درس، رفع SW إلى v7، إنشاء `AI_GUIDE.md`. |
| `2a0bef3` | **ثانياً/3-4 التمارين + الجدول:** مراجعة Drag & Drop/أسهم/بادج/Debounced؛ currentWeekLetter() ب parsing محلي؛ resetTimetable() clone؛ رفع SW إلى v8. |
| (آخر commit) | **ثانياً/5 الواجبات:** purgeOldHomework (72h)، فرز (مكتمل/أولوية/موعد)، overdue highlighted، موعد ذكي افتراضي +3 أيام، formatDue ب parseLocalDate؛ رفع SW. |

التقدم الحالي في `dev-plan.html`: **56 من 56** (أولاً 4/4، ثانياً 30/30، ثالثاً 1/2 مع تخطي بكجات، رابعاً 10/20).

- **رابعاً/1 العطل المدرسية:** صفوف العطل في مودال الإعدادات (`addHolidayRow`/`collectHolidayRows`/`renderHolidayRows`)، حفظها في `extras.holidays` عبر `saveState()` (بدون تغيير السيرفر أو `db.js`، لا حاجة لجدول `school_holidays`)، وتجميد أسابيع A/B في `currentWeekLetter()`؛ مضمنة أيضاً في تصدير/استيراد الإعدادات.

- **رابعاً/3 توزيع الفروض:** جدول `exam_schedule` (يُنشأ يدوياً) + `getExamSchedule`/`getExamScheduleById`/`createExamSchedule`/`updateExamSchedule`/`deleteExamSchedule` في `db.js` + مسارات `/api/exam-schedule` (GET/POST/PUT/DELETE، مع فحص الملكية ورسالة `table_missing`) + تبويب «الفروض» (`#tab-fards`) في الشريط الجانبي وشريط التبويبات مع شارة `#fardsBadge` + لافتة تذكير `#fardsReminder` للفروض اليوم/غداً + إشعار المتصفح قبل يوم في `checkFardNotifications()` + حذف صفوف `exam_schedule` مع `deleteUser`. `CACHE_NAME = study-portal-v42`، `app.js?v=39`.

- **رابعاً/6 رفع الملفات:** `POST /api/upload` (Multer ذاكرة، 10MB، صور/PDF فقط) و`DELETE /api/upload` في `server.js`، تستخدم `cloudinary.uploader.upload_stream` إلى مجلد `studyportal/<userId>/`. الواجهة: `triggerUpload(kind, meta)` + `uploadFileToServer(file)` + `applyUploadedFile` + عارض `openAttachmentViewer(file)` (`#attachmentViewerModal`). 5 أماكن: `hw.file` (الواجبات)، `note.file` (الملاحظات)، `series.file` (السلاسل)، `item.exercises.file` (ورقة التمارين)، `item.file` (عنصر قائمة المراجعة). CSP في `render.yaml` يسمح بـ `frame-src`/`media-src` لـ `res.cloudinary.com`. استبدال المرفق: `openAttachmentViewer(file, ctx)` يحفظ سياق المرفق في `attachmentContext`، وزر «استبدال» (`replaceCurrentAttachment`) في العارض لكل المواضع الخمسة + أزرار استبدال في نماذج الواجب/الملاحظة/السلسلة؛ الملف القديم يُحذف من Cloudinary عبر `deleteCloudFileBestEffort` (طلب `DELETE /api/upload`) عند الاستبدال أو إزالة مرفق الورقة، ويتم الحذف فقط بعد نجاح الحفظ (`saveState()` يرجع Promise بالنتيجة). مهم: الحسابات المجانية في Cloudinary تمنع تسليم PDF افتراضياً (الرابط يرجع 401 «deny or ACL failure»)؛ يجب تفعيل **Allow delivery of PDF and ZIP files** من Settings → Security في كل حساب، ثم إعادة المحاولة (قد يكون خطأ قديم مخزّناً في CDN/المتصفح). `CACHE_NAME = study-portal-v49`، `app.js?v=44`.
- **رابعاً/7 وضع عدم الاتصال:** الجزء 38 في `app.js`: IndexedDB `study-portal-offline` (مخزن `snapshots` بمفتاح `userId`) + `offlineSaveSnapshot`/`offlineLoadSnapshot`/`offlineBuildSnapUser`/`offlineUpdateIndicator`. `saveState()` يحفظ نسخة محلية فوراً؛ إذا كان `navigator.onLine === false` يحفظ محلياً فقط ويعيد `false`؛ عند نجاح السيرفر يُعلَّم متزامناً. حدث `online` يعيد الإرسال تلقائياً إن كانت هناك تعديلات معلّقة. `loadUserData()` عند فشل الشبكة يرجع لآخر نسخة محفوظة (`applyUserData`). مؤشر الهيدر `#offlineIndicator` (متزامن/في انتظار المزامنة/بدون اتصال). جلسة عدم الاتصال: `offlineCacheAccount`/`offlineEnterUserFromSnapshot`/`offlineBootFromCache` مع مفاتيح localStorage: `sp_account` و`sp_users_<accountId>` و`sp_last_user`؛ في بدء التطبيق إذا فشل `/api/account/me` بسبب الشبكة لا يُحذف `acc_token` بل يُفتح آخر مستخدم من نسخته في IndexedDB؛ `loadUsers` يستخدم القائمة المحفوظة عند الفشل؛ `submitUserPassword` يدخل من النسخة المحفوظة عند انقطاع الاتصال. طابور عدم الاتصال: `sp_offline_queue` في localStorage (`offlineQueueAdd`/`offlineQueueRead`/`offlineQueueFlush`) + `applyFardLocally`/`applyPendingFards`؛ إضافة/تعديل/حذف الفروض في `submitFard`/`deleteFard` عند فشل الشبكة تُحفظ في الطابور وتُطبّق محلياً على `EXAM_SCHEDULE` وتُرسل عند حدث `online`، وقائمة الفروض تُخزن في `sp_fards`. `CACHE_NAME = study-portal-v52`، `app.js?v=47`.
- **رابعاً/10 المكافآت:** بدون جدول جديد — حالة المكافآت في `user_data.extras.rewards` (`lastBoxDay`, `boosts[{mult, minutes, expiresAt, label}]`, `boxesOpened`, `purchases`, `history`). مسارات `server.js`: `GET /api/rewards` (النقاط + المستوى + `canOpenBox` + المتجر + المضاعفات النشطة)، `POST /api/rewards/box` (صندوق يومي مرة واحدة: نقاط 20/30/50/75 بوزن 30/25/15/8 أو مضاعف ×2 20 دقيقة بوزن 15 أو ×3 10 دقائق بوزن 7)، `POST /api/rewards/buy` (متجر: `boost2_30` 100 نقطة، `boost3_15` 180 نقطة، `repair_discount` 150 نقطة يخفض `repair_cost` 10 بحد أدنى 10). المستويات `REWARD_LEVELS = [0,150,400,750,1200,1800,2600,3600,4900,6500]` عبر `rewardLevelInfo(points)`. `POST /api/stats/complete-task` يضرب النقاط في أعلى مضاعف نشط (`boostMult`) ويرجعه في الرد. الواجهة: بطاقة `#rewardsCard` في `#tab-progress` + الجزء 39 في `app.js`: `loadRewards`/`renderRewards`/`openRewardBox`/`buyReward`، وتُحدّث عند فتح تبويب التقدم وعند الدخول للتطبيق. `CACHE_NAME = study-portal-v55`، `app.js?v=50`. إصلاح لاحق: لا أزرار معطّلة — المتجر بنقاط غير كافية يعرض Toast، والصندوق بعد فتحه يعرض Toast «عد غداً»؛ `CACHE_NAME = study-portal-v56`، `app.js?v=51`. إصلاح ثانٍ: زر المساعد العائم `#aiFloatingBtn` (`fixed bottom-4 right-4 z-[90]`) كان يغطي أسفل الشريط الجانبي (يمين في RTL) ويمنع الضغط على أزرار القائمة؛ نُقل إلى الطرف الآخر في `wael.css`: `#aiFloatingBtn { right: auto !important; inset-inline-end: 16px; }`؛ `wael.css?v=7`، `CACHE_NAME = study-portal-v57`. إصلاح ثالث: أزرار القائمة الجانبية لم تعمل لأن `switchTab` كانت مغلّفة بمتغير `_originalSwitchTab3` معرّف مرتين في `app.js` (المرة الثانية تعيد تعيينه إلى الدالة الجديدة فتستدعي نفسها بلا نهاية: Maximum call stack size exceeded)؛ غُيّر اسم المتغير الثاني إلى `_originalSwitchTab4`؛ `app.js?v=52`، `CACHE_NAME = study-portal-v58`.
- **رابعاً/11 الاجتماعية:** الحالة في `user_data.extras.social` (`friends`, `requests`, `sentRequests`, `challenges`, `groups`, `quizStats`) بدون جدول جديد. WebSocket خارجي عبر خدمة **Ably** (المتغير `ABLY_API_KEY` في Render → Environment): الخادم ينشر الرسائل عبر Ably REST (`ablyRest.channels.get(...).publish`) والعميل يشترك عبر `public/js/vendor/ably.min.js` برمز اتصال من `GET /api/social/quiz/token` (capability `{"*":["subscribe"]}`، ttl ساعة). حالة الغرف تُحفظ في جدول Postgres `social_quiz_rooms` (يُنشأ تلقائياً عبر `db.quizRoomGet/Save/Delete/ListAll`) وليس في ذاكرة Render؛ استرجاع المؤقتات بعد إعادة التشغيل عبر `socialRecoverRooms` كل 10 ثوانٍ، وقفل لكل غرفة `socialLockRoom`. مسارات REST للعميل: `GET /api/social/quiz/rooms`، `POST /api/social/quiz/create`، `POST /api/social/quiz/join`، `POST /api/social/quiz/rooms/:code/leave`، `POST /api/social/quiz/rooms/:code/start`، `POST /api/social/quiz/rooms/:code/answer`. عند غياب المفتاح يبقى WebSocket المحلي (`ws`، المسار `/ws`، المصادقة بكوكي `user_token` والتحقق من JWT) كاحتياطي، و`GET /api/social` يرجع `realtime.provider` (`ably` أو `local`). مسارات `server.js`: `GET /api/social`؛ `POST /api/social/friends/request` (`name` أو `friendId`)، `POST /api/social/friends/respond` (`fromId`, `accept`)، `DELETE /api/social/friends/:id`؛ `POST /api/social/challenges` (`friendId`, `title`, `target`)، `POST /api/social/challenges/:id/progress` (`delta`)، `DELETE /api/social/challenges/:id`؛ `POST /api/social/groups` (`name`)، `POST /api/social/groups/join` (`code`)، `POST /api/social/groups/:id/leave`، `GET /api/social/groups/:id/leaderboard`؛ الأصدقاء والمجموعات داخل نفس الحساب (`req.accountId`). التحدي يتقدّم تلقائياً مع `POST /api/stats/complete-task` (استدعاء `socialBumpChallenges`)، والفائز يأخذ +30 نقطة مرة واحدة. المسابقات: غرف في Postgres (`social_quiz_rooms`)، رسائل العميل `quiz:create`, `quiz:join` (`code`), `quiz:start` (المضيف), `quiz:answer` (`answer`), `quiz:leave`, `quiz:rooms`؛ رسائل الخادم `quiz:hello`, `quiz:rooms`, `quiz:room`, `quiz:question`, `quiz:progress`, `quiz:answer:ack`, `quiz:reveal`, `quiz:finished`, `quiz:error`؛ 26 سؤالاً في `quiz-engine.js` و5 أسئلة عشوائية لكل جولة، 15 ثانية للسؤال و3.5 ثانية بين الأسئلة، +10 للإجابة الصحيحة و+25 للفائز و+10 للبقية، تحديث `quizStats` و`loadSocial` بعد النهاية. الواجهة: زر القائمة الجانبية و`#tabsBar` بتبويب `social` («المجتمع»)، قسم `#tab-social` (بطاقة `#socialCard`: أصدقاء، تحديات، مجموعات، مسابقات `#quizArena`)، والجزء 40 في `app.js` (`socialState`, `socialApi`, `loadSocial`, `renderSocial`, `socialConnectWS`, `socialWsSend`, `socialHandleWsMessage`, `quizCreateRoom`, `quizJoinRoom`, `quizStartGame`, `quizAnswer`, إعادة اتصال تلقائية كل 5 ثوانٍ، ومغلّفا `_origSwitchTabSocial`/`_origEnterUserAppSocial`). `render.yaml`: أُضيف ws/wss إلى `connect-src`. `CACHE_NAME = study-portal-v62`، `app.js?v=56` (أُضيف `social` إلى قائمة التبويبات في `switchTab` ليظهر `#tab-social`). `ably.min.js` محلي في `public/js/vendor/`. `render.yaml`: `connect-src` يسمح بـ `*.ably.io` و`*.ably-realtime.com` (https/wss). **محادثة المجموعات:** مسارَان `GET/POST /api/social/groups/:id/messages` (تحقق من العضوية عبر `req.accountId`، نص حتى 1000 حرف)، الرسائل تُحفظ في جدول Postgres `social_group_messages` (`db.addGroupMessage/getGroupMessages`) وتُنشر فوراً على قناة Ably `group:<groupId>` بنوع `group:message` (مع بثّ محلي عبر `/ws` كاحتياطي عبر `socialPublishGroup`)؛ الواجهة: زر «محادثة» في `renderGroups` ولوحة `#groupChatBox` (`#groupChatList`, `#groupChatInput`) ودوال `openGroupChat/closeGroupChat/socialSubscribeGroupChannel/socialGroupChatAppend/renderGroupChat/sendGroupMessage` في الجزء 40 من `app.js`. **الجزء 45 — صفحة المجموعة الداخلية:** `#groupChatBox` صار صفحة كاملة بعرض الشاشة (`fixed inset-0 z-[130]`، `#groupChatBox { height: 100dvh; }` في `wael.css`) مثل محادثات ماسنجر/إنستغرام: رأس فيه زر رجوع (`closeGroupChat`)، صورة المجموعة (أول حرف من الاسم في `#groupChatAvatar`)، الاسم (`#groupChatTitle`)، عدد الأعضاء وكود الدعوة (`#groupChatMeta`)، وزر ترتيب المجموعة (`openGroupChatBoard` ← `showGroupBoard`)؛ قائمة الرسائل `#groupChatList` بكامل الارتفاع، وشريط كتابة سفلي بحقل نص دائري وزر الصور (`p42PickGroupImage`) وزر الإرسال. `renderGroupChat` (نسخة الجزء 42 في نهاية `app.js`) تُنشئ فقاعات `.gc-bub` مع فاصل يوم (`.gc-day`)، اسم المرسل عند تغيّر المرسل، حرف مرسل ملوّن (`.gc-av`)، وقت كل رسالة (`.gc-time`)، والرسائل الخاصة بالمستخدم على الطرف المقابل (`.gc-row.mine`)، مع الصور `[[img]]url` داخل الفقاعة. `wael.css?v=12`، `app.js?v=62`، `CACHE_NAME = study-portal-v85`.
- **رابعاً/9 تحسين AI:** `server.js` يدعم مزوّدات متعددة بالترتيب: **OpenRouter** (`OPENROUTER_API_KEY` الموضوع في Render، موديلات مجانية: `z-ai/glm-5.3:free`/`google/gemma-4-31b-it:free`/`nvidia/nemotron-3.5-lightning:free`/`nvidia/nemotron-3-ultra-550b-a55b:free` عبر `askOpenRouter`، و`OPENROUTER_MODEL` للتبديل) ← **Gemini** (`GEMINI_API_KEY`، موديلات `gemini-3.5-flash-lite`/`gemini-3.1-flash-lite`/`gemini-3.8-flash`/`gemini-4-hydrogen`) ← **Groq** (`GROQ_API_KEY`، `openai/gpt-oss-120b`/`openai/gpt-oss-20b`/`qwen/qwen3.8-27b`) ← **Cloudflare** (احتياطي). الدوال `askGemini`/`askGroq`/`askCloudflare`/`askAI` تجرّب المزوّد ثم الموديلات؛ رد `/api/ai/chat` يحمل `provider` و`/api/ai/status` يرجع `providers`. بدون أي مفتاح يرجع 503 `ai_not_configured`. نص النظام: إجابات قصيرة، قوائم مرقمة لخطة المراجعة، 5 أسئلة مع إجابات قصيرة. `CACHE_NAME = study-portal-v54`، `app.js?v=49`.
- **رابعاً/8 Background Sync:** `public/service-worker.js` يرفع `CACHE_NAME = study-portal-v53` ويضيف مستمعي `sync` (الوسم `sp-sync-offline`) و`periodicsync` (الوسم `sp-periodic-sync`) يقرآن IndexedDB `study-portal-offline` (الإصدار 2، مخزن `queue` جديد) ويرسلان طابور `sp_offline_queue` ثم نسخ المستخدم المعلّقة (`snapshots.body`) عبر `PUT /api/me`، ثم يرسلان رسالة `SP_BACKGROUND_SYNC` للصفحات؛ الخطأ 4xx يُحذف من الطابور والـ 5xx أو انقطاع الشبكة يُبقي البند لإعادة المحاولة. في `app.js`: `offlineRequestBackgroundSync()` (يسجّل الوسم، ويرسل `SP_FLUSH_OFFLINE` كبديل للمتصفحات غير الداعمة)، تسجيل `periodicsync` كل 15 دقيقة، و`offlineIdbQueuePut`/`offlineIdbQueueDelete`/`offlineIdbQueueAll`/`offlineHandleBackgroundResult` لمزامنة `sp_offline_queue` مع مخزن `queue`. `app.js?v=48`.
- **رابعاً/5 الطباعة:** `#printArea` في `index.html` + أنماط `@media print` في `main.css` (إخفاء كل شيء إلا `#printArea` عبر `body.print-mode`) + `printTimetable()` و`printExams()` و`printExtract()` في `app.js` (تستخدم `performPrintFill` + تنظيف بعد `afterprint`). أزرار «طباعة» في تبويبات الجدول والامتحانات والفروض والاستخراج. `CACHE_NAME = study-portal-v44`، `app.js?v=41`، `main.css?v=33`.

- **رابعاً/4 الاستخراج حسب المدة:** تبويب «الاستخراج» (`#tab-extract`) + نافذة اختيار الفترة (من/إلى) + 5 خيارات محتوى (حالة المراجعة، الواجبات، الفروض، الامتحانات، النتائج) + معاينة `#extractDoc` (`renderExtractPreview()`) + `exportExtractPDF()` (A4 متعدد الصفحات) و`exportExtractImage()` (PNG) عبر html2canvas وjspdf (يُحمّلان عند الطلب من cdnjs ضمن CSP الحالي). CSS التقرير `.extract-doc` في `main.css`. `CACHE_NAME = study-portal-v43`، `app.js?v=40`، `main.css?v=32`.

- **رابعاً/2 الثلاثيات:** جدول `terms` (يُنشأ يدوياً) + `getTerms`/`setTerms` في `db.js` + `GET /api/terms` + `POST /api/admin/terms` + فلتر نتائج (الكل/1/2/3) + معدل سنوي (T1×1 + T2×2 + T3×2، تجاهل الفارغ) + تبويب مدير «الثلاثيات». `CACHE_NAME = study-portal-v41`، `app.js?v=38`.

---

## 12) ما لم يُنجز (المتبقي)

القائمة الكاملة الحية في `dev-plan.html`. المتبقي باختصار:

**ثانياً — الميزات الـ30 (المتبقي 28):**
3 التمارين (Drag&Drop، بادج 2/5، حفظ Debounced) — 4 الجدول (A/B، currentWeekLetter، استعادة 20 حصة) — 5 الواجبات (حذف 72 ساعة، فرز) — 6 التحضير (تصفير يومي، نافذة الأدوات) — 7 النقاط/Streak (الترميم، +15/+20/+50) — 8 الشارات (44، progress ring، Toast/صوت) — 9 الإحصائيات (Chart.js) — 10 النتائج (المعدل الموزون، رسم بياني) — 11 جدول الامتحانات — 12 الملاحظات — 13 السلاسل (Migration إلى items) — 14 الآلة الحاسبة (إخفاء Sharp أو زر Mathda خلف toggle) — 15 Pomodoro (نمط FlipClock، الشريط العائم) — 16 وضع الامتحان (FlipClock، beforeunload) — 17 PWA (manifest، shortcuts) — 18 المظهر واللغة — 19 تصدير/استيراد JSON (14 خياراً) — 20 المحادثة (Polling، المقروءة) — 21 لوحة ولي الأمر — 22 لوحة المدير — 23 المساعد الذكي (سياق، تحليل أداء، خطة مراجعة، تلخيص، أسئلة، إدخال صوتي لاحقاً) — 24 دروس خصوصية (حضور أوتوماتيكي، عداد، تعديل يدوي، «إضافة إلى جدول الأوقات») — 25 التقدم — 26 الإعدادات — 27 الإشعارات — 28 الجولة التعليمية — 29 الأمان (يشمل ملاحظة الرموز القديمة أعلاه) — 30 نظام CSS.

**ثالثاً — إضافي (2):** 1 وحدة «بكجات» (Packs)، 2 تحسين تجربة المحمول وسرعة التحميل + RTL/LTR.

**رابعاً — 20 مرحلة متقدمة (المتبقي 13):** 3 توزيع الفروض (`exam_schedule` + تبويب + تنبيه) — 4 الاستخراج حسب المدة (+PDF/صورة html2canvas/jspdf) — 5 طباعة الجدول (`@media print` + دوال print) — 6 رفع الملفات (Cloudinary ×3 + Multer + Viewer + 5 أماكن) — 7 Offline (IndexedDB) ✅ — 8 Background Sync ✅ — 9 تحسين AI ✅ — 10 المكافآت ✅ — 11 الاجتماعية (WebSocket) ✅ — 12 تحسينات سريعة ✅ (وسوم، مفضلة، ألوان مواد، Ctrl+K، حذف جماعي، CSV) — 13 التنظيم (مجلدات، قوالب، [[note_id]]، PDF) — 14 البصري — 15 التقارير (SMTP + Google Calendar + Dashboard) — 16 الأمان المتقدم (2FA/PIN/WebAuthn/AES-256) — 17 المحتوى الذكي — 18 المحمول (Web Push…) — 19 الصقل — 20 الفريدة.

**الترتيب المقترح في القائمة:** بعد الميزات الوظيفية (ثانياً/1-7، 10، 14، 15، 23-24)
ثم ثالثاً، ثم المراحل: 1 → 2 → 3 → 5 → 4 → 12 → 9 → 10 → 6 → 7 → 8 → 14 → 19 → 16 → 17 → 15 → 18 → 13 → 11 → 20.
الخطوة التالية المقترحة مباشرة: **ثانياً/3 نظام التمارين** أو **ثانياً/4 الجدول الأسبوعي**.

> عند بلوغ أي مرحلة تستخدم خدمة خارجية (Cloudinary، SMTP، Push، WebSocket…)
> ابحث عن الخدمة أولاً قبل كتابة الكود واعرض على المستخدم طريقة الإعداد.

---

- **رابعاً/12 تحسينات سريعة:** الجزء 41 في `app.js` (بدون تغيير على السيرفر؛ الحقول الجديدة تُحفظ داخل JSON الخاص بالمواد عبر `PUT /api/me`): <code>subj.favorite</code> (زر نجمة + ترتيب المفضلة أولاً عبر <code>p12OrderedSubjects</code>)، <code>subj.color</code> (نافذة <code>#p12EditBox</code> + شريط علوي ملون)، <code>subj.tags</code> (شارات + بحث)، نافذة البحث السريع <code>#p12Palette</code> (<code>Ctrl+K</code>/<code>Cmd+K</code>، أسهم + Enter + Esc، تبحث في المواد والأوراق والملاحظات والفروض)، الحذف الجماعي (<code>#p12BulkBtn</code> + مربعات تحديد في كل ورقة + <code>#p12BulkBar</code> + <code>p12DeleteSelected</code>)، وتصدير CSV لكل الأوراق (<code>p12ExportCSV</code> → <code>study_items_YYYY-MM-DD.csv</code>). <code>CACHE_NAME = study-portal-v63</code>، <code>app.js?v=57</code>. **إصلاح:** أُزيلت <code>return</code> زائدة في نهاية <code>saveState()</code> كانت تمنع تنفيذ <code>PUT /api/me</code>.

## 13) ملاحظات ومخاطر معروفة

- **جولة تعليمية**: خطواتها تعتمد على عناصر DOM وonclick؛ أي تغيير في أسماء
  الدوال/المعرفات قد يكسرها. اختبر `checkTutorialCompletionAfterAdd` عند تعديل مودال المادة.
- **`renderApp()`** يعيد رسم كل شيء؛ الدوال التي تعتمد على DOM بعد التعديل
  يجب أن تستدعي `renderSubjects()` أو `renderApp()` كما في الكود الحالي.
- **`saveState()`** Debounced؛ بعض الدوال تستدعيها مباشرة. لا ترسل حقولاً
  غير موجودة في `PUT /api/me` (السيرفر يتجاهل غير المعروف).
- **regex-search في CSS/HTML**: استخدم البحث النصي بحذر مع اللغة العربية.
- **Service Worker** قد يسبب رؤية نسخة قديمة أثناء الاختبار: استخدم منفذاً
  جديداً أو تصفحاً متخفياً أو امسح الـ registrations/caches.
- **Tailwind CDN** يحذر أنه للإنتاج؛ مقبول حالياً ولا تغيّره بدون طلب.
- **الحساب الإداري**: `role='admin'` يُضبط يدوياً في جدول `accounts` على Supabase.
- **اللهجة/اللغة**: النصوص الديناميكية في `app.js` عربية مباشرة (ليست كلها في
  i18n). حافظ على ذلك ما لم يُطلب تعميم الترجمة (بند الصقل ثانياً/19).

---

## 14) استراتيجية الاختبار بعد كل تعديل

1. `node --check` على الملفات المعدلة (server.js/db.js/app.js).
2. اختبار واجهة بمتصفح (منفذ جديد + incognito) عند الإمكان: شاشة الدخول،
   وحقن حالات اختبار في الكونسول للدوال المعنية. اقرأ الكونسول.
3. اختبارات المستخدم بعد الرفع على Render:
   - تسجيل دخول (حساب + مستخدم)، كل 12 تبويباً، 3 لغات + RTL/LTR،
     الوضع الليلي + 6 ألوان، Pomodoro + وضع الامتحان، AI chat،
     الشارات + النتائج + دروس خصوصية، مواد الحفظ، Hard Refresh + SW بلا 404،
     تصدير/استيراد JSON، محادثة المدير، ولي الأمر، لوحة المدير.
4. لا تدّعِ أن شيئاً «يعمل» إذا لم ترَ النتيجة بنفسك؛ قل ما تحققت منه وما لم تتحقق منه.

---

## 15) قواعد سريعة للمساعد القادم

1. اقرأ `AI_GUIDE.md` ثم `dev-plan.html` ثم `git log --oneline -5`.
2. نفّذ بنداً واحداً فقط، بالحد الأدنى من التعديلات، دون تغيير التصميم.
3. حافظ على RTL/LTR بالخصائص المنطقية وأعد فحص أي CSS فيزيائي جديد.
4. غيّر `CACHE_NAME` في `service-worker.js` عند تعديل `public/`.
5. حدّث `dev-plan.html` (علامة ✓ + عدادات + شريط تقدم + سطر الحالة).
6. `node --check` ثم اختبار ما أمكن، ثم commit محلي (بدون push).
7. أخبر المستخدم بالعربية: ماذا تغيّر، وما لم تتحقق منه، وأي ملفات يرفعها يدوياً
   (داخل `public/` أم في الجذر).


## الجزء 42 (28 ديسمبر 2026)
- `public/js/app.js`: الجزء 42 في النهاية — بطاقات المواد مطوية (`.p42-collapsed`)، طباعة الجدول الرسمية + الحصص غير المبرمجة `p42UnplacedSlots`، طباعة الفروض بجدول الأسابيع أ/ب، تبويب المتجر وحده `#tab-store` + الجائزة الأسبوعية `p42OpenWeeklyBox`، إحصائيات المجتمع `#socialGlobalStats`، أوامر الذكاء الاصطناعي `p42HandleAICommand` (أخذت العدد X في مادة Y ← POST /api/results)، عنوان الواجب اختياري، عدادات الشارات الدائمة `p42BadgeInc` + `extras.badgeCounters`، شريط الثلاثيات/مراقبة/تأليفي `#p42TermBar`، المعاملات الأوتوماتيكية، صور المجموعة `[[img]]url` عبر Cloudinary، تكبير/حذف/تعدد المرفقات، الحاسبة كامل الشاشة.
- `server.js`: `POST /api/rewards/weekly` + `canOpenWeekly`، `GET /api/social/global-stats`، `GET/POST /api/coefficients/defaults` و`/api/admin/coefficients/defaults`، `sendResend` + `POST /api/admin/send-email` (يحتاج `RESEND_API_KEY` و`RESEND_FROM`).
- `db.js`: جدول `app_settings` (`getAppSetting`/`setAppSetting`) + دمج `extras.badgeCounters` في `checkAndUnlockBadges`.
- `public/index.html`: تبويب المتجر، إزالة زر الامتحانات، قائمة المستوى الكاملة، أزرار المعاملات في لوحة المدير، تكبير الحاسبة، Google Translate widget، أزرار تكبير/حذف المرفق، رفع متعدد، `app.js?v=58`.
- `public/css/wael.css?v=8`: حدود أوضح، خط/ارتفاع أصغر، أنماط الطباعة والبطاقات المطوية والمتجر.
- **الجزء 43 (`public/js/p43.js`، `wael.css?v=9`، `CACHE_NAME = study-portal-v80`)**:
  - المتجر: `REWARD_SHOP` صار 14 عنصراً (مضاعفات ×2/×3/×4/×5، تخفيض الترميم 10/20/35، `mystery_box` و`mega_box` بنوع `box`)؛ `POST /api/rewards/buy` يعالج نوع `box` بجدول `REWARD_BOX` أو `REWARD_MEGA_BOX` ويرجع `reward`.
  - السلاسل: `renderSeries` يفصل السلاسل المكتملة ويرسلها إلى `p43RenderSeriesDone` (أيقونة `#p43SeriesDoneBtn` + عدّاد `#p43SeriesDoneCount` + صندوق `#p43SeriesDoneBox` في رأس التبويب).
  - الدمج: `enterAccountPanel` مستبدلة في `p43.js` → `p43AutoEnter`: تنشئ مستخدمًا باسم الحساب إن لم يوجد، أو تدخل آخر/أول مستخدم عبر `/api/users/:id/login` مع `{auto:true}` (السيرفر يتخطى كلمة سر المستخدم عند `autoLogin`).
  - الثلاثيات: بطاقات `#p43TypeCards` (كل النتائج / مراقبة / تأليفي) تُظهر معدل وعدد كل نوع للثلاثي المختار، وتفلتر عند الضغط.
  - أوامر الذكاء الاصطناعي: `p43ParseLocal` تفهم أوامر عربية/إنجليزية (افتح تبويب، أضف/احذف/أكمل واجب/ملاحظة/سلسلة/مادة/عنصر/فرض/نتيجة، الوضع الليلي، اللغة) وتنفذها محلياً؛ وإن لم تفهم الأمر ترسل `POST /api/ai/action` لتحويل الطلب إلى JSON ثم ينفذه `p43ExecuteCommand`، وإلا يكمل المحادثة العادية.
  - **إصلاح المتجر الفارغ (1 يناير 2027):** `switchTab` في `public/js/app.js` كانت تخفي/تُظهر قائمة تبويبات لا تتضمن `'store'`، لذا بقي `#tab-store` مخفياً عند الضغط على «المتجر» وظهر المحتوى فارغاً؛ أُضيف `'store'` إلى القائمة. `app.js?v=59`، `CACHE_NAME = study-portal-v81`.
- `render.yaml`: CSP يسمح بـ Google Translate. `public/service-worker.js`: `study-portal-v79`.
- **الجزء 44 (1 يناير 2027) — مراقبة/تأليفي كملفين مستقلين + الاختيار في الشريط العلوي**:
  - السيرفر: جدول جديد <code>user_scope_profiles(base_user_id, scope, profile_user_id)</code> يُنشأ تلقائياً (`ensureScopeTable`). `getOrCreateScopeProfile(baseUserId, scope)` في `db.js`: عند أول طلب لـ`scope=synthesis` ينشئ مستخدماً فرعياً مخفياً باسم `الاسم · تأليفي` بنسخة من `user_data` (بدون `extras.rewards` و`extras.badgeCounters`)، وينقل إليه نتائج `exam_type='synthesis'` من المستخدم الأصلي، وينسخ `subject_coefficients` و`exam_schedule`، ثم يربطه في الجدول. «مراقبة» = المستخدم الأصلي نفسه. `getUsersByAccount` ولوحة المدير والمحادثات تستثني المستخدمين الفرعيين، و`deleteUser` يحذفهم مع المستخدم الأصلي.
  - `server.js`: `userAuthRequired` صار يقرأ الرأس `X-SP-Scope` (أو الكوكي `sp_scope`)؛ عند `synthesis` يستبدل `req.userId` بمعرف الملف الفرعي (مع `req.baseUserId` و`req.scope`) فتنفصل تلقائياً كل الجداول: `user_stats` (النقاط والسلسلة)، `daily_progress`، `user_badges`، `exam_results`، `user_data`، المكافآت… و`GET /api/me` يرجع `baseId` و`scope` و`displayName`.
  - الواجهة: `public/js/p44.js` (يُحمّل `defer` بعد `p43.js`): يغلّف `window.fetch` ليُرسل `X-SP-Scope` مع كل طلبات `/api/`، ويوفر `p44SetScope('control'|'synthesis')` (يحفظ الحالة الحالية ثم يعيد تحميل `/api/me` و`loadStats/loadResults/loadRewards/loadExamSchedule/loadTutoring/loadSocial`) و`p44SetTerm(v)`؛ `public/index.html`: شريط علوي `#p44TopBar` فيه أزرار مراقبة/تأليفي (`#p44ScopeSeg`) وقائمة الثلاثي (`#p44TermSel`)؛ `wael.css?v=10` أخفى أزرار النوع داخل النتائج (`#p42TermBar .p42-type` و`.p43-type-cards`)؛ `app.js?v=60` يخزن `sp_last_user` بمعرف المستخدم الأصلي (`baseId`). `CACHE_NAME = study-portal-v82`.
- **الجزء 45 (1 يناير 2027) — الجلسات: مراقبة/تأليفي × الثلاثي + فصل الثابت عن المتغير**:
  - الثابت بين كل الجلسات (يُخزَّن في المستخدم الأصلي `baseUserId`): المساعد الذكي، جدول الأوقات، الإحصائيات، الدروس الخصوصية، التقدم، المجتمع، التحضير، المتجر، التقارير. أي `GET/PUT /api/me` يأخذ `timetable` و`preparation` و`prepChecked` و`lang` و`darkMode` ومفاتيح `extras` الثابتة (`theme`, `tutoringAttendance`, `holidays`, `notifications`, `tutorial`, `p15`) من الأصل، بينما `subjects` و`homework` و`extras` المتغيرة تُحفظ في ملف الجلسة.
  - المتغير لكل جلسة (ملف فرعي في `user_scope_profiles` بمفتاح `scope:term` مثل `synthesis:1`): `/api/me` (المواد/الواجبات/الإضافات)، `/api/results`، `/api/exam-schedule`. `req.userId` يبقى الأصلي دائماً، و`req.sessionUserId` هو ملف الجلسة؛ الدوال `sessionUid(req)` تستعمله في مسارات النتائج والفروض والمعاملات. الجداول الثابتة (`user_stats`, `user_badges`, `tutoring`, `social`, `messages`, `parents`) تستعمل الأصلي تلقائياً.
  - `db.js`: `ensureScopeTable` ترقّي الصفوف القديمة (بدون `:`) إلى `:1`؛ `getOrCreateScopeProfile(baseUserId, scope, term)` ينشئ ملف الجلسة أول مرة **فارغاً** من البيانات المتغيرة: `subjects=[]`، `homework=[]`، `extras={}`، ولا تُنسخ نتائج `exam_results` ولا `exam_schedule` ولا `subject_coefficients`. الجلسة الجديدة لا تنسخ من المستخدم الأصلي (فقط الثابت يُقرأ من الأصل في `/api/me`). «تأليفي · الثلاثي 1» (`synthesis:1`) هو الملف القديم الذي يحتفظ بالبيانات السابقة. إصلاح مرة واحدة في `ensureScopeTable`: إفراغ كل الملفات عدا `synthesis:1` وتُسجّل العلامة `scope_profiles_empty_v1` في `app_settings`.
  - `server.js`: `userAuthRequired` يقرأ `X-SP-Scope` و`X-SP-Term` (أو كوكي `sp_scope`/`sp_term`) ويضبط `req.scope`/`req.term`/`req.scopeKey`/`req.sessionUserId`؛ `GET /api/me` يدمج الثابت من الأصل والمتغير من الجلسة ويرجع `sessionTerm` و`sessionKey`؛ `PUT /api/me` يوزّع الحفظ بين الأصل والجلسة.
  - `public/js/p44.js?v=3`: الجلسة في `localStorage.sp_profile_session_v2` (الافتراضي `synthesis:1` = تأليفي · الثلاثي 1)، يرسل الرأسين مع كل طلب API، و`p44SetScope`/`p44SetTerm` يحفظان الحالة ثم يعيدان تحميل `/api/me` و`loadResults` و`loadExamSchedule`؛ يخفي `wael.css?v=11` شريط `#p42TermBar` وبطاقات النوع القديمة؛ قائمة الثلاثي في الشريط العلوي صارت 1/2/3 فقط.
  - إصلاح «الجلسة الفارغة» (1 يناير 2027): `GET /api/me` لأي جلسة غير الأصلية موادها فارغة يرجع **قائمة مواد المستخدم الأصلي** (نفس الأسماء والأقسام) لكن بلا أوراق (`items=[]` في كل قسم/مادة). السبب: جدول الأوقات ثابت ويشير إلى المواد، فبدون المواد يظهر «—» بدل أسماء المواد وحصص غير مكتوبة بأسماء خام مثل `subj_phy`. الأوراق تبقى فارغة في الجلسة الجديدة، وتُحفظ في ملف الجلسة عند أول تعديل.
  - إصلاح تسرّب البيانات للجلسات الفارغة (1 يناير 2027): (1) `p44.js?v=3` يمنع `saveState` أثناء التبديل (`p44Busy`) ولا يغيّر `localStorage` قبل جهوزة بيانات الجلسة الجديدة (`p44Pending`)، فلم تعد بيانات الجلسة القديمة تُحفظ في الجديدة. (2) `service-worker.js` (`study-portal-v84`) كان يرسل `PUT /api/me` وطابور الفروض **بلا رؤوس الجلسة** فتذهب إلى `control:1`؛ صار يرسل `X-SP-Scope`/`X-SP-Term` من `body.spSessionKey` (يضيفه `saveState` في `app.js?v=61`) ومن `action.scope/term` (يضيفهما `offlineQueueAdd`)، ويتجاهل النسخ بلا جلسة. (3) `server.js`: `userAuthRequired` يأخذ الجلسة من `body.spSessionKey` إن غابت الرؤوس. (4) `db.js`: إفراغ مرة ثانية (`scope_profiles_empty_v2`) لكل الملفات عدا `synthesis:1`. (5) غلاف `fetch` في `p44.js` لا يستبدل رأس جلسة موجوداً مسبقاً.
- إصلاح (30 ديسمبر 2026): زر «إرسال بالبريد» في التقارير (`p15SendWeekly` في `public/js/p15.js`) كان ينادي `POST /api/reports/weekly` وهو غير موجود. أُضيف المسار في `server.js` مع `userAuthRequired` وإرسال عبر `sendMailersend`، و`isMailersendConfigured()` يعتبر القيمة `XXXX` أو قيمة ليست بريداً غير مهيأة. `p15.js?v=2` يعرض `d.message` في Toast. `p15.js?v=3` يصلح قائمة المواد في نص التقرير (كانت `[object Object]` لأن `subject.name` كائن `{ar,fr,en}`). أُضيف تسجيل خطأ MailerSend (`MailerSend failed: status body`) في سجل Render. ثم استُبدل المزوّد بـ Resend: `sendResend` + `isResendConfigured()` (`RESEND_API_KEY` و`RESEND_FROM`)، ويُسجَّل الخطأ `Resend failed: status body`. حُذفت متغيرات MailerSend من Render وأُضيف `RESEND_API_KEY` و`RESEND_FROM` بقيمة `XXXX` مؤقتاً حتى يضع المستخدم القيم الحقيقية.
- غير مكتمل/يحتاج توضيح: «محتوى ذكي غير مستقل في المرافق»، «نزع فازة مجلد»، دمج الحساب والمستخدم كلياً، وبريد Resend يحتاج مفاتيح.
- **رابعاً/13 التنظيم:** `public/js/p13.js` + `public/js/p13b.js` (يُحمَّلان بعد `app.js` في `index.html`): مجلدات داخل كل مادة (`subj.folders: [{id, name, parent}]` + `item.folderId`) مع شريط مجلدات وتصفية وإنشاء/تعديل/حذف ونقل الأوراق؛ قوالب ملاحظات جاهزة في مودال الملاحظة؛ روابط داخلية `[[note_id]]` قابلة للنقر؛ زر «PDF» في تبويب الملاحظات يصدّر الملاحظات والجدول الأسبوعي عبر html2canvas/jspdf. تعديل `app.js` سطران فقط (data-p13-subject وdata-p13-note). `CACHE_NAME = study-portal-v64`.

- **رابعاً/14 البصري:** `public/js/p14.js` (يُحمَّل بعد `p13b.js`): خلفيات ديناميكية (أورورا/غروب/محيط/غابة/نجوم + نسخ داكنة) عبر أصناف `body.p14-bg-*`، أصوات واجهة (نقر خفيف + نغمة نجاح + احترام إيقاف `playBadgeSound`)، موسيقى Lo-Fi مولّدة داخلياً بـ Web Audio (كوردات + ضجيج + نبض) مع زر عائم `#p14LofiBtn`، وضع ليلي تلقائي (19:00–07:00) كل دقيقة؛ الإعدادات في `appState.p14` وتُحفظ في `extras.p14` (سطر واحد في `saveState`) وبطاقة «البصري» في مودال الإعدادات. `CACHE_NAME = study-portal-v66`، `p14.js?v=1`.

- **رابعًا/16 الأمان المتقدم:** `public/js/p16.js` (يُحمَّل بعد `app.js`): 2FA TOTP (إعداد/تحقق/تعطيل) عبر endpoints `/api/account/2fa/*` و`/api/account/login/2fa`، PIN محلي (Web Crypto SHA-256) وAES-GCM (مفتاح من PIN) لتخزين حساس، واجهة في بطاقة «الأمان». `db.js`: جدول `account_security` + `getAccountSecurity`/`setAccountTotp`/`disableAccountTotp`. `CACHE_NAME = study-portal-v70`.


## المرحلة 17: المحتوى الذكي — منجز
- مصادر + YouTube + قاموس + Mind Map + QR (public/js/p17.js).
- CACHE_NAME: study-portal-v71.


- **أيقونة التطبيق الجديدة:** بُدّلت `public/icon-192.png` و`public/icon-512.png` و`public/icon-maskable-512.png` بأيقونة جديدة (قبعة تخرج + كتاب مفتوح بأبيض على خلفية كحلي/فيروزي متدرجة مع توهج برتقالي، بلا حواف دائرية). `CACHE_NAME = study-portal-v87`.

- **توحيد «الحساب» (الجزء 46):** كل نصوص الواجهة تستعمل «حساب/الحساب» بدل «مستخدم/المستخدم» (شاشة الدخول، لوحة الحسابات، الإعدادات، لوحة المدير، المجتمع). زر أيقونة التطبيق في الهيدر وزر «الرئيسية» (للحاسوب والهاتف) يفتحان تبويب الرئيسية (`switchTab('checklist')`) بدل شاشة الحسابات. `spHandleLaunchParams()` في `app.js` ينفّذ `?tab=...` و`?action=pomodoro|exam` عند فتح التطبيق (اختصارات PWA والإشعارات) ثم يمسح المعاملات من الرابط. `app.js?v=63`، `p43.js?v=2`، `CACHE_NAME = study-portal-v86`.

- **الجزء 47:** الجزء 47: نُقلت «المرحلة الفريدة» من الزر العائم إلى بطاقة داخل تبويب الإحصائيات (`p20.js`: Heatmap سنوي، Screenshot إنجاز، شهادة PDF، Pomodoro جماعي). وأصبحت ميزات الجوال (`p18.js`: زر 📱، Web Push، الإشعارات الذكية، Widget، الاختصارات، شريط التثبيت) تظهر على الهاتف فقط (عرض ≤ 768px أو UA جوال). و«المحتوى الذكي» (`p17.js`) لم يبق زراً عائماً: أُضيف زر «محتوى ذكي» في عارض المرفقات لكل الأوراق والسلاسل والواجبات والملاحظات وفي منطقة مرفق الورقة، ويضيف المرفق تلقائياً إلى المصادر. وترجمة جوجل: أُخفي عنصر جوجل وشعاره من الهيدر (`google_translate_element` خارج الشاشة + CSS يخفي الشعار والإطار العلوي) وتُفعَّل الترجمة تلقائياً عند تغيير اللغة (ar/fr/en) عبر `changeLanguage()` ← `spGoogleTranslate()` التي تغيّر `.goog-te-combo` المخفي. `app.js?v=64`، `p17.js?v=2`، `p18.js?v=2`، `p20.js?v=2`، `wael.css?v=13`، `CACHE_NAME = study-portal-v88`.
