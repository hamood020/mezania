'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');

const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).toISOString(); // ديسمبر 2026
const NOW = new Date(2026, 11, 15, 12, 0);

function fresh(settings = {}) {
  const s = C.defaultState();
  Object.assign(s.settings, { budget: 500, income: 800, salaryDay: 1, currency: 'OMR' }, settings);
  return s;
}
function add(s, p) { return C.addTxn(s, p, NOW).txn; }

// ------------------------------------------------------------ rangeOf
test('rangeOf: الشهر الميلادي يبدأ أول الشهر وينتهي أول الشهر التالي', () => {
  const r = C.rangeOf(fresh(), 'month', NOW);
  assert.equal(new Date(r.start).getDate(), 1);
  assert.equal(new Date(r.start).getMonth(), 11);
  assert.equal(new Date(r.end).getMonth(), 0); // يناير
});

test('rangeOf: الأسبوع سبعة أيام ويحوي تاريخ المرجع', () => {
  const r = C.rangeOf(fresh(), 'week', NOW);
  assert.equal(C.dayKey(C.addDays(new Date(r.start), 7)), C.dayKey(new Date(r.end)));
  assert.ok(new Date(r.start) <= NOW && NOW < new Date(r.end));
});

test('rangeOf: السنة من يناير إلى يناير التالي', () => {
  const r = C.rangeOf(fresh(), 'year', NOW);
  assert.equal(new Date(r.start).getFullYear(), 2026);
  assert.equal(new Date(r.end).getFullYear(), 2027);
});

// ------------------------------------------------------------ rangeSummary
test('rangeSummary: يجمع الصرف والدخل ويوزّع الفئات ضمن المدى', () => {
  const s = fresh();
  add(s, { type: 'credit', amount: 800, category: 'salary', date: at(1) });
  add(s, { type: 'debit', amount: 10, category: 'food', merchant: 'مطعم', date: at(2) });
  add(s, { type: 'debit', amount: 20, category: 'groceries', merchant: 'لولو', date: at(10) });
  add(s, { type: 'debit', amount: 5, category: 'food', merchant: 'مقهى', date: at(14) });
  add(s, { type: 'debit', amount: 99, category: 'food', merchant: 'خارج المدى', date: new Date(2027, 0, 5).toISOString() });

  const r = C.rangeOf(s, 'month', NOW);
  const sum = C.rangeSummary(s, r.start, r.end);
  assert.equal(sum.spent, 35);
  assert.equal(sum.income, 800);
  assert.equal(sum.count, 3);
  assert.equal(sum.net, 800 - 35);
  assert.equal(sum.byCategory[0].id, 'groceries'); // الأعلى صرفا
  assert.equal(sum.byCategory[0].spent, 20);
  const food = sum.byCategory.find(c => c.id === 'food');
  assert.equal(food.spent, 15);
  assert.equal(sum.days, 31);
});

test('rangeSummary: الالتزام الثابت لا يُحسب ضمن الصرف اليومي', () => {
  const s = fresh();
  add(s, { type: 'debit', amount: 50, category: 'fixed', merchant: 'إيجار', date: at(3) });
  add(s, { type: 'debit', amount: 10, category: 'food', merchant: 'مطعم', date: at(4) });
  const r = C.rangeOf(s, 'month', NOW);
  const sum = C.rangeSummary(s, r.start, r.end);
  assert.equal(sum.spent, 10);
  assert.equal(sum.fixed, 50);
});

// ------------------------------------------------------------ weekdayAverages
test('weekdayAverages: يجمع الصرف حسب يوم الأسبوع الفعلي', () => {
  const s = fresh();
  const d1 = at(7), d2 = at(14); // نفس يوم الأسبوع (فرق 7 أيام)
  const wd = new Date(d1).getDay();
  add(s, { type: 'debit', amount: 10, category: 'food', merchant: 'أ', date: d1 });
  add(s, { type: 'debit', amount: 6, category: 'food', merchant: 'ب', date: d2 });
  const wk = C.weekdayAverages(s, NOW, 8);
  assert.equal(wk.length, 7);
  assert.equal(wk[wd].count, 2);
  assert.equal(wk[wd].total, 16);
  // يوم بلا صرف متوسطه صفر
  const empty = wk.find(x => x.count === 0);
  assert.equal(empty.average, 0);
});

test('weekdayAverages: يتجاهل ما قبل النافذة الزمنية', () => {
  const s = fresh();
  add(s, { type: 'debit', amount: 100, category: 'food', merchant: 'قديم', date: new Date(2026, 8, 1).toISOString() }); // سبتمبر، قبل 8 أسابيع
  const wk = C.weekdayAverages(s, NOW, 8);
  const total = wk.reduce((a, x) => a + x.total, 0);
  assert.equal(total, 0);
});

// ------------------------------------------------------------ exportCSV
test('exportCSV: ترويسة ثابتة وصف لكل حركة', () => {
  const s = fresh();
  add(s, { type: 'debit', amount: 10, category: 'food', merchant: 'مطعم', date: at(2) });
  add(s, { type: 'debit', amount: 20, category: 'groceries', merchant: 'لولو', date: at(10) });
  const csv = C.exportCSV(s);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3); // ترويسة + حركتان
  assert.ok(lines[0].startsWith('date,type,category'));
  assert.ok(lines[0].includes('amount_omr'));
});

test('exportCSV: يهرّب الفواصل وعلامات الاقتباس', () => {
  const s = fresh();
  add(s, { type: 'debit', amount: 10, category: 'food', merchant: 'مطعم، "الاسم"', note: 'سطر\nجديد', date: at(2) });
  const csv = C.exportCSV(s);
  assert.ok(csv.includes('"مطعم، ""الاسم"""'));
  assert.ok(csv.includes('"سطر\nجديد"'));
});

test('exportCSV: يحوّل العملة الأجنبية إلى العملة الأساسية في عمودها', () => {
  const s = fresh();
  add(s, { type: 'debit', amount: 10, currency: 'USD', category: 'online', merchant: 'amazon', date: at(5) });
  const csv = C.exportCSV(s);
  const row = csv.split('\r\n')[1].split(',');
  // 10 USD × 0.3845 = 3.845 ر.ع
  assert.equal(row[5], '10');      // amount
  assert.equal(row[6], 'USD');     // currency
  assert.equal(row[7], '3.845');   // amount_omr
});

test('exportCSV: يحصر الحركات ضمن المدى المطلوب', () => {
  const s = fresh();
  add(s, { type: 'debit', amount: 10, category: 'food', merchant: 'داخل', date: at(5) });
  add(s, { type: 'debit', amount: 20, category: 'food', merchant: 'خارج', date: new Date(2027, 0, 5).toISOString() });
  const r = C.rangeOf(s, 'month', NOW);
  const csv = C.exportCSV(s, { start: r.start, end: r.end });
  assert.equal(csv.split('\r\n').length, 2); // ترويسة + حركة واحدة
  assert.ok(csv.includes('داخل'));
  assert.ok(!csv.includes('خارج'));
});
