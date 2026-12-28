'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');

const NOW = new Date(2026, 11, 15, 12, 0); // 15 ديسمبر 2026 ظهرا
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).toISOString();

function fresh(settings = {}) {
  const s = C.defaultState();
  Object.assign(s.settings, { budget: 500, income: 800, salaryDay: 1 }, settings);
  return s;
}

// ------------------------------------------------------------ رسائل البنك
test('خصم بالإنجليزية مع الرصيد والمتجر والحساب', () => {
  const p = C.parseSms('Your a/c XXXX4521 has been debited with OMR 12.500 at LULU HYPERMARKET on 14/12/26. Avl Bal OMR 1,234.750', 'BankMuscat');
  assert.equal(p.kind, 'txn');
  assert.equal(p.type, 'debit');
  assert.equal(p.amount, 12.5);
  assert.equal(p.currency, 'OMR');
  assert.equal(p.merchant, 'LULU HYPERMARKET');
  assert.equal(p.account, '4521');
  assert.equal(p.balance, 1234.75);
});

test('الرصيد قبل المبلغ لا يُخلط بالمبلغ', () => {
  const p = C.parseSms('Available balance OMR 300.000. Purchase of OMR 4.200 at STARBUCKS', 'NBO');
  assert.equal(p.amount, 4.2);
  assert.equal(p.balance, 300);
  assert.equal(p.merchant, 'STARBUCKS');
});

test('خصم بالعربية بالأرقام الهندية', () => {
  const p = C.parseSms('تم خصم مبلغ ٨٫٧٥٠ ر.ع من حسابك رقم ***7788 لدى طلبات بتاريخ 2026/12/14. الرصيد المتاح 540.120 ر.ع', 'BankDhofar');
  assert.equal(p.kind, 'txn');
  assert.equal(p.type, 'debit');
  assert.equal(p.amount, 8.75);
  assert.equal(p.currency, 'OMR');
  assert.equal(p.merchant, 'طلبات');
  assert.equal(p.account, '7788');
  assert.equal(p.balance, 540.12);
});

test('إيداع راتب', () => {
  const p = C.parseSms('تم إيداع راتب بمبلغ 850.000 ريال عماني في حسابك 4521. رصيدك 1,500.000', 'Sohar');
  assert.equal(p.type, 'credit');
  assert.equal(p.amount, 850);
  assert.equal(p.balance, 1500);
});

test('عملة أجنبية', () => {
  const p = C.parseSms('Card ending 1122 was used for USD 25.99 at AMAZON.COM on 13-12-2026', 'Ahli');
  assert.equal(p.type, 'debit');
  assert.equal(p.amount, 25.99);
  assert.equal(p.currency, 'USD');
  assert.equal(p.account, '1122');
});

test('بطاقة ائتمانية لا تُفهم إيداعا', () => {
  const p = C.parseSms('Your credit card XX9090 purchase AED 120.00 at NOON', 'ADCB');
  assert.equal(p.type, 'debit');
  assert.equal(p.currency, 'AED');
});

test('تُستبعد الرسائل غير الحركية', () => {
  const cases = [
    ['Your OTP is 445566 for purchase of OMR 10.000 at XYZ', 'otp'],
    ['رمز التحقق الخاص بك 1234', 'otp'],
    ['Transaction of OMR 50.000 at ABC was declined due to insufficient funds', 'declined'],
    ['Get 20% off on all purchases this weekend! Offer valid till Friday', 'promo'],
    ['Reminder: your credit card payment of OMR 120.000 is due on 20/12', 'reminder'],
    ['Your available balance is OMR 345.600', 'balance_only'],
    ['مرحبا، كيف حالك؟', 'not_transaction']
  ];
  for (const [text, reason] of cases) {
    const p = C.parseSms(text, 'Bank');
    assert.equal(p.kind, 'ignore', text);
    assert.equal(p.reason, reason, text);
  }
});

test('تُتجاهل رسائل أرقام الهواتف الكاملة', () => {
  const p = C.parseSms('debited OMR 5.000 at shop', '+96899123456');
  assert.equal(p.reason, 'phone_sender');
  assert.equal(C.parseSms('debited OMR 5.000 at shop', '90444').kind, 'txn');
});

// ------------------------------------------------------------ الإدخال والدمج والربط
test('إضافة رسالة وتصنيفها وتنبيهها', () => {
  const s = fresh(); s.settings.notify.txn = true;
  const r = C.ingestSms(s, { text: 'Purchase of OMR 6.300 at KFC MUSCAT', sender: 'Bank', receivedAt: at(15, 11) }, NOW);
  assert.equal(r.status, 'added');
  assert.equal(r.txn.category, 'food');
  assert.equal(r.txn.source, 'sms');
  assert.ok(r.notifications[0].title.includes('6.300'));
});

test('الرسالة نفسها مرتين لا تُضاف مرتين', () => {
  const s = fresh();
  const m = { text: 'Purchase of OMR 6.300 at KFC', sender: 'Bank', receivedAt: at(15, 11) };
  C.ingestSms(s, m, NOW);
  assert.equal(C.ingestSms(s, m, NOW).status, 'duplicate');
  assert.equal(s.txns.length, 1);
});

test('رسالة البطاقة ورسالة الحساب لعملية واحدة تُدمجان', () => {
  const s = fresh();
  C.ingestSms(s, { text: 'Card XX1122 used for OMR 15.000 at CARREFOUR', sender: 'B', receivedAt: at(15, 10, 0) }, NOW);
  const r = C.ingestSms(s, { text: 'A/c XXXX4521 debited OMR 15.000. Avl Bal OMR 200.000', sender: 'B', receivedAt: at(15, 10, 3) }, NOW);
  assert.equal(r.status, 'merged');
  assert.equal(s.txns.length, 1);
  assert.equal(s.txns[0].merchant, 'CARREFOUR');
  assert.equal(s.txns[0].balance, 200);
});

test('رسالة تُربط بفاتورة سابقة بالمبلغ نفسه', () => {
  const s = fresh();
  C.addTxn(s, { type: 'debit', amount: 9.45, merchant: 'Lulu', category: 'groceries', source: 'receipt', date: at(15, 9) }, NOW);
  const r = C.ingestSms(s, { text: 'debited OMR 9.450 at LULU HYPER', sender: 'B', receivedAt: at(15, 9, 5) }, NOW);
  assert.equal(r.status, 'linked');
  assert.equal(s.txns.length, 1);
  assert.equal(s.txns[0].linked, true);
});

