/* ============================================================
   الأرشيف الذكي — بيانات البذرة (Seed Data)
   تعمل محلياً فوراً، وقابلة للترحيل إلى Supabase لاحقاً
   ============================================================ */

/* ---------- الحسابات التجريبية ---------- */
window.ARCHIVE_USERS = [
  {
    id: "u-super", email: "super@univ.dz", password: "Admin@123",
    name: "مدير النظام — بوعلام", role: "super_admin", active: true,
    permissions: { scope: "all", actions: { view: true, create: true, edit: true, delete: true, export: true, search: true, accounts: true, schema_create: true, schema_edit: true }, pages: { dashboard: true, archive: true, ask: true, accounts: true, schema: true, settings: true } }
  },
  {
    id: "u-admin", email: "admin@univ.dz", password: "Admin@123",
    name: "المدير الإداري — كريم منصوري", role: "admin", active: true,
    permissions: { scope: "all", actions: { view: true, create: true, edit: true, delete: true, export: true, search: true, accounts: false, schema_create: true, schema_edit: true }, pages: { dashboard: true, archive: true, ask: true, accounts: false, schema: true, settings: true } }
  },
  {
    id: "u-sg", email: "sg@univ.dz", password: "Admin@123",
    name: "الأمين العام — د. أحمد بن علي", role: "secretary_general", active: true,
    permissions: { scope: "all", actions: { view: true, create: false, edit: false, delete: false, export: true, search: true, accounts: false, schema_create: false, schema_edit: false }, pages: { dashboard: true, archive: true, ask: true, accounts: false, schema: false, settings: true } }
  },
  {
    id: "u-sec", email: "secretary@univ.dz", password: "Admin@123",
    name: "الكاتبة — جميلة بوزيد", role: "secretary", active: true,
    permissions: { scope: "own", actions: { view: true, create: true, edit: true, delete: false, export: false, search: true, accounts: false, schema_create: false, schema_edit: false }, pages: { dashboard: true, archive: true, ask: true, accounts: false, schema: false, settings: false } }
  }
];

window.ARCHIVE_ROLES = {
  super_admin: { label: "سوبر أدمن", color: "#6d28d9", icon: "♛" },
  admin: { label: "المدير", color: "#0d9488", icon: "★" },
  secretary_general: { label: "الأمين العام", color: "#047857", icon: "✦" },
  secretary: { label: "الكاتبة", color: "#b45309", icon: "✎" }
};

/* ---------- تصنيف المراسلات ---------- */
window.ARCHIVE_DIRECTIONS = ["صادر", "وارد"];
window.ARCHIVE_SCOPES = ["داخلي", "خارجي"];
window.ARCHIVE_CHANNELS = ["عام", "ولاية", "وزارة التعليم العالي والبحث العلمي"];
window.ARCHIVE_STATUSES = ["مسودة", "مؤرشف", "قيد المعالجة"];

/* ---------- الجداول والحقول المخصصة (EAV) ---------- */
/* أنواع الحقول المتاحة للمستخدم */
window.ARCHIVE_FIELD_TYPES = [
  { value: "short_text", label: "نص قصير" },
  { value: "long_text",  label: "نص طويل" },
  { value: "number",     label: "رقم" },
  { value: "file",       label: "ملف" },
  { value: "date",       label: "تاريخ" },
  { value: "select",     label: "قائمة اختيار" }
];

