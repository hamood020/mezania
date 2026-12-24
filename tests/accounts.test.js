'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../web/core.js');

const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const NOW = new Date(2026, 11, 15, 12, 0);

function fresh(settings = {}) {
  const s = C.defaultState();
  Object.assign(s.settings, { budget: 500, income: 800, salaryDay: 1, currency: 'OMR' }, settings);
  return s;
}
function add(s, p) { return C.addTxn(s, p, NOW).txn; }

// ------------------------------------------------------------ الحسابات
test('addAccount: ينشئ حسابا بعملة ونوع صالحين', () => {
  const s = fresh();
  const a = C.addAccount(s, { name: 'بنك مسقط', type: 'bank', currency: 'OMR', opening: 100 });
  assert.equal(s.accounts.length, 1);
  assert.equal(a.name, 'بنك مسقط');
  assert.equal(a.opening, 100);
  const bad = C.addAccount(s, { type: 'xxx', currency: 'ZZZ' });
  assert.equal(bad.type, 'bank');      // نوع غير صالح → افتراضي
  assert.equal(bad.currency, 'OMR');   // عملة غير صالحة → الأساسية
});

test('accountBalances: الافتتاحي + الوارد - الصادر', () => {
  const s = fresh();
  const a = C.addAccount(s, { name: 'نقد', type: 'cash', opening: 50 });
  add(s, { type: 'debit', amount: 10, category: 'food', accountId: a.id, date: at(2) });
  add(s, { type: 'credit', amount: 30, category: 'salary', accountId: a.id, date: at(3) });
  const bals = C.accountBalances(s);
  assert.equal(bals[0].balance, 70); // 50 - 10 + 30
});

test('accountBalances: يحوّل عملة الحركة إلى عملة الحساب', () => {
  const s = fresh();
  const a = C.addAccount(s, { name: 'دولار', type: 'bank', currency: 'USD', opening: 0 });
  add(s, { type: 'credit', amount: 100, currency: 'USD', category: 'salary', accountId: a.id, date: at(2) });
  add(s, { type: 'debit', amount: 3.845, currency: 'OMR', category: 'food', accountId: a.id, date: at(3) }); // = 10 USD
  const bals = C.accountBalances(s);
  assert.ok(Math.abs(bals[0].balance - 90) < 0.01);
});

test('deleteAccount: يفصل الحركات ولا يحذفها', () => {
  const s = fresh();
  const a = C.addAccount(s, { name: 'بطاقة', type: 'card' });
  add(s, { type: 'debit', amount: 10, category: 'food', accountId: a.id, date: at(2) });
  C.deleteAccount(s, a.id);
  assert.equal(s.accounts.length, 0);
  assert.equal(s.txns.length, 1);
  assert.equal(s.txns[0].accountId, '');
});

// ------------------------------------------------------------ التحويلات
test('addTransfer: حركتان داخليتان لا تُحسبان دخلا ولا مصروفا', () => {
  const s = fresh();
  const a = C.addAccount(s, { name: 'بنك', type: 'bank', opening: 100 });
  const b = C.addAccount(s, { name: 'نقد', type: 'cash', opening: 0 });
  const r = C.addTransfer(s, { from: a.id, to: b.id, amount: 40, date: at(5) }, NOW);
  assert.equal(r.status, 'added');
  assert.equal(s.txns.length, 2);
  // الأرصدة تتحرك
  const bals = C.accountBalances(s);
  const ba = bals.find(x => x.id === a.id), bb = bals.find(x => x.id === b.id);
  assert.equal(ba.balance, 60);
  assert.equal(bb.balance, 40);
  // لا تظهر في المصروف ولا الدخل
  const sum = C.summary(s, NOW);
  assert.equal(sum.spent, 0);
  assert.equal(sum.incomeActual, 0);
});

test('addTransfer: يرفض نفس الحساب أو مبلغا غير موجب', () => {
  const s = fresh();
  const a = C.addAccount(s, { name: 'بنك' });
  assert.equal(C.addTransfer(s, { from: a.id, to: a.id, amount: 10 }, NOW).status, 'invalid');
  const b = C.addAccount(s, { name: 'نقد' });
  assert.equal(C.addTransfer(s, { from: a.id, to: b.id, amount: 0 }, NOW).status, 'invalid');
});

