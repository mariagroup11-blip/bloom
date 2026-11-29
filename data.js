'use strict';
/* كتالوجات البيانات: الأعراض والمزاج والإفرازات ونصائح المراحل وحجم الجنين */

const FLOWS = [
  { id: 'spotting', label: 'تبقيع', drops: 0 },
  { id: 'light', label: 'خفيف', drops: 1 },
  { id: 'medium', label: 'متوسط', drops: 2 },
  { id: 'heavy', label: 'غزير', drops: 3 },
];

const SYMPTOMS = [
  { id: 'cramps', label: 'تشنجات', emoji: '⚡' },
  { id: 'headache', label: 'صداع', emoji: '🤕' },
  { id: 'migraine', label: 'صداع نصفي', emoji: '🌀' },
  { id: 'bloating', label: 'انتفاخ', emoji: '🎈' },
  { id: 'breasts', label: 'ألم الثدي', emoji: '💢' },
  { id: 'backache', label: 'ألم الظهر', emoji: '🔙' },
  { id: 'acne', label: 'حبوب', emoji: '🔴' },
  { id: 'fatigue', label: 'إرهاق', emoji: '😴' },
  { id: 'nausea', label: 'غثيان', emoji: '🤢' },
  { id: 'cravings', label: 'رغبة بالأكل', emoji: '🍫' },
  { id: 'insomnia', label: 'أرق', emoji: '🌙' },
  { id: 'dizziness', label: 'دوخة', emoji: '💫' },
  { id: 'diarrhea', label: 'إسهال', emoji: '🚽' },
  { id: 'constipation', label: 'إمساك', emoji: '🧱' },
  { id: 'jointpain', label: 'ألم المفاصل', emoji: '🦴' },
  { id: 'ovpain', label: 'ألم الإباضة', emoji: '🎯' },
  { id: 'itch', label: 'حكة أو تهيّج', emoji: '🌡️' },
  { id: 'hotflash', label: 'هبّات ساخنة', emoji: '🔥', peri: true },
  { id: 'nightsweat', label: 'تعرّق ليلي', emoji: '💦', peri: true },
  { id: 'dryness', label: 'جفاف مهبلي', emoji: '🏜️', peri: true },
  { id: 'brainfog', label: 'تشوّش ذهني', emoji: '🌫️', peri: true },
  { id: 'palpitations', label: 'خفقان', emoji: '💓', peri: true },
  { id: 'hairloss', label: 'تساقط الشعر', emoji: '💇', peri: true },
];

const MOODS = [
  { id: 'happy', label: 'سعيدة', emoji: '😊' },
  { id: 'calm', label: 'هادئة', emoji: '😌' },
  { id: 'energetic', label: 'نشيطة', emoji: '⚡' },
  { id: 'swings', label: 'متقلّبة', emoji: '🎢' },
  { id: 'sad', label: 'حزينة', emoji: '😢' },
  { id: 'anxious', label: 'قلقة', emoji: '😟' },
  { id: 'irritable', label: 'عصبية', emoji: '😠' },
  { id: 'sensitive', label: 'حساسة', emoji: '🥺' },
  { id: 'stressed', label: 'متوترة', emoji: '😣' },
  { id: 'apathetic', label: 'بلا رغبة', emoji: '😶' },
  { id: 'libido', label: 'رغبة مرتفعة', emoji: '💗' },
];

const MUCUS = [
  { id: 'dry', label: 'جاف' },
  { id: 'sticky', label: 'لزج' },
  { id: 'creamy', label: 'كريمي' },
  { id: 'watery', label: 'مائي' },
  { id: 'eggwhite', label: 'شفاف مطاطي' },
  { id: 'unusual', label: 'غير معتاد' },
];

const CERVIX_POS = [{ id: 'low', label: 'منخفض' }, { id: 'mid', label: 'متوسط' }, { id: 'high', label: 'مرتفع' }];
const CERVIX_FIRM = [{ id: 'firm', label: 'صلب' }, { id: 'soft', label: 'طري' }];
const CERVIX_OPEN = [{ id: 'closed', label: 'مغلق' }, { id: 'open', label: 'مفتوح' }];
const SEX = [{ id: 'none', label: 'لا' }, { id: 'protected', label: 'بحماية' }, { id: 'unprotected', label: 'بدون حماية' }];
const TEST = [{ id: 'neg', label: 'سلبي' }, { id: 'pos', label: 'إيجابي' }];
const ENERGY = [{ id: 'low', label: 'منخفضة' }, { id: 'mid', label: 'متوسطة' }, { id: 'high', label: 'مرتفعة' }];

const MODES = [
  { id: 'track', label: 'تتبّع الدورة', desc: 'معرفة موعد الدورة والأعراض' },
  { id: 'ttc', label: 'أحاول الحمل', desc: 'التركيز على الإباضة وأيام الخصوبة' },
  { id: 'avoid', label: 'تجنّب الحمل', desc: 'معرفة الأيام الأعلى خطورة (ليست وسيلة منع)' },
  { id: 'pregnancy', label: 'أنا حامل', desc: 'متابعة الحمل أسبوعاً بأسبوع' },
  { id: 'peri', label: 'ما قبل انقطاع الطمث', desc: 'متابعة الهبات الساخنة وعدم الانتظام' },
];