/*
  الشجرة: group (جهة/ولاية) → outgoing (بريد صادر) → incoming (رد وارد)
  الحقول تُعرَّف على أي عقدة، وأهمها «بريد صادر».
*/
window.ARCHIVE_TABLES = [
  { id: "t-wilaya", name: "ولاية عين تموشنت", slug: "wilaya", icon: "🏛️", description: "جهة خارجية — ولاية", kind: "group", parentId: null, createdBy: "u-super" },
  { id: "t-wilaya-out", name: "الصادر", slug: "wilaya_out", icon: "📤", description: "جدول البريد الصادر إلى الولاية", kind: "outgoing", parentId: "t-wilaya", createdBy: "u-super" },
  { id: "t-wilaya-in", name: "الوارد", slug: "wilaya_in", icon: "📥", description: "جدول البريد الوارد من الولاية", kind: "incoming", parentId: "t-wilaya", createdBy: "u-super" },

  { id: "t-ministry", name: "وزارة التعليم العالي والبحث العلمي", slug: "ministry", icon: "🎓", description: "جهة خارجية — وزارة", kind: "group", parentId: null, createdBy: "u-super" },
  { id: "t-ministry-out", name: "الصادر", slug: "ministry_out", icon: "📤", description: "جدول البريد الصادر إلى الوزارة", kind: "outgoing", parentId: "t-ministry", createdBy: "u-super" },
  { id: "t-ministry-in", name: "الوارد", slug: "ministry_in", icon: "📥", description: "جدول البريد الوارد من الوزارة", kind: "incoming", parentId: "t-ministry", createdBy: "u-super" },

  { id: "t-décisions", name: "قرارات المجلس", slug: "council_decisions", icon: "⚖️", description: "قرارات وتوصيات مجلس الجامعة", kind: "generic", parentId: null, createdBy: "u-super" },
  { id: "t-correspondence", name: "المراسلات الرسمية", slug: "official_mail", icon: "✉️", description: "المراسلات العامة", kind: "generic", parentId: null, createdBy: "u-super" },
  { id: "t-contracts", name: "العقود والصفقات", slug: "contracts", icon: "📑", description: "عقود التوريد والخدمات", kind: "generic", parentId: null, createdBy: "u-admin" }
];

window.ARCHIVE_FIELDS = [
  /* حقول ولاية ← بريد صادر (المثال الذي طلبته) */
  { id: "f-w1", tableId: "t-wilaya-out", label: "رقم المراسلة", key: "mail_no", type: "short_text", required: true, options: [], order: 1 },
  { id: "f-w2", tableId: "t-wilaya-out", label: "الموضوع", key: "subject", type: "short_text", required: true, options: [], order: 2 },
  { id: "f-w3", tableId: "t-wilaya-out", label: "تفاصيل المراسلة", key: "details", type: "long_text", required: false, options: [], order: 3 },
  { id: "f-w4", tableId: "t-wilaya-out", label: "المبلغ المرصود", key: "amount", type: "number", required: false, options: [], order: 4 },
  { id: "f-w5", tableId: "t-wilaya-out", label: "المرفق", key: "attachment", type: "file", required: false, options: [], order: 5 },
  { id: "f-w6", tableId: "t-wilaya-out", label: "تاريخ الإرسال", key: "send_date", type: "date", required: false, options: [], order: 6 },
  { id: "f-w7", tableId: "t-wilaya-in", label: "رقم المراسلة", key: "reply_no", type: "short_text", required: true, options: [], order: 1 },
  { id: "f-w8", tableId: "t-wilaya-in", label: "نص المراسلة", key: "reply_text", type: "long_text", required: false, options: [], order: 2 },
  { id: "f-w9", tableId: "t-wilaya-in", label: "المرفق", key: "reply_file", type: "file", required: false, options: [], order: 3 },

  /* حقول الجداول العامة */
  { id: "f-1", tableId: "t-décisions", label: "رقم القرار", key: "decision_no", type: "short_text", required: true, options: [], order: 1 },
  { id: "f-2", tableId: "t-décisions", label: "جهة الإصدار", key: "issuer", type: "select", required: false, options: ["رئاسة الجامعة", "المجلس", "الأمين العام"], order: 2 },
  { id: "f-3", tableId: "t-décisions", label: "تاريخ النفاذ", key: "effective_date", type: "date", required: false, options: [], order: 3 },
  { id: "f-4", tableId: "t-correspondence", label: "رقم المراسلة", key: "mail_no", type: "short_text", required: true, options: [], order: 1 },
  { id: "f-5", tableId: "t-correspondence", label: "الجهة المرسِلَة", key: "sender", type: "short_text", required: false, options: [], order: 2 },
  { id: "f-6", tableId: "t-correspondence", label: "درجة الأهمية", key: "priority", type: "select", required: false, options: ["عادية", "مهمة", "عاجلة"], order: 3 },
  { id: "f-7", tableId: "t-contracts", label: "قيمة العقد (دج)", key: "amount", type: "number", required: true, options: [], order: 1 },
  { id: "f-8", tableId: "t-contracts", label: "مدة العقد", key: "duration", type: "short_text", required: false, options: [], order: 2 }
];