test('إدخال يدوي يُربط برسالة سابقة', () => {
  const s = fresh();
  C.ingestSms(s, { text: 'debited OMR 3.000 at X', sender: 'B', receivedAt: at(14) }, NOW);
  const r = C.addTxn(s, { type: 'debit', amount: 3, merchant: 'مغسلة', category: 'other', date: at(14, 13) }, NOW);
  assert.equal(r.status, 'linked');
  assert.equal(s.txns.length, 1);
  assert.equal(s.txns[0].merchant, 'مغسلة');
});

test('يتذكر فئة كل متجر', () => {
  const s = fresh();
  C.addTxn(s, { type: 'debit', amount: 2, merchant: 'Al Fair', category: 'groceries', date: at(10) }, NOW);
  const r = C.addTxn(s, { type: 'debit', amount: 4, merchant: 'AL FAIR', date: at(12) }, NOW);
  assert.equal(r.txn.category, 'groceries');
});

test('العملات الأجنبية تُحوَّل إلى عملة المستخدم', () => {
  const s = fresh();
  C.ingestSms(s, { text: 'purchase USD 100.00 at AMAZON', sender: 'B', receivedAt: at(15, 8) }, NOW);
  const sum = C.summary(s, NOW);
  assert.ok(Math.abs(sum.spent - 38.45) < 0.001);
});

// ------------------------------------------------------------ الفترة والحساب
test('بداية الشهر من يوم الراتب', () => {
  let p = C.periodOf(new Date(2026, 11, 20), 25);
  assert.equal(p.start.getMonth(), 10);
  assert.equal(p.start.getDate(), 25);
  assert.equal(p.end.getMonth(), 11);
  assert.equal(p.end.getDate(), 25);
  p = C.periodOf(new Date(2026, 1, 28), 31); // فبراير
  assert.equal(p.start.getDate(), 28);
  assert.equal(p.start.getMonth(), 1);
});

test('حد الصرف اليومي لا ينقص بالصرف داخل اليوم نفسه', () => {
  const s = fresh({ budget: 310 }); // ديسمبر 31 يوما
  C.addTxn(s, { type: 'debit', amount: 140, date: at(5) }, NOW);
  const before = C.summary(s, NOW).dailyLimit;
  C.addTxn(s, { type: 'debit', amount: 5, date: at(15, 10) }, NOW);
  const after = C.summary(s, NOW);
  assert.equal(after.dailyLimit, before);
  assert.ok(Math.abs(before - 170 / 17) < 1e-9); // 17 يوما متبقيا من 15 إلى 31
  assert.ok(Math.abs(after.todayLeft - (before - 5)) < 1e-9);
});

test('الملخص والمؤشرات الدائرية والتراكمي', () => {
  const s = fresh();
  C.addTxn(s, { type: 'debit', amount: 100, category: 'food', date: at(3) }, NOW);
  C.addTxn(s, { type: 'debit', amount: 50, category: 'bills', date: at(10) }, NOW);
  C.addTxn(s, { type: 'credit', amount: 800, category: 'salary', date: at(1) }, NOW);
  const sum = C.summary(s, NOW);
  assert.equal(sum.spent, 150);
  assert.equal(sum.remaining, 350);
  assert.equal(sum.rings.budgetUsed, 0.3);
  assert.equal(sum.byCategory[0].id, 'food');
  assert.equal(sum.cumulative.length, 31);
  assert.equal(sum.cumulative[14].actual, 150);
  assert.equal(sum.cumulative[15].actual, null);
  assert.equal(sum.history.length, 6);
});

test('عداد الصحة: ممتاز عند الالتزام، وينخفض عند التجاوز', () => {
  const good = fresh();
  C.addTxn(good, { type: 'debit', amount: 100, date: at(5) }, NOW);
  assert.ok(C.summary(good, NOW).health.score >= 90);
  const bad = fresh();
  C.addTxn(bad, { type: 'debit', amount: 600, date: at(5) }, NOW);
  const h = C.summary(bad, NOW).health;
  assert.ok(h.score < 40, String(h.score));
  assert.ok(h.reasons.includes('تجاوزت الميزانية'));
  assert.equal(C.summary(C.defaultState(), NOW).health.score, null);
});

// ------------------------------------------------------------ التنبيهات
test('تنبيه 80٪ و100٪ مرة واحدة لكل فترة', () => {
  const s = fresh({ limits: { food: 50 } });
  let r = C.addTxn(s, { type: 'debit', amount: 41, category: 'food', date: at(15, 9) }, NOW);
  assert.deepEqual(r.notifications.map(n => n.title), ['بلغت 80٪ من حد مطاعم ومقاهٍ']);
  r = C.addTxn(s, { type: 'debit', amount: 2, category: 'food', date: at(15, 10) }, NOW);
  assert.equal(r.notifications.length, 0);
  r = C.addTxn(s, { type: 'debit', amount: 360, category: 'other', date: at(15, 11) }, NOW);
  const titles = r.notifications.map(n => n.title);
  assert.ok(titles.includes('بلغت 80٪ من الميزانية'));
  r = C.addTxn(s, { type: 'debit', amount: 200, category: 'food', date: at(15, 11) }, NOW);
  const t2 = r.notifications.map(n => n.title);
  assert.ok(t2.includes('تجاوزت الميزانية'));
  assert.ok(t2.includes('تجاوزت حد مطاعم ومقاهٍ'));
});

test('جدول التنبيهات للساعات الأربع والعشرين القادمة فقط', () => {
  const s = fresh(); Object.assign(s.settings.notify, { insight: true, evening: true });
  C.addTxn(s, { type: 'debit', amount: 20, date: at(15, 10) }, NOW);
  const p = C.plan(s, NOW); // الثلاثاء 15 ديسمبر ظهرا
  const ids = p.map(x => x.id);
  assert.ok(ids.includes('plan-insight-2026-12-15'));
  assert.ok(ids.includes('plan-evening-2026-12-15'));
  assert.ok(ids.includes('plan-morning-2026-12-16'));
  assert.ok(!ids.includes('plan-morning-2026-12-15')); // مضى وقته
  p.forEach(x => {
    const t = new Date(x.at);
    assert.ok(t > NOW && t - NOW <= 86400000);
  });
  const sat = C.plan(s, new Date(2026, 11, 19, 12));
  assert.ok(sat.some(x => x.id === 'plan-weekly-2026-12-19'));
});

