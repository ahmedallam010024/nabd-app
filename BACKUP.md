# النسخ الاحتياطي لبيانات أطلس للتعدين

## النظام
- كل يوم الساعة 2 صباحاً بتوقيت UTC، GitHub Actions يصدّر كل جداول قاعدة البيانات ويرفعها ملف مضغوط على Supabase Storage (bucket خاص اسمه `backups`).
- يتم الاحتفاظ بآخر 30 نسخة فقط، والأقدم يتم حذفه تلقائياً.
- النسخة تتضمن: المنتجات، تكاليف المنتجات، العملاء، الفواتير، عناصر الفواتير، حركات المخزون، الحضور، الإعدادات، وحسابات المستخدمين (الأسماء والصلاحيات).

## تشغيل نسخة يدوياً
1. افتح GitHub > المستودع `nabd-app` > تبويب **Actions** > **Daily Supabase backup** > **Run workflow**.

## تحميل نسخة
1. من لوحة Supabase: **Storage** > `backups` > اختر الملف المطلوب وحمّله.
2. فك الضغط: كل جدول موجود كملف JSON باسمه.

## الاسترجاع بعد مشكلة
1. أنشئ مشروع Supabase جديد (أو نظّف الحالي بحذف محتويات الجداول بالترتيب العكسي: invoice_items, invoices, stock_moves, attendance, product_costs, products, customers, profiles).
2. نفّذ `schema.sql` ثم `migration1.sql`, `migration2.sql`, `migration3.sql` من محرر SQL.
3. استرجع البيانات من ملفات JSON عبر REST API أو أداة استيراد CSV، بالترتيب: settings, profiles, products, product_costs, customers, invoices, invoice_items, stock_moves, attendance.
4. حسابات الدخول (auth.users) **لا يمكن تصديرها**: كلمات المرور غير قابلة للاسترجاع. بعد الاسترجاع أعد إنشاء حسابات الموظفين يدوياً من Supabase Authentication بأي كلمة مرور، ثم اربطها بسجلات profiles المستعادة بنفس المعرف (id).

## ملاحظات
- المفتاح المستخدم في النسخ هو service role key محفوظ كسر في GitHub (اسمه `SUPABASE_SERVICE_KEY`) ولا يظهر في الكود العام.
- النسخ تحفظ في bucket خاص لا يمكن الوصول إليه بدون المفتاح.