/* ---------- الوثائق ---------- */
window.ARCHIVE_DOCS = [
  {
    id: "d-01", ref: "ق-142/2023", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "t-décisions", title: "ترقية أعضاء هيئة التدريس إلى درجة أستاذ مشارك",
    date: "2023-04-18", year: 2023, entity: "رئاسة الجامعة", author: "الأمين العام",
    status: "مؤرشف", summary: "ترقية سبعة من أعضاء هيئة التدريس إلى درجة أستاذ مشارك اعتباراً من مايو 2023.",
    body: "بناءً على النظام الأساسي للجامعة وتوصية اللجنة العلمية الدائمة، قرر المجلس ترقية سبعة من أعضاء هيئة التدريس إلى درجة أستاذ مشارك اعتباراً من أول مايو 2023، بعد استيفاء شروط الترقية. يُكلّف مكتب الموارد البشرية بإصدار القرارات الفردية وتحديث سجلات الرتب والرواتب.",
    tags: ["ترقية", "أعضاء هيئة التدريس", "أستاذ مشارك"], pages: 3, accessed: 41,
    customValues: { "f-1": "142/2023", "f-2": "رئاسة الجامعة", "f-3": "2023-05-01" }, createdBy: "u-sec"
  },
  {
    id: "d-02", ref: "ق-88/2022", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "t-décisions", title: "ترقية أساتذة إلى درجة أستاذ كرسي",
    date: "2022-06-12", year: 2022, entity: "رئاسة الجامعة", author: "الأمين العام",
    status: "مؤرشف", summary: "ترقية ثلاثة أساتذة إلى درجة أستاذ كرسي تقديراً لإنتاجهم العلمي.",
    body: "قرر المجلس ترقية الأستاذة جميلة بوزيد والأستاذ رشيد تلمساني إلى درجة أستاذ كرسي اعتباراً من سبتمبر 2022، مع تكليفهما برئاسة وحدتي البحث في كلية العلوم وكلية الآداب ومنحهما اعتماداً مالياً لتنظيم المؤتمرات العلمية.",
    tags: ["ترقية", "أساتذة", "أستاذ كرسي"], pages: 2, accessed: 33,
    customValues: { "f-1": "88/2022", "f-2": "المجلس" }, createdBy: "u-sec"
  },
  {
    id: "d-03", ref: "ر-451/2023", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "t-correspondence", title: "تعديل الرسوم الدراسية لطلاب الماستر",
    date: "2023-09-05", year: 2023, entity: "الإدارة العامة", author: "مدير الإدارة العامة",
    status: "مؤرشف", summary: "تعديل قيمة الرسوم الدراسية للماستر ابتداءً من 2023/2024 مع استثناء الحالات الاجتماعية.",
    body: "نفيدكم بأنه تم تعديل الرسوم الدراسية لبرامج الماستر لتصبح 45.000 دينار بدلاً من 38.000 دينار، اعتباراً من الفصل الدراسي الأول 2023/2024. وتُستثنى الحالات الاجتماعية المسجلة، ويُؤجّل تطبيق الزيادة على طلاب السنة الأولى حتى الفصل الثاني.",
    tags: ["رسوم", "زيادة", "ماستر", "مصاريف"], pages: 2, accessed: 58,
    customValues: { "f-4": "451/2023", "f-5": "الإدارة العامة", "f-6": "مهمة" }, createdBy: "u-sec"
  },
  {
    id: "d-04", ref: "م-7/2024", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "t-décisions", title: "محضر اجتماع المجلس لمناقشة الميزانية التقديرية",
    date: "2024-02-20", year: 2024, entity: "أمانة المجلس", author: "الأمين العام",
    status: "مؤرشف", summary: "اعتماد الميزانية التقديرية 2024/2025 وزيادة تخصيص البحث العلمي بنسبة 15%.",
    body: "عرض المدير المالي مشروع الميزانية التقديرية البالغة 1.240 مليار دينار. وتم الاتفاق على زيادة تخصيص البحث العلمي بنسبة 15%، وتخصيص 80 مليون دينار لصيانة المرافق والمختبرات، مع التأكيد على ترشيد النفقات الإدارية ومراجعة مصاريف التنقل.",
    tags: ["ميزانية", "مجلس", "اعتمادات"], pages: 6, accessed: 29,
    customValues: { "f-1": "7/2024", "f-2": "المجلس" }, createdBy: "u-sg"
  },
  {
    id: "d-05", ref: "ت-2023/09", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "", title: "تقرير الاعتماد الأكاديمي الداخلي 2023",
    date: "2023-11-30", year: 2023, entity: "مكتب ضمان الجودة", author: "مدير ضمان الجودة",
    status: "مؤرشف", summary: "تقييم جاهزية 18 برنامجاً للاعتماد الأكاديمي وتحديد فجوات في ملفات أعضاء هيئة التدريس.",
    body: "شمل التقييم 18 برنامجاً دراسياً؛ يستوفي 14 برنامجاً المعايير الأساسية بنسبة تتجاوز 85%. لوحظت فجوات في تحديث ملفات أعضاء هيئة التدريس وتوثيق مخرجات التعلم وآليات التقييم الآلي. توصي الخطة بإنجاز التصحيح خلال ستة أشهر.",
    tags: ["اعتماد أكاديمي", "جودة", "تقييم"], pages: 24, accessed: 76, customValues: {}, createdBy: "u-sec"
  },
  {
    id: "d-06", ref: "ع-2022/031", type: "صادر", scope: "خارجي", channel: "عام",
    tableId: "t-contracts", title: "عقد توريد أثاث مكتبي للمبنى الإداري",
    date: "2022-03-14", year: 2022, entity: "مكتب الصفقات", author: "رئيس مكتب الصفقات",
    status: "مؤرشف", summary: "توريد 120 مكتباً و240 كرسياً بقيمة 3.8 مليون دينار مع بنود جزائية.",
    body: "بعد مسابقة طلب عروض، تم إبرام العقد مع الشركة المتعاقدة لتوريد وتركيب 120 مكتباً و240 كرسياً. حدد العقد أجلاً أقصى للتسليم 45 يوماً مع بند جزائي 0.5% يومياً وضمان حسن التنفيذ بنسبة 5%.",
    tags: ["عقد", "توريد", "أثاث"], pages: 11, accessed: 19,
    customValues: { "f-7": 3800000, "f-8": "45 يوماً" }, createdBy: "u-sec"
  },
  {
    id: "d-07", ref: "ق-203/2024", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "t-décisions", title: "إنشاء مركز البحث في الذكاء الاصطناعي",
    date: "2024-05-11", year: 2024, entity: "رئاسة الجامعة", author: "الأمين العام",
    status: "مؤرشف", summary: "إنشاء مركز بحثي للذكاء الاصطناعي باعتماد أولي 25 مليون دينار.",
    body: "قرر المجلس إنشاء مركز البحث في الذكاء الاصطناعي وتطبيقاته ومقره كلية العلوم الدقيقة، يُعنى بمعالجة اللغة الطبيعية وتحليل البيانات. يُكلَّف الأستاذ رشيد تلمساني بتسييره لسنتين ويُمنح 25 مليون دينار لتجهيز مختبر الحوسبة.",
    tags: ["مركز بحثي", "ذكاء اصطناعي", "إنشاء"], pages: 4, accessed: 64,
    customValues: { "f-1": "203/2024", "f-2": "رئاسة الجامعة" }, createdBy: "u-sg"
  },
  {
    id: "d-08", ref: "و-1187/2023", type: "وارد", scope: "خارجي", channel: "وزارة التعليم العالي والبحث العلمي",
    tableId: "t-correspondence", title: "توجيه الوزارة بتطبيق معايير الجودة الوطنية",
    date: "2023-10-02", year: 2023, entity: "وزارة التعليم العالي والبحث العلمي", author: "الوزارة",
    status: "قيد المعالجة", summary: "إلزام الجامعات بإيداع خطة تصحيحية قبل 20 ديسمبر 2023 واستقبال زيارات ميدانية.",
    body: "تؤكد المراسلة الوزارية ضرورة استكمال تطبيق معايير الجودة الوطنية في جميع البرامج، وإيداع خطة تصحيحية مفصّلة قبل 20 ديسمبر 2023. ستقوم اللجنة الوزارية بزيارات ميدانية للتحقق من التطبيق اعتباراً من يناير 2024.",
    tags: ["وزارة", "جودة", "اعتماد", "توجيه"], pages: 5, accessed: 47,
    customValues: { "f-4": "1187/2023", "f-5": "وزارة التعليم العالي والبحث العلمي", "f-6": "عاجلة" }, createdBy: "u-sec"
  },
  {
    id: "d-09", ref: "و-224/2024", type: "وارد", scope: "خارجي", channel: "ولاية",
    tableId: "t-correspondence", title: "مراسلة الولاية بشأن تنظيم المهرجان الجامعي الجهوي",
    date: "2024-01-15", year: 2024, entity: "ولاية عين تموشنت", author: "مكتب الولاية",
    status: "قيد المعالجة", summary: "طلب تنظيم مهرجان جامعي جهوي بالتنسيق مع مصالح الولاية، مع تقديم برنامج و ميزانية.",
    body: "تطلب مصالح الولاية التعاون في تنظيم المهرجان الجامعي الجهوي المزمع إقامته شهر أفريل، وإرسال برنامج مفصّل وتقدير الميزانية قبل 15 فيفري، مع تعيين منسق من الجامعة للمشاركة في اللجنة التحضيرية.",
    tags: ["ولاية", "مهرجان", "تنظيم", "تعاون"], pages: 3, accessed: 22,
    customValues: { "f-4": "224/2024", "f-5": "ولاية عين تموشنت", "f-6": "مهمة" }, createdBy: "u-sec"
  },
  {
    id: "d-10", ref: "ص-310/2024", type: "صادر", scope: "خارجي", channel: "ولاية",
    tableId: "t-correspondence", title: "رد الجامعة على ولاية عين تموشنت بشأن المهرجان",
    date: "2024-02-01", year: 2024, entity: "رئاسة الجامعة", author: "الأمين العام",
    status: "مؤرشف", summary: "تأكيد المشاركة وتقديم البرنامج المقترح وتقدير الميزانية للولاية.",
    body: "نشكر الولاية على دعوتها الكريمة، ونؤكد مشاركة الجامعة في المهرجان الجهوي. نرفق البرنامج المقترح وتقدير الميزانية، ونعيّن الأستاذة جميلة بوزيد منسقةً للجامعة في اللجنة التحضيرية. نرجو استمرار التنسيق لتأمين التغطية الإعلامية.",
    tags: ["ولاية", "مهرجان", "رد", "ميزانية"], pages: 2, accessed: 18,
    customValues: { "f-4": "310/2024", "f-5": "رئاسة الجامعة", "f-6": "عادية" }, createdBy: "u-sg"
  },
  {
    id: "d-11", ref: "ق-34/2024", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "t-décisions", title: "منح دراسية للطلاب المتفوقين",
    date: "2024-01-22", year: 2024, entity: "الشؤون الاجتماعية", author: "الأمين العام",
    status: "مؤرشف", summary: "25 منحة دراسية كاملة للطلبة المتفوقين تشمل التسجيل والسكن.",
    body: "قرر المجلس منح 25 منحة دراسية كاملة للطلبة المتفوقين للسنة 2024/2025، تغطي مصاريف التسجيل وحصة من السكن ومبلغاً شهرياً قدره 15.000 دينار. تُعلَن القائمة النهائية مطلع مارس بعد مقابلة لجنة الاختيار.",
    tags: ["منح دراسية", "طلاب", "تفوق"], pages: 3, accessed: 52,
    customValues: { "f-1": "34/2024", "f-2": "المجلس" }, createdBy: "u-sec"
  },
  {
    id: "d-12", ref: "و-905/2023", type: "وارد", scope: "خارجي", channel: "وزارة التعليم العالي والبحث العلمي",
    tableId: "t-correspondence", title: "طلب الوزارة معلومات حول برامج الماستر",
    date: "2023-06-21", year: 2023, entity: "وزارة التعليم العالي والبحث العلمي", author: "مديرية التكوين",
    status: "مؤرشف", summary: "طلب تقرير إحصائي عن أعداد المسجلين في برامج الماستر والرسوم المطبقة.",
    body: "تطلب مديرية التكوين بالوزارة إرسال تقرير إحصائي يبيّن أعداد الطلبة المسجلين في برامج الماستر خلال السنوات الثلاث الأخيرة، مع بيان قيمة الرسوم الدراسية المطبقة ونسبة التحصيل. يُرجى الإرسال قبل نهاية يونيو 2023.",
    tags: ["وزارة", "ماستر", "إحصائيات", "رسوم"], pages: 2, accessed: 35,
    customValues: { "f-4": "905/2023", "f-5": "مديرية التكوين بالوزارة", "f-6": "عاجلة" }, createdBy: "u-sec"
  },
  {
    id: "d-13", ref: "ص-178/2024", type: "صادر", scope: "خارجي", channel: "وزارة التعليم العالي والبحث العلمي",
    tableId: "t-correspondence", title: "إرسال التقرير الإحصائي للوزارة",
    date: "2024-03-12", year: 2024, entity: "رئاسة الجامعة", author: "الأمين العام",
    status: "مؤرشف", summary: "إرسال معطيات طلاب الماستر والرسوم إلى مديرية التكوين بالوزارة.",
    body: "بالإشارة إلى مراسلتكم، نرفق التقرير الإحصائي لأعداد طلبة الماستر للفترة 2021-2023، مع جدول الرسوم الدراسية ونسب التحصيل. نؤكد التزام الجامعة بتطبيق معايير الجودة وتحديث المعطيات دورياً.",
    tags: ["وزارة", "تقرير", "ماستر", "رسوم"], pages: 4, accessed: 28,
    customValues: { "f-4": "178/2024", "f-5": "رئاسة الجامعة", "f-6": "عادية" }, createdBy: "u-sg"
  },
  {
    id: "d-14", ref: "ش-2023/08", type: "وارد", scope: "داخلي", channel: "عام",
    tableId: "", title: "شكوى جماعية حول خدمات الإقامة الجامعية",
    date: "2023-12-08", year: 2023, entity: "الشؤون الاجتماعية", author: "مكتب الشؤون الاجتماعية",
    status: "قيد المعالجة", summary: "تظلم جماعي من الطلاب حول الإقامة، ورد إدارة يتضمن خطة صيانة عاجلة.",
    body: "تلقى المكتب شكوى موقّعة من 40 طالباً تتعلق بانقطاع الماء الساخن وضعف الإنارة. وبعد معاينة ميدانية، أُطلقت حملة صيانة عاجلة وتخصيص 4 ملايين دينار لتجديد المرافق، مع لجنة مشتركة من الطلاب والإدارة لمتابعة التنفيذ.",
    tags: ["شكوى", "إقامة", "طلاب", "خدمات"], pages: 4, accessed: 31, customValues: {}, createdBy: "u-sec"
  },
  {
    id: "d-15", ref: "ق-12/2024", type: "صادر", scope: "داخلي", channel: "عام",
    tableId: "t-décisions", title: "تشكيل لجنة التدقيق الداخلي",
    date: "2024-03-03", year: 2024, entity: "رئاسة الجامعة", author: "الأمين العام",
    status: "مؤرشف", summary: "لجنة تدقيق من خمسة أعضاء لمراجعة الإجراءات المالية والإدارية.",
    body: "قرر المجلس تشكيل لجنة التدقيق الداخلي من ممثلين عن المديرية المالية ومكتب الصفقات ومكتب ضمان الجودة وعضوين من هيئة التدريس. تُكلَّف بمراجعة الإجراءات وتقديم تقرير ربع سنوي للأمين العام.",
    tags: ["لجنة", "تدقيق داخلي", "رقابة"], pages: 3, accessed: 18,
    customValues: { "f-1": "12/2024", "f-2": "المجلس" }, createdBy: "u-sg"
  },
  {
    id: "d-16", ref: "إ-2023/017", type: "صادر", scope: "خارجي", channel: "عام",
    tableId: "", title: "إعلان مسابقة توظيف أساتذة وأساتذة مساعدين",
    date: "2023-07-19", year: 2023, entity: "مكتب الموارد البشرية", author: "مدير الموارد البشرية",
    status: "مؤرشف", summary: "مسابقة توظيف 12 منصباً في تخصصات القانون والاقتصاد والإعلام الآلي والعربية.",
    body: "يعلن مكتب الموارد البشرية عن مسابقة لتوظيف 12 منصباً: 4 أساتذة مساعدين، 5 محاضرين، و3 أساتذة. يُشترط الدكتوراه وملف بحثي مُحدّث، وإيداع الملفات قبل 15 سبتمبر 2023. تتكون المسابقة من اختبار كتابي ومقابلة علمية.",
    tags: ["مسابقة", "توظيف", "أساتذة"], pages: 7, accessed: 88, customValues: {}, createdBy: "u-sec"
  }
];