// ------------------------------------------------------------ المقترحات
test('المدفوعات المتكررة وتنبيهها قبل يومين', () => {
  const s = fresh();
  for (const m of [8, 9, 10]) C.addTxn(s, { type: 'debit', amount: 4.99, merchant: 'NETFLIX.COM', date: new Date(2026, m, 17, 9).toISOString() }, NOW);
  // البقالة الشهرية ليست اشتراكا، ولا متجر يتكرر أكثر من مرة في الشهر
  for (const m of [8, 9, 10]) C.addTxn(s, { type: 'debit', amount: 480, merchant: 'LULU', category: 'groceries', date: new Date(2026, m, 9).toISOString() }, NOW);
  for (const m of [8, 9, 10]) for (const d of [3, 20]) C.addTxn(s, { type: 'debit', amount: 2, merchant: 'KIOSK', category: 'other', date: new Date(2026, m, d).toISOString() }, NOW);
  const rec = C.recurring(s, NOW);
  assert.equal(rec.length, 1);
  assert.equal(rec[0].merchant, 'NETFLIX.COM');
  assert.equal(rec[0].dayOfMonth, 17);
  assert.equal(new Date(rec[0].nextDue).getDate(), 17);
  const p = C.plan(s, new Date(2026, 11, 15, 8));
  assert.ok(p.some(x => x.id.startsWith('plan-rec-')));
});

test('المقترحات: السرعة والتكرار والمطاعم والمشتريات الصغيرة', () => {
  const s = fresh({ budget: 300 });
  C.addTxn(s, { type: 'debit', amount: 200, category: 'shopping', merchant: 'Mall', date: at(5) }, NOW);
  for (let i = 0; i < 9; i++) C.addTxn(s, { type: 'debit', amount: 3 + i * 0.1, category: 'food', merchant: 'Cafe ' + i, date: at(6 + i, 13) }, NOW);
  for (let i = 0; i < 20; i++) C.addTxn(s, { type: 'debit', amount: 1.5, merchant: 'kiosk' + i, category: 'other', date: at(1 + (i % 14), 8) }, NOW);
  s.txns.push({ id: 'zz1', type: 'debit', amount: 7, currency: 'OMR', category: 'other', merchant: 'SHELL', date: at(15, 9, 0), source: 'sms' });
  s.txns.push({ id: 'zz2', type: 'debit', amount: 7, currency: 'OMR', category: 'other', merchant: 'SHELL', date: at(15, 9, 10), source: 'sms' });
  const ids = C.insights(s, NOW).map(i => i.id);
  assert.ok(ids.includes('pace'), ids.join());
  assert.ok(ids.includes('food'), ids.join());
  assert.ok(ids.includes('small'), ids.join());
  assert.ok(ids.some(i => i.startsWith('dup-')), ids.join());
});

test('ارتفاع فئة عن متوسطها', () => {
  const s = fresh();
  for (const m of [8, 9, 10]) C.addTxn(s, { type: 'debit', amount: 30, category: 'fun', date: new Date(2026, m, 5).toISOString() }, NOW);
  C.addTxn(s, { type: 'debit', amount: 70, category: 'fun', date: at(5) }, NOW);
  assert.ok(C.insights(s, NOW).some(i => i.id === 'spike-fun'));
});

test('اقتراح حدود الفئات من الصرف الفعلي', () => {
  const s = fresh();
  for (const m of [8, 9, 10]) {
    C.addTxn(s, { type: 'debit', amount: 95, category: 'groceries', date: new Date(2026, m, 5).toISOString() }, NOW);
    C.addTxn(s, { type: 'debit', amount: 12, category: 'fun', date: new Date(2026, m, 6).toISOString() }, NOW);
  }
  const l = C.suggestLimits(s, NOW);
  assert.equal(l.groceries, 100);
  assert.equal(l.fun, 13);
});

// ------------------------------------------------------------ الفواتير
test('قراءة إجمالي الفاتورة مع تجاهل المجموع الفرعي والضريبة', () => {
  const r = C.parseReceipt([
    'LULU HYPERMARKET', 'Bausher, Muscat', 'TAX INVOICE', 'Date: 14/12/2026 18:22',
    'MILK 1L        0.650', 'BREAD          0.300', 'Sub Total      9.000', 'VAT 5%         0.450',
    'TOTAL          9.450', 'CASH          10.000', 'CHANGE         0.550'
  ].join('\n'));
  assert.equal(r.total, 9.45);
  assert.equal(r.merchant, 'LULU HYPERMARKET');
  assert.equal(new Date(r.date).getDate(), 14);
  assert.equal(new Date(r.date).getMonth(), 11);
});

test('الإجمالي في السطر التالي والإجمالي النهائي أولى', () => {
  const r = C.parseReceipt('Cafe Nero\nTotal\n4.200\nGrand Total OMR 4.410\nThank you');
  assert.equal(r.total, 4.41);
  assert.equal(r.currency, 'OMR');
});

test('تثبيت الإجمالي بعد ثلاث قراءات متتالية', () => {
  const st = C.makeStabilizer(3);
  assert.equal(st.push(9.45), null);
  assert.equal(st.push(9.46), null);
  assert.equal(st.push(9.45), null);
  assert.equal(st.push(9.45), null);
  assert.equal(st.push(9.45), 9.45);
});

// ------------------------------------------------------------ النسخ الاحتياطي وواجهة Swift
test('النسخة الاحتياطية تُستعاد كما هي', () => {
  const s = fresh();
  C.addTxn(s, { type: 'debit', amount: 5, date: at(3) }, NOW);
  C.addGoal(s, { name: 'سفر', target: 600 });
  const back = C.importBackup(C.exportBackup(s));
  assert.equal(back.txns.length, 1);
  assert.equal(back.goals[0].name, 'سفر');
  assert.throws(() => C.importBackup('{"x":1}'));
});

test('processSms يعمل بنصوص JSON كما يستدعيه Swift', () => {
  const out = JSON.parse(C.processSms(null, JSON.stringify({ text: 'debited OMR 2.500 at OMAN OIL', sender: 'B', receivedAt: at(15, 7) }), NOW.toISOString()));
  assert.equal(out.status, 'added');
  assert.equal(out.state.rev, 1);
  assert.equal(out.txn.category, 'car');
  assert.equal(out.txn.sub, 'fuel');
  assert.match(out.message, /أضيف خصم 2\.500 ر\.ع/);
  assert.ok(Array.isArray(out.plan));
  const again = JSON.parse(C.processSms(JSON.stringify(out.state), JSON.stringify({ text: 'debited OMR 2.500 at OMAN OIL', sender: 'B', receivedAt: at(15, 7) }), NOW.toISOString()));
  assert.equal(again.status, 'duplicate');
  assert.equal(again.state.txns.length, 1);
  assert.equal(again.state.inbox.length, 2);
});