const CONTRACEPTION = [
  { id: 'none', label: 'لا شيء' },
  { id: 'pill', label: 'حبوب يومية' },
  { id: 'ring', label: 'حلقة مهبلية' },
  { id: 'patch', label: 'لصقة' },
  { id: 'injection', label: 'حقنة' },
  { id: 'iud', label: 'لولب' },
  { id: 'condom', label: 'واقٍ' },
];

const PHASES = {
  menstrual: {
    name: 'مرحلة الحيض', color: 'var(--period)',
    tips: ['الحرارة على أسفل البطن تخفف التشنجات.', 'اشربي ماء كافياً وتناولي أطعمة غنية بالحديد كالعدس والسبانخ.', 'المشي الخفيف واليوغا تساعد على تخفيف الألم.'],
  },
  follicular: {
    name: 'المرحلة الجُريبية', color: 'var(--follicular)',
    tips: ['ترتفع الطاقة عادةً في هذه المرحلة، وقت مناسب للتمارين الأقوى.', 'هرمون الإستروجين يرتفع وقد تلاحظين تحسناً في المزاج والبشرة.'],
  },
  fertile: {
    name: 'نافذة الخصوبة', color: 'var(--fertile)',
    tips: ['الإفرازات الشفافة المطاطية علامة على اقتراب الإباضة.', 'الحيوانات المنوية قد تعيش حتى 5 أيام، لذلك تبدأ النافذة قبل الإباضة.'],
  },
  ovulation: {
    name: 'يوم الإباضة المتوقع', color: 'var(--ovulation)',
    tips: ['قد تشعرين بألم خفيف في جانب واحد من البطن.', 'ترتفع حرارة الجسم القاعدية قليلاً بعد الإباضة.'],
  },
  luteal: {
    name: 'المرحلة الأصفرية', color: 'var(--luteal)',
    tips: ['قد تظهر أعراض ما قبل الدورة: انتفاخ، تقلب مزاج، رغبة بالحلويات.', 'قللي الملح والكافيين، وركزي على النوم الجيد والمغنيسيوم.'],
  },
};

/* حجم الجنين التقريبي حسب الأسبوع */
const BABY_SIZE = [
  [4, 'بذرة خشخاش'], [5, 'بذرة سمسم'], [6, 'حبة عدس'], [7, 'حبة توت أزرق'], [8, 'حبة توت العليق'],
  [9, 'حبة كرز'], [10, 'حبة فراولة'], [11, 'حبة تين'], [12, 'ليمونة'], [13, 'حبة خوخ'],
  [14, 'ليمونة كبيرة'], [16, 'حبة أفوكادو'], [18, 'حبة فلفل حلو'], [20, 'موزة'], [22, 'حبة بابايا صغيرة'],
  [24, 'كوز ذرة'], [26, 'خسة'], [28, 'باذنجانة'], [30, 'رأس ملفوف'], [32, 'حبة جوز هند'],
  [34, 'حبة شمام صغيرة'], [36, 'حبة شمام'], [38, 'قرعة صغيرة'], [40, 'بطيخة صغيرة'],
];

const PREG_TIPS = [
  [1, 'تناولي حمض الفوليك يومياً واحجزي موعدك الأول مع الطبيبة.'],
  [8, 'الغثيان شائع الآن، الوجبات الصغيرة المتكررة تساعد.'],
  [13, 'بداية الثلث الثاني: غالباً تتحسن الطاقة ويخف الغثيان.'],
  [18, 'قد تبدئين بالإحساس بحركة الجنين بين الأسبوع 18 و22.'],
  [24, 'يُجرى عادةً فحص سكر الحمل بين الأسبوع 24 و28.'],
  [28, 'بداية الثلث الثالث: راقبي حركة الجنين يومياً.'],
  [36, 'جهزي حقيبة المستشفى وراجعي خطة الولادة.'],
];

const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEKDAYS_SHORT = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];

const ACCENTS = {
  rose: { label: 'وردي', main: '#ec5f9b', light: '#f79ac0', soft: '#ffe3ef' },
  lavender: { label: 'لافندر', main: '#9a6cf0', light: '#c3a6ff', soft: '#efe7ff' },
  peach: { label: 'خوخي', main: '#f47a6c', light: '#ffb0a0', soft: '#ffe8e2' },
  berry: { label: 'توتي', main: '#c2387a', light: '#e57aab', soft: '#fbe0ec' },
  fuchsia: { label: 'فوشيا', main: '#d63fb5', light: '#f08ad8', soft: '#fde2f6' },
};

const GREETINGS = {
  menstrual: 'اعتني بنفسك اليوم 🌷',
  follicular: 'طاقتك في صعود ✨',
  fertile: 'أيام الخصوبة 🌸',
  ovulation: 'يوم الإباضة 💜',
  luteal: 'كوني لطيفة مع نفسك 🍫',
};