/* ---------- قاموس المرادفات (توسيع دلالي) ---------- */
window.ARCHIVE_SYNONYMS = {
  "ترقية": ["رقية", "تدرج", "ترقيات", "رفع درجة", "رتبة"],
  "أساتذة": ["أستاذة", "أعضاء هيئة التدريس", "هيئة التدريس", "محاضرين", "مدرسين", "أستاذ"],
  "رسوم": ["مصاريف", "تكاليف", "أقساط", "قيمة", "رسوم دراسية"],
  "زيادة": ["رفع", "تعديل", "ارتفاع", "زيادة قيمة"],
  "مصاريف": ["رسوم", "تكاليف", "أقساط"],
  "ميزانية": ["اعتمادات", "تخصيصات", "مالية", "إيرادات", "مصروفات"],
  "اعتماد": ["اعتماد أكاديمي", "جودة", "تقييم", "معايير", "naqaaed"],
  "جودة": ["اعتماد", "تقييم", "معايير", "ضمان الجودة"],
  "مسابقة": ["توظيف", "تعيين", "إعلان", "شاغر", "منصب"],
  "منح": ["منحة", "مساعدات", "دراسية", "تفوق"],
  "عقد": ["اتفاقية", "مقاولة", "توريد", "صفقة"],
  "شكوى": ["تظلم", "اعتراض", "ملاحظات", "رد"],
  "مجلس": ["اجتماع", "محضر", "لجنة", "قرار"],
  "وزارة": ["وزارة التعليم العالي والبحث العلمي", "الوزارة", "مراسلة وزارية"],
  "ولاية": ["الولاية", "جهوي", "مهرجان جهوي", "مصالح الولاية"],
  "صادر": ["خارج", "إرسال", "أرسلنا", "رد"],
  "وارد": ["داخل", "استقبال", "تلقينا", "طلب وارد"],
  "داخلي": ["داخل الجامعة", "مصلحي", "internal"],
  "خارجي": ["خارج الجامعة", "خارجي", "external"],
  "أثاث": ["توريد", "مكتب", "معدات", "عقد"],
  "مركز": ["وحدة", "معهد", "مختبر", "إنشاء"],
  "إقامة": ["سكن", "غرف", "مرافق", "طلاب"],
  "تدقيق": ["رقابة", "مراجعة", "تفتيش", "لجنة"],
  "ذكاء اصطناعي": ["تقنية", "حوسبة", "بحث علمي", "رقمنة"],
  "طلاب": ["طلبة", "الطلبة", "الطلاب"]
};