test('تنسيق المبالغ', () => {
  assert.equal(C.formatMoney(1234.5, 'OMR'), '1,234.500 ر.ع');
  assert.equal(C.formatMoney(-3, 'AED'), '-3.00 د.إ');
});

// ---------------------------------------------------------------- الفئات الفرعية
test('الفئات الفرعية: السيارة والمنزل وغيرها تُخمن من اسم المتجر', () => {
  const s = fresh();
  const cases = [
    ['SHELL OMAN', 'car', 'fuel'], ['بنزين', 'car', 'fuel'], ['كراج النور', 'car', 'service'], ['تواير', 'car', 'parts'],
    ['كهرباء مزون', 'home', 'electricity'], ['مياه', 'home', 'water'], ['Awasr fiber', 'home', 'internet'], ['IKEA', 'home', 'furniture'],
    ['حلاق', 'personal', 'barber'], ['Muscat Pharmacy', 'health', 'pharmacy'], ['NETFLIX.COM', 'fun', 'subscriptions'],
    ['Oman Air', 'transport', 'flights'], ['Talabat', 'food', 'delivery'], ['هدية', 'social', 'gifts'], ['Pampers', 'family', 'baby']
  ];
  for (const [m, cat, sub] of cases) {
    const r = C.addTxn(s, { type: 'debit', amount: 1 + Math.random(), merchant: m, date: at(10) }, NOW);
    assert.equal(r.txn.category, cat, m);
    assert.equal(r.txn.sub, sub, m);
  }
});

test('الفئة الفرعية تُحفظ في ذاكرة المتجر وتُمسح إن لم تتبع الفئة', () => {
  const s = fresh();
  const r = C.addTxn(s, { type: 'debit', amount: 4, merchant: 'Al Noor', category: 'car', sub: 'wash', date: at(10) }, NOW);
  assert.equal(r.txn.sub, 'wash');
  const r2 = C.addTxn(s, { type: 'debit', amount: 5, merchant: 'Al Noor', date: at(11) }, NOW);
  assert.equal(r2.txn.category, 'car');
  assert.equal(r2.txn.sub, 'wash');
  C.updateTxn(s, r2.txn.id, { category: 'food' });
  assert.equal(s.txns.find(t => t.id === r2.txn.id).sub, '');
});

test('ترحيل البيانات القديمة: البنزين من المواصلات إلى السيارة والكهرباء إلى المنزل', () => {
  const old = { settings: { limits: { transport: 40 } }, txns: [
    { id: 'a', type: 'debit', amount: 5, currency: 'OMR', category: 'transport', merchant: 'OMAN OIL', date: at(3) },
    { id: 'b', type: 'debit', amount: 20, currency: 'OMR', category: 'bills', merchant: 'Electricity bill', date: at(4) },
    { id: 'c', type: 'debit', amount: 3, currency: 'OMR', category: 'transport', merchant: 'Careem', date: at(5) }
  ] };
  const s = C.migrate(old);
  assert.deepEqual(s.txns.map(t => t.category + '/' + t.sub), ['car/fuel', 'home/electricity', 'transport/taxi']);
  assert.equal(s.settings.limits.car, 40);
});

// ---------------------------------------------------------------- الالتزامات الثابتة
test('الالتزامات تُخصم من الراتب ولا تُحسب من المصروفات', () => {
  const s = fresh({ income: 800, budget: 0, savings: 90 });
  const rent = C.addFixed(s, { name: 'الإيجار', amount: 150, every: 1, day: 1 });
  C.addFixed(s, { name: 'المدرسة', amount: 50, every: 1, day: 26 });
  const plan = C.budgetPlan(s);
  assert.equal(plan.fixedTotal, 200);
  assert.equal(plan.available, 510);
  const r = C.addTxn(s, { type: 'debit', amount: 150, category: 'fixed', fixedId: rent.id, merchant: 'الإيجار', date: at(1, 10) }, NOW);
  assert.equal(r.txn.fixed, true);
  assert.equal(C.isSpend(r.txn), false);
  C.addTxn(s, { type: 'debit', amount: 10, category: 'food', date: at(2) }, NOW);
  const sum = C.summary(s, NOW);
  assert.equal(sum.spent, 10);
  assert.equal(sum.budget, 510);
  const st = Object.fromEntries(sum.fixedItems.map(f => [f.name, f.status]));
  assert.equal(st['الإيجار'], 'paid');
  assert.notEqual(st['المدرسة'], 'paid');
});

test('رسالة البنك بمبلغ الالتزام قرب موعده تُطابق الالتزام', () => {
  const s = fresh({ income: 800 });
  C.addFixed(s, { name: 'الجمعية', amount: 100, every: 1, day: 14 });
  const r = C.ingestSms(s, { text: 'Your account was debited OMR 100.000 transfer to SALIM', sender: 'Bank', receivedAt: at(14, 9) }, NOW);
  assert.equal(r.txn.fixed, true);
  assert.equal(C.summary(s, NOW).spent, 0);
});

// ---------------------------------------------------------------- اللغة
test('الإنجليزية: أسماء الفئات والعملة والتنبيهات والوصف تتبع لغة الإعدادات', () => {
  const s = fresh({ lang: 'en' }); Object.assign(s.settings.notify, { txn: true, insight: true, evening: true });
  const r = C.ingestSms(s, { text: 'Your account was debited with OMR 2.500 at SHELL', sender: 'Bank', receivedAt: at(15, 9) }, NOW);
  assert.equal(r.txn.category, 'car');
  assert.equal(C.CAT.car.name, 'Car');
  assert.equal(C.subName('car', 'fuel'), 'Fuel');
  assert.equal(C.describeResult(s, r), 'Added debit 2.500 OMR from SHELL');
  assert.match(r.notifications[0].title, /^Debit 2\.500 OMR/);
  assert.equal(C.summary(s, NOW).health.label, 'Excellent');
  s.settings.lang = 'ar';
  assert.equal(C.describeResult(s, r), 'أضيف خصم 2.500 ر.ع من SHELL');
  assert.equal(C.CAT.car.name, 'السيارة');
});

