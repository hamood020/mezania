/*
 * ميزانيتي — المحرك
 * يعمل كما هو في ثلاثة أماكن: الواجهة (WKWebView)، والخلفية (JavaScriptCore داخل الاختصار)،
 * والاختبارات (Node). لا يلمس DOM ولا الشبكة.
 * كل التواريخ في الحالة نصوص ISO، وكل المبالغ تُحفظ بعملتها الأصلية وتُحوَّل عند الحساب.
 */
(function (root, factory) {
  var Core = factory();
  if (typeof module === 'object' && module.exports) module.exports = Core;
  root.Core = Core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = 1;
  var DAY = 86400000;

  // ---------------------------------------------------------------- العملات
  // perUSD: كم وحدة تساوي دولارا واحدا. العملات الخليجية مربوطة بالدولار، والباقي تقريبي.
  var CURRENCIES = {
    OMR: { name: 'ريال عماني', short: 'ر.ع', decimals: 3, perUSD: 0.3845, aliases: ['OMR', 'R.O.', 'R.O', 'RO', 'ر.ع.', 'ر.ع', 'ريال عماني', 'ريال عُماني'] },
    AED: { name: 'درهم إماراتي', short: 'د.إ', decimals: 2, perUSD: 3.6725, aliases: ['AED', 'د.إ.', 'د.إ', 'درهم إماراتي', 'درهم'] },
    SAR: { name: 'ريال سعودي', short: 'ر.س', decimals: 2, perUSD: 3.75, aliases: ['SAR', 'SR', 'ر.س.', 'ر.س', 'ريال سعودي'] },
    QAR: { name: 'ريال قطري', short: 'ر.ق', decimals: 2, perUSD: 3.64, aliases: ['QAR', 'QR', 'ر.ق.', 'ر.ق', 'ريال قطري'] },
    BHD: { name: 'دينار بحريني', short: 'د.ب', decimals: 3, perUSD: 0.376, aliases: ['BHD', 'BD', 'د.ب.', 'د.ب', 'دينار بحريني'] },
    KWD: { name: 'دينار كويتي', short: 'د.ك', decimals: 3, perUSD: 0.307, aliases: ['KWD', 'KD', 'د.ك.', 'د.ك', 'دينار كويتي'] },
    USD: { name: 'دولار أمريكي', short: '$', decimals: 2, perUSD: 1, aliases: ['USD', 'US$', '$', 'دولار'] },
    EUR: { name: 'يورو', short: '€', decimals: 2, perUSD: 0.92, aliases: ['EUR', '€', 'يورو'] },
    GBP: { name: 'جنيه إسترليني', short: '£', decimals: 2, perUSD: 0.79, aliases: ['GBP', '£', 'جنيه'] },
    INR: { name: 'روبية هندية', short: '₹', decimals: 2, perUSD: 83.5, aliases: ['INR', 'Rs.', 'Rs', '₹', 'روبية'] }
  };

  function convert(amount, from, to) {
    if (!from || !to || from === to) return amount;
    var f = CURRENCIES[from], t = CURRENCIES[to];
    if (!f || !t) return amount;
    return amount / f.perUSD * t.perUSD;
  }

  function round(n, d) { var p = Math.pow(10, d == null ? 3 : d); return Math.round(n * p) / p; }

  // اللغة: 'ar' أو 'en'. تُضبط من state.settings.lang عند كل استدعاء يحمل الحالة.
  var LANG = 'ar';
  function setLang(l) { LANG = l === 'en' ? 'en' : 'ar'; return LANG; }
  function useLang(state) { if (state && state.settings) setLang(state.settings.lang); }
  function L(ar, en) { return LANG === 'en' ? en : ar; }
  var CUR_EN = { OMR: 'Omani rial', AED: 'UAE dirham', SAR: 'Saudi riyal', QAR: 'Qatari riyal', BHD: 'Bahraini dinar', KWD: 'Kuwaiti dinar', USD: 'US dollar', EUR: 'Euro', GBP: 'British pound', INR: 'Indian rupee' };
  function curShort(code) { var c = CURRENCIES[code] || CURRENCIES.OMR; return LANG === 'en' && !/^[$€£₹]$/.test(c.short) ? (CURRENCIES[code] ? code : 'OMR') : c.short; }
  function curName(code) { var c = CURRENCIES[code] || CURRENCIES.OMR; return LANG === 'en' ? CUR_EN[code] || code : c.name; }

  function formatMoney(amount, cur) {
    var c = CURRENCIES[cur] || CURRENCIES.OMR;
    var n = Math.abs(amount || 0).toFixed(c.decimals);
    var parts = n.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (amount < 0 ? '-' : '') + parts.join('.') + ' ' + curShort(cur);
  }

  // ---------------------------------------------------------------- الفئات
  // كل فئة رئيسية لها فئات فرعية. الحدود والتحليل على الرئيسية، والفرعية للتفصيل.
  // ترتيب الفئات والفرعيات مهم: أول كلمة تطابق اسم المتجر تحدد الفئة.
  function S(id, name, words) { return { id: id, name: name, words: words || [] }; }
  var CATEGORIES = [
    { id: 'food', name: 'مطاعم ومقاهٍ', icon: '🍽️', type: 'debit', subs: [
      S('delivery', 'توصيل طلبات', ['talabat', 'akeed', 'deliveroo', 'careem food', 'hungerstation', 'jahez', 'keeta', 'طلبات']),
      S('cafe', 'مقاهي', ['cafe', 'café', 'coffee', 'starbucks', 'costa', 'tim hortons', 'caribou', 'مقهى', 'كافيه', 'قهوة', 'كرك', 'شاي']),
      S('sweets', 'حلويات ومخابز', ['bakery', 'sweets', 'cake', 'baskin', 'مخبز', 'حلويات', 'حلوى', 'كيك', 'آيس']),
      S('restaurant', 'مطاعم', ['restaurant', 'mcdonald', 'kfc', 'pizza', 'burger', 'shawarma', 'hardee', 'subway', 'مطعم', 'شاورما', 'غداء', 'عشاء', 'فطور'])
    ] },
    { id: 'groceries', name: 'بقالة ومقاضي', icon: '🛒', type: 'debit', subs: [
      S('veg', 'خضار وفواكه', ['خضار', 'فواكه', 'فاكهة']),
      S('meat', 'لحوم وأسماك', ['butcher', 'fish', 'ملحمة', 'لحم', 'دجاج', 'سمك', 'أسماك']),
      S('cleaning', 'منظفات', ['منظفات', 'صابون', 'مناديل']),
      S('supplies', 'مقاضي البيت', ['lulu', 'carrefour', 'hypermarket', 'supermarket', 'nesto', 'spar', 'al meera', 'almeera', 'al fair', 'sultan center', 'the sultan center', 'safeer', 'ramez', 'grocery', 'لولو', 'نستو', 'كارفور', 'الميرة', 'مركز سلطان', 'سفير', 'رامز', 'هايبر', 'بقالة', 'ميرة', 'مقاضي', 'سوبرماركت', 'حليب', 'خبز'])
    ] },
    { id: 'car', name: 'السيارة', icon: '🚗', type: 'debit', subs: [
      S('fuel', 'بنزين', ['fuel', 'petrol', 'shell', 'oman oil', 'omanoil', 'oq ', 'oq station', 'oqsfs', 'al maha', 'almaha', 'adnoc', 'enoc', 'عمان أويل', 'عمان اويل', 'شل ', 'أوكيو', 'اوكيو', 'بنزين', 'وقود', 'نفط', 'المها', 'ديزل']),
      S('service', 'صيانة', ['garage', 'service center', 'workshop', 'صيانة سيارة', 'كراج', 'ورشة', 'زيت', 'ميكانيكي']),
      S('parts', 'قطع غيار وإطارات', ['tyre', 'tire', 'spare', 'battery', 'إطار', 'تواير', 'قطع غيار', 'بطارية']),
      S('wash', 'غسيل', ['car wash', 'غسيل سيارة', 'مغسلة سيارات']),
      S('insurance', 'تأمين وتسجيل', ['insurance', 'تأمين', 'ملكية', 'تسجيل مركبة', 'تجديد ملكية']),
      S('fines', 'مخالفات', ['violation', 'مخالفة', 'غرامة']),
      S('parking', 'مواقف ورسوم طرق', ['parking', 'toll', 'salik', 'مواقف', 'موقف'])
    ] },
    { id: 'home', name: 'المنزل', icon: '🏡', type: 'debit', subs: [
      S('electricity', 'كهرباء', ['electricity', 'nama', 'نماء', 'mazoon', 'مزون', 'muscat electricity', 'dhofar power', 'كهرباء']),
      S('water', 'ماء', ['water', 'مياه', 'تانكر']),
      S('gas', 'غاز', ['gas cylinder', 'غاز', 'اسطوانة']),
      S('internet', 'إنترنت', ['internet', 'fiber', 'fibre', 'awasr', 'أواصر', 'اواصر', 'انترنت', 'إنترنت', 'فايبر']),
      S('repair', 'صيانة المنزل', ['plumber', 'electrician', 'ac service', 'سباك', 'كهربائي', 'مكيف', 'صيانة المنزل', 'صيانة البيت']),
      S('furniture', 'أثاث وأدوات', ['ikea', 'home centre', 'home center', 'pan emirates', 'danube', 'ace hardware', 'أثاث', 'مفروشات', 'أدوات منزلية']),
      S('maid', 'عاملة منزلية', ['maid', 'عاملة', 'خادمة', 'شغالة'])
    ] },
    { id: 'bills', name: 'جوال واتصالات', icon: '📱', type: 'debit', subs: [
      S('mobile', 'رصيد وباقات جوال', ['ooredoo', 'omantel', 'vodafone', 'vodaphone', 'du ', 'etisalat', 'stc', 'zain', 'renna', 'friendi', 'باقة', 'عمانتل', 'أوريدو', 'فودافون']),
      S('other_bill', 'فواتير أخرى', ['bill', 'فاتورة'])
    ] },
    { id: 'family', name: 'الأسرة والأطفال', icon: '👨‍👩‍👧', type: 'debit', subs: [
      S('baby', 'حليب وحفاضات', ['pampers', 'diaper', 'mothercare', 'حفاضات', 'حفاظات', 'حليب أطفال']),
      S('toys', 'ألعاب', ['toys', 'toy', 'ألعاب', 'لعبة']),
      S('kids_clothes', 'ملابس الأطفال', ['ملابس أطفال', 'ملابس الأطفال']),
      S('school_supplies', 'مستلزمات مدرسية', ['قرطاسية', 'شنطة', 'مستلزمات مدرسية', 'زي مدرسي']),
      S('allowance', 'مصروف الأبناء', ['مصروف'])
    ] },
    { id: 'shopping', name: 'تسوق', icon: '🛍️', type: 'debit', subs: [
      S('clothes', 'ملابس وأحذية', ['zara', 'h&m', 'centrepoint', 'max ', 'splash', 'shoe', 'ملابس', 'أحذية', 'حذاء', 'دشداشة', 'عباية']),
      S('electronics', 'إلكترونيات', ['apple.com', 'apple store', 'sharaf', 'samsung', 'إلكترونيات', 'جوال جديد', 'لابتوب']),
      S('online', 'تسوق إلكتروني', ['amazon', 'noon', 'shein', 'aliexpress', 'temu', 'tabby', 'tamara', 'تابي', 'تمارا']),
      S('general', 'تسوق عام', ['mall', 'store', 'shop', 'مول', 'متجر'])
    ] },
    { id: 'personal', name: 'عناية شخصية', icon: '💈', type: 'debit', subs: [
      S('barber', 'حلاق وصالون', ['barber', 'salon', 'حلاق', 'صالون']),
      S('perfume', 'عطور ومستحضرات', ['perfume', 'ajmal', 'amouage', 'rasasi', 'sephora', 'عطر', 'عطور', 'بخور', 'عود', 'مستحضرات']),
      S('laundry', 'مغسلة ملابس', ['laundry', 'مغسلة', 'كوي'])
    ] },
    { id: 'health', name: 'صحة', icon: '💊', type: 'debit', subs: [
      S('pharmacy', 'صيدلية', ['pharmacy', 'muscat pharmacy', 'صيدلية', 'دواء']),
      S('dental', 'أسنان', ['dental', 'dentist', 'أسنان']),
      S('optics', 'نظارات', ['optic', 'نظارات', 'نظارة']),
      S('clinic', 'عيادة ومستشفى', ['hospital', 'clinic', 'medical', 'مستشفى', 'عيادة', 'مستوصف', 'تحاليل'])
    ] },
    { id: 'education', name: 'تعليم', icon: '📚', type: 'debit', subs: [
      S('fees', 'رسوم دراسية', ['school', 'college', 'university', 'مدرسة', 'جامعة', 'كلية', 'رسوم']),
      S('books', 'كتب وقرطاسية', ['jarir', 'books', 'bookshop', 'مكتبة', 'كتب', 'كتاب']),
      S('courses', 'دورات', ['course', 'udemy', 'coursera', 'دورة', 'معهد'])
    ] },
    { id: 'fun', name: 'ترفيه واشتراكات', icon: '🎬', type: 'debit', subs: [
      S('subscriptions', 'اشتراكات', ['netflix', 'spotify', 'shahid', 'osn', 'youtube', 'anghami', 'icloud', 'apple.com/bill', 'chatgpt', 'claude', 'اشتراك']),
      S('games', 'ألعاب إلكترونية', ['playstation', 'steam', 'xbox', 'nintendo', 'pubg']),
      S('gym', 'نادي رياضي', ['gym', 'fitness', 'نادي', 'جيم']),
      S('outing', 'سينما ونزهات', ['cinema', 'vox', 'novo', 'سينما', 'حديقة', 'نزهة', 'فعالية'])
    ] },
    { id: 'transport', name: 'سفر ومواصلات', icon: '✈️', type: 'debit', subs: [
      S('flights', 'طيران', ['oman air', 'salamair', 'emirates', 'qatar airways', 'flydubai', 'airline', 'airways', 'طيران', 'تذكرة']),
      S('hotel', 'فنادق وإقامة', ['hotel', 'booking.com', 'airbnb', 'agoda', 'فندق', 'شاليه', 'استراحة']),
      S('taxi', 'تاكسي ومواصلات', ['uber', 'careem', 'otaxi', 'oman taxi', 'taxi', 'mwasalat', 'مواصلات عمان', 'تاكسي', 'أجرة', 'مواصلات', 'حافلة'])
    ] },
    { id: 'social', name: 'مناسبات وعطايا', icon: '🎁', type: 'debit', subs: [
      S('gifts', 'هدايا', ['gift', 'هدية', 'هدايا', 'عيدية']),
      S('occasions', 'أعراس ومناسبات', ['عرس', 'زواج', 'مناسبة', 'عزومة', 'عزيمة', 'عزاء']),
      S('charity', 'صدقة وزكاة', ['charity', 'صدقة', 'زكاة', 'تبرع', 'خيرية'])
    ] },
    { id: 'cash', name: 'سحب نقدي', icon: '🏧', type: 'debit', words: ['atm', 'cash withdrawal', 'سحب نقدي', 'صراف'] },
    { id: 'transfer', name: 'تحويلات', icon: '🔁', type: 'debit', words: ['transfer', 'تحويل', 'حوالة'] },
    { id: 'other', name: 'أخرى', icon: '📦', type: 'debit', words: [] },
    { id: 'fixed', name: 'التزام ثابت', icon: '📌', type: 'debit', words: [] },
    { id: 'salary', name: 'راتب', icon: '💼', type: 'credit', words: ['salary', 'payroll', 'راتب'] },
    { id: 'income_transfer', name: 'تحويل وارد', icon: '📥', type: 'credit', words: ['transfer', 'تحويل', 'حوالة'] },
    { id: 'refund', name: 'استرداد', icon: '↩️', type: 'credit', words: ['refund', 'reversal', 'استرداد', 'إرجاع'] },
    { id: 'income_other', name: 'دخل آخر', icon: '💰', type: 'credit', words: [] }
  ];
  var CAT_EN = { food: 'Restaurants & cafés', groceries: 'Groceries', car: 'Car', home: 'Home', bills: 'Phone & telecom', family: 'Family & kids', shopping: 'Shopping', personal: 'Personal care', health: 'Health', education: 'Education', fun: 'Fun & subscriptions', transport: 'Travel & transport', social: 'Occasions & giving', cash: 'Cash withdrawal', transfer: 'Transfers', other: 'Other', fixed: 'Fixed commitment', salary: 'Salary', income_transfer: 'Incoming transfer', refund: 'Refund', income_other: 'Other income' };
  var SUB_EN = { delivery: 'Food delivery', cafe: 'Cafés', sweets: 'Sweets & bakery', restaurant: 'Restaurants', veg: 'Fruit & veg', meat: 'Meat & fish', cleaning: 'Cleaning supplies', supplies: 'Household groceries',
    fuel: 'Fuel', service: 'Maintenance', parts: 'Parts & tyres', wash: 'Car wash', insurance: 'Insurance & registration', fines: 'Fines', parking: 'Parking & tolls',
    electricity: 'Electricity', water: 'Water', gas: 'Gas', internet: 'Internet', repair: 'Home repairs', furniture: 'Furniture & tools', maid: 'Housemaid',
    mobile: 'Mobile credit & plans', other_bill: 'Other bills', baby: 'Baby milk & diapers', toys: 'Toys', kids_clothes: 'Kids\' clothes', school_supplies: 'School supplies', allowance: 'Kids\' allowance',
    clothes: 'Clothes & shoes', electronics: 'Electronics', online: 'Online shopping', general: 'General shopping', barber: 'Barber & salon', perfume: 'Perfume & cosmetics', laundry: 'Laundry',
    pharmacy: 'Pharmacy', dental: 'Dental', optics: 'Glasses', clinic: 'Clinic & hospital', fees: 'Tuition fees', books: 'Books & stationery', courses: 'Courses',
    subscriptions: 'Subscriptions', games: 'Video games', gym: 'Gym', outing: 'Cinema & outings', flights: 'Flights', hotel: 'Hotels & stays', taxi: 'Taxi & transport',
    gifts: 'Gifts', occasions: 'Weddings & occasions', charity: 'Charity & zakat' };
  function bilingual(o, en) {
    o.ar = o.name; o.en = en || o.name;
    Object.defineProperty(o, 'name', { get: function () { return LANG === 'en' ? o.en : o.ar; }, enumerable: true, configurable: true });
  }
  var CAT = {};
  CATEGORIES.forEach(function (c) {
    bilingual(c, CAT_EN[c.id]);
    (c.subs || []).forEach(function (x) { bilingual(x, SUB_EN[x.id]); });
    c.subs = c.subs || [];
    c.words = (c.words || []).concat.apply(c.words || [], c.subs.map(function (x) { return x.words; }));
    CAT[c.id] = c;
  });

  var PERSON_TRANSFER = /\b(?:have|has) sent\b|\bsent\s+(?:[A-Z]{3}|ر\.?ع)|\bsent to\b|transferred (?:to|from)|mobile payment|\bmpay\b|received .{0,20}\bfrom\b|حوالة|تحويل (?:إلى|الى|من)|أرسلت|ارسلت|حولت|حوّلت/i;
  function matchWords(text, type) {
    if (!text) return '';
    for (var i = 0; i < CATEGORIES.length; i++) {
      var c = CATEGORIES[i];
      if (c.type !== type) continue;
      for (var j = 0; j < c.words.length; j++) if (text.indexOf(c.words[j]) !== -1) return c.id;
    }
    return '';
  }
  function guessCategory(merchant, type, raw) {
    var byMerchant = matchWords((merchant || '').toLowerCase(), type);
    if (byMerchant) return byMerchant;
    if (raw && PERSON_TRANSFER.test(raw)) return type === 'credit' ? 'income_transfer' : 'transfer';
    return matchWords(((merchant || '') + ' ' + (raw || '')).toLowerCase(), type) || (type === 'credit' ? 'income_other' : 'other');
  }

  // الفئة الفرعية داخل فئة معروفة، أو '' إن لم تتضح
  function guessSub(category, merchant, raw) {
    var c = CAT[category]; if (!c || !c.subs.length) return '';
    var text = ((merchant || '') + ' ' + (raw || '')).toLowerCase();
    for (var i = 0; i < c.subs.length; i++) for (var j = 0; j < c.subs[i].words.length; j++) if (text.indexOf(c.subs[i].words[j]) !== -1) return c.subs[i].id;
    return '';
  }
  function subName(category, sub) {
    var c = CAT[category]; if (!c || !sub) return '';
    var x = c.subs.find(function (y) { return y.id === sub; });
    return x ? x.name : '';
  }

  // مفتاح التاجر: بلا POS وأرقام فروع ومراجع ومدن، فتتجمع حركات نفس التاجر وتتعلم الذاكرة أسرع
  var CITY_RE = /\b(?:muscat|mct|seeb|al seeb|barka|sohar|salalah|nizwa|sur|ibri|bawshar|bousher|khuwair|al khuwair|qurum|ruwi|muttrah|matrah|amerat|al amerat|ghubra|azaiba|mabela|maabela|khoudh|al khoudh|rustaq|ibra|buraimi|duqm|om|omn|oman|high|branch|br)\b|مسقط|السيب|بركاء|صحار|صلالة|نزوى|صور|عبري|بوشر|الخوير|القرم|روي|مطرح|العامرات|الغبرة|العذيبة|المعبيلة|الخوض|الرستاق|البريمي|الدقم/gi;
  function merchantKey(m) {
    var k = (m || '').toLowerCase()
      .replace(/^\s*(?:pos|pur|purchase|ecom|e-com|online|mpay|sp \*|sq \*|paypal \*)\s*[:\-*]?\s*/i, '')
      .replace(/[#*]\s*\d+|\bref\s*\S+|\b\d{3,}\b/g, ' ')
      .replace(/[^a-z0-9؀-ۿ]+/g, ' ').replace(CITY_RE, ' ').replace(/\b\d+\b/g, '').replace(/\s+/g, ' ').trim();
    return k || legacyMerchantKey(m);
  }
  function legacyMerchantKey(m) {
    return (m || '').toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').replace(/\b\d+\b/g, '').trim();
  }

  // ---------------------------------------------------------------- النص والأرقام
  function normalize(text) {
    return String(text || '')
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/٫/g, '.').replace(/٬/g, ',')
      .replace(/ /g, ' ')
      .replace(/[ \t]+/g, ' ');
  }

  function toNumber(s) { return parseFloat(String(s).replace(/,/g, '')); }

  var NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  var ALIAS_LIST = [];
  Object.keys(CURRENCIES).forEach(function (code) {
    CURRENCIES[code].aliases.forEach(function (a) { ALIAS_LIST.push({ alias: a, code: code }); });
  });
  ALIAS_LIST.push({ alias: 'ريال', code: null }); // يعود إلى عملة المستخدم
  ALIAS_LIST.sort(function (a, b) { return b.alias.length - a.alias.length; });

  function aliasPattern() {
    return ALIAS_LIST.map(function (x) {
      var e = escapeRe(x.alias);
      return /^[A-Za-z]/.test(x.alias) ? '(?<![A-Za-z])' + e + '(?![A-Za-z])' : e;
    }).join('|');
  }
  var ALIAS_RE_SRC = aliasPattern();

  function aliasToCode(a, base) {
    var low = a.toLowerCase();
    for (var i = 0; i < ALIAS_LIST.length; i++) {
      if (ALIAS_LIST[i].alias.toLowerCase() === low) return ALIAS_LIST[i].code || ridealBase(base);
    }
    return base;
  }
  function ridealBase(base) { return /^(OMR|SAR|QAR)$/.test(base) ? base : 'OMR'; }

  // كل مبلغ مسبوق أو متبوع برمز عملة
  function findMoney(text, base) {
    var out = [];
    var re1 = new RegExp('(' + ALIAS_RE_SRC + ')\\s*' + NUM, 'gi');
    var re2 = new RegExp(NUM + '\\s*(' + ALIAS_RE_SRC + ')', 'gi');
    var m;
    while ((m = re1.exec(text))) out.push({ index: m.index, end: m.index + m[0].length, value: toNumber(m[2]), currency: aliasToCode(m[1], base) });
    while ((m = re2.exec(text))) {
      var overlap = out.some(function (o) { return m.index < o.end && m.index + m[0].length > o.index; });
      if (!overlap) out.push({ index: m.index, end: m.index + m[0].length, value: toNumber(m[1]), currency: aliasToCode(m[2], base) });
    }
    out.sort(function (a, b) { return a.index - b.index; });
    return out.filter(function (o) { return o.value > 0; });
  }

  // ---------------------------------------------------------------- رسائل البنك
  var RE = {
    otp: /\b(otp|one[- ]?time|verification code|passcode|security code)\b|رمز التحقق|رمز التفعيل|كلمة المرور لمرة|رمز المرور|الرمز السري المؤقت/i,
    declined: /declined|rejected|unsuccessful|failed|insufficient|not processed|could not be|مرفوض|رُفض|رفض|لم تتم|فشل|غير ناجح|غير كاف/i,
    promo: /\boffer\b|promo|% ?off|\bwin\b|cashback offer|exclusive|limited time|عرض|عروض|تخفيض|اربح|استمتع ب|خصم \d+ ?%|\d+ ?% خصم/i,
    reminder: /reminder|due date|is due|payment due|will be debited|scheduled|تذكير|موعد الاستحقاق|تاريخ الاستحقاق|مستحق|سيتم خصم/i,
    balance: /\b(?:avl\.?|available|avail\.?|ledger|closing|current)?\s*bal(?:ance)?\b|الرصيد|رصيدك|رصيد/i,
    debit: /debited|\bdebit\b(?! card)|purchase|was used|used at|used for|تم استخدام|spent|withdrawn|withdrawal|\bpaid\b|payment of|\bpos\b|transferred to|sent to|\b(?:have|has) sent\b|\bsent\s+(?:[A-Z]{3}|ر\.?ع)|charged|deducted|تم خصم|خصم مبلغ|خُصم|مدين|شراء|عملية شراء|سحب|دفع|مشتريات|تحويل إلى|تحويل الى|حوالة صادرة|سداد|مخصوم|أرسلت|ارسلت|حولت|حوّلت|تم إجراء معاملة|تم اجراء معاملة|تمت معاملة|معاملة بمبلغ|عملية بمبلغ|تمت عملية/i,
    credit: /credited|\bcredit\b(?! card)|deposited|deposit|received|salary|refund|reversal|transferred from|إيداع|ايداع|أُودع|أودع|إضافة|اضافة|دائن|راتب|استرداد|حوالة واردة|تحويل وارد|تم استلام|استلمت/i
  };

  function isPhoneSender(sender) {
    if (!sender) return false;
    var s = String(sender).replace(/[\s\-()]/g, '');
    return /^\+?\d{8,}$/.test(s);
  }

  function detectType(text) {
    var d = text.search(RE.debit), c = text.search(RE.credit);
    if (d === -1 && c === -1) return null;
    if (d === -1) return 'credit';
    if (c === -1) return 'debit';
    return d <= c ? 'debit' : 'credit';
  }

  function cleanMerchant(m) {
    if (!m) return '';
    m = m.replace(/[#*]{2,}/g, '…').replace(/\s+/g, ' ').trim()
      .replace(/[\s\-:]+$/, '')
      .replace(/\s+\d{1,2}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?.*$/, '')
      .replace(/\s+(on|at|for|ref|بتاريخ|في)$/i, '')
      .trim();
    if (m.length < 2) return '';
    if (/^(your|the|a\/c|account|card|ac|حساب|حسابك|بطاقة|بطاقتك|رصيد|تاريخ)\b/i.test(m)) return '';
    return m.slice(0, 40);
  }

  function findMerchant(text) {
    var pats = [
      /(?:\bat\b|@)\s+([A-Za-z0-9&'’.\- ]{2,40}?)(?=\s+(?:on|for|with|using|dated|ref|in|via|card)\b|[,;\n]|\.\s|\.$|$)/i,
      /(?:لدى|عند)\s+([^\n،,؛]{2,40}?)(?=\s+(?:بتاريخ|في تاريخ|بمبلغ|بقيمة|رصيد|الرصيد|المتاح)|[\n،,؛]|\.\s|$)/,
      /\b(?:to|from)\s+([A-Za-z][A-Za-z0-9&'’.\-#*xX ]{1,60}?)(?=\s+(?:on|ref|for|via|from|to|in|into|using|with)\b|[,;\n]|\.\s|\.$|$)/i,
      /(?:إلى|الى|من)\s+([^\n،,؛\d]{2,40}?)(?=\s+(?:بتاريخ|في تاريخ|بمبلغ|بقيمة|رصيد|الرصيد)|[\n،,؛]|\.\s|$)/,
      /\bin\s+([A-Z][A-Za-z0-9&'’.\- ]{2,40}?)(?=\s+(?:on|for)\b|[,;\n]|\.\s|$)/,
      /(?:في)\s+([^\n،,؛\d]{2,40}?)(?=\s+(?:بتاريخ|في تاريخ|بمبلغ|بقيمة|رصيد|الرصيد)|[\n،,؛]|\.\s|$)/
    ];
    for (var i = 0; i < pats.length; i++) {
      var m = text.match(pats[i]);
      if (m) {
        var c = cleanMerchant(m[1]);
        if (c && !RE.balance.test(c) && !/^\d/.test(c)) return c;
      }
    }
    return '';
  }

  function findAccount(text) {
    var m = text.match(/(?:[xX*•#]{2,}|\.{3,})\s?(\d{3,4})\b/) ||
      text.match(/(?:a\/c|acct|account|card|\bac\b|بطاقة|بطاقتك|حساب|حسابك|الحساب|البطاقة)[^\d\n]{0,24}?(?:ending(?: in| with)?|ينتهي ب|المنتهي ب|المنتهية ب|رقم)?\s*(\d{3,4})\b/i);
    return m ? m[1] : '';
  }

  // ---------------------------------------------------------------- البنوك العمانية وقوالب رسائلها
  // يُعرف البنك من المرسِل أو من بصمة في النص، ثم تُجرَّب القوالب المعروفة قبل المحلل العام.
  var BANKS = [
    { id: 'bankmuscat', ar: 'بنك مسقط', en: 'Bank Muscat', sender: /bank\s*muscat|bankmuscat|^bm$|^bmct/i, text: /bank\s*muscat|\bBMCT\d|بنك مسقط/i },
    { id: 'nbo', ar: 'البنك الوطني العماني', en: 'NBO', sender: /^nbo|national\s*bank/i, text: /\bNBO\b|NBOM\d|national bank of oman|البنك الوطني العماني/i },
    { id: 'muzn', ar: 'مزن', en: 'Muzn', sender: /muzn/i, text: /\bmuzn\b|مزن/i },
    { id: 'dhofar', ar: 'بنك ظفار', en: 'Bank Dhofar', sender: /dhofar|^bdof/i, text: /bank\s*dhofar|بنك ظفار/i },
    { id: 'sohar', ar: 'صحار الدولي', en: 'Sohar International', sender: /sohar/i, text: /sohar\s*(?:international|intl)|صحار الدولي/i },
    { id: 'ahli', ar: 'البنك الأهلي', en: 'Ahli Bank', sender: /ahli/i, text: /ahli\s*bank|البنك الأهلي/i },
    { id: 'oab', ar: 'العربي العماني', en: 'Oman Arab Bank', sender: /^oab|oman\s*arab/i, text: /oman arab bank|العربي العماني/i },
    { id: 'alizz', ar: 'العز الإسلامي', en: 'Alizz Islamic', sender: /alizz/i, text: /alizz|العز الإسلامي/i },
    { id: 'hsbc', ar: 'HSBC عُمان', en: 'HSBC Oman', sender: /hsbc/i, text: /\bhsbc\b/i }
  ];
  function detectBank(sender, text) {
    var b = BANKS.find(function (x) { return sender && x.sender.test(String(sender).trim()); }) ||
      BANKS.find(function (x) { return x.text.test(text); });
    return b ? b.id : '';
  }
  function bankName(id) { var b = BANKS.find(function (x) { return x.id === id; }); return b ? L(b.ar, b.en) : ''; }

  // كل قالب: نوع ثابت أو مجموعة dir، والمجموعات المسماة amount/cur/merchant/account/balance
  var CUR_G = '(?<cur>' + ALIAS_RE_SRC + ')';
  var AMT_G = '(?<amount>\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
  var BAL_G = '(?:' + ALIAS_RE_SRC + ')?\\s*(?<balance>\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
  var TEMPLATES = [
    // الدفع بالجوال، صادر ووارد (بنك مسقط والوطني وغيرهما بنفس الصيغة)
    { id: 'mpay_sent', type: 'debit', re: new RegExp('you have sent\\s+' + CUR_G + '\\s*' + AMT_G + '\\s+to\\s+(?<merchant>.+?)\\s+from your a\\/c\\s+(?<account>\\S+)[\\s\\S]*?avl\\.?\\s*bal(?:ance)?\\s*' + BAL_G, 'i') },
    { id: 'mpay_received', type: 'credit', re: new RegExp('you have received\\s+' + CUR_G + '\\s*' + AMT_G + '\\s+from\\s+(?<merchant>.+?)\\s+(?:in|to|into)\\s+your a\\/c\\s+(?<account>\\S+)[\\s\\S]*?avl\\.?\\s*bal(?:ance)?\\s*' + BAL_G, 'i') },
    // «تم إجراء معاملة بمبلغ OMR 14.700 على بطاقتك التي تنتهي بالرقم 9849 بتاريخ … في SHELL OMAN - BARKA HIGH. BARKA. رصيدك الحالي OMR 156.829»
    { id: 'ar_card', type: 'debit', re: new RegExp('تم (?:إجراء|اجراء) معاملة بمبلغ\\s*' + CUR_G + '?\\s*' + AMT_G + '[\\s\\S]*?بطاقتك[^\\d]{0,30}(?<account>\\d{3,4})\\b[\\s\\S]*?\\sفي\\s+(?<merchant>[^.\\n]+?)\\s*\\.[\\s\\S]*?رصيدك(?: الحالي| المتاح)?\\s*' + BAL_G) },
    // «Your a/c XXXX4521 has been debited with OMR 12.500 at LULU … Avl Bal OMR 1,234.750»
    { id: 'en_account', re: new RegExp('(?:a\\/c|account|card)(?:\\s*(?:no\\.?|number|ending(?: with| in)?))?\\s*(?<account>[x*#\\d]{3,})[\\s\\S]{0,30}?\\b(?<dir>debited|credited)\\s+(?:with|by|for)?\\s*' + CUR_G + '\\s*' + AMT_G + '(?:\\s+(?:at|@|to|from|towards)\\s+(?<merchant>[^.\\n]+?))?(?:\\s+on\\s+\\S+(?:\\s+\\d{1,2}:\\d{2}(?::\\d{2})?)?)?\\s*\\.\\s*(?:avl\\.?|available|avail\\.?)\\s*bal(?:ance)?\\s*(?:is\\s*)?' + BAL_G, 'i') },
    // «تم خصم مبلغ 8.750 ر.ع من حسابك رقم ***7788 لدى طلبات بتاريخ …. الرصيد المتاح 540.120 ر.ع»
    { id: 'ar_account', re: new RegExp('تم (?<dir>خصم|إيداع|ايداع)(?: مبلغ)?\\s*' + CUR_G + '?\\s*' + AMT_G + '\\s*(?:' + ALIAS_RE_SRC + ')?[\\s\\S]*?حسابك(?: رقم)?\\s*[x*#]*(?<account>\\d{3,4})\\b(?:\\s+(?:لدى|عند|من|إلى|الى)\\s+(?<merchant>[^\\n.،]+?)(?=\\s+بتاريخ|\\.|،|$))?[\\s\\S]*?(?:الرصيد|رصيدك)(?: المتاح| الحالي)?\\s*' + BAL_G) }
  ];
  function matchTemplate(text, base) {
    for (var i = 0; i < TEMPLATES.length; i++) {
      var t = TEMPLATES[i], m = text.match(t.re);
      if (!m || !m.groups) continue;
      var g = m.groups;
      var type = t.type || (/debited|خصم/i.test(g.dir || '') ? 'debit' : 'credit');
      var amount = toNumber(g.amount);
      if (!(amount > 0)) continue;
      var acc = (g.account || '').replace(/\D/g, '');
      return {
        template: t.id, type: type, amount: amount,
        currency: g.cur ? aliasToCode(g.cur, base) : (findMoney(text, base)[0] || {}).currency || base,
        merchant: cleanMerchant((g.merchant || '').replace(/#{2,}/g, '…')),
        account: acc ? acc.slice(-4) : findAccount(text),
        balance: g.balance ? toNumber(g.balance) : null
      };
    }
    return null;
  }
  // رسوم منفصلة في الرسالة (مثل رسوم العملة الأجنبية)
  function findFee(text, base) {
    var m = text.match(new RegExp('(?:fees?|charges?|commission|markup|رسوم|عمولة)[^\\d\\n]{0,24}?(?:(' + ALIAS_RE_SRC + ')\\s*)?' + NUM, 'i'));
    return m && toNumber(m[2]) > 0 ? toNumber(m[2]) : 0;
  }

  function parseSms(raw, sender, opts) {
    opts = opts || {};
    var base = opts.base || 'OMR';
    var text = normalize(raw).trim();
    if (!text) return { kind: 'ignore', reason: 'empty' };
    if (isPhoneSender(sender)) return { kind: 'ignore', reason: 'phone_sender' };
    if (RE.otp.test(text)) return { kind: 'ignore', reason: 'otp' };
    if (RE.declined.test(text)) return { kind: 'ignore', reason: 'declined' };
    if (RE.reminder.test(text)) return { kind: 'ignore', reason: 'reminder' };
    var type = detectType(text);
    if (RE.promo.test(text) && !(type && /(debited|credited|تم خصم|تم إيداع|تم ايداع)/i.test(text))) return { kind: 'ignore', reason: 'promo' };
    var money = findMoney(text, base);
    var bank = detectBank(sender, text);
    var tpl = matchTemplate(text, base);
    if (tpl) {
      return { kind: 'txn', type: tpl.type, amount: tpl.amount, currency: tpl.currency, merchant: tpl.merchant, account: tpl.account,
        balance: tpl.balance, bank: bank, template: tpl.template, fee: findFee(text, base), confidence: 0.95 };
    }
    if (!type) return { kind: 'ignore', reason: money.length && RE.balance.test(text) ? 'balance_only' : 'not_transaction' };

    var amount = null, balance = null;
    money.forEach(function (mo) {
      var before = text.slice(Math.max(0, mo.index - 28), mo.index);
      var isBal = RE.balance.test(before);
      if (isBal) { if (!balance) balance = mo; } else if (!amount) amount = mo;
    });
    if (!amount) {
      var m = text.match(new RegExp('(?:amount|amt|مبلغ|بمبلغ|بقيمة|قيمته)\\s*(?:of|:)?\\s*' + NUM, 'i'));
      if (m) amount = { value: toNumber(m[1]), currency: base };
    }
    if (!amount) return { kind: 'ignore', reason: balance ? 'balance_only' : 'no_amount' };
    if (!balance) {
      var bm = text.match(new RegExp('(?:balance|\\bbal\\b|الرصيد|رصيدك|رصيد)[^\\d\\n]{0,24}?' + NUM, 'i'));
      if (bm && toNumber(bm[1]) !== amount.value) balance = { value: toNumber(bm[1]) };
    }
    var out = {
      kind: 'txn',
      type: type,
      amount: amount.value,
      currency: amount.currency,
      merchant: findMerchant(text),
      account: findAccount(text),
      balance: balance ? balance.value : null,
      bank: bank, template: '', fee: findFee(text, base)
    };
    // ثقة المحلل العام: كل حقل وجدناه يرفعها
    out.confidence = round(0.5 + (out.merchant ? 0.15 : 0) + (out.account ? 0.1 : 0) + (out.balance != null ? 0.1 : 0) + (bank ? 0.05 : 0), 2);
    return out;
  }

  // ---------------------------------------------------------------- الفواتير
  function parseReceipt(raw, opts) {
    opts = opts || {};
    var base = opts.base || 'OMR';
    var text = normalize(raw);
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var numRe = new RegExp(NUM, 'g');
    var totalRe = /(grand\s*total|total\s*amount|amount\s*due|net\s*total|total\s*due|balance\s*due|net\s*amount|amount\s*payable|\btotal\b|الإجمالي|الاجمالي|المجموع|الصافي|المبلغ المستحق)/i;
    var excludeRe = /sub\s*-?\s*total|\bvat\b|\btax\b|discount|change|\bcash\b|tender|saving|\bitems?\b|\bqty\b|المجموع الفرعي|ضريبة|الباقي|نقدا|نقداً|خصم/i;
    function prio(l) {
      if (/grand\s*total|الإجمالي النهائي|المبلغ الإجمالي/i.test(l)) return 3;
      if (/amount\s*due|total\s*due|net\s*total|balance\s*due|amount\s*payable|net\s*amount|المبلغ المستحق|الصافي/i.test(l)) return 2;
      return 1;
    }
    function nums(l) {
      var out = [], m;
      numRe.lastIndex = 0;
      while ((m = numRe.exec(l))) {
        var v = toNumber(m[1]);
        // تجاهل التواريخ وأرقام الهاتف
        if (/[\/:]/.test(l.charAt(m.index - 1) || '') || /[\/:]/.test(l.charAt(m.index + m[0].length) || '')) continue;
        if (m[1].replace(/\D/g, '').length > 7) continue;
        out.push(v);
      }
      return out;
    }
    var best = null;
    lines.forEach(function (l, i) {
      if (!totalRe.test(l)) return;
      if (excludeRe.test(l) && !/incl/i.test(l)) return;
      var n = nums(l);
      if (!n.length && lines[i + 1]) n = nums(lines[i + 1]);
      if (!n.length) return;
      var cand = { value: n[n.length - 1], prio: prio(l), line: i };
      if (!best || cand.prio > best.prio || (cand.prio === best.prio && cand.line > best.line)) best = cand;
    });
    var total = best ? best.value : null;
    if (total == null) {
      var maxV = 0;
      lines.forEach(function (l) { nums(l).forEach(function (v) { if (/\./.test(String(v)) || v < 100000) { if (v > maxV && v < 100000) maxV = v; } }); });
      total = maxV || null;
    }
    var money = findMoney(text, base);
    var currency = money.length ? money[0].currency : base;
    var merchant = '';
    for (var i = 0; i < Math.min(lines.length, 5); i++) {
      var l = lines[i];
      if ((l.match(/[A-Za-z؀-ۿ]/g) || []).length < 3) continue;
      if (/tax invoice|invoice|receipt|welcome|tel|phone|fax|\bvat\b|cr\s*no|www|@|فاتورة|إيصال|ايصال|هاتف|مرحبا/i.test(l)) continue;
      merchant = l.slice(0, 40); break;
    }
    var date = null;
    var dm = text.match(/\b(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/);
    if (dm) date = isoDate(+dm[1], +dm[2], +dm[3]);
    else {
      dm = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
      if (dm) { var y = +dm[3]; if (y < 100) y += 2000; date = isoDate(y, +dm[2], +dm[1]); }
    }
    return { total: total, currency: currency, merchant: merchant, date: date, found: !!best };
  }

  function isoDate(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, m - 1, d, 12);
    return isNaN(dt) ? null : dt.toISOString();
  }

  // يعتمد الإجمالي بعد ثباته في n قراءات متتالية
  function makeStabilizer(n) {
    n = n || 3;
    var last = null, count = 0;
    return {
      push: function (v) {
        if (v == null) { count = 0; last = null; return null; }
        var k = Math.round(v * 1000);
        if (k === last) count++; else { last = k; count = 1; }
        return count >= n ? v : null;
      },
      progress: function () { return Math.min(count, n) / n; }
    };
  }

  // ---------------------------------------------------------------- التواريخ والفترات
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function startOfDay(d) { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()); }
  function dayKey(d) { d = new Date(d); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY); }

  function periodOf(date, salaryDay) {
    salaryDay = Math.max(1, Math.min(31, salaryDay || 1));
    var d = new Date(date);
    var sd = function (y, m) { return Math.min(salaryDay, daysInMonth(y, m)); };
    var y = d.getFullYear(), m = d.getMonth();
    var start = new Date(y, m, sd(y, m));
    if (d < start) { m--; if (m < 0) { m = 11; y--; } start = new Date(y, m, sd(y, m)); }
    var ny = y, nm = m + 1; if (nm > 11) { nm = 0; ny++; }
    var end = new Date(ny, nm, sd(ny, nm));
    return { start: start, end: end, key: dayKey(start), days: daysBetween(start, end) };
  }

  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function months() { return LANG === 'en' ? EN_MONTHS : AR_MONTHS; }

  // ---------------------------------------------------------------- الحالة
  function defaultState() {
    return {
      version: VERSION,
      rev: 0,
      catsV2: true,
      settings: {
        currency: 'OMR',
        salaryDay: 1,
        income: 0,
        budget: 0,
        limits: {},
        smallThreshold: 0,
        // الافتراضي هادئ: حد الصباح، تجاوز الميزانية، الالتزامات القادمة، وملخص أسبوعي. الباقي يُفعَّل من الإعدادات
        notify: { txn: false, thresholds: true, morning: true, insight: false, evening: false, weekly: true, recurring: true, dua: true }, notifyQuiet: true,
        onboarded: false,
        lang: 'ar',
        theme: 'blue',
        layout: 'auto',
        fixed: [],
        savings: 0
      },
      txns: [],
      goals: [],
      accounts: [],
      merchants: {},
      accountDigits: {},
      notified: {},
      seen: [],
      shopping: [],
      cart: { items: [] },
      products: {}
    };
  }

  // محفظة/حساب: بنك، نقد، بطاقة، أو محفظة إلكترونية. الرصيد = الافتتاحي + الوارد - الصادر.
  var ACCOUNT_TYPES = { bank: 'حساب بنكي', cash: 'نقد', card: 'بطاقة', wallet: 'محفظة إلكترونية' };
  var ACCOUNT_TYPES_EN = { bank: 'Bank account', cash: 'Cash', card: 'Card', wallet: 'E-wallet' };
  function accountTypeName(k) { return (LANG === 'en' ? ACCOUNT_TYPES_EN : ACCOUNT_TYPES)[k] || k; }

  function migrate(s) {
    var d = defaultState();
    if (!s || typeof s !== 'object') return d;
    s.version = VERSION;
    s.rev = s.rev || 0;
    var hadQuiet = !!(s.settings && s.settings.notifyQuiet);
    s.settings = Object.assign({}, d.settings, s.settings || {});
    s.settings.notify = Object.assign({}, d.settings.notify, (s.settings && s.settings.notify) || {});
    // مرة واحدة للمستخدمين القدامى: إطفاء إشعار كل حركة وإشعاري العصر والمساء (كانت كثيرة ومزعجة)
    if (!hadQuiet) { s.settings.notify.txn = false; s.settings.notify.insight = false; s.settings.notify.evening = false; s.settings.notifyQuiet = true; }
    s.settings.limits = s.settings.limits || {};
    if (!Array.isArray(s.settings.fixed)) s.settings.fixed = [];
    s.settings.savings = +s.settings.savings || 0;
    ['txns', 'goals', 'seen', 'accounts', 'shopping'].forEach(function (k) { if (!Array.isArray(s[k])) s[k] = []; });
    if (!s.cart || !Array.isArray(s.cart.items)) s.cart = { items: [] };
    if (!s.products || typeof s.products !== 'object') s.products = {};
    // تطبيع الحسابات: نوع صالح، عملة، رصيد افتتاحي رقمي
    s.accounts = s.accounts.map(function (a) {
      return { id: a.id || newId(), name: String(a.name || L('حساب', 'Account')).slice(0, 40),
        type: ACCOUNT_TYPES[a.type] ? a.type : 'bank', currency: CURRENCIES[a.currency] ? a.currency : s.settings.currency,
        opening: +a.opening || 0, archived: !!a.archived };
    });
    ['merchants', 'notified', 'accountDigits'].forEach(function (k) { if (!s[k] || typeof s[k] !== 'object') s[k] = {}; });
    if (!s.catsV2) {
      s.txns.forEach(function (t) {
        if (t.category === 'transport' || t.category === 'bills') {
          var g = guessCategory(t.merchant, 'debit', t.raw);
          if (g === 'car' || g === 'home') t.category = g;
        }
        if (t.sub === undefined) t.sub = guessSub(t.category, t.merchant, t.raw);
      });
      if (s.settings.limits.transport && !s.settings.limits.car) { s.settings.limits.car = s.settings.limits.transport; delete s.settings.limits.transport; }
      s.catsV2 = true;
    }
    return s;
  }

  var idCounter = 0;
  function newId() { idCounter = (idCounter + 1) % 1000; return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36) + idCounter; }

  function amt(t, base) { return convert(t.amount, t.currency, base); }

  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  // ---------------------------------------------------------------- إضافة الحركات
  function makeTxn(state, p) {
    var base = state.settings.currency;
    var type = p.type === 'credit' ? 'credit' : 'debit';
    var merchant = (p.merchant || '').trim();
    var key = merchantKey(merchant);
    var memRaw = key && (state.merchants[key] || state.merchants[legacyMerchantKey(merchant)]);
    var mem = memRaw ? String(memRaw).split(':') : [];
    var category = p.category || mem[0] || guessCategory(merchant, type, p.raw);
    if (!CAT[category] || CAT[category].type !== type) category = guessCategory(merchant, type, p.raw);
    var sub = p.sub !== undefined && p.sub !== null ? p.sub : (!p.category && mem[1]) || (mem[0] === category && mem[1]) || guessSub(category, merchant, p.raw);
    if (sub && !subName(category, sub)) sub = '';
    return {
      id: p.id || newId(),
      type: type,
      amount: round(+p.amount, 3),
      currency: p.currency || base,
      category: category,
      sub: sub,
      merchant: merchant,
      date: p.date ? new Date(p.date).toISOString() : new Date().toISOString(),
      note: p.note || '',
      source: p.source || 'manual',
      account: p.account || '',
      accountId: p.accountId !== undefined ? (p.accountId || '') : defaultAccountId(state, p.account),
      receipt: p.receipt || '',
      balance: p.balance == null ? null : p.balance,
      linked: false,
      fixed: category === 'fixed'
    };
  }

  // الحساب الافتراضي لحركة بلا حساب محدد: حساب يحمل اسمه آخر أرقام البطاقة، وإلا الحساب البنكي الوحيد، وإلا الحساب النشط الوحيد
  function defaultAccountId(state, digits) {
    var act = (state.accounts || []).filter(function (a) { return !a.archived; });
    if (!act.length) return '';
    var learned = digits && state.accountDigits && state.accountDigits[digits];
    if (learned && act.some(function (a) { return a.id === learned; })) return learned;
    if (digits) {
      var m = act.filter(function (a) { return String(a.name).indexOf(digits) !== -1; });
      if (m.length === 1) return m[0].id;
    }
    var banks = act.filter(function (a) { return a.type === 'bank'; });
    if (banks.length === 1) return banks[0].id;
    return act.length === 1 ? act[0].id : '';
  }

  function sameAmount(a, b, base) { return Math.abs(amt(a, base) - amt(b, base)) < 0.005; }

  // إدخال يدوي أو فاتورة: يُربط بحركة رسالة سابقة بالمبلغ نفسه إن وُجدت
  function addTxn(state, p, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var base = state.settings.currency;
    var t = makeTxn(state, p);
    if (!(t.amount > 0)) return { status: 'invalid', notifications: [] };
    if (t.fixed) {
      if (p.fixedId && state.settings.fixed.some(function (f) { return f.id === p.fixedId; })) t.fixedId = p.fixedId;
      else { var fx = matchFixed(state, t, '', true); if (fx) t.fixedId = fx.id; }
      if (!t.merchant && t.fixedId) t.merchant = fixedName(state, t);
    }
    rememberMerchant(state, t);
    if (t.source !== 'sms') {
      var match = state.txns.find(function (o) {
        return o.source === 'sms' && !o.linked && o.type === t.type && sameAmount(o, t, base) &&
          Math.abs(new Date(o.date) - new Date(t.date)) <= 3 * DAY;
      });
      if (match) {
        match.linked = true;
        match.category = t.category; match.sub = t.sub || match.sub || '';
        match.fixed = t.fixed;
        if (t.fixedId) match.fixedId = t.fixedId;
        if (t.merchant) match.merchant = t.merchant;
        if (t.note) match.note = t.note;
        match.linkedSource = t.source;
        return { status: 'linked', txn: match, notifications: thresholdNotifications(state, now) };
      }
    }
    state.txns.push(t);
    sortTxns(state);
    return { status: 'added', txn: t, notifications: thresholdNotifications(state, now) };
  }

  function rememberMerchant(state, t) {
    var key = merchantKey(t.merchant);
    if (key && t.category) state.merchants[key] = t.category + (t.sub ? ':' + t.sub : '');
  }

  function sortTxns(state) { state.txns.sort(function (a, b) { return new Date(b.date) - new Date(a.date); }); }

  function updateTxn(state, id, patch) {
    var t = state.txns.find(function (x) { return x.id === id; });
    if (!t) return null;
    ['type', 'amount', 'currency', 'category', 'sub', 'merchant', 'date', 'note', 'accountId', 'receipt'].forEach(function (k) {
      if (patch[k] !== undefined) t[k] = k === 'amount' ? round(+patch[k], 3) : k === 'date' ? new Date(patch[k]).toISOString() : patch[k];
    });
    if (t.sub && !subName(t.category, t.sub)) t.sub = '';
    if (t.review || t.needsReviewCategory || t.needsReviewAccount) { delete t.review; delete t.needsReviewCategory; delete t.needsReviewAccount; }
    if (patch.accountId !== undefined && t.account && patch.accountId) state.accountDigits[t.account] = patch.accountId;
    if (patch.category !== undefined) {
      t.fixed = t.category === 'fixed';
      if (!t.fixed) delete t.fixedId;
      else if (patch.fixedId) t.fixedId = patch.fixedId;
      else if (patch.fixedId === '') delete t.fixedId;
      else if (!t.fixedId) { var fx = matchFixed(state, t, '', true); if (fx) t.fixedId = fx.id; }
      if (!t.fixed) rememberMerchant(state, t);
    }
    sortTxns(state);
    return t;
  }

  function deleteTxn(state, id) {
    var n = state.txns.length;
    state.txns = state.txns.filter(function (x) { return x.id !== id; });
    return state.txns.length < n;
  }

  // رسالة البنك: تجاهل، أو دمج مع رسالة البطاقة/الحساب، أو ربط بإدخال سابق، أو إضافة
  function ingestSms(state, input, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var base = state.settings.currency;
    var text = String(input.text || '');
    var at = input.receivedAt ? new Date(input.receivedAt) : now;
    var h = hash(normalize(text).trim());
    var seen = state.seen.find(function (s) { return s.h === h; });
    if (seen && Math.abs(at - new Date(seen.at)) < DAY) return { status: 'duplicate', notifications: [] };
    state.seen.push({ h: h, at: at.toISOString() });
    if (state.seen.length > 400) state.seen = state.seen.slice(-400);

    var p = parseSms(text, input.sender, { base: base });
    if (p.kind !== 'txn') return { status: 'ignored', reason: p.reason, notifications: [] };

    var probe = { amount: p.amount, currency: p.currency };
    // رسالتا البطاقة والحساب للعملية نفسها
    var twin = state.txns.find(function (o) {
      return o.source === 'sms' && o.type === p.type && sameAmount(o, probe, base) &&
        Math.abs(new Date(o.date) - at) <= 15 * 60000 && (!o.account || !p.account || o.account !== p.account);
    });
    if (twin) {
      if (!twin.merchant && p.merchant) twin.merchant = p.merchant;
      if (p.balance != null) twin.balance = p.balance;
      if (!twin.account2 && p.account && p.account !== twin.account) twin.account2 = p.account;
      return { status: 'merged', txn: twin, notifications: [] };
    }
    // إدخال يدوي أو فاتورة سابقة بالمبلغ نفسه
    var prior = state.txns.find(function (o) {
      return o.source !== 'sms' && !o.linked && o.type === p.type && sameAmount(o, probe, base) &&
        Math.abs(new Date(o.date) - at) <= 3 * DAY;
    });
    if (prior) {
      prior.linked = true;
      prior.account = p.account || prior.account;
      prior.balance = p.balance;
      if (!prior.merchant && p.merchant) prior.merchant = p.merchant;
      return { status: 'linked', txn: prior, notifications: [] };
    }
    var t = makeTxn(state, {
      type: p.type, amount: p.amount, currency: p.currency, merchant: p.merchant,
      account: p.account, balance: p.balance, date: at, source: 'sms', raw: text
    });
    var fixedItem = t.type === 'debit' ? matchFixed(state, t, text, false) : null;
    if (fixedItem) {
      t.fixed = true; t.fixedId = fixedItem.id; t.category = 'fixed';
      if (!t.merchant) t.merchant = fixedItem.name;
    }
    // رسالة الراتب: تصنَّف راتبا، وإن كان الراتب مسجلا في الإعدادات فهي «وصول الراتب المتوقع» لا دخل إضافي
    var isSalary = t.type === 'credit' && SALARY_RE.test(normalize(text));
    if (isSalary) { t.category = 'salary'; if (state.settings.income > 0) t.expected = true; }
    if (p.bank) t.bank = p.bank;
    if (p.fee > 0 && p.fee < t.amount) t.note = (t.note ? t.note + ' · ' : '') + L('منها رسوم ', 'incl. fee ') + formatMoney(p.fee, t.currency || base);
    // الشراء بالتقسيط (تابي، تمارا): يُعلَّم ليتضح أنه قسط
    if (t.type === 'debit' && /tabby|tamara|تابي|تمارا/i.test(text)) { t.bnpl = true; t.note = (t.note ? t.note + ' · ' : '') + L('قسط تقسيط', 'Instalment'); }
    // الاسترداد أو عكس العملية: يُربط بالخصم الأصلي ويلغيه من المصروفات
    var orig = t.type === 'credit' && REVERSAL_RE.test(text) ? findReversed(state, t, base) : null;
    if (orig) {
      t.category = 'refund'; t.reverses = orig.id; orig.reversedBy = t.id;
      t.internal = orig.internal = true;
      if (!t.merchant) t.merchant = orig.merchant;
    }
    scoreTxn(state, t, p, !!(fixedItem || isSalary || orig));
    state.txns.push(t);
    sortTxns(state);
    var notes = [];
    if (isSalary && state.settings.notify.dua !== false) notes.push(duaNotification(state, t));
    else if (state.settings.notify.txn) notes.push(txnNotification(state, t, now));
    return { status: 'added', txn: t, notifications: notes.concat(thresholdNotifications(state, now)) };
  }

  var SALARY_RE = /salary|payroll|\bsal\b|راتب|رواتب/i;
  var REVERSAL_RE = /reversal|reversed|refund|refunded|cancell?ed transaction|عكس|معكوس|استرداد|مسترد|إرجاع|ارجاع|إلغاء عملية|الغاء عملية/i;
  function findReversed(state, t, base) {
    var day = 864e5, at = new Date(t.date), best = null, bestScore = -1;
    state.txns.forEach(function (o) {
      if (o.type !== 'debit' || o.reversedBy || Math.abs(amt(o, base) - amt(t, base)) > 0.005) return;
      var d = at - new Date(o.date);
      if (d < -day || d > 45 * day) return;
      var sim = t.merchant && o.merchant ? (merchantKey(t.merchant) === merchantKey(o.merchant) ? 1 : 0.3) : 0.5;
      var sc = sim - d / (90 * day);
      if (sc > bestScore) { best = o; bestScore = sc; }
    });
    return best;
  }

  // ثقة الحركة وأسباب المراجعة. القالب أو التاجر المعروف يرفعها؛ الفئة «أخرى» أو الحساب غير المعروف يطلب مراجعة.
  function scoreTxn(state, t, p, known) {
    var c = p.confidence != null ? p.confidence : 0.6;
    var key = merchantKey(t.merchant);
    var remembered = !!(key && (state.merchants[key] || state.merchants[legacyMerchantKey(t.merchant)]));
    if (remembered || known) c = Math.max(c, 0.9);
    var reviewCat = !known && !remembered && (t.category === 'other' || t.category === 'income_other');
    var active = (state.accounts || []).filter(function (a) { return !a.archived; });
    var reviewAcc = active.length > 1 && !t.accountId;
    if (reviewCat) c = Math.min(c, 0.6);
    t.confidence = round(c, 2);
    if (reviewCat) t.needsReviewCategory = true;
    if (reviewAcc) t.needsReviewAccount = true;
    if (reviewCat || reviewAcc || c < 0.7) t.review = true;
  }
  function reviewReasons(t) {
    var r = [];
    if (t.needsReviewCategory) r.push(L('الفئة', 'category'));
    if (t.needsReviewAccount) r.push(L('الحساب', 'account'));
    if (t.review && !r.length) r.push(L('التفاصيل', 'details'));
    return r;
  }
  // التأكيد: يزيل علامة المراجعة ويتعلم الحساب من آخر أرقامه
  function confirmTxn(state, id) {
    var t = state.txns.find(function (x) { return x.id === id; });
    if (!t) return null;
    delete t.review; delete t.needsReviewCategory; delete t.needsReviewAccount;
    if (t.account && t.accountId) state.accountDigits[t.account] = t.accountId;
    rememberMerchant(state, t);
    return t;
  }
  var DUA = 'اللهم بارك لي في رزقي وارزقني من حيث لا أحتسب، اللهم اجعل الرزق الذي رزقتني فيه مباركا ونافعا، وأسألك يا الله أن تجعله زادا لي في طاعتك وخدمة الناس، وأن تجعلني ممن يستخدمون نعمتك في طاعتك وإحسانك';
  function duaNotification(state, t) {
    var base = state.settings.currency;
    return { id: 'dua-' + t.id, title: L('وصل راتبك 💼 ', 'Your salary arrived 💼 ') + formatMoney(amt(t, base), base), body: DUA };
  }

  function txnNotification(state, t, now) {
    useLang(state);
    var base = state.settings.currency;
    var s = summary(state, now);
    var title = (t.type === 'debit' ? L('خصم ', 'Debit ') : L('إيداع ', 'Credit ')) + formatMoney(amt(t, base), base) + (t.merchant ? ' — ' + t.merchant : '');
    var fx = fixedName(state, t) || t.merchant || L('ثابت', 'fixed');
    var body = t.fixed ? L('التزام ثابت: «' + fx + '». لا يُحسب من مصروفاتك.', 'Fixed commitment: "' + fx + '". Not counted as spending.') : t.type === 'debit'
      ? (s.budget > 0 ? L('المتبقي من الميزانية ' + formatMoney(s.remaining, base) + '، وحد اليوم المتبقي ' + formatMoney(Math.max(0, s.todayLeft), base),
          'Budget left ' + formatMoney(s.remaining, base) + ', today\'s limit left ' + formatMoney(Math.max(0, s.todayLeft), base)) : L('الفئة: ', 'Category: ') + catName(t.category))
      : L('أضيف إلى دخل هذا الشهر.', 'Added to this month\'s income.');
    return { id: 'txn-' + t.id, title: title, body: body };
  }

  function catName(id) { return CAT[id] ? CAT[id].name : L('أخرى', 'Other'); }

  // تنبيهات 80٪ و100٪ للميزانية ولكل فئة، مرة واحدة لكل فترة
  function thresholdNotifications(state, now) {
    useLang(state);
    if (!state.settings.notify.thresholds) return [];
    var s = summary(state, now), base = state.settings.currency, out = [];
    function check(key, spent, limit, label) {
      if (!(limit > 0)) return;
      var r = spent / limit;
      [100, 80].some(function (lvl) {
        if (r * 100 < lvl) return false;
        var k = s.period.key + ':' + key + ':' + lvl;
        if (!state.notified[k]) {
          state.notified[k] = now.toISOString();
          if (lvl === 100) state.notified[s.period.key + ':' + key + ':80'] = state.notified[s.period.key + ':' + key + ':80'] || now.toISOString();
          out.push({
            id: 'th-' + k,
            title: lvl === 100 ? L('تجاوزت ' + label, 'Over ' + label) : L('بلغت 80٪ من ' + label, '80% of ' + label + ' used'),
            body: L('صرفت ' + formatMoney(spent, base) + ' من ' + formatMoney(limit, base) + '.', 'Spent ' + formatMoney(spent, base) + ' of ' + formatMoney(limit, base) + '.')
          });
        }
        return true;
      });
    }
    check('budget', s.spent, s.budget, L('الميزانية', 'budget'));
    s.byCategory.forEach(function (c) { check('cat-' + c.id, c.spent, c.limit, L('حد ' + c.name, c.name + ' limit')); });
    pruneNotified(state, now);
    return out;
  }

  function pruneNotified(state, now) {
    var cutoff = new Date(now) - 120 * DAY;
    Object.keys(state.notified).forEach(function (k) { if (new Date(state.notified[k]) < cutoff) delete state.notified[k]; });
  }

  // ---------------------------------------------------------------- الحساب
  function inRange(t, start, end) { var d = new Date(t.date); return d >= start && d < end; }

  function periodTotals(state, period) {
    var base = state.settings.currency, spent = 0, income = 0, fixed = 0, cats = {};
    state.txns.forEach(function (t) {
      if (!inRange(t, period.start, period.end) || t.internal) return;
      var a = amt(t, base);
      if (t.type !== 'debit') income += a;
      else if (t.fixed) fixed += a;
      else { spent += a; cats[t.category] = (cats[t.category] || 0) + a; }
    });
    return { spent: spent, income: income, fixed: fixed, cats: cats };
  }

  function previousPeriods(state, now, n) {
    var out = [], p = periodOf(now, state.settings.salaryDay);
    for (var i = 0; i < n; i++) {
      p = periodOf(new Date(p.start.getTime() - DAY / 2), state.settings.salaryDay);
      out.push(p);
    }
    return out;
  }

  function summary(state, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var st = state.settings, base = st.currency;
    var period = periodOf(now, st.salaryDay);
    var tot = periodTotals(state, period);
    var today = startOfDay(now), tomorrow = addDays(today, 1);
    var todaySpent = 0, todayCount = 0, beforeToday = 0;
    state.txns.forEach(function (t) {
      if (!isSpend(t) || !inRange(t, period.start, period.end)) return;
      var d = new Date(t.date), a = amt(t, base);
      if (d >= today && d < tomorrow) { todaySpent += a; todayCount++; }
      else if (d < today) beforeToday += a;
    });
    var bp = budgetPlan(state, tot.income);
    var income = bp.income;
    var budget = st.budget > 0 ? st.budget : bp.available;
    var totalDays = period.days;
    var dayIndex = Math.max(0, daysBetween(period.start, now));
    var daysLeft = Math.max(1, totalDays - dayIndex);
    var dailyLimit = budget > 0 ? Math.max(0, (budget - beforeToday) / daysLeft) : 0;
    var remaining = budget - tot.spent;

    var byCategory = CATEGORIES.filter(function (c) { return c.type === 'debit' && c.id !== 'fixed'; }).map(function (c) {
      return { id: c.id, name: c.name, icon: c.icon, spent: tot.cats[c.id] || 0, limit: +(st.limits[c.id] || 0) };
    }).filter(function (c) { return c.spent > 0 || c.limit > 0; })
      .sort(function (a, b) { return b.spent - a.spent; });

    // الصرف التراكمي يوما بيوم مقابل الخطة
    var daily = new Array(totalDays).fill(0);
    state.txns.forEach(function (t) {
      if (!isSpend(t) || !inRange(t, period.start, period.end)) return;
      var i = daysBetween(period.start, t.date);
      if (i >= 0 && i < totalDays) daily[i] += amt(t, base);
    });
    var cumulative = [], acc = 0;
    for (var i = 0; i < totalDays; i++) {
      acc += daily[i];
      cumulative.push({ day: i, date: dayKey(addDays(period.start, i)), actual: i <= dayIndex ? acc : null, plan: budget * (i + 1) / totalDays });
    }

    var history = previousPeriods(state, now, 5).reverse().concat([period]).map(function (p) {
      var t = periodTotals(state, p);
      return { key: p.key, label: months()[p.start.getMonth()], income: t.income, spent: t.spent, fixed: t.fixed };
    });

    var s = {
      currency: base,
      period: { key: period.key, start: period.start.toISOString(), end: period.end.toISOString(), days: totalDays, dayIndex: dayIndex, daysLeft: daysLeft },
      spent: tot.spent, incomeActual: tot.income, income: income, budget: budget, remaining: remaining,
      todaySpent: todaySpent, todayCount: todayCount, dailyLimit: dailyLimit, todayLeft: dailyLimit - todaySpent,
      byCategory: byCategory, cumulative: cumulative, history: history,
      fixedTotal: bp.fixedTotal, fixedPaid: tot.fixed, savings: bp.savings, available: bp.available, autoBudget: !(st.budget > 0),
      fixedItems: fixedStatus(state, now),
      rings: {
        budgetUsed: budget > 0 ? tot.spent / budget : 0,
        incomeLeft: income > 0 ? Math.max(0, (income - bp.fixedTotal - tot.spent) / income) : 0,
        todayUsed: dailyLimit > 0 ? todaySpent / dailyLimit : (todaySpent > 0 ? 1 : 0)
      }
    };
    s.health = health(s);
    return s;
  }

  function health(s) {
    if (!(s.budget > 0)) return { score: null, label: L('حدد ميزانيتك أولا', 'Set your budget first'), reasons: [] };
    var score = 100, reasons = [];
    var timeFrac = (s.period.dayIndex + 1) / s.period.days;
    var spentFrac = s.spent / s.budget;
    if (spentFrac > timeFrac) {
      var p = Math.min(35, Math.round((spentFrac - timeFrac) * 100));
      if (p > 0) { score -= p; reasons.push(L('الصرف أسرع من الخطة', 'Spending faster than planned')); }
    }
    if (s.spent > s.budget) { score -= 20; reasons.push(L('تجاوزت الميزانية', 'Over budget')); }
    if (s.income > 0 && s.period.dayIndex >= 2) {
      var projected = s.spent / timeFrac;
      var rate = (s.income - (s.fixedTotal || 0) - projected) / s.income;
      if (rate < 0.1) { var q = Math.min(25, Math.round((0.1 - rate) * 100)); if (q > 0) { score -= q; reasons.push(L('الادخار المتوقع أقل من 10٪', 'Expected savings below 10%')); } }
    }
    var over = s.byCategory.filter(function (c) { return c.limit > 0 && c.spent > c.limit; }).length;
    if (over) { score -= Math.min(15, over * 5); reasons.push(L(over + ' فئة فوق حدها', over + (over === 1 ? ' category' : ' categories') + ' over limit')); }
    if (s.todayLeft < 0) { score -= 5; reasons.push(L('تجاوزت حد اليوم', 'Over today\'s limit')); }
    score = Math.max(0, Math.min(100, Math.round(score)));
    var label = score >= 80 ? L('ممتاز', 'Excellent') : score >= 60 ? L('جيد', 'Good') : score >= 40 ? L('يحتاج انتباها', 'Needs attention') : L('حرج', 'Critical');
    return { score: score, label: label, reasons: reasons };
  }

  // اقتراح حدود للفئات من متوسط آخر ثلاثة أشهر
  function suggestLimits(state, now) {
    var periods = previousPeriods(state, now || new Date(), 3);
    var sums = {}, counted = 0;
    periods.forEach(function (p) {
      var t = periodTotals(state, p);
      if (t.spent <= 0) return;
      counted++;
      Object.keys(t.cats).forEach(function (k) { sums[k] = (sums[k] || 0) + t.cats[k]; });
    });
    if (!counted) {
      var cur = periodTotals(state, periodOf(now || new Date(), state.settings.salaryDay));
      var s = summary(state, now);
      var f = s.period.days / Math.max(1, s.period.dayIndex + 1);
      Object.keys(cur.cats).forEach(function (k) { sums[k] = cur.cats[k] * f; });
      counted = 1;
    }
    var out = {};
    Object.keys(sums).forEach(function (k) {
      var v = sums[k] / counted * 1.05;
      var step = v >= 100 ? 10 : v >= 20 ? 5 : 1;
      out[k] = Math.ceil(v / step) * step;
    });
    return out;
  }

  // ---------------------------------------------------------------- المدفوعات المتكررة
  var NOT_RECURRING = { food: 1, groceries: 1, transport: 1, car: 1, cash: 1, shopping: 1, personal: 1, social: 1 };
  function recurring(state, now) {
    now = now ? new Date(now) : new Date();
    var base = state.settings.currency;
    var cur = periodOf(now, state.settings.salaryDay);
    var groups = {};
    state.txns.forEach(function (t) {
      if (!isSpend(t)) return;
      var k = merchantKey(t.merchant);
      if (!k) return;
      (groups[k] = groups[k] || []).push(t);
    });
    var out = [];
    Object.keys(groups).forEach(function (k) {
      var list = groups[k];
      var months = {};
      list.forEach(function (t) {
        var p = periodOf(t.date, state.settings.salaryDay);
        if (p.key === cur.key) return;
        (months[p.key] = months[p.key] || []).push(t);
      });
      var keys = Object.keys(months).sort().slice(-3);
      if (keys.length < 2) return;
      // الاشتراك يُدفع مرة واحدة في الشهر بمبلغ شبه ثابت، وليس من فئات الصرف اليومي
      if (keys.some(function (mk) { return months[mk].length > 1; })) return;
      var last = keys.map(function (mk) { return months[mk][0]; });
      if (last.some(function (t) { return NOT_RECURRING[t.category]; })) return;
      var amounts = last.map(function (t) { return amt(t, base); });
      var avg = amounts.reduce(function (a, b) { return a + b; }, 0) / amounts.length;
      if (amounts.some(function (a) { return Math.abs(a - avg) > avg * 0.05; })) return;
      var dom = Math.round(last.map(function (t) { return new Date(t.date).getDate(); }).reduce(function (a, b) { return a + b; }, 0) / last.length);
      var paidThis = list.some(function (t) { return inRange(t, cur.start, cur.end); });
      var due = new Date(now.getFullYear(), now.getMonth(), Math.min(dom, daysInMonth(now.getFullYear(), now.getMonth())), 10);
      if (due < startOfDay(now) || paidThis) {
        var ny = now.getFullYear(), nm = now.getMonth() + 1; if (nm > 11) { nm = 0; ny++; }
        due = new Date(ny, nm, Math.min(dom, daysInMonth(ny, nm)), 10);
      }
      out.push({ key: k, merchant: last[last.length - 1].merchant, amount: round(avg, 3), dayOfMonth: dom, paidThisPeriod: paidThis, nextDue: due.toISOString(), category: last[0].category });
    });
    return out.sort(function (a, b) { return new Date(a.nextDue) - new Date(b.nextDue); });
  }

  // ---------------------------------------------------------------- المقترحات
  function insights(state, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var s = summary(state, now), base = s.currency, out = [];
    var period = periodOf(now, state.settings.salaryDay);
    var money = function (v) { return formatMoney(v, base); };

    if (s.budget > 0 && s.spent > s.budget) {
      out.push({ id: 'over-budget', level: 'alert', title: L('تجاوزت الميزانية', 'Over budget'), body: L('صرفت ' + money(s.spent) + ' والميزانية ' + money(s.budget) + '. الزيادة ' + money(s.spent - s.budget) + '.', 'You spent ' + money(s.spent) + ' of a ' + money(s.budget) + ' budget, ' + money(s.spent - s.budget) + ' over.') });
    }
    s.byCategory.forEach(function (c) {
      if (c.limit > 0 && c.spent > c.limit) out.push({ id: 'over-' + c.id, level: 'alert', title: L('تجاوزت حد ' + c.name, 'Over the ' + c.name + ' limit'), body: L('صرفت ' + money(c.spent) + ' من حد ' + money(c.limit) + '.', 'Spent ' + money(c.spent) + ' of a ' + money(c.limit) + ' limit.') });
    });

    if (s.budget > 0 && s.period.dayIndex >= 3 && s.spent <= s.budget) {
      var projected = s.spent / ((s.period.dayIndex + 1) / s.period.days);
      if (projected > s.budget * 1.05) {
        out.push({ id: 'pace', level: 'warn', title: L('الصرف أسرع من الخطة', 'Spending faster than planned'), body: L('بهذه السرعة ستصرف نحو ' + money(projected) + ' بنهاية الشهر. لتبقى في الميزانية اصرف ' + money(Math.max(0, s.remaining) / s.period.daysLeft) + ' يوميا.', 'At this pace you will spend about ' + money(projected) + ' by month end. To stay on budget, spend ' + money(Math.max(0, s.remaining) / s.period.daysLeft) + ' a day.') });
      }
    }

    var prev = previousPeriods(state, now, 3).map(function (p) { return periodTotals(state, p); }).filter(function (t) { return t.spent > 0; });
    if (prev.length) {
      s.byCategory.forEach(function (c) {
        var avg = prev.reduce(function (a, t) { return a + (t.cats[c.id] || 0); }, 0) / prev.length;
        if (avg > 0 && c.spent > avg * 1.3 && c.spent - avg > Math.max(1, s.budget * 0.03)) {
          out.push({ id: 'spike-' + c.id, level: 'warn', title: L(c.name + ' أعلى من المعتاد', c.name + ' higher than usual'), body: L('صرفت ' + money(c.spent) + ' هذا الشهر، ومتوسطك ' + money(avg) + '.', 'You spent ' + money(c.spent) + ' this month; your average is ' + money(avg) + '.') });
        }
      });
    }

    var debits = state.txns.filter(function (t) { return isSpend(t) && inRange(t, period.start, period.end); });
    var dupSeen = {};
    debits.forEach(function (a) {
      debits.forEach(function (b) {
        if (a.id >= b.id || dupSeen[a.id] || dupSeen[b.id]) return;
        if (sameAmount(a, b, base) && merchantKey(a.merchant) && merchantKey(a.merchant) === merchantKey(b.merchant) &&
          Math.abs(new Date(a.date) - new Date(b.date)) <= 30 * 60000) {
          dupSeen[a.id] = dupSeen[b.id] = true;
          out.push({ id: 'dup-' + a.id + '-' + b.id, level: 'warn', title: L('خصم مكرر محتمل', 'Possible duplicate charge'), body: L('خصمان بمبلغ ' + money(amt(a, base)) + ' من ' + a.merchant + ' خلال نصف ساعة. راجع كشف الحساب.', 'Two charges of ' + money(amt(a, base)) + ' at ' + a.merchant + ' within half an hour. Check your statement.'), txnIds: [a.id, b.id] });
        }
      });
    });

    var rec = recurring(state, now);
    if (rec.length) {
      var sum = rec.reduce(function (a, r) { return a + r.amount; }, 0);
      out.push({ id: 'recurring', level: 'info', title: L(rec.length + ' مدفوعات شهرية متكررة', rec.length + ' recurring monthly payment' + (rec.length === 1 ? '' : 's')), body: L('مجموعها ' + money(sum) + ' شهريا: ' + rec.slice(0, 4).map(function (r) { return r.merchant; }).join('، ') + '. ألغِ ما لا تستخدمه.', money(sum) + ' a month: ' + rec.slice(0, 4).map(function (r) { return r.merchant; }).join(', ') + '. Cancel what you don\'t use.') });
    }

    var food = debits.filter(function (t) { return t.category === 'food'; });
    var foodSum = food.reduce(function (a, t) { return a + amt(t, base); }, 0);
    if (food.length >= 8 || (s.spent > 0 && foodSum > s.spent * 0.25 && food.length >= 4)) {
      out.push({ id: 'food', level: 'info', title: L('طلبات المطاعم كثيرة', 'Lots of restaurant orders'), body: L(food.length + ' طلبا بمجموع ' + money(foodSum) + ' هذا الشهر. تقليلها إلى النصف يوفر نحو ' + money(foodSum / 2) + '.', food.length + ' orders totalling ' + money(foodSum) + ' this month. Halving them saves about ' + money(foodSum / 2) + '.') });
    }

    var small = +state.settings.smallThreshold || Math.max(1, s.budget * 0.01);
    var smalls = debits.filter(function (t) { return amt(t, base) <= small; });
    var smallSum = smalls.reduce(function (a, t) { return a + amt(t, base); }, 0);
    if (smalls.length >= 15 && smallSum >= s.spent * 0.1) {
      out.push({ id: 'small', level: 'info', title: L('المشتريات الصغيرة تتراكم', 'Small purchases add up'), body: L(smalls.length + ' عملية صغيرة مجموعها ' + money(smallSum) + '، أي ' + Math.round(smallSum / s.spent * 100) + '٪ من صرفك.', smalls.length + ' small purchases totalling ' + money(smallSum) + ', ' + Math.round(smallSum / s.spent * 100) + '% of your spending.') });
    }
    var order = { alert: 0, warn: 1, info: 2 };
    return out.sort(function (a, b) { return order[a.level] - order[b.level]; });
  }

  // ---------------------------------------------------------------- جدول التنبيهات
  // يعيد التنبيهات المستحقة خلال 24 ساعة القادمة فقط، لأن محتواها يُحسب من بيانات الآن.
  // يُعاد حسابه كلما فُتح التطبيق أو وصلت رسالة أو عمل التحديث في الخلفية.
  function plan(state, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var st = state.settings, n = st.notify, base = st.currency, out = [];
    var horizon = new Date(now.getTime() + DAY);
    var money = function (v) { return formatMoney(v, base); };
    function at(day, h) { var d = startOfDay(day); d.setHours(h, 0, 0, 0); return d; }
    function push(id, when, title, body) { if (when > now && when <= horizon) out.push({ id: 'plan-' + id, at: when.toISOString(), title: title, body: body }); }
    var tomorrow = addDays(startOfDay(now), 1);
    var s = summary(state, now);

    if (n.morning && s.budget > 0) {
      [startOfDay(now), tomorrow].forEach(function (d) {
        var when = at(d, 9);
        var sd = summaryAssumingNoMoreSpend(state, when);
        push('morning-' + dayKey(d), when, L('حد اليوم ', 'Today\'s limit ') + money(sd.dailyLimit), L('المتبقي من الميزانية ' + money(sd.remaining) + ' لـ ' + sd.period.daysLeft + ' يوما.', money(sd.remaining) + ' of budget left for ' + sd.period.daysLeft + ' days.'));
      });
    }
    if (n.insight) {
      var when16 = at(now, 16);
      var ins = insights(state, now)[0];
      if (ins) push('insight-' + dayKey(now), when16, ins.title, ins.body);
      else if (s.budget > 0) push('insight-' + dayKey(now), when16, L('حالة اليوم', 'Today so far'), L('صرفت ' + money(s.todaySpent) + ' من حد اليوم ' + money(s.dailyLimit) + '.', 'Spent ' + money(s.todaySpent) + ' of today\'s ' + money(s.dailyLimit) + ' limit.'));
    }
    if (n.evening) {
      push('evening-' + dayKey(now), at(now, 21), L('ملخص اليوم', 'Today\'s summary'),
        s.todayCount ? L('صرفت ' + money(s.todaySpent) + ' في ' + s.todayCount + ' حركات.' + (s.budget > 0 ? ' المتبقي ' + money(s.remaining) + '.' : ''), 'Spent ' + money(s.todaySpent) + ' in ' + s.todayCount + ' transaction' + (s.todayCount === 1 ? '' : 's') + '.' + (s.budget > 0 ? ' ' + money(s.remaining) + ' left.' : ''))
          : L('لم تُسجل أي مصروفات اليوم حتى الآن.', 'No spending recorded today yet.'));
    }
    if (n.weekly && now.getDay() === 6) {
      var weekStart = addDays(startOfDay(now), -6), wsum = 0, wcount = 0;
      state.txns.forEach(function (t) { var d = new Date(t.date); if (isSpend(t) && d >= weekStart && d <= now) { wsum += amt(t, base); wcount++; } });
      push('weekly-' + dayKey(now), at(now, 20), L('ملخص الأسبوع', 'Weekly summary'), L('صرفت ' + money(wsum) + ' في ' + wcount + ' حركة خلال سبعة أيام.' + (s.budget > 0 ? ' صحتك المالية ' + s.health.score + ' من 100.' : ''), 'Spent ' + money(wsum) + ' in ' + wcount + ' transactions over seven days.' + (s.budget > 0 ? ' Financial health ' + s.health.score + '/100.' : '')));
    }
    if (n.recurring) {
      fixedStatus(state, now).forEach(function (f) {
        if (f.status === 'paid' && f.every === 1) return;
        var due = new Date(f.due);
        var notifyAt = addDays(startOfDay(due), -2); notifyAt.setHours(10, 0, 0, 0);
        push('fixed-' + f.id + '-' + dayKey(due), notifyAt, L('التزام ثابت بعد يومين', 'Fixed commitment in two days'), f.name + ': ' + money(f.amount) + '.');
      });
      recurring(state, now).forEach(function (r) {
        var notifyAt = addDays(startOfDay(r.nextDue), -2); notifyAt.setHours(10, 0, 0, 0);
        push('rec-' + r.key.replace(/\s+/g, '_') + '-' + dayKey(r.nextDue), notifyAt, L('دفعة متوقعة بعد يومين', 'Expected payment in two days'), r.merchant + L(': نحو ', ': about ') + money(r.amount) + '.');
      });
    }
    return out;
  }

  function summaryAssumingNoMoreSpend(state, when) { return summary(state, when); }

  // ---------------------------------------------------------------- المصروفات الثابتة
  // الإيجار والجمعية والقرض ورسوم المدرسة وغيرها: يُخصم نصيبها الشهري من الدخل عند حساب الميزانية،
  // ولا تُحسب ضمن المصروفات اليومية. every = كل كم شهرا تُدفع (1، 3، 6، 12).
  var EVERY = { 1: 'شهري', 3: 'كل 3 أشهر', 6: 'كل فصل دراسي (6 أشهر)', 12: 'سنوي' };
  var EVERY_EN = { 1: 'Monthly', 3: 'Every 3 months', 6: 'Every term (6 months)', 12: 'Yearly' };
  function everyName(k) { return (LANG === 'en' ? EVERY_EN : EVERY)[k] || ''; }

  function isSpend(t) { return t.type === 'debit' && !t.fixed && !t.internal; }
  function everyOf(f) { var e = +f.every || 1; return EVERY[e] ? e : 1; }
  function monthlyShare(f) { return (+f.amount || 0) / everyOf(f); }

  function budgetPlan(state, actualIncome) {
    var st = state.settings;
    var income = st.income > 0 ? st.income : (actualIncome || 0);
    var fixedTotal = st.fixed.reduce(function (a, f) { return a + monthlyShare(f); }, 0);
    var savings = +st.savings || 0;
    return { income: income, fixedTotal: fixedTotal, savings: savings, available: Math.max(0, income - fixedTotal - savings) };
  }

  function monthIndex(d) { return d.getFullYear() * 12 + d.getMonth(); }
  function dateOfMonthIndex(mi, day) {
    var y = Math.floor(mi / 12), m = mi - y * 12;
    return new Date(y, m, Math.min(day || 1, daysInMonth(y, m)), 10);
  }

  // موعد الدفعة في الدورة الحالية والدفعة التالية
  function cycleOf(state, f, now) {
    var e = everyOf(f);
    if (e === 1) {
      var p = periodOf(now, state.settings.salaryDay);
      var due = f.day ? nextDayOfMonth(p.start, f.day) : new Date(p.start.getTime() + 10 * 3600000);
      if (due >= p.end) due = new Date(p.end.getTime() - DAY);
      return { start: p.start, end: p.end, due: due, next: dateOfMonthIndex(monthIndex(due) + 1, f.day || due.getDate()) };
    }
    var dm = (+f.dueMonth || (now.getMonth() + 1)) - 1;
    var base = now.getFullYear() * 12 + dm;
    var ni = monthIndex(now);
    var k = Math.floor((ni - base) / e);
    var occ = base + k * e;
    var d = dateOfMonthIndex(occ, f.day);
    return { start: new Date(d.getTime() - 20 * DAY), end: new Date(dateOfMonthIndex(occ + e, f.day).getTime() - 20 * DAY), due: d, next: dateOfMonthIndex(occ + e, f.day) };
  }

  function nextDayOfMonth(from, day) {
    var y = from.getFullYear(), m = from.getMonth();
    var d = new Date(y, m, Math.min(day, daysInMonth(y, m)), 10);
    if (d < startOfDay(from)) { m++; if (m > 11) { m = 0; y++; } d = new Date(y, m, Math.min(day, daysInMonth(y, m)), 10); }
    return d;
  }

  function paymentFor(state, f, cyc) {
    return state.txns.find(function (t) { return t.fixedId === f.id && inRange(t, cyc.start, cyc.end); });
  }

  // هل الخصم القادم من رسالة البنك التزام ثابت؟ بكلمة يحددها المستخدم، أو بالمبلغ نفسه قرب موعده
  function matchFixed(state, t, raw, loose) {
    var base = state.settings.currency, a = amt(t, base);
    var text = merchantKey((t.merchant || '') + ' ' + (raw || ''));
    var when = new Date(t.date);
    var best = null;
    state.settings.fixed.forEach(function (f) {
      if (best) return;
      var cyc = cycleOf(state, f, when);
      var paid = paymentFor(state, f, cyc);
      if (paid && paid.id !== t.id) return;
      var key = merchantKey(f.match);
      if (key && text.indexOf(key) !== -1) { best = f; return; }
      var fa = +f.amount || 0;
      if (!(fa > 0) || Math.abs(a - fa) > Math.max(0.005, fa * 0.005)) return;
      if (loose || !f.day) { best = f; return; }
      if (Math.abs(daysBetween(cyc.due, when)) <= 6) best = f;
    });
    return best;
  }

  // حالة كل التزام: دُفع، أو مستحق (أو متأخر)، أو قادم
  function fixedStatus(state, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var base = state.settings.currency;
    return state.settings.fixed.map(function (f) {
      var cyc = cycleOf(state, f, now);
      var paid = paymentFor(state, f, cyc);
      var status, dueDate;
      if (paid) { status = 'paid'; dueDate = cyc.next; }
      else if (everyOf(f) === 1 || daysBetween(cyc.due, now) <= 45) { status = cyc.due < startOfDay(now) ? 'late' : 'due'; dueDate = cyc.due; }
      else { status = 'upcoming'; dueDate = cyc.next; }
      if (status === 'due' && everyOf(f) > 1 && daysBetween(now, cyc.due) > 31) status = 'upcoming';
      return {
        id: f.id, name: f.name, amount: +f.amount || 0, every: everyOf(f), everyLabel: everyName(everyOf(f)),
        monthly: monthlyShare(f), day: +f.day || null, dueMonth: +f.dueMonth || null, match: f.match || '',
        status: status, due: dueDate.toISOString(), paid: !!paid,
        paidAmount: paid ? amt(paid, base) : 0, paidDate: paid ? paid.date : null, paidTxnId: paid ? paid.id : null
      };
    });
  }

  function fixedName(state, t) {
    var f = state.settings.fixed.find(function (x) { return x.id === t.fixedId; });
    return f ? f.name : '';
  }

  function cleanFixed(f, src) {
    if (src.name !== undefined) f.name = String(src.name || L('التزام', 'Commitment')).slice(0, 40);
    if (src.amount !== undefined) f.amount = +src.amount || 0;
    if (src.day !== undefined) f.day = Math.max(0, Math.min(31, +src.day || 0)) || null;
    if (src.every !== undefined) f.every = EVERY[+src.every] ? +src.every : 1;
    if (src.dueMonth !== undefined) f.dueMonth = Math.max(0, Math.min(12, +src.dueMonth || 0)) || null;
    if (src.match !== undefined) f.match = String(src.match || '').slice(0, 40);
    return f;
  }
  function addFixed(state, src) {
    var f = cleanFixed({ id: newId(), name: L('التزام', 'Commitment'), amount: 0, day: null, every: 1, dueMonth: null, match: '' }, src);
    state.settings.fixed.push(f);
    return f;
  }
  function updateFixed(state, id, patch) {
    var f = state.settings.fixed.find(function (x) { return x.id === id; });
    return f ? cleanFixed(f, patch) : null;
  }
  function deleteFixed(state, id) {
    state.settings.fixed = state.settings.fixed.filter(function (x) { return x.id !== id; });
    // الحركات المدفوعة تبقى التزاما ثابتا، لكنها لم تعد مرتبطة بعنصر
    state.txns.forEach(function (t) { if (t.fixedId === id) delete t.fixedId; });
  }

  // ---------------------------------------------------------------- الأهداف
  function addGoal(state, g) {
    var goal = { id: newId(), name: String(g.name || L('هدف', 'Goal')).slice(0, 40), target: +g.target || 0, saved: +g.saved || 0, created: new Date().toISOString() };
    state.goals.push(goal);
    return goal;
  }
  function updateGoal(state, id, patch) {
    var g = state.goals.find(function (x) { return x.id === id; });
    if (!g) return null;
    ['name', 'target', 'saved'].forEach(function (k) { if (patch[k] !== undefined) g[k] = k === 'name' ? patch[k] : +patch[k]; });
    return g;
  }
  function deleteGoal(state, id) { state.goals = state.goals.filter(function (x) { return x.id !== id; }); }

  // ---------------------------------------------------------------- الحسابات والمحافظ
  function cleanAccount(a, src, base) {
    if (src.name !== undefined) a.name = String(src.name || L('حساب', 'Account')).slice(0, 40);
    if (src.type !== undefined) a.type = ACCOUNT_TYPES[src.type] ? src.type : a.type || 'bank';
    if (src.currency !== undefined) a.currency = CURRENCIES[src.currency] ? src.currency : a.currency || base;
    if (src.opening !== undefined) a.opening = +src.opening || 0;
    if (src.archived !== undefined) a.archived = !!src.archived;
    return a;
  }
  function addAccount(state, src) {
    var base = state.settings.currency;
    var a = cleanAccount({ id: newId(), name: L('حساب', 'Account'), type: 'bank', currency: base, opening: 0, archived: false }, src || {}, base);
    state.accounts.push(a);
    return a;
  }
  function updateAccount(state, id, patch) {
    var a = state.accounts.find(function (x) { return x.id === id; });
    return a ? cleanAccount(a, patch, state.settings.currency) : null;
  }
  // حذف حساب: الحركات تبقى لكن تفقد ارتباطها بالحساب، وتُحذف أطراف التحويلات المعلّقة به
  function deleteAccount(state, id) {
    state.accounts = state.accounts.filter(function (x) { return x.id !== id; });
    var dropTransfers = {};
    state.txns.forEach(function (t) { if (t.internal && t.accountId === id && t.transferId) dropTransfers[t.transferId] = true; });
    state.txns = state.txns.filter(function (t) { return !(t.transferId && dropTransfers[t.transferId]); });
    state.txns.forEach(function (t) { if (t.accountId === id) t.accountId = ''; });
  }
  function accountById(state, id) { return state.accounts.find(function (x) { return x.id === id; }) || null; }

  // رصيد كل حساب بعملته وبالعملة الأساسية: الافتتاحي + الوارد - الصادر (يشمل التحويلات الداخلية)
  function accountBalances(state) {
    useLang(state);
    var base = state.settings.currency;
    return state.accounts.map(function (a) {
      var bal = a.opening;
      state.txns.forEach(function (t) {
        if (t.accountId !== a.id) return;
        var v = convert(t.amount, t.currency || base, a.currency);
        bal += t.type === 'debit' ? -v : v;
      });
      return { id: a.id, name: a.name, type: a.type, typeName: accountTypeName(a.type),
        currency: a.currency, archived: !!a.archived, balance: round(bal, 3),
        inBase: round(convert(bal, a.currency, base), 3) };
    });
  }

  // ---------------------------------------------------------------- التحويلات بين الحسابات
  // تحويل = حركتان داخليتان مرتبطتان (خصم من المصدر، إيداع للوجهة)، لا تُحسبان دخلا ولا مصروفا.
  function addTransfer(state, p, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var base = state.settings.currency;
    var from = accountById(state, p.from), to = accountById(state, p.to);
    var amount = round(+p.amount, 3);
    if (!from || !to || from.id === to.id || !(amount > 0)) return { status: 'invalid' };
    var currency = p.currency || from.currency || base;
    var date = p.date ? new Date(p.date).toISOString() : now.toISOString();
    var tid = newId();
    var out = makeTxn(state, { type: 'debit', amount: amount, currency: currency, category: 'transfer',
      merchant: L('تحويل إلى ', 'Transfer to ') + to.name, accountId: from.id, date: date, note: p.note || '', source: 'transfer' });
    var inn = makeTxn(state, { type: 'credit', amount: amount, currency: currency, category: 'income_transfer',
      merchant: L('تحويل من ', 'Transfer from ') + from.name, accountId: to.id, date: date, note: p.note || '', source: 'transfer' });
    out.internal = inn.internal = true;
    out.transferId = inn.transferId = tid;
    state.txns.push(out, inn);
    sortTxns(state);
    return { status: 'added', transferId: tid, out: out, in: inn };
  }
  function deleteTransfer(state, transferId) {
    var n = state.txns.length;
    state.txns = state.txns.filter(function (t) { return t.transferId !== transferId; });
    return state.txns.length < n;
  }

  // ---------------------------------------------------------------- مدير الاشتراكات
  // اشتراكات يتابعها المستخدم صراحةً (قبل أن يكتشفها recurring تلقائيا): يوم الفوترة،
  // والتكرار، وللبطاقات يوم كشف الحساب والحد الأدنى للسداد. تُحسب ضمن المصروفات لا كالتزام ثابت.
  // قوالب شائعة للإضافة السريعة (أسماء عامة، لا نسخ من أي تطبيق).
  var SUB_PRESETS = [
    { name: 'Netflix', category: 'fun', every: 1 },
    { name: 'Spotify', category: 'fun', every: 1 },
    { name: 'YouTube Premium', category: 'fun', every: 1 },
    { name: 'iCloud+', category: 'fun', every: 1 },
    { name: 'Shahid', category: 'fun', every: 1 },
    { name: 'OSN+', category: 'fun', every: 1 },
    { name: 'ChatGPT', category: 'fun', every: 1 },
    { name: L('نادي رياضي', 'Gym'), category: 'fun', every: 1 },
    { name: L('إنترنت المنزل', 'Home internet'), category: 'home', every: 1 }
  ];
  function subPresets() { useLang(); return SUB_PRESETS.map(function (p) { return { name: p.name, category: p.category, every: p.every }; }); }

  function cleanSub(sub, src, base) {
    if (src.name !== undefined) sub.name = String(src.name || L('اشتراك', 'Subscription')).slice(0, 40);
    if (src.amount !== undefined) sub.amount = +src.amount || 0;
    if (src.currency !== undefined) sub.currency = CURRENCIES[src.currency] ? src.currency : sub.currency || base;
    if (src.every !== undefined) sub.every = EVERY[+src.every] ? +src.every : 1;
    if (src.day !== undefined) sub.day = Math.max(0, Math.min(31, +src.day || 0)) || null;
    if (src.category !== undefined) sub.category = CAT[src.category] && CAT[src.category].type === 'debit' ? src.category : sub.category || 'fun';
    if (src.statementDay !== undefined) sub.statementDay = Math.max(0, Math.min(31, +src.statementDay || 0)) || null;
    if (src.minPayment !== undefined) sub.minPayment = +src.minPayment || 0;
    if (src.active !== undefined) sub.active = !!src.active;
    return sub;
  }
  function subsList(state) { if (!Array.isArray(state.settings.subs)) state.settings.subs = []; return state.settings.subs; }
  function addSub(state, src) {
    var base = state.settings.currency;
    var sub = cleanSub({ id: newId(), name: L('اشتراك', 'Subscription'), amount: 0, currency: base, every: 1, day: null, category: 'fun', statementDay: null, minPayment: 0, active: true }, src || {}, base);
    subsList(state).push(sub);
    return sub;
  }
  function updateSub(state, id, patch) {
    var sub = subsList(state).find(function (x) { return x.id === id; });
    return sub ? cleanSub(sub, patch, state.settings.currency) : null;
  }
  function deleteSub(state, id) { state.settings.subs = subsList(state).filter(function (x) { return x.id !== id; }); }

  // حالة كل اشتراك: مدفوع هذا الشهر؟ وموعد الدفعة القادمة، والنصيب الشهري، والإجماليات
  function subscriptionsSummary(state, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var base = state.settings.currency;
    var monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    var monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    var monthlyTotal = 0;
    var items = subsList(state).filter(function (s) { return s.active !== false; }).map(function (s) {
      var every = EVERY[+s.every] ? +s.every : 1;
      var monthly = (+s.amount || 0) / every;
      monthlyTotal += convert(monthly, s.currency || base, base);
      var key = merchantKey(s.name);
      var paid = state.txns.find(function (t) {
        if (!isSpend(t) || !inRange(t, monthStart, monthEnd)) return false;
        var sameName = key && merchantKey(t.merchant).indexOf(key) !== -1;
        var sameAmt = +s.amount > 0 && Math.abs(amt(t, base) - convert(+s.amount, s.currency || base, base)) < 0.01;
        return sameName || (sameAmt && t.category === s.category);
      });
      var due = s.day ? nextDayOfMonth(now, s.day) : new Date(now.getFullYear(), now.getMonth(), daysInMonth(now.getFullYear(), now.getMonth()), 10);
      var status = paid ? 'paid' : (s.day && new Date(now.getFullYear(), now.getMonth(), Math.min(s.day, daysInMonth(now.getFullYear(), now.getMonth()))) < startOfDay(now) ? 'late' : 'due');
      return {
        id: s.id, name: s.name, amount: +s.amount || 0, currency: s.currency || base, every: every, everyLabel: everyName(every),
        day: +s.day || null, category: s.category, categoryName: catName(s.category),
        statementDay: +s.statementDay || null, minPayment: +s.minPayment || 0,
        monthly: round(monthly, 3), nextDue: due.toISOString(), status: status,
        paidThisCycle: !!paid, paidTxnId: paid ? paid.id : null
      };
    });
    return { items: items, count: items.length, monthlyTotal: round(monthlyTotal, 3), yearlyTotal: round(monthlyTotal * 12, 3) };
  }

  // ---------------------------------------------------------------- المساحات المشتركة (الأدوار)
  // نموذج ومنطق الصلاحيات لمساحة عائلية مشتركة. نقل المزامنة الفعلي (CloudKit Sharing)
  // يُنفَّذ في الطبقة الأصلية؛ هنا نملك قواعد الأدوار فقط لتفرضها تلك الطبقة والواجهة.
  var ROLES = { owner: 3, editor: 2, viewer: 1 };
  var ROLE_NAMES = { owner: 'المالك', editor: 'محرِّر', viewer: 'مُشاهِد' };
  var ROLE_NAMES_EN = { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' };
  function roleName(r) { return (LANG === 'en' ? ROLE_NAMES_EN : ROLE_NAMES)[r] || r; }
  function roleRank(r) { return ROLES[r] || 0; }

  function getSpace(state) { return state.space && typeof state.space === 'object' ? state.space : null; }
  function memberRole(space, memberId) {
    if (!space) return null;
    var m = (space.members || []).find(function (x) { return x.id === memberId; });
    return m ? m.role : null;
  }
  function canEdit(space, memberId) { return roleRank(memberRole(space, memberId)) >= ROLES.editor; }
  function canManageMembers(space, memberId) { return memberRole(space, memberId) === 'owner'; }

  function createSpace(state, name, me) {
    var meId = (me && me.id) || newId();
    state.space = { id: newId(), name: String(name || L('مساحة العائلة', 'Family space')).slice(0, 40),
      meId: meId, members: [{ id: meId, name: String((me && me.name) || L('أنا', 'Me')).slice(0, 40), role: 'owner' }] };
    return state.space;
  }
  // إضافة/تعديل عضو: يتطلب أن يكون المنفِّذ (actorId) مالكا. يعيد خطأ موسوما عند المنع.
  function addMember(state, actorId, member) {
    var space = getSpace(state);
    if (!space) return { ok: false, error: 'no_space' };
    if (!canManageMembers(space, actorId)) return { ok: false, error: 'forbidden' };
    var role = ROLES[member.role] ? member.role : 'viewer';
    if (role === 'owner') return { ok: false, error: 'single_owner' };
    var m = { id: member.id || newId(), name: String(member.name || L('عضو', 'Member')).slice(0, 40), role: role };
    space.members.push(m);
    return { ok: true, member: m };
  }
  function setMemberRole(state, actorId, memberId, role) {
    var space = getSpace(state);
    if (!space) return { ok: false, error: 'no_space' };
    if (!canManageMembers(space, actorId)) return { ok: false, error: 'forbidden' };
    if (memberId === space.meId && role !== 'owner') return { ok: false, error: 'owner_self' };
    if (!ROLES[role] || role === 'owner') return { ok: false, error: 'bad_role' };
    var m = (space.members || []).find(function (x) { return x.id === memberId; });
    if (!m) return { ok: false, error: 'not_found' };
    m.role = role;
    return { ok: true, member: m };
  }
  function removeMember(state, actorId, memberId) {
    var space = getSpace(state);
    if (!space) return { ok: false, error: 'no_space' };
    if (!canManageMembers(space, actorId)) return { ok: false, error: 'forbidden' };
    if (memberId === space.meId) return { ok: false, error: 'owner_self' };
    var before = space.members.length;
    space.members = space.members.filter(function (x) { return x.id !== memberId; });
    return { ok: space.members.length < before };
  }
  function leaveSpace(state) { delete state.space; return true; }

  // ---------------------------------------------------------------- النسخ الاحتياطي
  function exportBackup(state) {
    return JSON.stringify({ app: 'mezania', version: VERSION, exported: new Date().toISOString(), state: state }, null, 1);
  }
  function importBackup(json) {
    var o = typeof json === 'string' ? JSON.parse(json) : json;
    var s = o && o.app === 'mezania' ? o.state : o;
    if (!s || !Array.isArray(s.txns) || !s.settings) throw new Error(L('ليس ملف نسخة احتياطية من ميزانيتي', 'Not a Mezania backup file'));
    return migrate(s);
  }

  // ---------------------------------------------------------------- فترات التحليل المرنة
  // فترة التحليل الافتراضية هي دورة الراتب، لكن المستخدم قد يريد أسبوعا أو شهرا ميلاديا أو سنة أو مدى مخصصا.
  var AR_WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function weekdays() { return LANG === 'en' ? EN_WEEKDAYS : AR_WEEKDAYS; }

  // مدى زمني جاهز حول تاريخ: اليوم، الأسبوع (يبدأ السبت)، الشهر الميلادي، السنة، أو دورة الراتب
  function rangeOf(state, kind, anchor) {
    var now = anchor ? new Date(anchor) : new Date();
    var y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
    if (kind === 'day') { var s0 = startOfDay(now); return { kind: kind, start: s0, end: addDays(s0, 1) }; }
    if (kind === 'week') {
      var dow = now.getDay();                 // الأحد 0 ... السبت 6
      var backToSat = (dow + 1) % 7;          // كم يوما نرجع للسبت الماضي
      var ws = addDays(startOfDay(now), -backToSat);
      return { kind: kind, start: ws, end: addDays(ws, 7) };
    }
    if (kind === 'month') return { kind: kind, start: new Date(y, m, 1), end: new Date(y, m + 1, 1) };
    if (kind === 'year') return { kind: kind, start: new Date(y, 0, 1), end: new Date(y + 1, 0, 1) };
    // الافتراضي: دورة الراتب
    var p = periodOf(now, state.settings.salaryDay);
    return { kind: 'period', start: p.start, end: p.end };
  }

  // ملخص لأي مدى: مصروف، دخل، ثابت، عدد الحركات، وتوزيع الفئات مرتبا
  function rangeSummary(state, start, end) {
    useLang(state);
    var base = state.settings.currency;
    start = new Date(start); end = new Date(end);
    var spent = 0, income = 0, fixed = 0, count = 0, cats = {}, subs = {};
    state.txns.forEach(function (t) {
      if (!inRange(t, start, end) || t.internal) return;
      var a = amt(t, base);
      if (t.type !== 'debit') { income += a; return; }
      count++;
      if (t.fixed) { fixed += a; return; }
      spent += a;
      cats[t.category] = (cats[t.category] || 0) + a;
      if (t.sub) { var sk = t.category + ':' + t.sub; subs[sk] = (subs[sk] || 0) + a; }
    });
    var byCategory = Object.keys(cats).map(function (id) {
      return { id: id, name: catName(id), icon: CAT[id] ? CAT[id].icon : '📦', spent: round(cats[id], 3) };
    }).sort(function (a, b) { return b.spent - a.spent; });
    var days = Math.max(1, daysBetween(start, end));
    return {
      currency: base,
      start: start.toISOString(), end: end.toISOString(), days: days,
      spent: round(spent, 3), income: round(income, 3), fixed: round(fixed, 3),
      net: round(income - spent - fixed, 3), count: count,
      dailyAverage: round(spent / days, 3), byCategory: byCategory
    };
  }

  // متوسط الإنفاق لكل يوم من أيام الأسبوع خلال آخر عدة أسابيع، لكشف أيام الصرف العالي
  function weekdayAverages(state, now, weeks) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    weeks = weeks > 0 ? weeks : 8;
    var base = state.settings.currency;
    var since = addDays(startOfDay(now), -(weeks * 7));
    var totals = [0, 0, 0, 0, 0, 0, 0], counts = [0, 0, 0, 0, 0, 0, 0], seen = [0, 0, 0, 0, 0, 0, 0];
    // كم مرة ظهر كل يوم أسبوع في المدى، لحساب المتوسط الصحيح
    for (var dd = new Date(since); dd < startOfDay(addDays(now, 1)); dd = addDays(dd, 1)) seen[dd.getDay()]++;
    state.txns.forEach(function (t) {
      if (!isSpend(t)) return;
      var d = new Date(t.date);
      if (d < since || d >= addDays(startOfDay(now), 1)) return;
      var w = d.getDay();
      totals[w] += amt(t, base); counts[w]++;
    });
    var names = weekdays();
    var out = [];
    for (var i = 0; i < 7; i++) {
      out.push({ day: i, name: names[i], total: round(totals[i], 3), count: counts[i],
        average: round(totals[i] / Math.max(1, seen[i]), 3) });
    }
    return out;
  }

  // ---------------------------------------------------------------- تصدير CSV
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  // كل الحركات (أو ضمن مدى) كنص CSV بترويسة إنجليزية ثابتة تفهمها الجداول، والمبالغ بعملتها وبالعملة الأساسية
  function exportCSV(state, opts) {
    useLang(state);
    opts = opts || {};
    var base = state.settings.currency;
    var start = opts.start ? new Date(opts.start) : null;
    var end = opts.end ? new Date(opts.end) : null;
    var rows = state.txns.filter(function (t) {
      return (!start || new Date(t.date) >= start) && (!end || new Date(t.date) < end);
    }).slice().sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
    var header = ['date', 'type', 'category', 'subcategory', 'merchant', 'amount', 'currency', 'amount_' + base.toLowerCase(), 'note', 'account', 'source', 'fixed'];
    var lines = [header.join(',')];
    rows.forEach(function (t) {
      lines.push([
        new Date(t.date).toISOString().slice(0, 10),
        t.type,
        catName(t.category),
        subName(t.category, t.sub) || '',
        t.merchant || '',
        round(+t.amount, 3),
        t.currency || base,
        round(amt(t, base), 3),
        t.note || '',
        t.account || '',
        t.source || '',
        t.fixed ? '1' : '0'
      ].map(csvCell).join(','));
    });
    return lines.join('\r\n');
  }

  // ---------------------------------------------------------------- واجهة Swift
  // Swift يرسل نصوص JSON ويستقبل نصوص JSON
  function processSms(stateJson, inputJson, nowIso) {
    var state = migrate(stateJson ? JSON.parse(stateJson) : null);
    var input = JSON.parse(inputJson);
    var now = nowIso ? new Date(nowIso) : new Date();
    var r = ingestSms(state, input, now);
    // سجل ما وصل من الاختصار ليتأكد المستخدم أن الأتمتة تعمل
    if (!Array.isArray(state.inbox)) state.inbox = [];
    state.inbox.unshift({ at: now.toISOString(), text: String(input.text || '').slice(0, 220), status: r.status, result: describeResult(state, r) });
    state.inbox = state.inbox.slice(0, 15);
    var changed = true;
    state.rev = (state.rev || 0) + 1;
    return JSON.stringify({
      changed: changed,
      state: state,
      status: r.status,
      reason: r.reason || null,
      txn: r.txn || null,
      message: describeResult(state, r),
      notifications: r.notifications,
      plan: plan(state, now)
    });
  }

  function describeResult(state, r) {
    var base = state.settings.currency;
    useLang(state);
    var reasons = LANG === 'en'
      ? { otp: 'verification code', declined: 'declined transaction', promo: 'promotional message', reminder: 'reminder', balance_only: 'balance-only message', phone_sender: 'sent from a phone number', not_transaction: 'not a transaction', no_amount: 'no amount found', empty: 'empty message' }
      : { otp: 'رمز تحقق', declined: 'عملية مرفوضة', promo: 'رسالة عرض', reminder: 'تذكير', balance_only: 'رسالة رصيد فقط', phone_sender: 'مرسلها رقم هاتف', not_transaction: 'ليست حركة', no_amount: 'لم يُعثر على مبلغ', empty: 'رسالة فارغة' };
    if (r.status === 'ignored') return L('تُجوهلت: ', 'Ignored: ') + (reasons[r.reason] || r.reason);
    if (r.status === 'duplicate') return L('الرسالة مضافة من قبل', 'Message already added');
    var t = r.txn, m = formatMoney(amt(t, base), base), fx = fixedName(state, t);
    if (r.status === 'merged') return L('دُمجت مع حركة ' + m + ' الموجودة', 'Merged with the existing ' + m + ' transaction');
    if (r.status === 'linked') return L('رُبطت بالحركة المسجلة ' + m, 'Linked to the recorded ' + m + ' transaction');
    if (t.category === 'salary' && t.expected) return L('وصل راتبك ' + m + '، وهو الراتب المسجل في الإعدادات فلا يُحسب دخلا إضافيا', 'Salary ' + m + ' arrived: the salary set in Settings, not extra income');
    if (t.fixed) return L('أضيف التزام ثابت ' + m + (fx ? ' (' + fx + ')' : '') + '، ولا يُحسب من المصروفات', 'Added fixed commitment ' + m + (fx ? ' (' + fx + ')' : '') + ', not counted as spending');
    return L('أضيف ' + (t.type === 'debit' ? 'خصم ' : 'إيداع ') + m + (t.merchant ? ' من ' + t.merchant : ''), 'Added ' + (t.type === 'debit' ? 'debit ' : 'credit ') + m + (t.merchant ? ' from ' + t.merchant : ''));
  }

  function planJSON(stateJson, nowIso) {
    var state = migrate(stateJson ? JSON.parse(stateJson) : null);
    return JSON.stringify(plan(state, nowIso ? new Date(nowIso) : new Date()));
  }

  // إضافة سريعة بلغة طبيعية: «قهوة 1.5» → مصروف 1.5 باسم «قهوة» وفئة مخمَّنة.
  // يستعملها الحقل السريع في الواجهة واختصار Siri، بالمنطق نفسه.
  function quickAdd(state, text, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var norm = normalize(text || '').trim();
    var m = norm.match(new RegExp(NUM));
    if (!m) return { status: 'no_amount', notifications: [] };
    var amount = toNumber(m[0]);
    if (!(amount > 0)) return { status: 'no_amount', notifications: [] };
    var name = norm.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
    var r = addTxn(state, { type: 'debit', amount: amount, currency: state.settings.currency,
      merchant: name, category: name ? guessCategory(name, 'debit') : 'other', source: 'manual', date: now.toISOString() }, now);
    return r;
  }
  function quickAddJSON(stateJson, text, nowIso) {
    var state = migrate(stateJson ? JSON.parse(stateJson) : null);
    var now = nowIso ? new Date(nowIso) : new Date();
    var r = quickAdd(state, text, now);
    var ok = r.status === 'added' || r.status === 'linked';
    if (ok) state.rev = (state.rev || 0) + 1;
    var t = r.txn, base = state.settings.currency;
    var message = ok ? L('أضيف ', 'Added ') + formatMoney(amt(t, base), base) + (t.merchant ? L(' — ', ' — ') + t.merchant : '')
      : L('اكتب المبلغ مع الوصف، مثل: قهوة 1.5', 'Type an amount with a name, e.g. coffee 1.5');
    return JSON.stringify({ changed: ok, state: state, status: r.status, txn: t || null,
      message: message, notifications: r.notifications || [], plan: plan(state, now) });
  }

  // ---------------------------------------------------------------- كشف الحساب البنكي
  // يقرأ أسطر الكشف (نص PDF أو CSV) ويطابقها مع حركات التطبيق: مطابقة، ناقصة من التطبيق، أو زائدة فيه.
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
    'يناير': 1, 'فبراير': 2, 'مارس': 3, 'أبريل': 4, 'ابريل': 4, 'مايو': 5, 'يونيو': 6, 'يوليو': 7, 'أغسطس': 8, 'اغسطس': 8, 'سبتمبر': 9, 'أكتوبر': 10, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12 };
  var DATE_RES = [
    { re: /\b(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/, f: function (m) { return [+m[1], +m[2], +m[3]]; } },
    { re: /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})\b/, f: function (m) { return [+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]]; } },
    { re: /\b(\d{1,2})[\s\-\/]?([A-Za-z]{3,4}|[\u0621-\u064A]{4,7})[\s\-\/,]*(\d{4}|\d{2})\b/, f: function (m) {
      var mo = MON[m[2].toLowerCase()]; return mo ? [+m[3] < 100 ? 2000 + +m[3] : +m[3], mo, +m[1]] : null; } }
  ];
  function findStmtDate(line) {
    var best = null;
    DATE_RES.forEach(function (d) {
      var m = line.match(d.re); if (!m) return;
      var ymd = d.f(m); if (!ymd) return;
      if (ymd[1] > 12 && ymd[2] <= 12) ymd = [ymd[0], ymd[2], ymd[1]]; // 2026-25-12 → يوم وشهر مقلوبان
      if (ymd[1] < 1 || ymd[1] > 12 || ymd[2] < 1 || ymd[2] > 31 || ymd[0] < 2000 || ymd[0] > 2100) return;
      if (!best || m.index < best.index) best = { index: m.index, text: m[0], date: new Date(ymd[0], ymd[1] - 1, ymd[2], 12) };
    });
    return best;
  }
  var STMT_SKIP = /opening balance|closing balance|balance (?:b\/?f|c\/?f|brought|carried)|brought forward|carried forward|total|statement (?:date|period)|page \d|الرصيد الافتتاحي|الرصيد الختامي|رصيد افتتاحي|رصيد ختامي|الإجمالي|المجموع|رصيد منقول/i;
  var STMT_CREDIT = /\bcr\b|credit|deposit|salary|refund|reversal|received|transfer from|incoming|inward|إيداع|ايداع|راتب|دائن|وارد|استرداد|مسترد/i;
  var STMT_DEBIT = /\bdr\b|debit|purchase|pos\b|withdraw|atm|payment|paid|charge|fee|transfer to|outward|خصم|مدين|سحب|شراء|دفع|رسوم|صادر/i;

  function parseStatement(raw, opts) {
    opts = opts || {};
    var lines = normalize(raw).split(/\r?\n/).map(function (l) { return l.replace(/\s*[,;\t]\s*/g, function (s) { return /\t|;/.test(s) ? ' | ' : s; }).trim(); }).filter(Boolean);
    var recs = [];
    lines.forEach(function (l) {
      var d = findStmtDate(l);
      if (d && d.index < 25) recs.push({ date: d.date, text: l, extra: 0 });
      else if (recs.length) {
        // سطر تابع للحركة السابقة (وصف طويل، أو خانات المبلغ والرصيد في أسطر مستقلة كما يخرجها PDF أحيانا)
        var last = recs[recs.length - 1], hasNums = amountsIn(l).length > 0;
        if (last.extra < 4 && !STMT_SKIP.test(l) && !(hasNums && amountsIn(last.text).length >= 2)) { last.text += ' ' + l; last.extra++; }
        else last.extra = 9;
      }
    });
    var rows = [];
    recs.forEach(function (r) {
      if (STMT_SKIP.test(r.text)) return;
      var body = r.text, d;
      while ((d = findStmtDate(body))) body = body.slice(0, d.index) + ' ' + body.slice(d.index + d.text.length);
      var nums = amountsIn(body);
      if (!nums.length) return;
      var nz = nums.filter(function (n) { return Math.abs(n.v) > 0.0005; });
      if (!nz.length) return;
      var amount, balance = null;
      if (nz.length >= 2) { balance = nz[nz.length - 1].v; amount = nz[nz.length - 2]; } else amount = nz[0];
      var desc = body;
      nums.forEach(function (n) { desc = desc.replace(n.raw, ' '); });
      desc = desc.replace(/[|,"]/g, ' ').replace(/\b(?:cr|dr)\b/ig, ' ').replace(/[*#xX]{3,}\d*/g, ' ').replace(/\b\d{6,}\b/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-:.]+|[\s\-:.]+$/g, '').slice(0, 60);
      var type = amount.v < 0 || /\bdr\b|-\s*$/i.test(amount.raw) ? 'debit' : /\bcr\b/i.test(amount.raw) ? 'credit' : null;
      rows.push({ date: r.date.toISOString(), desc: desc, amount: round(Math.abs(amount.v), 3), balance: balance, type: type, text: r.text.slice(0, 160) });
    });
    // النوع من تغيّر الرصيد بين الأسطر المتتالية (تصاعديا أو تنازليا)، وإلا من الكلمات
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.type) continue;
      var prev = rows[i - 1], next = rows[i + 1];
      if (r.balance != null && prev && prev.balance != null) {
        if (Math.abs(prev.balance + r.amount - r.balance) < 0.006) { r.type = 'credit'; continue; }
        if (Math.abs(prev.balance - r.amount - r.balance) < 0.006) { r.type = 'debit'; continue; }
      }
      if (r.balance != null && next && next.balance != null) {
        if (Math.abs(next.balance + r.amount - r.balance) < 0.006) { r.type = 'credit'; continue; }
        if (Math.abs(next.balance - r.amount - r.balance) < 0.006) { r.type = 'debit'; continue; }
      }
      var c = r.desc.search(STMT_CREDIT), dd = r.desc.search(STMT_DEBIT);
      r.type = c !== -1 && (dd === -1 || c < dd) ? 'credit' : 'debit';
    }
    return rows.map(function (r, k) { r.id = 'r' + k; delete r.text; return r; });
  }
  function amountsIn(s) {
    var out = [], re = /(-?\s?\d{1,3}(?:,\d{3})+\.\d{2,3}|-?\s?\d+\.\d{2,3})(\s?(?:cr|dr|-)\b)?/ig, m;
    while ((m = re.exec(s))) out.push({ raw: m[0], v: toNumber(m[1].replace(/\s/g, '')) * (/dr|-/i.test(m[2] || '') ? -1 : 1) });
    return out;
  }

  // تشابه الأسماء: كلمات مشتركة وحروف متجاورة، بعد حذف كلمات البنك العامة والأرقام
  var NAME_NOISE = /\b(?:pos|purchase|payment|payments|mobile|transfer|trf|tfr|to|from|ref|txn|card|debit|credit|omr|ro|online|services?|via|using|at|in|the|llc|spc|co|ltd|branch)\b|شراء|تحويل|الى|إلى|من|دفع|عملية|بطاقة|ر\.?ع/gi;
  function nameKey(s) {
    return normalize(String(s || '')).toLowerCase().replace(/[…]/g, ' ').replace(NAME_NOISE, ' ')
      .replace(/[^a-z\u0621-\u064A]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function nameSimilarity(a, b) {
    a = nameKey(a); b = nameKey(b);
    if (!a || !b) return null;
    var la = /[a-z]/.test(a), lb = /[a-z]/.test(b), ara = /[\u0621-\u064A]/.test(a), arb = /[\u0621-\u064A]/.test(b);
    if ((la && !ara && arb && !lb) || (ara && !la && lb && !arb)) return null; // عربي مقابل إنجليزي: لا حكم
    if (a === b || a.indexOf(b) !== -1 || b.indexOf(a) !== -1) return 1;
    var ta = a.split(' '), tb = b.split(' ');
    var common = ta.filter(function (w) { return w.length > 2 && tb.some(function (v) { return v === w || (v.length > 3 && w.length > 3 && (v.indexOf(w) === 0 || w.indexOf(v) === 0)); }); }).length;
    var tok = common / Math.min(ta.length, tb.length);
    function grams(s) { var g = {}; s = s.replace(/ /g, ''); for (var i = 0; i < s.length - 1; i++) g[s.substr(i, 2)] = (g[s.substr(i, 2)] || 0) + 1; return g; }
    var ga = grams(a), gb = grams(b), inter = 0, na = 0, nb = 0;
    Object.keys(ga).forEach(function (k) { na += ga[k]; if (gb[k]) inter += Math.min(ga[k], gb[k]); });
    Object.keys(gb).forEach(function (k) { nb += gb[k]; });
    var dice = na + nb ? 2 * inter / (na + nb) : 0;
    return Math.max(tok, dice);
  }
  // درجة تشابه حركة الكشف مع حركة التطبيق: المبلغ أولا ثم الوقت ثم الاسم ثم النوع
  function matchScore(row, t, base) {
    var a = amt(t, base), diff = Math.abs(a - row.amount);
    var amountS = diff < 0.0055 ? 1 : (diff <= 0.1 || diff / Math.max(a, row.amount) <= 0.02) ? 0.6 : 0;
    if (!amountS) return 0;
    var days = Math.abs(new Date(t.date) - new Date(row.date)) / DAY;
    var dateS = days <= 1.5 ? 1 : days <= 3.5 ? 0.8 : days <= 7.5 ? 0.5 : 0;
    if (!dateS) return 0;
    var sim = nameSimilarity(row.desc, (t.merchant || '') + ' ' + (t.note || ''));
    var typeS = t.type === row.type ? 1 : 0.4; // قد يخطئ الكشف في تمييز الخصم من الإيداع
    return amountS * 0.45 + dateS * 0.25 + typeS * 0.1 + (sim == null ? 0.5 : sim) * 0.2;
  }
  var MATCH_SURE = 0.72, MATCH_MAYBE = 0.5;

  function reconcile(state, rows, opts) {
    opts = opts || {};
    var base = state.settings.currency, acc = opts.accountId || '';
    if (!rows.length) return { matched: [], similar: [], missing: [], extra: [], from: null, to: null };
    var times = rows.map(function (r) { return +new Date(r.date); });
    var from = startOfDay(new Date(Math.min.apply(null, times))), to = addDays(startOfDay(new Date(Math.max.apply(null, times))), 1);
    var pool = state.txns.filter(function (t) {
      var d = new Date(t.date);
      return d >= addDays(from, -8) && d < addDays(to, 8) && t.source !== 'transfer' && (!acc || !t.accountId || t.accountId === acc) &&
        !(acc && (accountById(state, t.accountId) || {}).type === 'cash');
    });
    // كل الأزواج المحتملة، ثم الأعلى درجة أولا: كل حركة تطابق سطرا واحدا فقط
    var pairs = [];
    rows.forEach(function (r) { pool.forEach(function (t) { var s = matchScore(r, t, base); if (s >= MATCH_MAYBE) pairs.push({ r: r, t: t, s: s }); }); });
    pairs.sort(function (x, y) { return y.s - x.s || Math.abs(new Date(x.t.date) - new Date(x.r.date)) - Math.abs(new Date(y.t.date) - new Date(y.r.date)); });
    var usedT = {}, usedR = {}, matched = [], similar = [];
    pairs.forEach(function (p) {
      if (usedT[p.t.id] || usedR[p.r.id]) return;
      usedT[p.t.id] = usedR[p.r.id] = true;
      (p.s >= MATCH_SURE ? matched : similar).push({ row: p.r, txn: p.t, score: round(p.s, 2) });
    });
    var missing = rows.filter(function (r) { return !usedR[r.id]; });
    var extra = pool.filter(function (t) { var d = new Date(t.date); return !usedT[t.id] && d >= from && d < to; }).map(function (t) {
      // حركة زائدة تشبه حركة أخرى مطابقة: غالبا مكررة
      var twin = matched.concat(similar).find(function (m) { return m.txn.type === t.type && Math.abs(amt(m.txn, base) - amt(t, base)) < 0.0055 && Math.abs(new Date(m.txn.date) - new Date(t.date)) <= 3 * DAY; });
      return twin ? Object.assign({}, t, { dupOf: twin.txn.id }) : t;
    });
    return { matched: matched, similar: similar, missing: missing, extra: extra, from: from.toISOString(), to: to.toISOString() };
  }

  function importStatementRows(state, rows, opts) {
    useLang(state);
    opts = opts || {};
    var n = 0, base = state.settings.currency;
    rows.forEach(function (r) {
      // حماية من الاستيراد مرتين: إن وُجدت حركة شبه مؤكدة التطابق لا تُضاف
      if (!opts.force && state.txns.some(function (t) { return matchScore(r, t, base) >= MATCH_SURE; })) return;
      var t = makeTxn(state, { type: r.type, amount: r.amount, merchant: r.desc, date: r.date, source: 'statement', accountId: opts.accountId, raw: r.desc });
      if (!(t.amount > 0)) return;
      state.txns.push(t); n++;
    });
    sortTxns(state);
    return n;
  }

  // ---------------------------------------------------------------- الطلبات وعربة التسوق
  // الطلبات: أغراض تنوي شراءها مع علامة «تم». العربة: ما في السلة الآن بالباركود والسعر والكمية،
  // لتدقق الإجمالي قبل المحاسبة. الأسعار تُحفظ لكل باركود ليُعرف المنتج إذا مسحته مرة أخرى.
  function cleanName(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 60); }
  function posQty(q) { q = Math.floor(+q); return q > 0 ? Math.min(q, 999) : 1; }
  function addShopItem(state, p) {
    var name = cleanName(p && p.name);
    if (!name) return null;
    var it = { id: newId(), name: name, qty: posQty(p.qty), done: false, at: new Date().toISOString() };
    state.shopping.push(it);
    return it;
  }
  function updateShopItem(state, id, patch) {
    var it = state.shopping.find(function (x) { return x.id === id; });
    if (!it) return null;
    if (patch.name !== undefined && cleanName(patch.name)) it.name = cleanName(patch.name);
    if (patch.qty !== undefined) it.qty = posQty(patch.qty);
    if (patch.done !== undefined) it.done = !!patch.done;
    return it;
  }
  function toggleShopItem(state, id) {
    var it = state.shopping.find(function (x) { return x.id === id; });
    if (it) it.done = !it.done;
    return it || null;
  }
  function deleteShopItem(state, id) { state.shopping = state.shopping.filter(function (x) { return x.id !== id; }); }
  function clearDoneShop(state) { state.shopping = state.shopping.filter(function (x) { return !x.done; }); }

  function product(state, barcode) { return barcode && state.products[barcode] || null; }
  function cartAdd(state, p) {
    var barcode = String(p.barcode || '').replace(/\s+/g, '').slice(0, 40);
    var known = product(state, barcode);
    var price = +p.price > 0 ? round(+p.price, 3) : known ? known.price : 0;
    var name = cleanName(p.name) || (known && known.name) || (barcode ? L('منتج ', 'Item ') + barcode.slice(-4) : L('منتج', 'Item'));
    var qty = posQty(p.qty);
    var it = barcode && state.cart.items.find(function (x) { return x.barcode === barcode && Math.abs(x.price - price) < 0.0005; });
    if (it) { it.qty = Math.min(999, it.qty + qty); if (cleanName(p.name)) it.name = name; }
    else { it = { id: newId(), barcode: barcode, name: name, price: price, qty: qty }; state.cart.items.push(it); }
    if (barcode) state.products[barcode] = { name: it.name, price: it.price, at: new Date().toISOString() };
    return it;
  }
  function cartUpdate(state, id, patch) {
    var it = state.cart.items.find(function (x) { return x.id === id; });
    if (!it) return null;
    if (patch.name !== undefined && cleanName(patch.name)) it.name = cleanName(patch.name);
    if (patch.price !== undefined && +patch.price >= 0) it.price = round(+patch.price, 3);
    if (patch.qty !== undefined) it.qty = posQty(patch.qty);
    if (it.barcode) state.products[it.barcode] = { name: it.name, price: it.price, at: new Date().toISOString() };
    return it;
  }
  function cartRemove(state, id) { state.cart.items = state.cart.items.filter(function (x) { return x.id !== id; }); }
  function cartClear(state) { state.cart.items = []; }
  function cartTotals(state) {
    var total = 0, count = 0;
    state.cart.items.forEach(function (x) { total += x.price * x.qty; count += x.qty; });
    return { total: round(total, 3), count: count, lines: state.cart.items.length };
  }
  // «تم الدفع»: يسجل الإجمالي مصروفا واحدا، ويضع «تم» على الطلبات التي في العربة، ويفرّغ العربة
  function cartCheckout(state, p, now) {
    useLang(state);
    p = p || {};
    var t = cartTotals(state);
    if (!(t.total > 0)) return { status: 'empty' };
    var names = state.cart.items.map(function (x) { return x.name.toLowerCase(); });
    var note = state.cart.items.map(function (x) { return x.name + (x.qty > 1 ? ' ×' + x.qty : ''); }).join('، ').slice(0, 400);
    var r = addTxn(state, { type: 'debit', amount: t.total, category: p.category || 'groceries',
      merchant: cleanName(p.merchant) || L('مشتريات', 'Shopping'), note: note, accountId: p.accountId, source: 'cart' }, now);
    var ticked = 0;
    state.shopping.forEach(function (s) {
      var n = s.name.toLowerCase();
      if (!s.done && names.some(function (c) { return c.indexOf(n) !== -1 || n.indexOf(c) !== -1; })) { s.done = true; ticked++; }
    });
    cartClear(state);
    return { status: r.status, txn: r.txn, total: t.total, ticked: ticked, notifications: r.notifications || [] };
  }
  // سعر الرف من نص الكاميرا: الرقم الأكبر خطا، بثلاث خانات عشرية أو اثنتين
  function shelfPrice(pieces) {
    var best = null;
    (pieces || []).forEach(function (p) {
      var txt = normalize(String(p.text || ''));
      var re = /(\d{1,4})[.,](\d{3}|\d{2})(?!\d)/g, m;
      while ((m = re.exec(txt))) {
        var v = +(m[1] + '.' + m[2]);
        if (!(v > 0) || v > 5000) continue;
        var score = (+p.h || 1) * (m[2].length === 3 ? 1.2 : 1) * (/omr|ر\.?ع|ريال|rial/i.test(txt) ? 1.3 : 1);
        if (!best || score > best.score) best = { value: v, score: score };
      }
    });
    return best ? best.value : null;
  }

  // ---------------------------------------------------------------- سؤال الذكاء الاصطناعي (على الجهاز)
  // ملخص قصير يناسب نموذج Apple المدمج: بلا أرقام حسابات ولا نص رسائل
  function scrub(s) {
    return String(s || '').replace(/\d[\d\sX*#x-]{3,}\d/g, '…').replace(/[\r\n|]+/g, ' ').trim().slice(0, 30);
  }
  function aiContext(state, now) {
    useLang(state);
    now = now ? new Date(now) : new Date();
    var st = state.settings, base = st.currency, r = function (x) { return round(x || 0, 3); };
    var s = summary(state, now);
    var prev = previousPeriods(state, now, 1)[0];
    var prevCats = prev ? periodTotals(state, prev).cats : {};
    var lines = [];
    lines.push('Today ' + dayKey(now) + '. Currency ' + base + '. Salary ' + r(st.income) + ' on day ' + st.salaryDay + '.');
    lines.push('This period ' + s.period.start.slice(0, 10) + ' to ' + s.period.end.slice(0, 10) + ', day ' + (s.period.dayIndex + 1) + ' of ' + s.period.days +
      ': budget ' + r(s.budget) + ', spent ' + r(s.spent) + ', remaining ' + r(s.remaining) + ', today spent ' + r(s.todaySpent) + ', daily limit ' + r(s.dailyLimit) + '.');
    lines.push('By category this period (spent / last period / limit):');
    var ids = {};
    s.byCategory.forEach(function (c) { ids[c.id] = 1; });
    Object.keys(prevCats).forEach(function (k) { if (CAT[k] && CAT[k].type === 'debit' && k !== 'fixed') ids[k] = 1; });
    Object.keys(ids).forEach(function (k) {
      var c = s.byCategory.find(function (x) { return x.id === k; });
      lines.push('- ' + catName(k) + ': ' + r(c ? c.spent : 0) + ' / ' + r(prevCats[k]) + (c && c.limit ? ' / ' + r(c.limit) : ''));
    });
    if (st.fixed.length) lines.push('Fixed commitments (planned, not overspending): ' + st.fixed.slice(0, 8).map(function (f) { return scrub(f.name) + ' ' + r(+f.amount); }).join(', ') + '.');
    lines.push('Last months spent: ' + s.history.map(function (h) { return h.label + ' ' + r(h.spent); }).join(', ') + '.');
    var from = addDays(startOfDay(now), -90), m = {};
    state.txns.forEach(function (t) {
      if (!isSpend(t) || new Date(t.date) < from) return;
      var k = scrub(t.merchant) || catName(t.category);
      m[k] = m[k] || { n: 0, a: 0, c: t.category }; m[k].n++; m[k].a += amt(t, base);
    });
    var top = Object.keys(m).sort(function (a, b) { return m[b].a - m[a].a; }).slice(0, 10);
    if (top.length) lines.push('Top places, last 90 days (total, times): ' + top.map(function (k) { return k + ' ' + r(m[k].a) + ' x' + m[k].n; }).join('; ') + '.');
    var recent = state.txns.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 12);
    if (recent.length) lines.push('Latest: ' + recent.map(function (t) {
      return t.date.slice(5, 10) + ' ' + (t.type === 'credit' ? '+' : '-') + r(amt(t, base)) + ' ' + (scrub(t.merchant) || catName(t.category));
    }).join('; ') + '.');
    return lines.join('\n');
  }
  function aiInstructions(state, now) {
    var ar = (state.settings.lang || 'ar') !== 'en';
    return 'You are the budgeting assistant in the app Mezania. Answer questions about the user\'s own spending using only the data below. ' +
      (ar ? 'Always reply in Arabic. ' : 'Reply in English. ') +
      'Be short: a direct answer, then up to 3 bullet points with numbers in ' + state.settings.currency + '. ' +
      'If the data cannot answer, say so. No investment advice.\n\nDATA:\n' + aiContext(state, now);
  }

  function receiptJSON(text, base) { return JSON.stringify(parseReceipt(text, { base: base || 'OMR' })); }

  return {
    VERSION: VERSION, CURRENCIES: CURRENCIES, CATEGORIES: CATEGORIES, CAT: CAT, AR_MONTHS: AR_MONTHS, EN_MONTHS: EN_MONTHS, months: months, setLang: setLang, L: L, curShort: curShort, curName: curName, everyName: everyName,
    convert: convert, formatMoney: formatMoney, round: round, normalize: normalize,
    detectBank: detectBank, bankName: bankName, confirmTxn: confirmTxn, reviewReasons: reviewReasons, merchantKey: merchantKey,
    parseSms: parseSms, parseReceipt: parseReceipt, makeStabilizer: makeStabilizer, guessCategory: guessCategory, guessSub: guessSub, subName: subName,
    periodOf: periodOf, dayKey: dayKey, startOfDay: startOfDay, addDays: addDays,
    defaultState: defaultState, migrate: migrate, addTxn: addTxn, updateTxn: updateTxn, deleteTxn: deleteTxn,
    ingestSms: ingestSms, summary: summary, health: health, insights: insights, recurring: recurring,
    suggestLimits: suggestLimits, plan: plan, thresholdNotifications: thresholdNotifications,
    EVERY: EVERY, fixedStatus: fixedStatus, monthlyShare: monthlyShare,
    addGoal: addGoal, updateGoal: updateGoal, deleteGoal: deleteGoal,
    ACCOUNT_TYPES: ACCOUNT_TYPES, accountTypeName: accountTypeName, addAccount: addAccount, updateAccount: updateAccount, deleteAccount: deleteAccount,
    accountById: accountById, defaultAccountId: defaultAccountId, accountBalances: accountBalances, addTransfer: addTransfer, deleteTransfer: deleteTransfer,
    subPresets: subPresets, addSub: addSub, updateSub: updateSub, deleteSub: deleteSub, subscriptionsSummary: subscriptionsSummary,
    ROLES: ROLES, roleName: roleName, getSpace: getSpace, memberRole: memberRole, canEdit: canEdit, canManageMembers: canManageMembers,
    createSpace: createSpace, addMember: addMember, setMemberRole: setMemberRole, removeMember: removeMember, leaveSpace: leaveSpace,
    budgetPlan: budgetPlan, addFixed: addFixed, updateFixed: updateFixed, deleteFixed: deleteFixed, matchFixed: matchFixed, isSpend: isSpend,
    exportBackup: exportBackup, importBackup: importBackup, amt: amt, catName: catName,
    rangeOf: rangeOf, rangeSummary: rangeSummary, weekdayAverages: weekdayAverages, weekdays: weekdays, exportCSV: exportCSV,
    processSms: processSms, planJSON: planJSON, receiptJSON: receiptJSON, describeResult: describeResult,
    quickAdd: quickAdd, quickAddJSON: quickAddJSON, aiContext: aiContext, aiInstructions: aiInstructions,
    addShopItem: addShopItem, updateShopItem: updateShopItem, toggleShopItem: toggleShopItem, deleteShopItem: deleteShopItem, clearDoneShop: clearDoneShop,
    product: product, cartAdd: cartAdd, cartUpdate: cartUpdate, cartRemove: cartRemove, cartClear: cartClear, cartTotals: cartTotals, cartCheckout: cartCheckout, shelfPrice: shelfPrice,
    parseStatement: parseStatement, reconcile: reconcile, importStatementRows: importStatementRows, nameSimilarity: nameSimilarity, matchScore: matchScore
  };
});