test('deleteTransfer: يحذف طرفي التحويل معا', () => {
  const s = fresh();
  const a = C.addAccount(s, { name: 'بنك' }), b = C.addAccount(s, { name: 'نقد' });
  const r = C.addTransfer(s, { from: a.id, to: b.id, amount: 10 }, NOW);
  assert.ok(C.deleteTransfer(s, r.transferId));
  assert.equal(s.txns.length, 0);
});

// ------------------------------------------------------------ الاشتراكات
test('subscriptionsSummary: نصيب شهري وإجماليات', () => {
  const s = fresh();
  C.addSub(s, { name: 'Netflix', amount: 4.5, every: 1, day: 5, category: 'fun' });
  C.addSub(s, { name: 'تأمين', amount: 120, every: 12, day: 1, category: 'car' }); // سنوي
  const r = C.subscriptionsSummary(s, NOW);
  assert.equal(r.count, 2);
  // 4.5 شهري + 120/12=10 شهري = 14.5
  assert.ok(Math.abs(r.monthlyTotal - 14.5) < 0.001);
  assert.ok(Math.abs(r.yearlyTotal - 174) < 0.001);
});

test('subscriptionsSummary: يكشف الدفع هذا الشهر بالاسم', () => {
  const s = fresh();
  C.addSub(s, { name: 'Spotify', amount: 2.5, every: 1, day: 3, category: 'fun' });
  add(s, { type: 'debit', amount: 2.5, category: 'fun', merchant: 'SPOTIFY AB', date: at(3) });
  const r = C.subscriptionsSummary(s, NOW);
  assert.equal(r.items[0].status, 'paid');
  assert.equal(r.items[0].paidThisCycle, true);
});

test('deleteSub يزيل الاشتراك', () => {
  const s = fresh();
  const sub = C.addSub(s, { name: 'x', amount: 1 });
  C.deleteSub(s, sub.id);
  assert.equal(C.subscriptionsSummary(s, NOW).count, 0);
});

// ------------------------------------------------------------ المساحات والأدوار
test('createSpace: المنشئ مالك', () => {
  const s = fresh();
  const sp = C.createSpace(s, 'عائلتي', { id: 'me', name: 'حمود' });
  assert.equal(sp.members.length, 1);
  assert.equal(C.memberRole(sp, 'me'), 'owner');
  assert.ok(C.canManageMembers(sp, 'me'));
  assert.ok(C.canEdit(sp, 'me'));
});

test('addMember: المالك فقط يضيف، ولا مالك ثانٍ', () => {
  const s = fresh();
  C.createSpace(s, 'عائلتي', { id: 'me', name: 'حمود' });
  const ok = C.addMember(s, 'me', { id: 'u2', name: 'سالم', role: 'editor' });
  assert.equal(ok.ok, true);
  assert.ok(C.canEdit(s.space, 'u2'));
  // محرر لا يضيف أعضاء
  assert.equal(C.addMember(s, 'u2', { name: 'x', role: 'viewer' }).error, 'forbidden');
  // لا يُمنح دور مالك لعضو جديد
  assert.equal(C.addMember(s, 'me', { name: 'y', role: 'owner' }).error, 'single_owner');
});

test('viewer لا يملك صلاحية التعديل', () => {
  const s = fresh();
  C.createSpace(s, 'عائلتي', { id: 'me' });
  C.addMember(s, 'me', { id: 'v', name: 'ضيف', role: 'viewer' });
  assert.equal(C.canEdit(s.space, 'v'), false);
});

test('setMemberRole/removeMember: صلاحيات وحماية المالك', () => {
  const s = fresh();
  C.createSpace(s, 'عائلتي', { id: 'me' });
  C.addMember(s, 'me', { id: 'u2', name: 'سالم', role: 'viewer' });
  assert.equal(C.setMemberRole(s, 'me', 'u2', 'editor').ok, true);
  assert.equal(C.memberRole(s.space, 'u2'), 'editor');
  // لا يُخفَّض المالك عن نفسه
  assert.equal(C.setMemberRole(s, 'me', 'me', 'viewer').error, 'owner_self');
  // لا يُحذف المالك
  assert.equal(C.removeMember(s, 'me', 'me').error, 'owner_self');
  assert.equal(C.removeMember(s, 'me', 'u2').ok, true);
  assert.equal(s.space.members.length, 1);
});