test('رسالة تحويل بالجوال (You have sent OMR … to) خصم تحت التحويلات، والوارد تحويل وارد', () => {
  const s = fresh();
  const out = C.ingestSms(s, { text: 'Dear Customer, You have sent OMR 5.400 to IMAN################HADI from your a/c 0366XXXXXXXX0011 on 23/12/2026 14:04:11 using Mobile Payment services. Txn Id BMCT016514313567. Avl Bal OMR 775.181.', sender: 'BankMuscat', receivedAt: at(15, 14) }, NOW);
  assert.equal(out.status, 'added');
  assert.equal(out.txn.type, 'debit');
  assert.equal(out.txn.amount, 5.4);
  assert.equal(out.txn.balance, 775.181);
  assert.equal(out.txn.category, 'transfer');
  assert.equal(out.txn.merchant, 'IMAN…HADI');
  const inn = C.ingestSms(s, { text: 'Dear Customer, You have received OMR 20.000 from AHMED####SAID to your a/c 0366XXXXXXXX0011 on 23/12/2026 using Mobile Payment services. Avl Bal OMR 795.181.', sender: 'BankMuscat', receivedAt: at(15, 15) }, NOW);
  assert.equal(inn.txn.type, 'credit');
  assert.equal(inn.txn.category, 'income_transfer');
  assert.equal(inn.txn.merchant, 'AHMED…SAID');
});

test('تحويل وارد بصيغة «from NAME in your a/c» يقرأ اسم المرسل', () => {
  const s = fresh();
  const r = C.ingestSms(s, { text: 'Dear Customer, You have received OMR 0.100 from KHALID MOHSIN ZAHRAN in your a/c 0366XXXXXXXX0011 using Mobile Payment services . Txn Id NBOM0123456789. Avl Bal OMR 775.281.', sender: 'bank muscat', receivedAt: at(15, 7) }, NOW);
  assert.equal(r.txn.type, 'credit');
  assert.equal(r.txn.amount, 0.1);
  assert.equal(r.txn.merchant, 'KHALID MOHSIN ZAHRAN');
  assert.equal(r.txn.category, 'income_transfer');
});

test('ملخص الذكاء الاصطناعي: بلا أرقام حسابات ولا نص الرسالة، وقصير', () => {
  const s = C.defaultState(); s.settings.income = 900;
  C.ingestSms(s, { text: 'Dear Customer, You have sent OMR 5.400 to IMAN################HADI from your a/c 0366XXXXXXXX0011 on 23/12/2026 14:04:11 using Mobile Payment services. Txn Id BMCT016514313567. Avl Bal OMR 775.181.', sender: 'Bank' });
  for (let i = 0; i < 300; i++) C.addTxn(s, { amount: 1 + i % 7, merchant: 'Shop ' + (i % 40) + ' 99887766', date: new Date(Date.now() - i * 3600e3 * 6).toISOString() });
  const t = C.aiInstructions(s);
  assert.ok(!/0366|0011|BMCT|775\.181|99887766|Dear Customer/.test(t), t);
  assert.ok(t.includes('IMAN…HADI'));
  assert.ok(t.length < 2600, 'length ' + t.length);
  assert.ok(/Arabic/.test(t));
  s.settings.lang = 'en';
  assert.ok(/Reply in English/.test(C.aiInstructions(s)));
});

test('رسالة عربية «تم إجراء معاملة بمبلغ» خصم بنزين، والمكان بعد «في»', () => {
  const r = C.parseSms('تم إجراء معاملة بمبلغ OMR 14.700 على بطاقتك التي تنتهي بالرقم\n9849 بتاريخ 2026-25-12 16:34 في SHELL OMAN - BARKA HIGH. BARKA. رصيدك الحالي OMR 156.829', 'BankMuscat', {});
  assert.equal(r.kind, 'txn'); assert.equal(r.type, 'debit'); assert.equal(r.amount, 14.7);
  assert.equal(r.merchant, 'SHELL OMAN - BARKA HIGH'); assert.equal(r.balance, 156.829); assert.equal(r.account, '9849');
  assert.equal(C.guessCategory(r.merchant, 'debit'), 'car');
});

test('إيداع من رسالة أو يدوي بلا حساب محدد يدخل رصيد الحساب البنكي الوحيد', () => {
  const s = C.defaultState();
  const bank = C.addAccount(s, { name: 'مسقط', type: 'bank', opening: 100 });
  C.addAccount(s, { name: 'نقد', type: 'cash' });
  C.ingestSms(s, { text: 'تم إيداع مبلغ 50.000 ر.ع في حسابك رقم XXXX0011. رصيدك الحالي 825.181 ر.ع', sender: 'Bank' });
  C.addTxn(s, { type: 'credit', amount: 10, merchant: 'هدية' });
  C.addTxn(s, { type: 'debit', amount: 5, merchant: 'x', accountId: '' }); // «بدون تحديد» يُحترم
  const b = C.accountBalances(s).find(x => x.id === bank.id);
  assert.equal(b.balance, 160);
});

test('الإشعارات: الافتراضي هادئ، والمستخدم القديم تُطفأ له إشعارات كل حركة والعصر والمساء مرة واحدة', () => {
  const fresh = C.migrate(null);
  assert.equal(fresh.settings.notify.txn, false); assert.equal(fresh.settings.notify.evening, false); assert.equal(fresh.settings.notify.morning, true);
  const old = C.defaultState(); delete old.settings.notifyQuiet;
  Object.assign(old.settings.notify, { txn: true, insight: true, evening: true });
  const m = C.migrate(JSON.parse(JSON.stringify(old)));
  assert.equal(m.settings.notify.txn, false); assert.equal(m.settings.notify.insight, false); assert.equal(m.settings.notify.evening, false);
  m.settings.notify.evening = true; // اختيار المستخدم بعد ذلك يبقى
  assert.equal(C.migrate(JSON.parse(JSON.stringify(m))).settings.notify.evening, true);
  const s = C.defaultState();
  const r = C.ingestSms(s, { text: 'تم خصم 3.000 ر.ع من حسابك لدى Cafe Nero', sender: 'Bank' });
  assert.equal(r.notifications.length, 0);
});

test('الطلبات: إضافة وعلامة «تم» وحذف المنتهي', () => {
  const s = C.defaultState();
  const a = C.addShopItem(s, { name: '  حليب ' }); C.addShopItem(s, { name: 'خبز', qty: 2 });
  assert.equal(C.addShopItem(s, { name: ' ' }), null);
  assert.equal(a.name, 'حليب'); assert.equal(s.shopping[1].qty, 2);
  C.toggleShopItem(s, a.id); assert.equal(a.done, true);
  C.clearDoneShop(s); assert.deepEqual(s.shopping.map(x => x.name), ['خبز']);
});

