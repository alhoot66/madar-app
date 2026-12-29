-- 068: صلاحية دالة الحسابات (bulk-create-staff) على جدول profiles.
-- الدالة تعمل على خادم Supabase بمفتاح الخدمة (service_role). بدون هذه الصلاحية ترد على المدير: «هذه العملية للمدير فقط».
-- لا يغيّر الملف صلاحية أي مستخدم، ومفتاح الخدمة لا يصل إلى أي جهاز. آمن للتكرار.
grant select, insert, update on public.profiles to service_role;