test('العربة: الكمية والإجمالي، وتذكّر المنتج بالباركود، والدفع يسجل مصروفا ويضع «تم» على الطلبات', () => {
  const s = C.migrate(null);
  C.addShopItem(s, { name: 'حليب' }); C.addShopItem(s, { name: 'رز' });
  const m = C.cartAdd(s, { barcode: '6281007', name: 'حليب المراعي', price: 0.65 });
  C.cartAdd(s, { barcode: '6281007' }); // مسح مرة ثانية: نفس المنتج، الكمية 2
  assert.equal(m.qty, 2);
  C.cartAdd(s, { name: 'تفاح', price: 1.2, qty: 3 });
  assert.deepEqual(C.cartTotals(s), { total: 4.9, count: 5, lines: 2 });
  C.cartUpdate(s, m.id, { qty: 1 });
  assert.equal(C.cartTotals(s).total, 4.25);
  C.cartClear(s);
  const again = C.cartAdd(s, { barcode: '6281007' });
  assert.equal(again.name, 'حليب المراعي'); assert.equal(again.price, 0.65);
  const r = C.cartCheckout(s, { merchant: 'لولو' });
  assert.equal(r.total, 0.65); assert.equal(r.txn.category, 'groceries'); assert.equal(r.txn.merchant, 'لولو');
  assert.equal(r.ticked, 1); assert.equal(s.shopping.find(x => x.name === 'حليب').done, true);
  assert.equal(s.cart.items.length, 0);
  assert.equal(C.cartCheckout(s, {}).status, 'empty');
});

test('سعر الرف: الرقم الأكبر خطا، ويفضل ثلاث خانات عشرية', () => {
  assert.equal(C.shelfPrice([{ text: 'Almarai Milk 1L', h: 20 }, { text: '0.650', h: 80 }, { text: 'Unit 0.65/L', h: 15 }]), 0.65);
  assert.equal(C.shelfPrice([{ text: 'ر.ع 1.250', h: 60 }, { text: '12.50', h: 30 }]), 1.25);
  assert.equal(C.shelfPrice([{ text: 'no price', h: 50 }]), null);
});

test('كشف حساب: أسطر نصية بتاريخ ووصف ومبلغ ورصيد، والنوع من تغير الرصيد', () => {
  const txt = [
    'Bank Muscat  Account Statement   A/C 0366XXXXXXXX0011',
    'Date        Description                      Debit     Credit    Balance',
    '20/12/2026  Opening Balance                                      800.000',
    '21/12/2026  POS PURCHASE LULU HYPERMARKET    12.500              787.500',
    '22/12/2026  SALARY CREDIT MINISTRY                     1,200.000  1,987.500',
    '23/12/2026  MOBILE PAYMENT TO IMAN',
    '            HADI REF 88776655                5.400              1,982.100',
    '24-DEC-2026 SHELL OMAN BARKA                 14.700             1,967.400',
    'Closing Balance                                                  1,967.400'
  ].join('\n');
  const rows = C.parseStatement(txt);
  assert.equal(rows.length, 4, JSON.stringify(rows));
  assert.deepEqual(rows.map(r => [r.type, r.amount]), [['debit', 12.5], ['credit', 1200], ['debit', 5.4], ['debit', 14.7]]);
  assert.ok(rows[0].desc.includes('LULU'));
  assert.ok(rows[2].desc.includes('HADI') && !rows[2].desc.includes('88776655'));
  assert.equal(new Date(rows[3].date).getDate(), 24);
});

test('مطابقة الكشف: المطابق والناقص والزائد، والاستيراد يضيف الناقص', () => {
  const s = C.defaultState();
  const d = (day) => new Date(2026, 11, day, 10).toISOString();
  C.addTxn(s, { type: 'debit', amount: 12.5, merchant: 'Lulu', date: d(21) });
  C.addTxn(s, { type: 'debit', amount: 5.4, merchant: 'IMAN…HADI', date: d(24) }); // بفارق يوم
  C.addTxn(s, { type: 'debit', amount: 3, merchant: 'كافيه', date: d(22) });     // ليست في الكشف
  const rows = [
    { id: 'a', date: d(21), amount: 12.5, type: 'debit', desc: 'LULU' },
    { id: 'b', date: d(22), amount: 1200, type: 'credit', desc: 'SALARY' },
    { id: 'c', date: d(23), amount: 5.4, type: 'debit', desc: 'IMAN HADI' }
  ];
  const r = C.reconcile(s, rows);
  assert.equal(r.matched.length, 2);
  assert.deepEqual(r.missing.map(x => x.id), ['b']);
  assert.deepEqual(r.extra.map(t => t.amount), [3]);
  assert.equal(C.importStatementRows(s, r.missing), 1);
  assert.equal(C.reconcile(s, rows).missing.length, 0);
  assert.equal(s.txns.find(t => t.amount === 1200).category, 'salary');
});

test('مطابقة تقريبية: اختلاف بسيط في الاسم أو الوقت أو المبلغ لا يُحسب حركة ناقصة', () => {
  const s = C.defaultState();
  const d = (day, h) => new Date(2026, 11, day, h || 10).toISOString();
  C.addTxn(s, { type: 'debit', amount: 14.7, merchant: 'SHELL OMAN - BARKA HIGH', date: d(25, 16) });
  C.addTxn(s, { type: 'debit', amount: 5.4, merchant: 'IMAN…HADI', date: d(23, 14) });
  C.addTxn(s, { type: 'debit', amount: 9.45, merchant: 'Lulu Hypermarket', date: d(20) });
  C.addTxn(s, { type: 'debit', amount: 30, merchant: 'Amazon', date: d(18) });   // بالدولار في الكشف: فرق صرف بسيط
  C.addTxn(s, { type: 'debit', amount: 2, merchant: 'Cafe', date: d(21) });
  C.addTxn(s, { type: 'debit', amount: 2, merchant: 'Cafe', date: d(21, 11) });  // مكررة في التطبيق
  const rows = [
    { id: 'a', date: d(26), amount: 14.7, type: 'debit', desc: 'POS SHELL OMAN BARKA HIGH BARKA' },     // اليوم التالي واسم أطول
    { id: 'b', date: d(23), amount: 5.4, type: 'credit', desc: 'MOBILE PAYMENT TO IMAN HADI' },          // نوع مقروء خطأ
    { id: 'c', date: d(25), amount: 9.45, type: 'debit', desc: 'LULU HYPER MKT' },                       // بعد 5 أيام
    { id: 'd', date: d(19), amount: 30.12, type: 'debit', desc: 'AMAZON.COM' },
    { id: 'e', date: d(21), amount: 2, type: 'debit', desc: 'CAFE' },
    { id: 'f', date: d(22), amount: 7.25, type: 'debit', desc: 'NEW SHOP' }
  ];
  const r = C.reconcile(s, rows);
  const ids = (list) => list.map(x => (x.row || x).id).sort();
  assert.deepEqual(ids(r.missing), ['f']);
  assert.ok(ids(r.matched).includes('a') && ids(r.matched).includes('b') && ids(r.matched).includes('e'), JSON.stringify(r.matched.map(m => [m.row.id, m.score])));
  assert.deepEqual(ids(r.matched.concat(r.similar)).sort(), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(r.extra.length, 1); assert.ok(r.extra[0].dupOf);
  // الاستيراد لا يضيف ما يطابق بشبه تأكيد حتى لو طُلب
  assert.equal(C.importStatementRows(s, [rows[0], rows[5]]), 1);
  assert.ok(C.nameSimilarity('POS SHELL OMAN BARKA', 'SHELL OMAN - BARKA HIGH') > 0.8);
  assert.equal(C.nameSimilarity('شل عمان', 'SHELL OMAN'), null);
});

test('تغيير حساب الحركة بعد إضافتها ينقل المبلغ بين رصيدي الحسابين', () => {
  const s = C.defaultState();
  const a = C.addAccount(s, { name: 'مسقط', opening: 100 });
  const b = C.addAccount(s, { name: 'نقد', type: 'cash', opening: 50 });
  const ida = a.id || a, idb = b.id || b;
  const r = C.addTxn(s, { type: 'debit', amount: 10, merchant: 'Shell', accountId: ida });
  const bal = () => Object.fromEntries(C.accountBalances(s).map(x => [x.id, x.balance]));
  assert.deepEqual([bal()[ida], bal()[idb]], [90, 50]);
  C.updateTxn(s, r.txn.id, { accountId: idb });
  assert.deepEqual([bal()[ida], bal()[idb]], [100, 40]);
});

test('رسالة الراتب: تصنَّف راتبا مسجلا في الإعدادات، وإشعار دعاء حتى لو إشعارات الحركات مطفأة', () => {
  const s = C.defaultState();
  s.settings.income = 900;
  const r = C.ingestSms(s, { text: 'Your A/C XXXX0011 has been credited with OMR 900.000 SALARY FOR DEC. Avl Bal OMR 1,050.000', sender: 'BankMuscat' }, new Date(2026, 11, 25, 9));
  assert.equal(r.status, 'added');
  assert.equal(r.txn.category, 'salary');
  assert.equal(r.txn.expected, true);
  const dua = r.notifications.find(n => n.id.startsWith('dua-'));
  assert.ok(dua && dua.body.includes('بارك لي في رزقي') && dua.title.includes('900'));
  assert.ok(C.describeResult(s, r).includes('الراتب المسجل'));
  // الميزانية تبقى على الراتب المسجل لا ضعفه
  assert.equal(C.summary(s, new Date(2026, 11, 26)).income, 900);
  // إيداع عادي بلا كلمة راتب: لا دعاء
  const r2 = C.ingestSms(s, { text: 'Your A/C XXXX0011 has been credited with OMR 20.000 transfer from AHMED', sender: 'BankMuscat' }, new Date(2026, 11, 26, 9));
  assert.ok(!r2.notifications.some(n => n.id.startsWith('dua-')));
  s.settings.notify.dua = false;
  const r3 = C.ingestSms(s, { text: 'Salary credited OMR 50.000 to your A/C XXXX0011', sender: 'BankMuscat' }, new Date(2026, 11, 27, 9));
  assert.ok(!r3.notifications.some(n => n.id.startsWith('dua-')));
});

test('الثيم: الافتراضي أزرق بعرض حسب الثيم، ويبقى لمن عنده بيانات قديمة', () => {
  const s = C.defaultState();
  assert.equal(s.settings.theme, 'blue');
  assert.equal(s.settings.layout, 'auto');
  delete s.settings.theme; delete s.settings.layout;
  const m = C.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(m.settings.theme, 'blue');
  m.settings.theme = 'night';
  assert.equal(C.migrate(JSON.parse(JSON.stringify(m))).settings.theme, 'night');
});

// ---------------------------------------------------------------- قوالب البنوك والثقة والمراجعة
test('قوالب البنوك: رسائل حقيقية تُقرأ بالقالب بدقة وثقة عالية', () => {
  const cases = [
    ['تم إجراء معاملة بمبلغ OMR 14.700 على بطاقتك التي تنتهي بالرقم\n9849 بتاريخ 2026-25-12 16:34 في SHELL OMAN - BARKA HIGH. BARKA. رصيدك الحالي OMR 156.829', 'BankMuscat',
      { template: 'ar_card', type: 'debit', amount: 14.7, merchant: 'SHELL OMAN - BARKA HIGH', account: '9849', balance: 156.829, bank: 'bankmuscat' }],
    ['Dear Customer, You have sent OMR 5.400 to IMAN################HADI from your a/c 0366XXXXXXXX0011 on 23/12/2026 14:04:11 using Mobile Payment services. Txn Id BMCT016514313567. Avl Bal OMR 775.181.', 'BankMuscat',
      { template: 'mpay_sent', type: 'debit', amount: 5.4, merchant: 'IMAN…HADI', account: '0011', balance: 775.181 }],
    ['Dear Customer, You have received OMR 0.100 from KHALID MOHSIN ZAHRAN in your a/c 0366XXXXXXXX0011 using Mobile Payment services . Txn Id NBOM0123456789. Avl Bal OMR 775.281.', 'NBO',
      { template: 'mpay_received', type: 'credit', amount: 0.1, merchant: 'KHALID MOHSIN ZAHRAN', account: '0011', balance: 775.281, bank: 'nbo' }],
    ['Your a/c XXXX4521 has been debited with OMR 12.500 at LULU HYPERMARKET on 14/12/26. Avl Bal OMR 1,234.750', 'BankDhofar',
      { template: 'en_account', type: 'debit', amount: 12.5, merchant: 'LULU HYPERMARKET', account: '4521', balance: 1234.75, bank: 'dhofar' }],
    ['تم خصم مبلغ ٨٫٧٥٠ ر.ع من حسابك رقم ***7788 لدى طلبات بتاريخ 2026/12/14. الرصيد المتاح 540.120 ر.ع', 'SoharIntl',
      { template: 'ar_account', type: 'debit', amount: 8.75, merchant: 'طلبات', account: '7788', balance: 540.12, bank: 'sohar' }]
  ];
  for (const [text, sender, want] of cases) {
    const p = C.parseSms(text, sender);
    for (const k of Object.keys(want)) assert.equal(p[k], want[k], k + ' في: ' + text.slice(0, 40));
    assert.equal(p.confidence, 0.95);
  }
});

test('تعرّف البنك من المرسل أو من النص', () => {
  assert.equal(C.detectBank('HSBC', ''), 'hsbc');
  assert.equal(C.detectBank('ahlibank', ''), 'ahli');
  assert.equal(C.detectBank('Muzn', ''), 'muzn');
  assert.equal(C.detectBank('', 'Txn Id BMCT01651'), 'bankmuscat');
  assert.equal(C.detectBank('', 'شكرا لاستخدامك بنك ظفار'), 'dhofar');
  assert.equal(C.detectBank('12345', 'hello'), '');
});

test('المحلل العام احتياطي: ثقة أقل كلما نقصت الحقول', () => {
  const p = C.parseSms('debited OMR 2.500 at OMAN OIL', 'B');
  assert.equal(p.template, '');
  assert.equal(p.amount, 2.5);
  assert.ok(p.confidence < 0.8 && p.confidence >= 0.6);
});

test('الثقة والمراجعة: فئة «أخرى» تُعلَّم «راجِعني»، والتاجر المعروف لا', () => {
  const s = C.defaultState();
  const r = C.ingestSms(s, { text: 'Your a/c XXXX4521 has been debited with OMR 3.000 at ZXQ TRADING on 14/12/26. Avl Bal OMR 100.000', sender: 'BankMuscat' }, new Date(2026, 11, 14));
  assert.equal(r.txn.category, 'other');
  assert.ok(r.txn.review && r.txn.needsReviewCategory);
  assert.ok(r.txn.confidence <= 0.6);
  // التأكيد يزيل العلامة ويحفظ التاجر
  C.updateTxn(s, r.txn.id, { category: 'shopping' });
  assert.ok(!r.txn.review);
  const r2 = C.ingestSms(s, { text: 'Your a/c XXXX4521 has been debited with OMR 4.000 at ZXQ TRADING on 15/12/26. Avl Bal OMR 96.000', sender: 'BankMuscat' }, new Date(2026, 11, 15));
  assert.equal(r2.txn.category, 'shopping');
  assert.ok(!r2.txn.review);
  assert.ok(r2.txn.confidence >= 0.9);
  // تاجر معروف من الكلمات (لولو): لا مراجعة
  const r3 = C.ingestSms(s, { text: 'Your a/c XXXX4521 has been debited with OMR 9.000 at LULU HYPERMARKET on 16/12/26. Avl Bal OMR 87.000', sender: 'BankMuscat' }, new Date(2026, 11, 16));
  assert.ok(!r3.txn.review);
});

test('الحساب من آخر أرقام الرسالة: يُطلب تأكيده مرة، ثم يُتعلَّم', () => {
  const s = C.defaultState();
  const a = C.addAccount(s, { name: 'الراتب', opening: 0 });
  const b = C.addAccount(s, { name: 'التوفير', opening: 0 });
  const msg = (n, amt) => ({ text: 'Your a/c XXXX4521 has been debited with OMR ' + amt + ' at LULU HYPERMARKET on ' + n + '/12/26. Avl Bal OMR 50.000', sender: 'BankMuscat' });
  const r = C.ingestSms(s, msg(14, '1.000'), new Date(2026, 11, 14));
  assert.ok(r.txn.needsReviewAccount && r.txn.review);
  C.updateTxn(s, r.txn.id, { accountId: b.id });
  const r2 = C.ingestSms(s, msg(15, '2.000'), new Date(2026, 11, 15));
  assert.equal(r2.txn.accountId, b.id);
  assert.ok(!r2.txn.needsReviewAccount);
  assert.ok(a.id);
});

test('الاسترداد يُربط بالخصم الأصلي ويلغيه من المصروفات', () => {
  const s = C.defaultState();
  const d = C.ingestSms(s, { text: 'Your a/c XXXX4521 has been debited with OMR 25.000 at NOON on 10/12/26. Avl Bal OMR 75.000', sender: 'BankMuscat' }, new Date(2026, 11, 10));
  const before = C.summary(s, new Date(2026, 11, 20)).spent;
  const r = C.ingestSms(s, { text: 'Refund: your a/c XXXX4521 has been credited with OMR 25.000 from NOON on 18/12/26. Avl Bal OMR 100.000', sender: 'BankMuscat' }, new Date(2026, 11, 18));
  assert.equal(r.txn.category, 'refund');
  assert.equal(r.txn.reverses, d.txn.id);
  assert.equal(d.txn.reversedBy, r.txn.id);
  assert.equal(C.summary(s, new Date(2026, 11, 20)).spent, round3(before - 25));
  function round3(x) { return Math.round(x * 1000) / 1000; }
});

test('رسوم منفصلة في الرسالة تُذكر في الملاحظة، وتابي تُعلَّم قسطا', () => {
  const s = C.defaultState();
  const r = C.ingestSms(s, { text: 'Your card XX9090 was used for OMR 11.800 at AMAZON.COM. Fees OMR 0.250. Avl Bal OMR 300.000', sender: 'BankMuscat' }, new Date(2026, 11, 14));
  assert.ok(r.txn.note.includes('0.250'), r.txn.note);
  const r2 = C.ingestSms(s, { text: 'Your a/c XXXX4521 has been debited with OMR 15.000 at TABBY on 14/12/26. Avl Bal OMR 285.000', sender: 'BankMuscat' }, new Date(2026, 11, 14, 12));
  assert.ok(r2.txn.bnpl);
  assert.equal(r2.txn.category, 'shopping');
});

test('مفتاح التاجر: بلا POS وفروع ومدن ومراجع، فتتجمع الحركات', () => {
  assert.equal(C.merchantKey('POS LULU HYPERMARKET MUSCAT OM'), C.merchantKey('Lulu Hypermarket'));
  assert.equal(C.merchantKey('SHELL OMAN - BARKA HIGH'), C.merchantKey('SHELL SEEB 0231'));
  assert.equal(C.merchantKey('STARBUCKS #1234 QURUM'), 'starbucks');
});
