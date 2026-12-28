/* ميزانيتي — الواجهات والرسوم. كل الحساب في core.js */
(function () {
  'use strict';
  var C = window.Core;

  // ------------------------------------------------------------ الجسر مع Swift
  var hasNative = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bridge);
  function call(method, args) {
    if (hasNative) return window.webkit.messageHandlers.bridge.postMessage({ method: method, args: args === undefined ? null : args });
    return Promise.resolve(Mock[method] ? Mock[method](args) : null);
  }

  // محاكاة للمتصفح: نفس الواجهة دون آيفون
  var Mock = {
    loadState: function () { return localStorage.getItem('mezania') || null; },
    saveState: function (a) {
      var disk = localStorage.getItem('mezania');
      var rev = disk ? JSON.parse(disk).rev || 0 : 0;
      if (a.rev !== rev + 1) return { ok: false, json: disk };
      localStorage.setItem('mezania', a.json); return { ok: true };
    },
    schedule: function (p) { window.__plan = p; return true; },
    notify: function (n) { toast('🔔 ' + n.title + ' — ' + n.body, 3500); return true; },
    requestNotifications: function () { return true; },
    scanLive: function () { return C.parseReceipt('LULU HYPERMARKET\nTAX INVOICE\n' + new Date().toLocaleDateString('en-GB') + '\nSub Total 9.000\nVAT 0.450\nTOTAL 9.450', { base: state.settings.currency }); },
    pickStatement: function () {
      var d = function (k) { var x = new Date(); x.setDate(x.getDate() - k); return x.toLocaleDateString('en-GB'); };
      return { name: 'statement-demo.pdf', text: ['Date Description Debit Credit Balance',
        d(6) + ' Opening Balance 500.000', d(5) + ' POS LULU HYPERMARKET 12.500 487.500', d(4) + ' SALARY CREDIT 800.000 1,287.500',
        d(2) + ' SHELL OMAN BARKA 14.700 1,272.800', d(1) + ' ATM WITHDRAWAL 20.000 1,252.800'].join('\n') };
    },
    setAppearance: function () { return true; },
    scanItem: function () { return { barcode: '6281007000123', price: 0.65 }; },
    pickPhoto: function () { return C.parseReceipt('Cafe Nero\nGrand Total OMR 4.410', { base: state.settings.currency }); },
    pickPDF: function () { return C.parseReceipt('Omantel\nInvoice\nAmount Due 18.900', { base: state.settings.currency }); },
    exportBackup: function (a) {
      var blob = new Blob([a.json], { type: 'application/json' });
      var u = URL.createObjectURL(blob), el = document.createElement('a');
      el.href = u; el.download = a.name; el.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
      return true;
    },
    importBackup: function () { return null; },
    exportFile: function (a) {
      var blob = new Blob(['﻿' + a.text], { type: (a.mime || 'text/plain') + ';charset=utf-8' });
      var u = URL.createObjectURL(blob), el = document.createElement('a');
      el.href = u; el.download = a.name; el.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
      return true;
    },
    printReport: function () { window.print(); return true; },
    haptic: function () { return true; },
    openShortcuts: function () { toast(T('يفتح تطبيق الاختصارات على الآيفون')); return true; },
    setLanguage: function () { return true; },
    // محاكاة Claude في المتصفح: لا اتصال، رد تجريبي من الملخص المحلي
    aiStatus: function () { return { hasKey: !!localStorage.getItem('mz-ai-key'), spent: +(localStorage.getItem('mz-ai-spent') || 0), cap: 2 }; },
    aiSaveKey: function (a) {
      if (!/^sk-ant-/.test((a.key || '').trim())) return Promise.reject(new Error(tl('المفتاح يبدأ عادة بـ sk-ant-', 'The key usually starts with sk-ant-')));
      localStorage.setItem('mz-ai-key', '1'); return true;
    },
    aiDeleteKey: function () { localStorage.removeItem('mz-ai-key'); return true; },
    aiAsk: function (a) {
      var s = C.summary(state, new Date()), top = s.byCategory[0];
      var spent = +(localStorage.getItem('mz-ai-spent') || 0) + 0.012;
      localStorage.setItem('mz-ai-spent', spent);
      var text = (top ? C.L('أكثر صرفك هذه الفترة على ', 'Your top spending this period is ') + top.name + ': ' + C.formatMoney(top.spent, s.currency) : C.L('لا توجد مصاريف بعد.', 'No spending yet.')) +
        '\n' + C.L('(رد تجريبي في المتصفح — على الآيفون يجيب Claude)', '(Browser demo reply — Claude answers on the iPhone)');
      return new Promise(function (ok) { setTimeout(function () { ok({ text: text, content: [{ type: 'text', text: text }], cost: 0.012, spent: spent, cap: 2 }); }, 700); });
    }
  };

  // ------------------------------------------------------------ الأيقونات
  var ICONS = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    chart: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
    wallet: '<path d="M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/><path d="M3 7l12-4v4"/><path d="M16.5 13.5h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    chev: '<path d="M15 6l-6 6 6 6"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 9.5"/>',
    wait: '<path d="M6 3h12M6 21h12"/><path d="M7 3v3l5 6-5 6v3M17 3v3l-5 6 5 6v3"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    inArrow: '<path d="M17 7L7 17M7 9v8h8"/>',
    outArrow: '<path d="M7 17L17 7M9 7h8v8"/>',
    back: '<path d="M9 6l6 6-6 6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>'
  };
  function icon(n, cls) { return '<svg class="i ' + (cls || '') + (n === 'back' || n === 'chev' ? ' flip' : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>'; }

  // ------------------------------------------------------------ الحالة
  var state = C.defaultState();
  var tab = 'home';
  var txFilter = { q: '', type: 'all' };
  var anRange = 'period'; // فترة شاشة التحليل: period | week | month | year

  function save(msg) {
    state.rev = (state.rev || 0) + 1;
    return call('saveState', { json: JSON.stringify(state), rev: state.rev }).then(function (r) {
      if (r && r.ok === false) {
        state = C.migrate(r.json ? JSON.parse(r.json) : null);
        toast(T('وصلت حركة جديدة أثناء التعديل. حُدّثت البيانات، فأعد المحاولة.'));
        render();
        return false;
      }
      reschedule();
      if (msg) toast(msg);
      return true;
    });
  }
  function reschedule() {
    call('schedule', C.plan(state, new Date()));
  }
  // داخل التطبيق يكفي التنبيه على الشاشة: لا نرسل إشعارا عن حركة أدخلتها بنفسك، فقط تجاوز الحدود
  function notifyAll(list) { (list || []).filter(function (n) { return /^(th|dua)-/.test(String(n.id)); }).forEach(function (n) { call('notify', n); }); }

  window.onNativeEvent = function (name, data) {
    if (name === 'stateChanged' && data) { state = C.migrate(JSON.parse(data)); render(); }
    if (name === 'foreground') { reschedule(); render(); }
  };

  // ------------------------------------------------------------ أدوات
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cur() { return state.settings.currency; }
  function en() { return state.settings.lang === 'en'; }
  var EN = window.I18N_EN || {};
  // النص العربي مفتاح الترجمة: في الإنجليزية يُستبدل بمقابله إن وُجد
  function T(ar) { return en() && Object.prototype.hasOwnProperty.call(EN, ar) ? EN[ar] : ar; }
  function applyLang() {
    C.setLang(state.settings.lang);
    document.documentElement.lang = en() ? 'en' : 'ar';
    document.documentElement.dir = en() ? 'ltr' : 'rtl';
    document.title = en() ? 'Mezania' : T('ميزانيتي');
  }
  // ------------------------------------------------------------ الثيمات
  // colors: لمعاينة البطاقة [الرأس، الخلفية، البطاقة، العلامة]؛ bar: لون نص شريط الحالة فوق الرأس
  var THEMES = [
    { id: 'blue', ar: 'أزرق ميزانيتي', en: 'Mezania blue', dar: 'الأصلي، ويتبع الوضع الليلي للجهاز', den: 'The original; follows dark mode', layout: 'cards', mode: 'auto', bar: 'light', colors: ['#185fa5', '#f4f6fa', '#ffffff', '#378add'] },
    { id: 'night', ar: 'ليل وذهب', en: 'Night & gold', dar: 'داكن دائما، رقم كبير بلا رأس ملوّن', den: 'Always dark, big number, no coloured header', layout: 'glass', mode: 'dark', bar: 'light', colors: ['#0b0f1a', '#0b0f1a', '#141a29', '#d9b26a'] },
    { id: 'sand', ar: 'رملي', en: 'Sand', dar: 'ألوان دافئة، صفحة مسطحة وقائمة بخطوط', den: 'Warm tones, flat page, ruled list', layout: 'flat', mode: 'light', bar: 'dark', colors: ['#f6f1e7', '#f6f1e7', '#fffdf8', '#b5582f'] },
    { id: 'mint', ar: 'نعناعي', en: 'Mint', dar: 'أخضر هادئ، مضغوط ليعرض حركات أكثر', den: 'Calm green, compact to show more', layout: 'compact', mode: 'light', bar: 'light', colors: ['#0f6b4f', '#eef6f2', '#ffffff', '#13855f'] },
    { id: 'plum', ar: 'بنفسجي', en: 'Plum', dar: 'رأس متدرج كبير وأيقونات دائرية', den: 'Big gradient header, round icons', layout: 'bold', mode: 'light', bar: 'light', colors: ['#5b2a9e', '#f5f2fb', '#ffffff', '#9b6ae0'] }
  ];
  var LAYOUTS = [['auto', 'حسب الثيم', 'Match theme'], ['cards', 'بطاقات', 'Cards'], ['glass', 'زجاجي', 'Glass'], ['flat', 'مسطح', 'Flat'], ['compact', 'مضغوط', 'Compact'], ['bold', 'عريض', 'Bold']];
  var lastLook = '';
  function themeOf(id) { return THEMES.find(function (x) { return x.id === id; }) || THEMES[0]; }
  function applyTheme() {
    var th = themeOf(state.settings.theme), lay = state.settings.layout && state.settings.layout !== 'auto' ? state.settings.layout : th.layout;
    var root = document.documentElement;
    if (th.id === 'blue') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', th.id);
    if (lay === 'cards') root.removeAttribute('data-layout'); else root.setAttribute('data-layout', lay);
    var look = th.mode + '|' + th.bar;
    if (look !== lastLook) { lastLook = look; call('setAppearance', { mode: th.mode, bar: th.bar }).catch(function () {}); }
  }
  function viewTheme() {
    var back = '<button class="ib" data-go="settings" aria-label="' + tl('رجوع', 'Back') + '">' + icon('back') + '</button>';
    var st = state.settings, h = header({ title: tl('المظهر', 'Appearance'), short: true, left: back });
    h += '<div class="body" style="margin-top:14px"><div class="sec"><h2>' + tl('الثيم', 'Theme') + '</h2></div><div class="themes">' +
      THEMES.map(function (t) {
        var c = t.colors;
        return '<button data-theme-id="' + t.id + '" class="' + (themeOf(st.theme).id === t.id ? 'on' : '') + '"><div class="pv" style="background:' + c[1] + '">' +
          '<i style="height:34px;background:' + c[0] + ';border-radius:0 0 10px 10px"></i>' +
          '<i style="height:14px;margin:8px 8px 0;border-radius:5px;background:' + c[2] + '"></i>' +
          '<i style="height:14px;margin:5px 8px 0;border-radius:5px;background:' + c[2] + '"></i>' +
          '<i style="height:8px;width:40%;margin:6px 8px 0;border-radius:4px;background:' + c[3] + '"></i></div>' +
          '<b>' + tl(t.ar, t.en) + '</b><span>' + tl(t.dar, t.den) + '</span></button>';
      }).join('') + '</div>';
    h += '<div class="sec"><h2>' + tl('طريقة العرض', 'Layout') + '</h2></div><div class="card"><p class="small muted" style="margin:0">' +
      tl('كل ثيم يأتي بطريقة عرض، وتقدر تختار غيرها.', 'Each theme comes with a layout; you can pick another.') + '</p><div class="layouts">' +
      LAYOUTS.map(function (l) { return '<button data-layout-id="' + l[0] + '" class="' + ((st.layout || 'auto') === l[0] ? 'on' : '') + '">' + tl(l[1], l[2]) + '</button>'; }).join('') + '</div></div>';
    return h + '</div>';
  }

  function langSelect(id) {
    return '<select class="in" id="' + id + '"><option value="ar"' + (en() ? '' : ' selected') + T('>العربية</option><option value="en"') + (en() ? ' selected' : '') + '>English</option></select>';
  }
  function hidden() { return !!state.settings.hideAmounts; }
  function plain(v, c) { return C.formatMoney(v, c || cur()); }
  function money(v, c, always) {
    if (hidden() && !always) return '<span class="num">•••</span>';
    return '<span class="num">' + esc(plain(v, c)) + '</span>';
  }
  function amountOnly(v) {
    if (hidden()) return '•••';
    var c = C.CURRENCIES[cur()], n = Math.abs(v || 0).toFixed(c.decimals).split('.');
    n[0] = n[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 ? '-' : '') + n.join('.');
  }
  var toastTimer;
  function toast(msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function mShort(d) { return C.months()[d.getMonth()].slice(0, 3); }
  function fmtDate(iso, withTime) {
    var d = new Date(iso);
    var s = d.getDate() + ' ' + C.months()[d.getMonth()];
    if (withTime) s += T('، ') + pad(d.getHours()) + ':' + pad(d.getMinutes());
    return s;
  }
  function timeOf(iso) { var d = new Date(iso); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function localInput(iso) { var d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dayLabel(iso) {
    var k = C.dayKey(iso), today = C.dayKey(new Date()), y = C.dayKey(C.addDays(new Date(), -1));
    return k === today ? T('اليوم') : k === y ? T('أمس') : fmtDate(iso);
  }
  function catOf(id) { return C.CAT[id] || C.CAT.other; }
  function field(label, inner) { return '<label class="f"><span>' + label + '</span>' + inner + '</label>'; }
  function range(a, b) { var o = []; for (var i = a; i <= b; i++) o.push(i); return o; }
  function num(v) { var x = parseFloat(String(v || '').replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace('٫', '.').replace(/,/g, '')); return isNaN(x) ? 0 : x; }
  function numInput(id, value, ph) { return '<input class="in n" inputmode="decimal" id="' + id + '" value="' + (value || '') + '" placeholder="' + esc(ph || '') + '">'; }

  function inDays(iso) {
    var n = Math.round((C.startOfDay(iso) - C.startOfDay(new Date())) / 86400000);
    if (en()) return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 1 ? 'In ' + n + ' days' : n === -1 ? '1 day late' : (-n) + ' days late';
    if (n === 0) return T('اليوم');
    if (n === 1) return T('غدا');
    if (n === 2) return T('بعد يومين');
    if (n > 2) return T('بعد ') + n + (n <= 10 ? T(' أيام') : T(' يوما'));
    if (n === -1) return T('متأخر يوما');
    return T('متأخر ') + (-n) + (-n <= 10 ? T(' أيام') : T(' يوما'));
  }

  // ------------------------------------------------------------ عناصر مشتركة
  function header(opts) {
    return '<header class="hdr' + (opts.short ? ' short' : '') + (opts.cls ? ' ' + opts.cls : '') + '"><div class="top">' +
      (opts.left || '<span style="width:36px"></span>') +
      '<span class="title">' + opts.title + '</span>' +
      (opts.right || '<span style="width:36px"></span>') + '</div>' + (opts.body || '') + '</header>';
  }
  function eyeBtn() { return '<button class="ib" id="eye" aria-label="' + (hidden() ? T('إظهار المبالغ') : T('إخفاء المبالغ')) + '">' + icon(hidden() ? 'eyeOff' : 'eye') + '</button>'; }
  function gearBtn() { return T('<button class="ib" data-go="settings" aria-label="الإعدادات">') + icon('gear') + '</button>'; }
  function backBtn() { return T('<button class="ib" data-go="home" aria-label="رجوع">') + icon('back') + '</button>'; }

  function txItem(t) {
    var c = catOf(t.category), base = cur();
    var src = t.source === 'sms' ? T('رسالة') : t.source === 'receipt' ? T('فاتورة') : T('يدوي');
    var badge = t.review ? '<span class="badge rv">' + tl('راجِعني', 'Review') + '</span>' : t.reversedBy ? '<span class="badge">' + tl('مُسترد', 'Refunded') + '</span>' : t.fixed ? T('<span class="badge">ثابت</span>') : t.expected ? '<span class="badge">' + tl('الراتب المسجل', 'Set salary') + '</span>' : t.linked ? T('<span class="badge">مطابقة</span>') : '';
    var title = t.merchant || (t.fixed && fixedName(t.fixedId)) || c.name;
    var sub = t.fixed && t.fixedId ? fixedName(t.fixedId) : c.name + (t.sub && C.subName(t.category, t.sub) ? ' · ' + C.subName(t.category, t.sub) : '');
    var foreign = t.currency !== base && !hidden() ? '<span class="s">' + esc(C.formatMoney(t.amount, t.currency)) + '</span>' : '';
    return '<div class="item" data-tx="' + esc(t.id) + '"><div class="ic">' + c.icon + '</div><div class="grow">' +
      '<div class="t">' + esc(title) + badge + '</div><div class="m">' + esc(sub) + ' · ' + src + accTag(t) + ' · ' + timeOf(t.date) + '</div></div>' +
      '<div class="a ' + t.type + '">' + (t.type === 'credit' ? '+' : '') + money(C.amt(t, base)) + foreign + '</div></div>';
  }
  // اسم الحساب في سطر الحركة حين يوجد أكثر من حساب، ليُعرف من أين سُحب المبلغ
  function accTag(t) {
    if (state.accounts.filter(function (a) { return !a.archived; }).length < 2) return '';
    var a = state.accounts.find(function (x) { return x.id === t.accountId; });
    return ' · ' + (a ? esc(a.name) : tl('بلا حساب', 'No account'));
  }
  function fixedName(id) { var f = state.settings.fixed.find(function (x) { return x.id === id; }); return f ? f.name : ''; }

  function groupedTxns(list) {
    var h = '', last = null, buf = [], label = '', tot = 0;
    function flush() { if (buf.length) h += '<div class="day"><span>' + label + '</span>' + (tot ? '<span>' + money(tot) + '</span>' : '') + '</div>' + buf.join(''); }
    list.forEach(function (t) {
      var k = C.dayKey(t.date);
      if (k !== last) { flush(); buf = []; tot = 0; label = dayLabel(t.date); last = k; }
      buf.push(txItem(t));
      if (C.isSpend(t)) tot += C.amt(t, cur());
    });
    flush();
    return h;
  }

  function fixedItem(f) {
    var d = new Date(f.due);
    var cls = f.status;
    var sub = f.status === 'paid' ? T('دُفع ') + fmtDate(f.paidDate) : f.status === 'upcoming' ? T('القادم ') + fmtDate(f.due) : inDays(f.due);
    var subCls = f.status === 'late' ? 'bad' : f.status === 'due' ? 'warn' : 'muted';
    var st = f.status === 'paid' ? icon('check', 'st paid') : f.status === 'late' ? icon('alert', 'st late') : f.status === 'due' ? icon('wait', 'st due') : icon('clock', 'st upcoming');
    var shown = f.status === 'paid' ? new Date(f.paidDate) : d;
    return '<div class="item" data-fixed="' + esc(f.id) + '"><div class="date ' + cls + '"><b>' + shown.getDate() + '</b><span>' + mShort(shown) + '</span></div>' +
      '<div class="grow"><div class="t">' + esc(f.name) + '</div><div class="m"><span class="' + subCls + '">' + esc(sub) + '</span> · ' + esc(f.everyLabel) + '</div></div>' +
      '<div class="a">' + money(f.status === 'paid' ? f.paidAmount : f.amount) + '</div>' +
      (f.status === 'due' || f.status === 'late' ? '<button class="paybtn" data-pay="' + esc(f.id) + T('">تم الدفع</button>') : st) + '</div>';
  }

  function ring(f) {
    var r = 30, c = 2 * Math.PI * r, v = Math.min(1, Math.max(0, f));
    return '<svg class="ring" viewBox="0 0 76 76"><circle cx="38" cy="38" r="' + r + '" fill="none" style="stroke:var(--ring-track)" stroke-width="7"/>' +
      '<circle cx="38" cy="38" r="' + r + '" fill="none" style="stroke:' + (f > 1 ? '#ffb4a8' : 'var(--hdr-fill)') + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (c * v) + ' ' + c + '" transform="rotate(-90 38 38)"/>' +
      '<text x="38" y="38" text-anchor="middle" font-size="16" font-weight="700" style="fill:var(--hdr-ink)">' + Math.round(f * 100) + T('٪</text>') +
      T('<text x="38" y="52" text-anchor="middle" font-size="9.5" style="fill:var(--hdr-muted)">مصروف</text></svg>');
  }

  // ------------------------------------------------------------ الرئيسية
  function viewHome() {
    var s = C.summary(state, new Date());
    var noBudget = !(s.budget > 0);
    var used = s.budget > 0 ? s.spent / s.budget : 0;
    var elapsed = (s.period.dayIndex + 1) / s.period.days;
    var pill = noBudget ? '' : used > 1 ? T('<span class="pill bad">تجاوزت الميزانية</span>') : used > elapsed + 0.08 ? T('<span class="pill warn">أسرع من الخطة</span>') : T('<span class="pill">ضمن الخطة</span>');
    var fixedLeft = s.fixedItems.filter(function (f) { return f.status !== 'paid'; }).reduce(function (a, f) { return a + f.amount; }, 0);
    var body = T('<div class="hero"><div class="grow"><div class="row" style="gap:8px"><span class="k">آمن للصرف</span>') + pill + '</div>' +
      '<div class="big">' + amountOnly(noBudget ? 0 : s.remaining) + ' <small>' + esc(C.curShort(cur())) + '</small></div>' +
      T('<div class="k">حتى الراتب القادم · بقي ') + s.period.daysLeft + T(' يوما</div></div>') + ring(used) + '</div>' +
      T('<div class="chips"><div><span>حد اليوم</span><b>') + amountOnly(Math.max(0, s.todayLeft)) + '</b></div>' +
      T('<div><span>التزامات باقية</span><b>') + (fixedLeft ? '−' : '') + amountOnly(fixedLeft) + '</b></div>' +
      T('<div><span>الادخار</span><b>') + (s.savings ? '−' : '') + amountOnly(s.savings) + '</b></div></div>';
    var h = header({ cls: 'home', title: C.months()[new Date().getMonth()], left: gearBtn(), right: eyeBtn(), body: body });
    h += '<div class="pair">' +
      '<div class="c"><div class="k" style="color:var(--in)">' + icon('inArrow') + T('الدخل</div><div class="v">') + money(s.income) + '</div></div>' +
      '<div class="c"><div class="k" style="color:var(--out)">' + icon('outArrow') + T('المصروف</div><div class="v">') + money(s.spent) + '</div></div></div>';
    h += T('<div class="body"><form class="quick" id="quick"><input class="in" id="quickText" placeholder="اكتب بسرعة: قهوة 1.5" autocomplete="off"><button class="qb" aria-label="إضافة">') + icon('plus') + '</button></form>';
    var nReview = state.txns.filter(function (t) { return t.review; }).length;
    if (nReview) h += '<button class="tip rvtip" data-review="1">' + icon('alert') + '<div><b>' + nReview + tl(' حركة تحتاج مراجعة', ' transactions need a look') + '</b>' + tl('لم أتأكد من فئتها أو حسابها. اضغط للتأكيد.', 'Category or account unsure. Tap to confirm.') + '</div></button>';
    h += listsCard();
    if (noBudget) h += T('<div class="empty" style="margin-top:14px">أدخل راتبك ليُحسب المتبقي وحد اليوم.<br><button data-go="budget">حساب الميزانية</button></div>');

    var pending = s.fixedItems.filter(function (f) { return f.status === 'late' || f.status === 'due'; })
      .sort(function (a, b) { return new Date(a.due) - new Date(b.due); });
    h += T('<div class="sec"><h2>الالتزامات القادمة</h2><button class="more" data-go="budget">الكل</button></div>');
    if (pending.length) h += pending.slice(0, 2).map(fixedItem).join('');
    else if (state.settings.fixed.length) h += T('<div class="empty">دفعت كل التزامات هذا الشهر ✓</div>');
    else h += T('<div class="empty">أضف الإيجار والجمعية والمدرسة وغيرها لتُخصم من راتبك.<br><button id="fx-add">إضافة التزام</button></div>');

    var recent = state.txns.slice(0, 6);
    h += T('<div class="sec"><h2>آخر الحركات</h2><button class="more" data-go="txns">الكل</button></div>');
    h += recent.length ? groupedTxns(recent).replace('<div class="day">', '<div class="day" style="margin-top:0">') : T('<div class="empty">لا حركات بعد. اضغط + للإضافة، أو اضبط رسائل البنك من الإعدادات.</div>');
    return h + '</div>';
  }

  // ------------------------------------------------------------ الحركات
  function viewTxns() {
    if (txFilter.type === 'review' && !state.txns.some(function (t) { return t.review; })) txFilter.type = 'all';
    var q = txFilter.q.trim().toLowerCase();
    var list = state.txns.filter(function (t) {
      if (txFilter.type === 'debit' && !C.isSpend(t)) return false;
      if (txFilter.type === 'credit' && t.type !== 'credit') return false;
      if (txFilter.type === 'fixed' && !t.fixed) return false;
      if (txFilter.type === 'review' && !t.review) return false;
      if (!q) return true;
      return ((t.merchant || '') + ' ' + catOf(t.category).name + ' ' + C.subName(t.category, t.sub) + ' ' + (t.note || '') + ' ' + fixedName(t.fixedId)).toLowerCase().indexOf(q) !== -1;
    });
    var h = header({ title: T('الحركات'), short: true, right: eyeBtn(),
      body: T('<input class="in" id="q" placeholder="بحث بالمتجر أو الفئة" value="') + esc(txFilter.q) + '" style="margin-top:12px;background:var(--card);color:var(--ink);border:0">' });
    h += '<div class="body" style="margin-top:14px"><div class="seg" id="tf">' + [['all', T('الكل')], ['debit', T('المصروف')], ['fixed', T('الثابتة')], ['credit', T('الدخل')]].concat(state.txns.some(function (t) { return t.review; }) || txFilter.type === 'review' ? [['review', tl('للمراجعة', 'Review')]] : []).map(function (o) {
      return '<button data-v="' + o[0] + '" class="' + (txFilter.type === o[0] ? 'on' : '') + '">' + o[1] + '</button>';
    }).join('') + '</div>';
    h += '<button class="card askcta" data-go="recon"><span>📄</span><span class="grow"><b>' + tl('مطابقة كشف الحساب', 'Check bank statement') + '</b><span class="small muted">' + tl('PDF من البنك: ما الناقص وما الزائد؟', 'Bank PDF: what is missing or extra?') + '</span></span>' + icon('chev') + '</button>';
    h += list.length ? groupedTxns(list) : T('<div class="empty">لا نتائج.</div>');
    return h + '</div>';
  }

  // ------------------------------------------------------------ التحليل
  var DONUT = ['var(--d1)', 'var(--d2)', 'var(--d3)', 'var(--d4)', 'var(--d5)'];
  function donut(list, total) {
    var r = 46, c = 2 * Math.PI * r, off = 0;
    var top = list.slice(0, 4), rest = list.slice(4).reduce(function (a, x) { return a + x.spent; }, 0);
    var parts = top.map(function (x) { return { name: x.name, v: x.spent }; });
    if (rest > 0) parts.push({ name: T('أخرى'), v: rest });
    var arcs = parts.map(function (p, i) {
      var len = c * p.v / (total || 1);
      var s = '<circle cx="64" cy="64" r="' + r + '" fill="none" style="stroke:' + DONUT[i] + '" stroke-width="16" stroke-dasharray="' + Math.max(0, len - 1.5) + ' ' + c + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 64 64)"/>';
      off += len; return s;
    }).join('');
    var svg = '<svg viewBox="0 0 128 128"><circle cx="64" cy="64" r="' + r + '" fill="none" stroke="var(--soft)" stroke-width="16"/>' + arcs +
      '<text x="64" y="62" text-anchor="middle" font-size="17" font-weight="700" fill="var(--ink)">' + esc(amountOnly(total)) + '</text>' +
      '<text x="64" y="80" text-anchor="middle" font-size="11" fill="var(--muted)">' + esc(C.curShort(cur())) + '</text></svg>';
    var legend = parts.map(function (p, i) {
      return '<div class="l"><span><i style="background:' + DONUT[i] + '"></i>' + esc(p.name) + '</span><span class="muted">' + Math.round(p.v / (total || 1) * 100) + T('٪</span></div>');
    }).join('');
    return '<div class="donut">' + svg + '<div class="legend">' + legend + '</div></div>';
  }

  function monthBars(hist) {
    var max = hist.reduce(function (m, x) { return Math.max(m, x.spent); }, 0) || 1;
    return '<div class="bars">' + hist.map(function (x, i) {
      var on = i === hist.length - 1;
      return '<div class="b' + (on ? ' on' : '') + '"><em>' + (x.spent ? (hidden() ? '' : Math.round(x.spent)) : '') + '</em><i style="height:' + Math.max(2, x.spent / max * 82) + '%"></i><span>' + x.label.slice(0, 3) + '</span></div>';
    }).join('') + '</div>';
  }

  function cumChart(s) {
    var W = 320, H = 130, P = { l: 6, r: 6, t: 8, b: 18 };
    var pts = s.cumulative, n = pts.length;
    var max = Math.max(s.budget, pts.reduce(function (m, p) { return Math.max(m, p.actual || 0); }, 0)) || 1;
    var x = function (i) { var f = (W - P.l - P.r) * (i / Math.max(1, n - 1)); return en() ? P.l + f : W - P.r - f; };
    var y = function (v) { return H - P.b - (H - P.t - P.b) * (v / max); };
    var plan = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.plan).toFixed(1); }).join(' ');
    var act = pts.filter(function (p) { return p.actual != null; });
    var actual = act.map(function (p, i) { return (i ? 'L' : 'M') + x(p.day).toFixed(1) + ' ' + y(p.actual).toFixed(1); }).join(' ');
    var area = act.length ? actual + ' L' + x(act[act.length - 1].day).toFixed(1) + ' ' + (H - P.b) + ' L' + x(0) + ' ' + (H - P.b) + ' Z' : '';
    var lastA = act[act.length - 1];
    var over = lastA && lastA.actual > pts[lastA.day].plan;
    var col = over ? 'var(--warn)' : 'var(--brand-2)';
    var labels = [0, Math.floor((n - 1) / 2), n - 1].map(function (i) {
      var d = new Date(pts[i].date);
      return '<text x="' + x(i) + '" y="' + (H - 4) + '" text-anchor="middle">' + d.getDate() + ' ' + mShort(d) + '</text>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<path d="' + area + '" fill="' + col + '" opacity=".12"/>' +
      '<path d="' + plan + '" fill="none" stroke="var(--muted)" stroke-width="1.4" stroke-dasharray="4 4"/>' +
      '<path d="' + actual + '" fill="none" stroke="' + col + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      (lastA ? '<circle cx="' + x(lastA.day) + '" cy="' + y(lastA.actual) + '" r="4" fill="' + col + '"/>' : '') + labels + '</svg>' +
      '<div class="lg"><span><i style="background:' + col + T('"></i>صرفك</span><span><i style="background:var(--muted)"></i>الخطة</span></div>');
  }

  function healthRing(score) {
    var v = score == null ? 0 : score / 100, r = 26, c = 2 * Math.PI * r;
    var col = score == null ? 'var(--line)' : score >= 80 ? 'var(--good)' : score >= 60 ? 'var(--brand-2)' : score >= 40 ? 'var(--warn)' : 'var(--bad)';
    return '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="' + r + '" fill="none" stroke="var(--soft)" stroke-width="7"/>' +
      '<circle cx="32" cy="32" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (c * v) + ' ' + c + '" transform="rotate(-90 32 32)"/>' +
      '<text x="32" y="37" text-anchor="middle" font-size="16" font-weight="700" fill="var(--ink)">' + (score == null ? '—' : score) + '</text></svg>';
  }

  // تفصيل كل فئة على فئاتها الفرعية في الفترة الحالية
  function subBreakdown(s) {
    var start = new Date(s.period.start), end = new Date(s.period.end), base = cur(), by = {};
    state.txns.forEach(function (t) {
      var d = new Date(t.date);
      if (d < start || d >= end || !C.isSpend(t)) return;
      var k = t.category; by[k] = by[k] || { total: 0, subs: {} };
      var v = C.amt(t, base); by[k].total += v;
      var sk = t.sub || ''; by[k].subs[sk] = (by[k].subs[sk] || 0) + v;
    });
    var cats = Object.keys(by).filter(function (k) { return C.CAT[k] && C.CAT[k].subs.length; }).sort(function (a, b) { return by[b].total - by[a].total; });
    if (!cats.length) return '';
    return T('<div class="card"><b style="display:block;margin-bottom:6px">التفاصيل داخل كل فئة</b>') + cats.map(function (k) {
      var c = C.CAT[k], subs = by[k].subs;
      var rows = Object.keys(subs).sort(function (a, b) { return subs[b] - subs[a]; }).map(function (sk) {
        return '<div class="sb"><span>' + esc(C.subName(k, sk) || T('بدون تحديد')) + '</span><i style="width:' + Math.max(4, subs[sk] / by[k].total * 100) + '%"></i><span class="num">' + esc(amountOnly(subs[sk])) + '</span></div>';
      }).join('');
      return '<div class="sbg"><div class="row between"><span>' + c.icon + ' ' + esc(c.name) + '</span><b>' + money(by[k].total) + '</b></div>' + rows + '</div>';
    }).join('') + '</div>';
  }

  // منتقي الفترة: دورة الراتب، أسبوع، شهر ميلادي، سنة
  function rangePicker() {
    var opts = [['period', T('الدورة')], ['week', T('أسبوع')], ['month', T('شهر')], ['year', T('سنة')]];
    return '<div class="seg anseg" role="tablist" aria-label="' + esc(T('فترة التحليل')) + '">' + opts.map(function (o) {
      return '<button role="tab" aria-selected="' + (anRange === o[0]) + '" data-anr="' + o[0] + '" class="' + (anRange === o[0] ? 'on' : '') + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  }
  function rangeSummaryCard() {
    var r = C.rangeOf(state, anRange, new Date());
    var sum = C.rangeSummary(state, r.start, r.end);
    return '<div class="card"><div class="row between" style="margin-bottom:8px"><b>' + T('ملخص الفترة') + '</b>' +
      '<span class="small muted">' + sum.count + T(' حركة · ') + sum.days + T(' يوم') + '</span></div>' +
      '<div class="line"><span class="k">' + T('المصروف') + '</span><span>' + money(sum.spent) + '</span></div>' +
      '<div class="line"><span class="k">' + T('الدخل') + '</span><span>' + money(sum.income) + '</span></div>' +
      '<div class="line"><span class="k">' + T('متوسط اليوم') + '</span><span>' + money(sum.dailyAverage) + '</span></div>' +
      '<div class="line total"><span>' + T('الصافي') + '</span><b>' + money(sum.net) + '</b></div></div>';
  }
  // متوسط الصرف حسب يوم الأسبوع — أعمدة بسيطة تكشف أعلى الأيام صرفا
  function weekdayCard() {
    var wk = C.weekdayAverages(state, new Date(), 8);
    var max = Math.max.apply(null, wk.map(function (x) { return x.average; }).concat([0.0001]));
    var top = wk.slice().sort(function (a, b) { return b.average - a.average; })[0];
    var bars = wk.map(function (x) {
      var pct = Math.round(x.average / max * 100);
      var isTop = top && x.average > 0 && x.day === top.day;
      return '<div class="wk-col"><div class="wk-bar-wrap"><div class="wk-bar ' + (isTop ? 'top' : '') + '" style="height:' + Math.max(3, pct) + '%" title="' + esc(x.name + ': ' + plain(x.average)) + '"></div></div>' +
        '<div class="wk-lbl small muted">' + esc(x.name.slice(0, en() ? 3 : 3)) + '</div></div>';
    }).join('');
    return '<div class="card"><div class="row between" style="margin-bottom:10px"><b>' + T('متوسط الصرف حسب اليوم') + '</b>' +
      '<span class="small muted">' + T('آخر 8 أسابيع') + '</span></div><div class="wk-chart">' + bars + '</div>' +
      (top && top.average > 0 ? '<div class="small muted" style="margin-top:8px">' + T('أعلى صرفا: ') + esc(top.name) + T(' بمتوسط ') + plain(top.average) + '</div>' : '') + '</div>';
  }

  function viewAnalysis() {
    var s = C.summary(state, new Date());
    var ins = C.insights(state, new Date());
    var h = header({ title: T('التحليل'), short: true, right: eyeBtn() });
    h += '<div class="body" style="margin-top:14px">';
    h += '<button class="card askcta" data-go="ask"><span>✨</span><span class="grow"><b>' + tl('اسأل عن صرفك', 'Ask about your spending') + '</b><span class="small muted">' + tl('مثل: وين أصرف أكثر؟ (Claude بمفتاحك)', 'e.g. Where do I spend the most? (Claude, your key)') + '</span></span>' + icon('chev') + '</button>';
    h += rangePicker() + rangeSummaryCard();
    h += weekdayCard();
    h += T('<div class="card"><div class="row between" style="margin-bottom:10px"><b>الصرف شهريا</b><span class="small muted">دون الالتزامات الثابتة</span></div>') + monthBars(s.history) + '</div>';
    h += T('<div class="card"><b style="display:block;margin-bottom:10px">التوزيع على الفئات</b>') + (s.spent > 0 ? donut(s.byCategory.filter(function (x) { return x.spent > 0; }).sort(function (a, b) { return b.spent - a.spent; }), s.spent) : T('<div class="muted small">لا مصروفات هذا الشهر بعد.</div>')) + '</div>';
    h += subBreakdown(s);
    h += '<div class="card health">' + healthRing(s.health.score) + T('<div class="grow"><b>الصحة المالية ') + (s.health.score == null ? '' : '· ' + esc(s.health.label)) + '</b>' +
      '<div class="small muted">' + (s.health.reasons.length ? s.health.reasons.map(esc).join(T('، ')) : s.health.score == null ? T('أدخل راتبك من صفحة الميزانية.') : T('صرفك ضمن الخطة.')) + '</div></div></div>';
    if (ins.length) {
      h += T('<div class="sec"><h2>مقترحات</h2></div>') + ins.slice(0, 4).map(function (i) {
        return '<div class="tip ' + (i.level === 'alert' ? 'alert' : '') + '">' + icon(i.level === 'alert' ? 'alert' : 'bulb') + '<div><b>' + esc(i.title) + '</b>' + esc(i.body) + '</div></div>';
      }).join('');
    }
    h += T('<div class="card" style="margin-top:10px"><b style="display:block;margin-bottom:6px">الصرف التراكمي مقابل الخطة</b>') + cumChart(s) + '</div>';
    return h + '</div>';
  }

  // ------------------------------------------------------------ الحسابات والمحافظ
  var ACC_ICON = { bank: '🏦', cash: '💵', card: '💳', wallet: '📲' };
  function accountsSection() {
    var bals = C.accountBalances(state);
    var active = bals.filter(function (b) { return !b.archived; });
    var h = T('<div class="sec"><h2>الحسابات والمحافظ</h2><button class="more" id="acc-add">+ إضافة</button></div>');
    if (!active.length) {
      return h + T('<div class="empty">أضف حساباتك (بنك، نقد، بطاقة) لتتابع رصيد كل واحد، وتسجّل التحويلات بينها دون أن تُحسب دخلا أو مصروفا.<br><button id="acc-add2">إضافة أول حساب</button></div>');
    }
    var total = active.reduce(function (a, b) { return a + b.inBase; }, 0);
    h += '<div class="card">';
    h += active.map(function (b) {
      return '<button class="lrow" data-account="' + esc(b.id) + '"><span class="li">' + (ACC_ICON[b.type] || '🏦') + '</span>' +
        '<span class="grow"><span>' + esc(b.name) + '</span><span class="small muted" style="display:block">' + esc(b.typeName) + '</span></span>' +
        '<span class="num' + (b.balance < 0 ? ' neg' : '') + '">' + (hidden() ? '•••' : esc(plain(b.balance, b.currency))) + '</span>' + icon('chev') + '</button>';
    }).join('');
    h += T('<div class="line total" style="padding:10px 2px 2px"><span>المجموع</span><b>') + money(total) + '</b></div></div>';
    if (active.length >= 2) h += T('<button class="btn ghost" id="tr-open" style="margin-top:8px">↔ تحويل بين الحسابات</button>');
    return h;
  }
  function openAccount(id) {
    var a = state.accounts.find(function (x) { return x.id === id; }) || { name: '', type: 'bank', currency: cur(), opening: '', archived: false };
    openSheet('<h2>' + (id ? T('تعديل الحساب') : T('حساب جديد')) + '</h2>' +
      field(T('الاسم'), '<input class="in" id="ac-name" value="' + esc(a.name) + T('" placeholder="بنك مسقط، نقد، فيزا">')) +
      '<div class="grid2">' +
      field(T('النوع'), '<select class="in" id="ac-type">' + Object.keys(C.ACCOUNT_TYPES).map(function (k) { return '<option value="' + k + '"' + (k === a.type ? ' selected' : '') + '>' + esc(C.accountTypeName(k)) + '</option>'; }).join('') + '</select>') +
      field(T('العملة'), '<select class="in" id="ac-cur">' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === a.currency ? ' selected' : '') + '>' + C.curShort(k) + '</option>'; }).join('') + '</select>') +
      '</div>' +
      field(T('الرصيد الافتتاحي'), numInput('ac-opening', a.opening, '0')) +
      (id ? '<label class="toggle"><div><div>' + T('مؤرشف') + '</div><div class="small muted">' + T('يُخفى من القوائم') + '</div></div><span class="switch"><input type="checkbox" id="ac-arch"' + (a.archived ? ' checked' : '') + '><i></i></span></label>' : '') +
      '<button class="btn" id="ac-save" data-id="' + esc(id || '') + T('">حفظ</button>') +
      (id ? '<button class="btn danger" id="ac-del" data-id="' + esc(id) + T('">حذف الحساب</button>') : ''));
  }
  function openTransfer() {
    var accs = state.accounts.filter(function (a) { return !a.archived; });
    if (accs.length < 2) return toast(T('تحتاج حسابين على الأقل'));
    function opts(sel) { return accs.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === sel ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join(''); }
    openSheet(T('<h2>تحويل بين الحسابات</h2><p class="muted small" style="margin-top:-6px">لا يُحسب دخلا ولا مصروفا؛ ينقل الرصيد فقط.</p>') +
      '<div class="grid2">' +
      field(T('من'), '<select class="in" id="tr-from">' + opts(accs[0].id) + '</select>') +
      field(T('إلى'), '<select class="in" id="tr-to">' + opts(accs[1].id) + '</select>') + '</div>' +
      '<div class="grid2">' + field(T('المبلغ'), numInput('tr-amount', '', '0.000')) +
      field(T('العملة'), '<select class="in" id="tr-cur">' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === cur() ? ' selected' : '') + '>' + C.curShort(k) + '</option>'; }).join('') + '</select>') + '</div>' +
      field(T('التاريخ'), '<input class="in" type="datetime-local" id="tr-date" value="' + localInput(new Date().toISOString()) + '">') +
      field(T('ملاحظة'), '<input class="in" id="tr-note" value="">') +
      T('<button class="btn" id="tr-save">تحويل</button>'));
  }

  // ------------------------------------------------------------ الاشتراكات
  function subscriptionsSection() {
    var r = C.subscriptionsSummary(state, new Date());
    var h = T('<div class="sec"><h2>الاشتراكات</h2><button class="more" id="sub-add">+ إضافة</button></div>');
    if (!r.count) {
      return h + T('<div class="empty">تابع اشتراكاتك الشهرية (بث، جوال، نادي…) بيوم فوترتها، فتعرف متى تُخصم ومجموعها، وتلغي ما لا تستخدمه.<br><button id="sub-add2">إضافة أول اشتراك</button></div>');
    }
    h += T('<div class="small muted" style="margin:-4px 4px 8px">مجموعها الشهري ') + money(r.monthlyTotal) + T(' · سنويا ') + money(r.yearlyTotal) + '</div>';
    var chip = { paid: ['ok', '✓'], late: ['bad', '•'], due: ['muted', '•'] };
    h += '<div class="card">' + r.items.map(function (it) {
      var c = chip[it.status] || chip.due;
      return '<button class="lrow" data-subedit="' + esc(it.id) + '"><span class="li">' + (C.CAT[it.category] ? C.CAT[it.category].icon : '🔁') + '</span>' +
        '<span class="grow"><span>' + esc(it.name) + '</span><span class="small muted" style="display:block">' + esc(it.everyLabel) + (it.day ? T(' · يوم ') + it.day : '') + '</span></span>' +
        '<span style="text-align:left"><span class="num" style="display:block">' + (hidden() ? '•••' : esc(plain(it.amount, it.currency))) + '</span>' +
        '<span class="small ' + c[0] + '">' + c[1] + ' ' + T(it.status === 'paid' ? 'دُفع' : it.status === 'late' ? 'متأخر' : 'مستحق') + '</span></span>' + icon('chev') + '</button>';
    }).join('') + '</div>';
    return h;
  }
  function openSubscription(id) {
    var list = (state.settings.subs || []);
    var s = list.find(function (x) { return x.id === id; }) || { name: '', amount: '', currency: cur(), every: 1, day: null, category: 'fun', statementDay: null, minPayment: '', active: true };
    var cats = C.CATEGORIES.filter(function (c) { return c.type === 'debit' && c.id !== 'fixed'; });
    openSheet('<h2>' + (id ? T('تعديل الاشتراك') : T('اشتراك جديد')) + '</h2>' +
      field(T('الاسم'), '<input class="in" id="sb-name" value="' + esc(s.name) + T('" placeholder="Netflix، نادي، إنترنت">')) +
      '<div class="grid2">' + field(T('المبلغ'), numInput('sb-amount', s.amount, '0.000')) +
      field(T('العملة'), '<select class="in" id="sb-cur">' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === (s.currency || cur()) ? ' selected' : '') + '>' + C.curShort(k) + '</option>'; }).join('') + '</select>') + '</div>' +
      '<div class="grid2">' + field(T('يتكرر'), '<select class="in" id="sb-every">' + Object.keys(C.EVERY).map(function (k) { return '<option value="' + k + '"' + (+k === (+s.every || 1) ? ' selected' : '') + '>' + C.EVERY[k] + '</option>'; }).join('') + '</select>') +
      field(T('يوم الفوترة'), T('<select class="in" id="sb-day"><option value="">غير محدد</option>') + range(1, 31).map(function (d) { return '<option' + (d === +s.day ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>') + '</div>' +
      field(T('الفئة'), '<select class="in" id="sb-cat">' + cats.map(function (c) { return '<option value="' + c.id + '"' + (c.id === s.category ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>'; }).join('') + '</select>') +
      '<div class="grid2">' + field(T('يوم كشف الحساب (بطاقة)'), T('<select class="in" id="sb-stmt"><option value="">—</option>') + range(1, 31).map(function (d) { return '<option' + (d === +s.statementDay ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>') +
      field(T('الحد الأدنى للسداد'), numInput('sb-min', s.minPayment, '0')) + '</div>' +
      T('<div class="hint">يوم كشف الحساب والحد الأدنى للبطاقات الائتمانية، اختياريان.</div>') +
      '<button class="btn" id="sb-save" data-id="' + esc(id || '') + T('">حفظ</button>') +
      (id ? '<button class="btn danger" id="sb-del" data-id="' + esc(id) + T('">حذف الاشتراك</button>') : ''));
  }

  // ------------------------------------------------------------ الميزانية
  function viewBudget() {
    var st = state.settings, s = C.summary(state, new Date());
    var body = '<div style="margin-top:12px">' +
      T('<div class="line"><span class="k">الراتب</span><span>') + money(s.income) + '</span></div>' +
      T('<div class="line"><span class="k">الالتزامات الثابتة (شهريا)</span><span>− ') + money(s.fixedTotal) + '</span></div>' +
      T('<div class="line"><span class="k">الادخار</span><span>− ') + money(s.savings) + '</span></div>' +
      T('<div class="line total"><span>المتاح للصرف</span><b>') + money(s.available) + '</b></div>' +
      (!s.autoBudget ? T('<div class="k" style="margin-top:4px">حددت ميزانية بيدك: ') + money(s.budget) + '</div>' : '') +
      '</div><button class="edit" id="b-edit">' + icon('edit') + T('تعديل الراتب والادخار</button>');
    var h = header({ title: T('الميزانية'), right: eyeBtn(), body: body });
    h += '<div class="body">';
    h += accountsSection();

    var items = s.fixedItems;
    var paid = items.filter(function (f) { return f.status === 'paid'; });
    var left = items.filter(function (f) { return f.status === 'due' || f.status === 'late'; }).reduce(function (a, f) { return a + f.amount; }, 0);
    h += T('<div class="sec"><h2>التزامات هذا الشهر</h2><button class="more" id="fx-add">+ إضافة</button></div>');
    if (items.length) {
      h += T('<div class="small muted" style="margin:-4px 4px 8px">دفعت ') + paid.length + T(' من ') + items.length + (left > 0 ? T(' · بقي ') + money(left) : '') + '</div>';
      var order = { late: 0, due: 1, upcoming: 2, paid: 3 };
      h += items.slice().sort(function (a, b) { return order[a.status] - order[b.status] || new Date(a.due) - new Date(b.due); }).map(fixedItem).join('');
    } else {
      h += T('<div class="empty">الإيجار، والجمعية، والمدرسة، والقرض… تُخصم من راتبك ولا تُحسب من مصروفاتك.<br><button id="fx-add2">إضافة أول التزام</button></div>');
    }

    h += T('<div class="sec"><h2>حدود الفئات</h2><button class="more" id="b-suggest">اقترح من صرفي</button></div><div class="card">') +
      C.CATEGORIES.filter(function (c) { return c.type === 'debit' && c.id !== 'fixed'; }).map(function (c) {
        var sp = (s.byCategory.find(function (x) { return x.id === c.id; }) || {}).spent || 0;
        var lim = +(st.limits[c.id] || 0), f = lim > 0 ? sp / lim : 0;
        return '<div class="row" style="margin:10px 0"><span style="width:26px;font-size:18px">' + c.icon + '</span><div class="grow"><div class="row between"><span>' + c.name + '</span><span class="small muted">' + money(sp) + '</span></div>' +
          (lim > 0 ? '<div class="bar" style="margin:4px 0 0"><div class="track" style="margin:0"><div class="fill ' + (f > 1 ? 'bad' : f >= 0.8 ? 'warn' : '') + '" style="width:' + Math.min(100, f * 100) + '%"></div></div></div>' : '') +
          '</div><input class="in n" style="width:92px;padding:8px 10px" inputmode="decimal" data-limit="' + c.id + '" value="' + (lim || '') + T('" placeholder="بلا حد"></div>');
      }).join('') + T('<button class="btn" id="b-limits" style="margin-top:6px">حفظ الحدود</button></div>');

    h += subscriptionsSection();

    h += T('<div class="sec"><h2>أهداف الادخار</h2><button class="more" id="g-add">+ هدف</button></div>');
    h += state.goals.length ? state.goals.map(function (g) {
      var f = g.target > 0 ? g.saved / g.target : 0;
      return '<div class="card bar" data-goal="' + esc(g.id) + '"><div class="row between"><b>' + esc(g.name) + '</b><span class="small">' + money(g.saved) + ' / ' + money(g.target) + '</span></div>' +
        '<div class="track"><div class="fill gold" style="width:' + Math.min(100, f * 100) + '%"></div></div><div class="small muted" style="margin-top:4px">' + Math.round(Math.min(1, f) * 100) + T('٪') + (g.target > g.saved ? T(' · بقي ') + money(g.target - g.saved) : T(' · تحقق')) + '</div></div>';
    }).join('') : T('<div class="empty">أضف هدفا مثل «سفر» أو «طوارئ» وحدّث ما ادخرته بيدك.</div>');
    return h + '</div>';
  }

  // ------------------------------------------------------------ شرح أتمتة الاختصارات بالصور
  function tl(ar, en_) { return en() ? en_ : ar; }
  // شاشات تطبيق «الاختصارات» في iOS 27 مرسومة بالإنجليزية كما تظهر على الجهاز.
  // كل بطاقة أسطر من كلمات: '' عادية، 'b' زرقاء مضبوطة، 'f' باهتة أي فارغة. hl: السطر الذي يُضغط.
  var GUIDE = [
    { t: ['افتح تطبيق «الاختصارات» (Shortcuts)، ثم تبويب Automation، واضغط + لإنشاء أتمتة جديدة.', 'Open the Shortcuts app, go to the Automation tab and tap + to create a new automation.'],
      title: 'Automation', plus: true, cards: [{ lines: [[['New Automation', 'b']]] }] },
    { t: ['من القائمة اختر Message.', 'From the list, choose Message.'],
      title: 'New Automation', cards: [{ lines: [[['Time of Day', '']]] }, { lines: [[['Email', '']]] }, { lines: [[['💬 Message', '']]], hl: 0 }, { lines: [[['Wi‑Fi', '']]] }] },
    { t: ['اضغط Add Filter واختر Message contains، ثم اكتب OMR. لا تختر المرسل.', 'Tap Add Filter, choose Message contains and type OMR. Don\'t pick a sender.'],
      cards: [{ lines: [[['💬 When I receive a message', '']], [['where', '']], [['Message', 'b'], ['contains', ''], ['OMR', 'b']], [['⊕ Add Filter', 'b']]], hl: 2 }] },
    { t: ['من مربع البحث في الأسفل اكتب Mezania، واختر Add Bank Message.', 'In the search box at the bottom type Mezania, then choose Add Bank Message.'],
      search: 'Mezania', cards: [{ lines: [[['💬 When I receive a message', '']], [['Message', 'b'], ['contains', ''], ['OMR', 'b']]] }, { lines: [[['◎ Add Bank Message', '']]], hl: 0, result: true }] },
    { t: ['مهم: كلمة Message في «Add Message to Mezania» تظهر باهتة، أي فارغة. اضغطها.', 'Important: the word Message in "Add Message to Mezania" is faded, meaning empty. Tap it.'],
      cards: [{ lines: [[['💬 When I receive a message', '']], [['Message', 'b'], ['contains', ''], ['OMR', 'b']]] }, { lines: [[['◎ Add', ''], ['Message', 'f'], ['to', '']], [['Mezania', '']]], hl: 0, tok: 1 }] },
    { t: ['اختر Message، أي الرسالة القادمة من الشرط. يجب أن تصبح الكلمة زرقاء واضحة.', 'Choose Message, the message from the trigger. The word must turn solid blue.'],
      cards: [{ lines: [[['◎ Add', ''], ['Message', 'b'], ['to', '']], [['Mezania', '']]] }], menu: ['Message', 'Shortcut Input'] },
    { t: ['ارجع بالسهم أعلى اليسار لتحفظ. للتجربة حوّل مبلغا صغيرا لنفسك، وستظهر الرسالة في «آخر الرسائل الواصلة» أعلى هذه الصفحة بعلامة ✓.', 'Go back with the arrow at the top left to save. To test, send yourself a small amount; it shows in "Latest messages" at the top of this page with a ✓.'],
      back: true, cards: [{ lines: [[['💬 When I receive a message', '']], [['Message', 'b'], ['contains', ''], ['OMR', 'b']]] }, { lines: [[['◎ Add', ''], ['Message', 'b'], ['to', '']], [['Mezania', '']]] }] }
  ];

  function guideScreen(g) {
    var W = 200, H = 270, cw = function (s) { return s.length * 6.2 + 10; };
    var out = '<svg class="gshot" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
      '<rect x="1" y="1" width="' + (W - 2) + '" height="' + (H - 2) + '" rx="22" fill="var(--g-bg)" stroke="var(--g-frame)" stroke-width="2"/>' +
      '<rect x="74" y="8" width="52" height="12" rx="6" fill="var(--g-frame)"/>';
    var hl = null;
    // شريط علوي: رجوع، العنوان، +
    out += '<circle cx="24" cy="40" r="11" fill="var(--g-row)"/><path d="M26 35l-5 5 5 5" stroke="var(--ink)" stroke-width="1.8" fill="none"/>';
    if (g.back) hl = { x: 10, y: 26, w: 28, h: 28 };
    if (g.plus) { out += '<text x="178" y="46" font-size="20" fill="#0a84ff" text-anchor="middle">+</text>'; hl = { x: 162, y: 26, w: 32, h: 28 }; }
    var y = 62;
    if (g.title) { out += '<text x="16" y="' + (y + 12) + '" font-size="16" font-weight="700" fill="var(--ink)">' + esc(g.title) + '</text>'; y += 24; }
    g.cards.forEach(function (c) {
      var lh = 19, h = c.lines.length * lh + 12;
      out += '<rect x="10" y="' + y + '" width="180" height="' + h + '" rx="12" fill="var(--g-row)"/>';
      c.lines.forEach(function (line, li) {
        var x = 18, ty = y + 6 + li * lh;
        line.forEach(function (tk, ti) {
          var w = cw(tk[0]);
          if (tk[1]) out += '<rect x="' + (x - 3) + '" y="' + (ty + 1) + '" width="' + w + '" height="16" rx="5" fill="#0a84ff" opacity=".14"/>';
          out += '<text x="' + (tk[1] ? x + 2 : x) + '" y="' + (ty + 13) + '" font-size="11" fill="' + (tk[1] ? '#0a84ff' : 'var(--ink)') + '"' + (tk[1] === 'f' ? ' opacity=".45"' : '') + '>' + esc(tk[0]) + '</text>';
          if (c.hl === li && c.tok === ti) hl = { x: x - 6, y: ty - 2, w: w + 6, h: 22 };
          x += w + 4;
        });
        if (c.hl === li && c.tok == null) hl = { x: 8, y: ty - 1, w: 184, h: lh + 2 };
      });
      y += h + 8;
    });
    if (g.menu) {
      out += '<rect x="50" y="' + y + '" width="130" height="' + (g.menu.length * 24 + 8) + '" rx="10" fill="var(--card)" stroke="var(--g-frame)"/>';
      g.menu.forEach(function (m, k) { out += '<text x="62" y="' + (y + 21 + k * 24) + '" font-size="11" fill="' + (k ? 'var(--ink)' : '#0a84ff') + '" font-weight="' + (k ? 400 : 700) + '">' + esc(m) + '</text>'; });
      hl = { x: 48, y: y + 2, w: 134, h: 26 };
    }
    if (g.search) {
      out += '<rect x="10" y="' + (H - 40) + '" width="180" height="26" rx="13" fill="var(--g-row)"/><text x="22" y="' + (H - 23) + '" font-size="11" fill="var(--ink)">🔍 ' + esc(g.search) + '</text>';
    }
    if (hl) {
      out += '<rect class="ghl" x="' + hl.x + '" y="' + hl.y + '" width="' + hl.w + '" height="' + hl.h + '" rx="9" fill="none" stroke="#ff9f0a" stroke-width="2.5"/>';
      var fx = hl.x + hl.w * 0.7, fy = hl.y + hl.h * 0.75;
      out += '<g class="gtap"><circle cx="' + fx + '" cy="' + fy + '" r="10" fill="#ff9f0a" opacity=".35"/><circle cx="' + fx + '" cy="' + fy + '" r="4.5" fill="#ff9f0a"/></g>';
    }
    return out + '</svg>';
  }

  function shortcutGuide() {
    return '<div class="guide" id="guide">' + GUIDE.map(function (g, i) {
      return '<div class="gstep"><div class="gnum">' + (i + 1) + ' / ' + GUIDE.length + '</div>' + guideScreen(g) + '<p>' + esc(tl(g.t[0], g.t[1])) + '</p></div>';
    }).join('') + '</div><p class="small muted" style="margin:6px 0 10px">' + esc(tl('اسحب لترى الخطوة التالية. الرسوم على شكل iOS 27 بالإنجليزية كما تظهر في الآيفون، وقد تختلف قليلا في غيره.', 'Swipe for the next step. Drawings follow iOS 27 in English; other versions may look slightly different.')) + '</p>';
  }

  function inboxCard() {
    var items = state.inbox || [];
    var h = '<div class="card"><b style="display:block;margin-bottom:6px">' + T('آخر الرسائل الواصلة من الاختصار') + '</b>';
    if (!items.length) return h + '<p class="small muted" style="margin:0">' + T('لم تصل أي رسالة من الاختصار بعد. بعد الإعداد، ستظهر هنا كل رسالة بنك تصل ونتيجتها، فتعرف أن الأتمتة تعمل.') + '</p></div>';
    return h + items.map(function (m) {
      var ok = m.status === 'added' || m.status === 'merged' || m.status === 'linked';
      return '<div class="inbox"><div class="row between"><span class="small ' + (ok ? 'ok' : 'muted') + '">' + (ok ? '✓ ' : '• ') + esc(m.result) + '</span><span class="small muted num">' + esc(fmtWhen(m.at)) + '</span></div><div class="small muted msg">' + esc(m.text) + '</div></div>';
    }).join('') + '</div>';
  }
  function fmtWhen(iso) {
    var d = new Date(iso);
    return d.getDate() + ' ' + mShort(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  var TROUBLE = [
    ['«تُجوهلت: رسالة فارغة»', 'كلمة Message في «Add Message to Mezania» باهتة، أي لم تُربط. اضغطها واختر Message (الخطوتان 5 و6).',
     '"Ignored: empty message"', 'The word Message in "Add Message to Mezania" is faded, so nothing is linked. Tap it and choose Message (steps 5 and 6).'],
    ['تصل رسالة البنك ولا يظهر شيء هنا', 'الأتمتة لم تعمل: تأكد أن الشرط «Message contains OMR» وأن الأتمتة مفعلة، وأن رسالة البنك فيها OMR فعلا.',
     'A bank message arrives but nothing shows here', 'The automation didn\'t run: check the filter is "Message contains OMR", the automation is on, and the bank message really contains OMR.'],
    ['يظهر إشعار «Running ميزانيتي» مع كل رسالة', 'هذا إشعار تطبيق الاختصارات. أطفئه من إعدادات الأتمتة إن وُجد خيار Notify When Run، أو من إعدادات الآيفون ← الإشعارات ← Shortcuts.',
     'A "Running Mezania" notification appears each time', 'That\'s the Shortcuts app. Turn off Notify When Run in the automation if offered, or in iPhone Settings → Notifications → Shortcuts.'],
    ['حوّلت مالا بين حساباتي فحُسب دخلا أو مصروفا', 'افتح الحركة واحذفها، فالتحويل بين حساباتك ليس دخلا ولا مصروفا.',
     'Moving money between my accounts counted as income or spending', 'Open the transaction and delete it: moving money between your own accounts is neither.']
  ];
  function troubleCard() {
    return '<div class="card"><b style="display:block;margin-bottom:6px">' + esc(tl('مشاكل شائعة وحلولها', 'Common problems')) + '</b>' + TROUBLE.map(function (x) {
      return '<div class="inbox"><div class="small" style="font-weight:600">' + esc(tl(x[0], x[2])) + '</div><div class="small muted" style="margin-top:3px">' + esc(tl(x[1], x[3])) + '</div></div>';
    }).join('') + '</div>';
  }

  function viewShortcut() {
    var h = header({ title: T('إعداد الاختصار'), short: true, left: T('<button class="ib" data-go="settings" aria-label="رجوع">') + icon('back') + '</button>' });
    h += '<div class="body" style="margin-top:14px">' + inboxCard();
    h += T('<div class="card"><b>رسائل البنك تلقائيا</b><p class="small muted">الآيفون لا يسمح للتطبيقات بقراءة الرسائل، فنستعمل أتمتة في تطبيق «الاختصارات» تمرر رسالة البنك إلى ميزانيتي عند وصولها. تضبطها مرة واحدة فقط:</p>') +
      shortcutGuide() +
      T('<button class="btn ghost" id="s-shortcuts">فتح الاختصارات</button><button class="btn ghost" id="s-paste">تجربة: الصق رسالة بنك</button></div>');
    h += troubleCard();
    return h + '</div>';
  }

  // ------------------------------------------------------------ مطابقة كشف الحساب
  // النتيجة في الذاكرة فقط: لا يُحفظ الكشف، تُحفظ فقط الحركات التي تختار إضافتها
  var recon = { name: '', rows: null, result: null, pick: {}, accountId: '' };
  function reconRun() {
    recon.result = C.reconcile(state, recon.rows, { accountId: recon.accountId });
    recon.pick = {};
    recon.result.missing.forEach(function (r) { recon.pick[r.id] = true; });
  }
  function shortDate(iso) { var d = new Date(iso); return d.getDate() + ' ' + C.months()[d.getMonth()]; }
  function viewRecon() {
    var back = '<button class="ib" data-go="txns" aria-label="' + tl('رجوع', 'Back') + '">' + icon('back') + '</button>';
    var h = header({ title: tl('مطابقة كشف الحساب', 'Statement check'), short: true, left: back });
    h += '<div class="body" style="margin-top:14px">';
    var active = state.accounts.filter(function (a) { return !a.archived; });
    var accSel = active.length ? field(tl('الحساب', 'Account'), '<select class="in" id="rc-acc"><option value="">' + tl('كل الحركات', 'All transactions') + '</option>' +
      active.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === recon.accountId ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select>') : '';
    if (!recon.rows) {
      h += '<div class="card"><b>' + tl('راجع حركاتك مع كشف البنك', 'Check your transactions against the bank statement') + '</b>' +
        '<p class="small muted">' + tl('حمّل كشف الحساب من تطبيق البنك بصيغة PDF (أو CSV)، ثم اختره هنا. يقرأ التطبيق الحركات على جهازك، ويبيّن ما ينقص من التطبيق وما سُجّل فيه وليس في الكشف.',
          'Download your statement from the bank app as PDF (or CSV), then pick it here. The app reads it on your device and shows what is missing from the app and what is in the app but not on the statement.') + '</p>' +
        accSel + '<button class="btn" id="rc-pick">📄 ' + tl('اختيار ملف الكشف', 'Choose statement file') + '</button></div>';
      return h + '</div>';
    }
    var r = recon.result;
    if (!recon.rows.length) {
      h += '<div class="empty">' + tl('لم أجد حركات في هذا الملف. إن كان صورة ممسوحة غير واضحة، جرّب كشفا من تطبيق البنك مباشرة.', 'No transactions found in this file. If it is a blurry scan, try a statement downloaded from the bank app.') +
        '<br><button id="rc-reset">' + tl('اختيار ملف آخر', 'Choose another file') + '</button></div>';
      return h + '</div>';
    }
    h += '<div class="card"><div class="small muted">' + esc(recon.name) + ' · ' + shortDate(r.from) + ' – ' + shortDate(new Date(new Date(r.to) - 864e5).toISOString()) + ' · ' + recon.rows.length + tl(' حركة', ' rows') + '</div>' +
      '<div class="rcstats"><div><b>' + (r.matched.length + r.similar.length) + '</b><span>' + tl('مطابقة ✓', 'Matched ✓') + '</span></div>' +
      '<div class="warn"><b>' + r.missing.length + '</b><span>' + tl('ناقصة من التطبيق', 'Missing in app') + '</span></div>' +
      '<div class="bad"><b>' + r.extra.length + '</b><span>' + tl('ليست في الكشف', 'Not on statement') + '</span></div></div>' + accSel + '</div>';
    if (r.missing.length) {
      var n = Object.keys(recon.pick).filter(function (k) { return recon.pick[k]; }).length;
      h += '<div class="sec"><h2>' + tl('ناقصة من التطبيق', 'Missing in the app') + '</h2><button class="more" id="rc-all">' + tl('تحديد الكل', 'Select all') + '</button></div><div class="card list">' +
        r.missing.map(function (x) {
          return '<label class="lrow rcrow"><input type="checkbox" class="rc-pick" data-id="' + x.id + '"' + (recon.pick[x.id] ? ' checked' : '') + '>' +
            '<span class="grow"><b>' + esc(x.desc || tl('حركة', 'Transaction')) + '</b><span class="small muted">' + shortDate(x.date) + ' · ' + (x.type === 'credit' ? tl('إيداع', 'Credit') : tl('خصم', 'Debit')) + '</span></span>' +
            '<b class="' + (x.type === 'credit' ? 'pos' : '') + '">' + (x.type === 'credit' ? '+' : '−') + money(x.amount) + '</b></label>';
        }).join('') + '</div>' +
        '<button class="btn" id="rc-import"' + (n ? '' : ' disabled') + '>' + tl('إضافة المحدد (', 'Add selected (') + n + ')</button>';
    } else h += '<div class="tip">' + icon('check') + '<div>' + tl('كل حركات الكشف موجودة في التطبيق.', 'Every statement transaction is in the app.') + '</div></div>';
    if (r.similar.length) {
      h += '<div class="sec"><h2>' + tl('متشابهة: اعتبرتها نفس الحركة', 'Similar: treated as the same') + '</h2></div>' +
        '<p class="small muted" style="margin:-4px 4px 8px">' + tl('المبلغ والوقت متقاربان والاسم مختلف قليلا، فلم تُضف. إن كانت حركة مختلفة فعلا، حدّدها لتضاف.', 'Close amount and time, slightly different name, so not added. Tick one if it really is a different transaction.') + '</p><div class="card list">' +
        r.similar.map(function (m) {
          var x = m.row;
          return '<label class="lrow rcrow"><input type="checkbox" class="rc-pick" data-id="' + x.id + '"' + (recon.pick[x.id] ? ' checked' : '') + '>' +
            '<span class="grow"><b>' + esc(x.desc || tl('حركة', 'Transaction')) + '</b><span class="small muted">' + shortDate(x.date) + ' · ' + tl('في التطبيق: ', 'In app: ') + esc(m.txn.merchant || catOf(m.txn.category).name) + ' · ' + shortDate(m.txn.date) + '</span></span>' +
            '<b>' + money(x.amount) + '</b></label>';
        }).join('') + '</div>';
      var ns = r.similar.filter(function (m) { return recon.pick[m.row.id]; }).length;
      if (ns) h += '<button class="btn ghost" id="rc-import-sim">' + tl('إضافة المتشابهة المحددة (', 'Add selected similar (') + ns + ')</button>';
    }
    if (r.extra.length) {
      h += '<div class="sec"><h2>' + tl('في التطبيق وليست في الكشف', 'In the app, not on the statement') + '</h2></div>' +
        '<p class="small muted" style="margin:-4px 4px 8px">' + tl('قد تكون نقدا، أو من حساب آخر، أو مكررة. اضغط الحركة لتعديلها أو حذفها.', 'May be cash, another account, or a duplicate. Tap one to edit or delete it.') + '</p>' +
        '<div class="card list">' + r.extra.map(function (t) { var h2 = txItem(t); return t.dupOf ? '<div class="rcdup">' + tl('⚠️ غالبا مكررة', '⚠️ Likely duplicate') + '</div>' + h2 : h2; }).join('') + '</div>';
    }
    h += '<button class="btn ghost" id="rc-reset">' + tl('كشف آخر', 'Another statement') + '</button>';
    return h + '</div>';
  }
  function reconPick() {
    call('pickStatement').then(function (f) {
      if (!f) return;
      recon.name = f.name || ''; recon.rows = C.parseStatement(f.text || '');
      reconRun(); render();
    }, function (e) { toast(String(e && e.message || e)); });
  }

  // ------------------------------------------------------------ الطلبات وعربة التسوق
  var listTab = 'shop';
  function listsCard() {
    var left = state.shopping.filter(function (x) { return !x.done; }).length, ct = C.cartTotals(state);
    return '<div class="listtiles">' +
      '<button data-lists="shop"><span class="e">📝</span><b>' + tl('الطلبات', 'To buy') + '</b><span class="small muted">' +
        (left ? left + tl(' باقية', ' left') : tl('لا شيء', 'Nothing')) + '</span></button>' +
      '<button data-lists="cart"><span class="e">🛒</span><b>' + tl('عربة التسوق', 'Cart') + '</b><span class="small muted">' +
        (ct.count ? money(ct.total) : tl('فارغة', 'Empty')) + '</span></button></div>';
  }
  function viewLists() {
    var back = '<button class="ib" data-go="home" aria-label="' + tl('رجوع', 'Back') + '">' + icon('back') + '</button>';
    var h = header({ title: tl('الطلبات والعربة', 'Lists & cart'), short: true, left: back });
    h += '<div class="body" style="margin-top:14px"><div class="seg" style="margin-bottom:12px">' +
      [['shop', tl('📝 الطلبات', '📝 To buy')], ['cart', tl('🛒 عربة التسوق', '🛒 Cart')]].map(function (o) {
        return '<button data-lists="' + o[0] + '" class="' + (listTab === o[0] ? 'on' : '') + '">' + o[1] + '</button>';
      }).join('') + '</div>';
    h += listTab === 'cart' ? cartBody() : shopBody();
    return h + '</div>';
  }
  function shopBody() {
    var h = '<form class="quick" id="shopForm"><input class="in" id="shopText" autocomplete="off" placeholder="' + tl('أضف غرضا: حليب، خبز ×2', 'Add an item: milk, bread x2') + '">' +
      '<button class="qb" aria-label="' + tl('إضافة', 'Add') + '">' + icon('plus') + '</button></form>';
    var items = state.shopping.slice().sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0); });
    if (!items.length) return h + '<div class="empty">' + tl('اكتب ما تريد شراءه، وضع عليه ✓ كلما اشتريته.', 'Write what you need to buy, and tick it off as you get it.') + '</div>';
    h += '<div class="card list">' + items.map(function (x) {
      return '<div class="lrow shoprow' + (x.done ? ' done' : '') + '"><button class="tick" data-shop="' + esc(x.id) + '" aria-label="' + tl('تم', 'Done') + '">' + (x.done ? '✓' : '') + '</button>' +
        '<span class="grow">' + esc(x.name) + (x.qty > 1 ? ' <span class="muted small">×' + x.qty + '</span>' : '') + '</span>' +
        '<button class="x" data-shopdel="' + esc(x.id) + '" aria-label="' + tl('حذف', 'Delete') + '">×</button></div>';
    }).join('') + '</div>';
    if (state.shopping.some(function (x) { return x.done; })) h += '<button class="btn ghost" id="sh-clear">' + tl('حذف ما تم شراؤه', 'Remove ticked items') + '</button>';
    return h;
  }
  function cartBody() {
    var t = C.cartTotals(state);
    var h = '<div class="card carttotal"><span class="small muted">' + tl('إجمالي العربة', 'Cart total') + '</span><div class="big">' + money(t.total) + '</div>' +
      '<span class="small muted">' + t.count + tl(' قطعة', ' items') + '</span></div>';
    h += '<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn" id="ct-scan">📷 ' + tl('امسح الباركود والسعر', 'Scan barcode & price') + '</button>' +
      '<button class="btn ghost" id="ct-manual" style="width:auto;white-space:nowrap">+ ' + tl('يدوي', 'Manual') + '</button></div>';
    if (!state.cart.items.length) return h + '<div class="empty">' + tl('صوّر باركود كل منتج مع سعر الرف، فيحسب التطبيق الإجمالي لتدقق الفاتورة عند المحاسبة.', 'Scan each product barcode with its shelf price, and the app adds up the total so you can check the bill at the till.') + '</div>';
    h += '<div class="card list">' + state.cart.items.slice().reverse().map(function (x) {
      return '<div class="lrow cartrow"><button class="grow cname" data-cedit="' + esc(x.id) + '"><b>' + esc(x.name) + '</b><span class="small muted">' + money(x.price) + (x.qty > 1 ? ' × ' + x.qty + ' = ' + money(x.price * x.qty) : '') + '</span></button>' +
        '<span class="qty"><button data-cq="' + esc(x.id) + '" data-d="-1" aria-label="−">−</button>' +
        '<input class="ct-qty n" data-id="' + esc(x.id) + '" inputmode="numeric" value="' + x.qty + '" aria-label="' + tl('الكمية', 'Quantity') + '">' +
        '<button data-cq="' + esc(x.id) + '" data-d="1" aria-label="+">+</button></span></div>';
    }).join('') + '</div>';
    h += '<button class="btn" id="ct-pay">' + tl('تم الدفع: سجّل ', 'Paid: record ') + money(t.total) + tl(' مصروفا', ' as spending') + '</button>' +
      '<button class="btn ghost" id="ct-clear">' + tl('تفريغ العربة', 'Empty cart') + '</button>';
    return h;
  }
  // نافذة منتج العربة: الاسم والسعر والكمية، بعد المسح أو للإضافة اليدوية أو للتعديل
  function openCartItem(it, isNew) {
    var h = '<h2>' + (isNew ? tl('إضافة للعربة', 'Add to cart') : tl('تعديل المنتج', 'Edit item')) + '</h2>';
    if (it.barcode) h += '<p class="small muted n">' + tl('الباركود: ', 'Barcode: ') + esc(it.barcode) + (C.product(state, it.barcode) && isNew ? tl(' · منتج معروف', ' · known item') : '') + '</p>';
    h += field(tl('اسم المنتج', 'Item name'), '<input class="in" id="ci-name" value="' + esc(it.name || '') + '" placeholder="' + tl('حليب', 'Milk') + '">');
    h += '<div class="row" style="gap:8px">' + field(tl('السعر', 'Price'), '<input class="in n" id="ci-price" inputmode="decimal" placeholder="0.000" value="' + (it.price ? (+it.price).toFixed(3) : '') + '">') +
      field(tl('الكمية', 'Qty'), '<input class="in n" id="ci-qty" inputmode="numeric" value="' + (it.qty || 1) + '" style="width:90px">') + '</div>';
    h += '<button class="btn" id="ci-save" data-id="' + esc(isNew ? '' : it.id) + '" data-barcode="' + esc(it.barcode || '') + '">' + (isNew ? tl('إضافة', 'Add') : tl('حفظ', 'Save')) + '</button>';
    if (isNew && it.barcode) h += '<button class="btn ghost" id="ct-scan">' + tl('حفظ ومسح التالي', 'Save & scan next') + '</button>';
    if (!isNew) h += '<button class="btn danger" id="ci-del" data-id="' + esc(it.id) + '">' + tl('حذف من العربة', 'Remove from cart') + '</button>';
    openSheet(h);
    if (isNew && !it.price) setTimeout(function () { var p = $('#ci-price'); if (p) p.focus(); }, 250);
  }
  function saveCartItem(el) {
    var p = { name: $('#ci-name').value, price: num($('#ci-price').value), qty: $('#ci-qty').value };
    if (el && el.dataset.id) C.cartUpdate(state, el.dataset.id, p);
    else C.cartAdd(state, Object.assign(p, { barcode: el ? el.dataset.barcode : '' }));
    closeSheet();
    return save().then(render);
  }
  function scanItem() {
    // «حفظ ومسح التالي» داخل نافذة منتج جديد: احفظه أولا
    var pending = $('#ci-save');
    var first = pending && !pending.dataset.id ? saveCartItem(pending) : Promise.resolve();
    first.then(function () { return call('scanItem'); }).then(function (r) {
      if (!r) return;
      var known = C.product(state, r.barcode);
      openCartItem({ barcode: r.barcode || '', price: r.price || (known && known.price) || 0, name: known ? known.name : '', qty: 1 }, true);
    }, function (e) { toast(String(e && e.message || e)); });
  }
  function openPay() {
    var t = C.cartTotals(state);
    var h = '<h2>' + tl('تسجيل المشتريات', 'Record purchase') + '</h2><p class="muted">' + tl('يُسجَّل الإجمالي ', 'The total of ') + '<b>' + money(t.total) + '</b>' +
      tl(' مصروفا تحت «بقالة ومقاضي»، وتوضع ✓ على ما يطابقه في الطلبات، ثم تُفرَّغ العربة.', ' is recorded under Groceries, matching to-buy items are ticked, and the cart is emptied.') + '</p>' +
      field(tl('المتجر', 'Store'), '<input class="in" id="pay-store" placeholder="' + tl('لولو', 'Lulu') + '">') +
      '<button class="btn" id="pay-ok">' + tl('تسجيل', 'Record') + '</button>';
    openSheet(h);
  }

  // ------------------------------------------------------------ اسأل عن صرفك (Claude بمفتاحك، بسقف 2$)
  // المحادثة في الذاكرة فقط ولا تُحفظ. ما يُرسل: ملخص core.aiInstructions (بلا أرقام حسابات ولا نص رسائل)
  var ai = { status: null, msgs: [], view: [], busy: false, system: '' };
  var AI_MAX_TURNS = 8;
  function aiRefresh() {
    return call('aiStatus').then(function (s) { ai.status = s || { hasKey: false, spent: 0, cap: 2 }; if (tab === 'ask') render(); });
  }
  function usd(x) { return '$' + (+x || 0).toFixed(2); }
  function aiMeter() {
    var s = ai.status, p = Math.min(1, (s.spent || 0) / (s.cap || 2));
    return '<div class="aimeter"><div class="row between small"><span>' + tl('المصروف من سقف Claude', 'Claude spending cap') + '</span><b>' + usd(s.spent) + ' / ' + usd(s.cap) + '</b></div>' +
      '<div class="bar"><div class="track"><div class="fill" style="width:' + (p * 100).toFixed(1) + '%' + (p > 0.85 ? ';background:#d9534f' : '') + '"></div></div></div></div>';
  }
  function viewAsk() {
    var back = '<button class="ib" data-go="analysis" aria-label="' + tl('رجوع', 'Back') + '">' + icon('back') + '</button>';
    var h = header({ title: tl('اسأل عن صرفك', 'Ask about your spending'), short: true, left: back });
    h += '<div class="body" style="margin-top:14px">';
    if (!ai.status) { aiRefresh(); return h + '<div class="empty">…</div></div>'; }
    if (!ai.status.hasKey) {
      h += '<div class="card"><b>' + tl('شغّل الذكاء الاصطناعي بمفتاحك', 'Turn on AI with your own key') + '</b>' +
        '<ol class="small muted aisteps">' +
        '<li>' + tl('افتح console.anthropic.com وأنشئ حسابا (غير حساب claude.ai).', 'Open console.anthropic.com and create an account (separate from claude.ai).') + '</li>' +
        '<li>' + tl('من Billing اشحن 2$ فقط، أو ضع حدا شهريا للصرف.', 'In Billing add just $2 of credit, or set a monthly spend limit.') + '</li>' +
        '<li>' + tl('من API Keys أنشئ مفتاحا وانسخه، ثم الصقه هنا.', 'In API Keys create a key, copy it, and paste it here.') + '</li></ol>' +
        '<input class="in" id="ai-key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…" dir="ltr">' +
        '<button class="btn" id="ai-key-save">' + tl('حفظ المفتاح', 'Save key') + '</button>' +
        '<p class="small muted">' + tl('يُحفظ المفتاح في Keychain على جهازك فقط. التطبيق لا يرسل أي سؤال قد يتجاوز به مجموع الصرف 2$.', 'The key stays in your device Keychain. The app never sends a question that could push total spending past $2.') + '</p></div>';
      h += privacyNote();
      return h + '</div>';
    }
    h += aiMeter();
    if (!ai.view.length) {
      h += '<div class="small muted" style="margin:6px 2px 8px">' + tl('جرّب:', 'Try:') + '</div><div class="aichips">' +
        [tl('وين أصرف أكثر؟', 'Where do I spend the most?'), tl('هل صرفي هذا الشهر أعلى من الشهر الماضي؟', 'Am I spending more than last month?'),
         tl('كيف أوفر 50 ريال الشهر الجاي؟', 'How can I save 50 next month?'), tl('هل أقدر أكمل الشهر بالميزانية الباقية؟', 'Can I finish the month on what is left?')]
          .map(function (q) { return '<button class="chip" data-aiq="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>';
    }
    h += '<div class="chat">' + ai.view.map(function (m) {
      return '<div class="msg ' + m.who + '">' + esc(m.text).replace(/\n/g, '<br>') + (m.cost != null ? '<span class="cost">' + usd(m.cost) + '</span>' : '') + '</div>';
    }).join('') + (ai.busy ? '<div class="msg bot typing">' + tl('يفكر…', 'Thinking…') + '</div>' : '') + '</div>';
    var full = ai.msgs.filter(function (m) { return m.role === 'user'; }).length >= AI_MAX_TURNS;
    if (full) h += '<div class="tip">' + icon('bulb') + '<div>' + tl('طالت المحادثة. ابدأ محادثة جديدة ليبقى السؤال رخيصا.', 'This chat is long. Start a new one to keep questions cheap.') + '</div></div>';
    else h += '<div class="askbar"><textarea class="in" id="ai-q" rows="2" placeholder="' + tl('اكتب سؤالك…', 'Type your question…') + '"' + (ai.busy ? ' disabled' : '') + '></textarea>' +
      '<button class="btn" id="ai-send"' + (ai.busy ? ' disabled' : '') + '>' + tl('إرسال', 'Send') + '</button></div>';
    h += '<div class="row" style="gap:8px;margin-top:6px">' + (ai.view.length ? '<button class="btn ghost" id="ai-new">' + tl('محادثة جديدة', 'New chat') + '</button>' : '') +
      '<button class="btn ghost" id="ai-key-del">' + tl('حذف المفتاح', 'Remove key') + '</button></div>';
    h += privacyNote();
    return h + '</div>';
  }
  function privacyNote() {
    return '<p class="small muted" style="margin:12px 4px">🔒 ' + tl('يُرسل لـ Claude ملخص قصير فقط: المبالغ والفئات وأسماء المتاجر والتواريخ. لا أرقام حسابات ولا نص رسائل البنك. المحادثة لا تُحفظ.',
      'Only a short summary goes to Claude: amounts, categories, merchant names and dates. No account numbers and no bank message text. Chats are not saved.') + '</p>';
  }
  function aiSend(q) {
    q = (q || '').trim();
    if (!q || ai.busy) return;
    if (!ai.msgs.length) ai.system = C.aiInstructions(state, new Date());
    ai.msgs.push({ role: 'user', content: q });
    ai.view.push({ who: 'me', text: q });
    ai.busy = true; render();
    var done = function () { ai.busy = false; render(); window.scrollTo(0, document.body.scrollHeight); };
    Promise.resolve(call('aiAsk', { system: ai.system, messages: ai.msgs })).then(function (r) {
      // نعيد محتوى الرد كما هو (مع كتل التفكير) ليستمر السياق صحيحا
      ai.msgs.push({ role: 'assistant', content: r.content && r.content.length ? r.content : [{ type: 'text', text: r.text || '' }] });
      ai.view.push({ who: 'bot', text: r.text || '…', cost: r.cost });
      ai.status.spent = r.spent; ai.status.cap = r.cap || ai.status.cap;
      done();
    }, function (err) {
      ai.msgs.pop(); ai.view.push({ who: 'bot err', text: String(err && err.message || err) });
      done();
    });
  }

  // ------------------------------------------------------------ الإعدادات
  function viewSettings() {
    var st = state.settings, n = st.notify;
    var h = header({ title: T('الإعدادات'), short: true, left: backBtn() });
    h += '<div class="body" style="margin-top:14px">';
    var nFixed = st.fixed.length;
    h += '<div class="card list">' +
      T('<label class="lrow"><span class="li">🌐</span><span class="grow">اللغة</span>') + langSelect('s-lang').replace('class="in"', 'class="in mini"') + '</label>' +
      '<button class="lrow" data-go="theme"><span class="li">🎨</span><span class="grow">' + tl('المظهر والثيم', 'Appearance & theme') + '</span><span class="muted small">' + tl(themeOf(st.theme).ar, themeOf(st.theme).en) + '</span>' + icon('chev') + '</button>' +
      T('<button class="lrow" id="b-edit"><span class="li">💼</span><span class="grow">الراتب ويوم نزوله</span><span class="muted small">') + money(st.income) + T(' · يوم ') + st.salaryDay + '</span>' + icon('chev') + '</button>' +
      T('<button class="lrow" data-go="budget"><span class="li">📌</span><span class="grow">الالتزامات الثابتة</span><span class="muted small">') + (nFixed ? nFixed + T(' التزام') : T('لا يوجد')) + '</span>' + icon('chev') + '</button>' +
      T('<label class="lrow"><span class="li">👁️</span><span class="grow">إخفاء المبالغ</span><span class="switch"><input type="checkbox" id="s-hide"') + (st.hideAmounts ? ' checked' : '') + '><i></i></span></label></div>';
    h += '<div class="card list">' + T('<button class="lrow" data-go="shortcut"><span class="li">✉️</span><span class="grow">إعداد الاختصار لرسائل البنك</span>') + icon('chev') + '</button>' + '<button class="lrow" data-go="ask"><span class="li">✨</span><span class="grow">' + tl('الذكاء الاصطناعي (Claude)', 'AI assistant (Claude)') + '</span>' + icon('chev') + '</button></div>';
    h += T('<div class="card"><b style="display:block;margin-bottom:8px">العملة</b><select class="in" id="s-cur">') + Object.keys(C.CURRENCIES).map(function (k) {
      return '<option value="' + k + '"' + (k === st.currency ? ' selected' : '') + '>' + C.curName(k) + ' (' + C.curShort(k) + ')</option>';
    }).join('') + T('</select><p class="small muted" style="margin-bottom:0">تُحوَّل الحركات بالعملات الأخرى إلى عملتك بأسعار ثابتة تقريبية.</p></div>');
    var tg = [['txn', T('خصم أو إيداع'), T('عند وصول رسالة البنك')], ['thresholds', T('بلوغ 80٪ و100٪'), T('للميزانية ولكل فئة')], ['morning', T('حد اليوم'), T('9 صباحا')], ['insight', T('مقترح أو حالة اليوم'), T('4 عصرا')], ['evening', T('ملخص اليوم'), T('9 مساء')], ['weekly', T('ملخص الأسبوع'), T('السبت 8 مساء')], ['recurring', T('الالتزامات والدفعات المتكررة'), T('قبلها بيومين')], ['dua', tl('دعاء عند وصول الراتب', 'A prayer when salary arrives'), tl('مع رسالة salary أو راتب', 'With a salary SMS')]];
    h += T('<div class="card"><b>التنبيهات</b>') + tg.map(function (t) {
      return '<label class="toggle"><div><div>' + t[1] + '</div><div class="small muted">' + t[2] + '</div></div><span class="switch"><input type="checkbox" data-n="' + t[0] + '"' + (n[t[0]] ? ' checked' : '') + '><i></i></span></label>';
    }).join('') + T('<p class="small muted" style="margin-bottom:0">التنبيهات المجدولة تُحسب من بياناتك كلما فتحت التطبيق أو وصلت رسالة بنك.</p></div>');
    h += T('<div class="card"><b>تصدير وتقارير</b><p class="small muted">جدول CSV لكل حركاتك (يفتح في Excel وNumbers)، أو تقرير للطباعة وحفظه PDF.</p>') +
      '<div class="export-row">' + T('<button class="btn ghost" id="s-csv">تصدير CSV</button><button class="btn ghost" id="s-print">تقرير PDF / طباعة</button></div></div>');
    h += T('<div class="card"><b>النسخة الاحتياطية</b><p class="small muted">ملف JSON غير مشفر، فاحفظه في مكان آمن. حذف التطبيق يحذف بياناته.</p>') +
      T('<button class="btn ghost" id="s-export">حفظ نسخة احتياطية</button><button class="btn ghost" id="s-import">استعادة نسخة</button><button class="btn danger" id="s-wipe">حذف كل البيانات</button></div>');
    h += T('<p class="small muted" style="text-align:center">ميزانيتي للآيفون · الإصدار <span class="num">') + esc(window.APP_VERSION || '1.0.0') + T('</span><br>بياناتك على هاتفك فقط، والتطبيق لا يتصل بالإنترنت.</p>');
    return h + '</div>';
  }

  // ------------------------------------------------------------ الأوراق: إضافة وتعديل
  function openSheet(html) {
    $('#sheetCard').innerHTML = T('<div class="grab"></div><button class="x" data-close>إغلاق</button>') + html;
    $('#sheet').hidden = false;
  }
  function closeSheet() { $('#sheet').hidden = true; $('#sheetCard').innerHTML = ''; }

  function openAdd(mode, prefill) {
    mode = mode || 'manual';
    var h = T('<h2>إضافة حركة</h2><div class="seg" id="addMode">') +
      [['manual', T('يدوي')], ['receipt', T('فاتورة')], ['sms', T('رسالة بنك')]].map(function (o) { return '<button data-m="' + o[0] + '" class="' + (mode === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>';
    if (mode === 'receipt' && !prefill) {
      h += T('<div class="tiles"><button data-scan="scanLive"><span class="e">📷</span>الكاميرا</button><button data-scan="pickPhoto"><span class="e">🖼️</span>صورة</button><button data-scan="pickPDF"><span class="e">📄</span>PDF</button></div>') +
        T('<p class="small muted">تعتمد الكاميرا الإجمالي بعد ثباته في ثلاث قراءات متتالية. تراجع البيانات قبل الحفظ، ولا تُحفظ الصورة.</p>');
    } else if (mode === 'sms') {
      h += field(T('نص رسالة البنك'), T('<textarea class="in" id="smsText" placeholder="الصق الرسالة هنا"></textarea>')) + T('<button class="btn" id="smsAdd">إضافة</button>');
    } else {
      h += '<div id="txf">' + txForm(prefill || { type: 'debit', date: new Date().toISOString() }, false, mode === 'receipt' ? 'receipt' : 'manual') + '</div>';
    }
    openSheet(h);
  }

  function txForm(t, editing, source) {
    var type = t.type || 'debit';
    var cats = C.CATEGORIES.filter(function (c) { return c.type === type; });
    var chosen = t.category || (t.merchant ? C.guessCategory(t.merchant, type) : cats[0].id);
    var h = '<div class="seg" id="txType">' + [['debit', T('مصروف')], ['credit', T('دخل')]].map(function (o) { return '<button data-t="' + o[0] + '" class="' + (type === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="row" style="margin-bottom:12px"><input class="in big-in n grow" id="f-amount" inputmode="decimal" placeholder="0.000" value="' + (t.amount || '') + '" style="text-align:center">' +
      '<select class="in" id="f-cur" style="width:92px">' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === (t.currency || cur()) ? ' selected' : '') + '>' + C.curShort(k) + '</option>'; }).join('') + '</select></div>';
    h += '<div class="cats" id="f-cats">' + cats.map(function (c) { return '<button data-c="' + c.id + '" class="' + (c.id === chosen ? 'on' : '') + '"><span class="e">' + c.icon + '</span>' + c.name + '</button>'; }).join('') + '</div>';
    var sub = t.sub !== undefined ? t.sub : C.guessSub(chosen, t.merchant);
    h += '<div id="f-subs">' + subPicker(chosen, sub) + '</div>';
    h += '<div id="f-fixed"' + (chosen === 'fixed' ? '' : ' hidden') + '>' + fixedPicker(t.fixedId) + '</div>';
    h += field(T('المتجر أو الجهة'), '<input class="in" id="f-merchant" value="' + esc(t.merchant || '') + T('" placeholder="لولو">'));
    if (state.accounts.length) {
      h += field(T('الحساب'), T('<select class="in" id="f-account"><option value="">بدون تحديد</option>') + state.accounts.filter(function (a) { return !a.archived; }).map(function (a) {
        return '<option value="' + esc(a.id) + '"' + (a.id === (editing ? t.accountId : (t.accountId || C.defaultAccountId(state, t.account))) ? ' selected' : '') + '>' + esc(a.name) + '</option>';
      }).join('') + '</select>');
    }
    h += field(T('التاريخ'), '<input class="in" type="datetime-local" id="f-date" value="' + localInput(t.date || new Date().toISOString()) + '">');
    h += field(T('ملاحظة'), '<input class="in" id="f-note" value="' + esc(t.note || '') + '">');
    h += '<button class="btn" id="f-save" data-id="' + esc(editing ? t.id : '') + '" data-src="' + esc(source || 'manual') + '">' + (editing ? T('حفظ التعديل') : T('حفظ')) + '</button>';
    if (editing && t.review) h = '<div class="tip rvtip">' + icon('alert') + '<div><b>' + tl('راجِع: ', 'Check: ') + C.reviewReasons(t).join(tl('، ', ', ') ) + '</b>' + (t.bank ? C.bankName(t.bank) + ' · ' : '') + tl('عدّل ما يلزم ثم احفظ، أو أكّد إن كانت صحيحة.', 'Fix anything, then save, or confirm if it is right.') + '</div></div>' + h + '<button class="btn ghost" id="f-ok" data-id="' + esc(t.id) + '">✓ ' + tl('صحيحة، تأكيد', 'Correct, confirm') + '</button>';
    if (editing) h += '<button class="btn danger" id="f-del" data-id="' + esc(t.id) + T('">حذف الحركة</button>');
    return h;
  }

  function subPicker(cat, selected) {
    var c = C.CAT[cat];
    if (!c || !c.subs.length) return '';
    return '<div class="subs">' + c.subs.map(function (x) { return '<button data-sub="' + x.id + '" class="' + (x.id === selected ? 'on' : '') + '">' + esc(x.name) + '</button>'; }).join('') + '</div>';
  }

  function fixedPicker(selected) {
    var list = state.settings.fixed;
    var h = T('<div class="hint">الالتزام الثابت لا يُحسب من مصروفاتك ولا من حد اليوم، لأنه مخصوم من راتبك مسبقا.</div>');
    if (!list.length) return h + T('<div class="hint" style="background:var(--bad-soft);color:var(--bad)">لا التزامات بعد. أضفها من صفحة الميزانية لتربط الدفعة بها.</div>');
    return h + field(T('أي التزام؟'), T('<select class="in" id="f-fixedId"><option value="">بدون تحديد</option>') + list.map(function (f) {
      return '<option value="' + esc(f.id) + '"' + (f.id === selected ? ' selected' : '') + '>' + esc(f.name) + ' · ' + esc(plain(f.amount)) + '</option>';
    }).join('') + '</select>');
  }

  function readForm() {
    var on = $('#txType .on');
    var cat = $('#f-cats .on');
    var fx = $('#f-fixedId');
    return {
      type: on ? on.dataset.t : 'debit',
      amount: num($('#f-amount').value),
      currency: $('#f-cur').value,
      category: cat ? cat.dataset.c : undefined,
      sub: (function () { var x = $('#f-subs .on'); return x ? x.dataset.sub : ''; })(),
      fixedId: cat && cat.dataset.c === 'fixed' && fx ? fx.value : undefined,
      merchant: $('#f-merchant').value.trim(),
      accountId: (function () { var x = $('#f-account'); return x ? x.value : undefined; })(),
      date: $('#f-date').value ? new Date($('#f-date').value).toISOString() : new Date().toISOString(),
      note: $('#f-note').value.trim()
    };
  }

  function openEdit(id) {
    var t = state.txns.find(function (x) { return x.id === id; });
    if (!t) return;
    var extra = t.source === 'sms' ? T('<p class="small muted" style="margin-top:-6px">من رسالة بنك') + (t.account ? T(' · حساب …') + esc(t.account) : '') + (t.balance != null ? T(' · الرصيد بعدها ') + money(t.balance, t.currency) : '') + '</p>' : '';
    openSheet(T('<h2>تعديل الحركة</h2>') + extra + '<div id="txf">' + txForm(t, true) + '</div>');
  }

  function openFixed(id) {
    var f = state.settings.fixed.find(function (x) { return x.id === id; }) || { name: '', amount: '', every: 1, day: null, dueMonth: null, match: '' };
    var every = +f.every || 1;
    openSheet('<h2>' + (id ? T('تعديل الالتزام') : T('التزام ثابت جديد')) + '</h2>' +
      field(T('الاسم'), '<input class="in" id="x-name" value="' + esc(f.name) + T('" placeholder="الإيجار، الجمعية، المدرسة">')) +
      '<div class="grid2">' + field(T('المبلغ'), numInput('x-amount', f.amount, '0.000')) +
      field(T('يتكرر'), '<select class="in" id="x-every">' + Object.keys(C.EVERY).map(function (k) { return '<option value="' + k + '"' + (+k === every ? ' selected' : '') + '>' + C.EVERY[k] + '</option>'; }).join('') + '</select>') + '</div>' +
      '<div class="grid2">' + field(T('يوم الدفع'), T('<select class="in" id="x-day"><option value="">غير محدد</option>') + range(1, 31).map(function (d) { return '<option' + (d === +f.day ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>') +
      '<div id="x-month-wrap"' + (every > 1 ? '' : ' hidden') + '>' + field(T('شهر إحدى الدفعات'), '<select class="in" id="x-month">' + range(1, 12).map(function (m) { return '<option value="' + m + '"' + (m === (+f.dueMonth || new Date().getMonth() + 1) ? ' selected' : '') + '>' + C.months()[m - 1] + '</option>'; }).join('') + '</select>') + '</div></div>' +
      field(T('كلمة في رسالة البنك (اختياري)'), '<input class="in" id="x-match" value="' + esc(f.match) + T('" placeholder="اسم المؤجر أو المدرسة كما يظهر في الرسالة">')) +
      T('<div class="hint">يتعرف التطبيق على خصم هذا الالتزام من رسالة البنك بهذه الكلمة، أو بالمبلغ نفسه قرب يوم الدفع، فلا يحسبه من مصروفاتك.</div>') +
      '<button class="btn" id="x-save" data-id="' + esc(id || '') + T('">حفظ</button>') +
      (id ? '<button class="btn ghost" id="x-pay" data-id="' + esc(id) + T('">سجّل دفعة</button><button class="btn danger" id="x-del" data-id="') + esc(id) + T('">حذف الالتزام</button>') : ''));
  }

  function openGoal(id) {
    var g = state.goals.find(function (x) { return x.id === id; }) || { name: '', target: '', saved: 0 };
    openSheet('<h2>' + (id ? T('تحديث الهدف') : T('هدف جديد')) + '</h2>' +
      field(T('الاسم'), '<input class="in" id="g-name" value="' + esc(g.name) + T('" placeholder="سفر، طوارئ، سيارة">')) +
      '<div class="grid2">' + field(T('المبلغ المستهدف'), numInput('g-target', g.target)) + field(T('ادخرت حتى الآن'), numInput('g-saved', g.saved)) + '</div>' +
      '<button class="btn" id="g-save" data-id="' + esc(id || '') + T('">حفظ</button>') + (id ? '<button class="btn danger" id="g-del" data-id="' + esc(id) + T('">حذف الهدف</button>') : ''));
  }

  function openBudgetEdit() {
    var st = state.settings;
    openSheet(T('<h2>الراتب والادخار</h2>') +
      '<div class="grid2">' + field(T('الراتب الشهري'), numInput('b-income', st.income, '800')) +
      field(T('يوم نزول الراتب'), '<select class="in" id="b-day">' + range(1, 31).map(function (d) { return '<option' + (d === st.salaryDay ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>') + '</div>' +
      field(T('الادخار الشهري'), numInput('b-savings', st.savings, '0')) +
      field(T('ميزانية الصرف (اختياري)'), numInput('b-budget', st.budget, T('تُحسب تلقائيا'))) +
      T('<div class="hint">اترك الميزانية فارغة لتُحسب تلقائيا: الراتب − الالتزامات الثابتة − الادخار.</div>') +
      T('<button class="btn" id="b-save">حفظ</button>'));
  }

  function onboarding() {
    openSheet(T('<h2>أهلا بك في ميزانيتي</h2><p class="muted small" style="margin-top:-6px">ثلاث معلومات ليبدأ الحساب، وتستطيع تغييرها لاحقا.</p>') +
      field('Language · اللغة', langSelect('o-lang')) +
      field(T('العملة'), '<select class="in" id="o-cur">' + Object.keys(C.CURRENCIES).map(function (k) { return '<option value="' + k + '"' + (k === 'OMR' ? ' selected' : '') + '>' + C.curName(k) + '</option>'; }).join('') + '</select>') +
      '<div class="grid2">' + field(T('الراتب الشهري'), numInput('o-income', '', '800')) +
      field(T('يوم نزول الراتب'), '<select class="in" id="o-day">' + range(1, 31).map(function (d) { return '<option>' + d + '</option>'; }).join('') + '</select>') + '</div>' +
      T('<div class="hint">بعدها أضف التزاماتك الثابتة (الإيجار، الجمعية، المدرسة) من صفحة الميزانية، ليُحسب المتاح للصرف.</div>') +
      T('<button class="btn" id="o-go">ابدأ</button>'));
  }

  // ------------------------------------------------------------ الأحداث
  document.addEventListener('click', function (e) {
    var el = e.target.closest('button, [data-tx], [data-goal], [data-fixed], .sheet');
    if (!el) return;
    if (el.id === 'sheet' && e.target === el) return closeSheet();
    if (el.hasAttribute('data-close')) return closeSheet();
    if (el.dataset.tab) return go(el.dataset.tab);
    if (el.dataset.go) return go(el.dataset.go);
    if (el.dataset.themeId) { state.settings.theme = el.dataset.themeId; state.settings.layout = 'auto'; return save().then(render); }
    if (el.dataset.layoutId) { state.settings.layout = el.dataset.layoutId; return save().then(render); }
    if (el.dataset.review) { txFilter.type = 'review'; return go('txns'); }
    if (el.dataset.aiq) return aiSend(el.dataset.aiq);
    if (el.dataset.lists) { listTab = el.dataset.lists; return go('lists'); }
    if (el.dataset.shop) { C.toggleShopItem(state, el.dataset.shop); call('haptic'); return save().then(render); }
    if (el.dataset.shopdel) { C.deleteShopItem(state, el.dataset.shopdel); return save().then(render); }
    if (el.dataset.cedit) { var ci = state.cart.items.find(function (x) { return x.id === el.dataset.cedit; }); return ci && openCartItem(ci, false); }
    if (el.dataset.cq) {
      var cq = state.cart.items.find(function (x) { return x.id === el.dataset.cq; });
      if (!cq) return;
      if (cq.qty + +el.dataset.d < 1) { if (!confirm(tl('حذف ', 'Remove ') + cq.name + '؟')) return; C.cartRemove(state, cq.id); }
      else C.cartUpdate(state, cq.id, { qty: cq.qty + +el.dataset.d });
      return save().then(render);
    }
    if (el.id === 'addBtn') return openAdd('manual');
    if (el.dataset.pay) return markPaid(el.dataset.pay);
    if (el.dataset.tx) return openEdit(el.dataset.tx);
    if (el.dataset.goal) return openGoal(el.dataset.goal);
    if (el.dataset.fixed) return openFixed(el.dataset.fixed);
    if (el.dataset.account) return openAccount(el.dataset.account);
    if (el.dataset.subedit) return openSubscription(el.dataset.subedit);
    if (el.dataset.m) return openAdd(el.dataset.m);
    if (el.dataset.c) {
      el.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b === el); });
      var fx = $('#f-fixed'); if (fx) fx.hidden = el.dataset.c !== 'fixed';
      $('#f-subs').innerHTML = subPicker(el.dataset.c, C.guessSub(el.dataset.c, $('#f-merchant').value));
      return;
    }
    if (el.dataset.sub) {
      var on = el.classList.contains('on');
      el.parentNode.querySelectorAll('button').forEach(function (b) { b.classList.remove('on'); });
      if (!on) el.classList.add('on');
      return;
    }
    if (el.dataset.t) {
      var f = readForm(); f.type = el.dataset.t; f.category = null;
      var id = $('#f-save').dataset.id, src = $('#f-save').dataset.src;
      if (id) f.id = id;
      $('#txf').innerHTML = txForm(f, !!id, src);
      return;
    }
    if (el.dataset.v) { txFilter.type = el.dataset.v; return render(); }
    if (el.dataset.anr) { anRange = el.dataset.anr; return render(); }
    if (el.dataset.scan) return scan(el.dataset.scan);
    var handler = Actions[el.id];
    if (handler) handler(el);
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'q') { txFilter.q = e.target.value; var pos = e.target.selectionStart; render(); var q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.n) { state.settings.notify[t.dataset.n] = t.checked; save(); }
    if (t.classList.contains('rc-pick')) { recon.pick[t.dataset.id] = t.checked; render(); return; }
    if (t.id === 'rc-acc') { recon.accountId = t.value; if (recon.rows) { reconRun(); render(); } return; }
    if (t.classList.contains('ct-qty')) { C.cartUpdate(state, t.dataset.id, { qty: t.value }); save().then(render); return; }
    if (t.id === 's-lang' || t.id === 'o-lang') {
      state.settings.lang = t.value === 'en' ? 'en' : 'ar';
      call('setLanguage', state.settings.lang);
      if (t.id === 'o-lang') { applyLang(); onboarding(); render(); return; }
      save().then(function () { render(); reschedule(); });
      render();
      return;
    }
    if (t.id === 's-hide') { state.settings.hideAmounts = t.checked; save().then(render); }
    if (t.id === 's-cur') { state.settings.currency = t.value; save(T('غُيرت العملة')).then(render); }
    if (t.id === 'x-every') { $('#x-month-wrap').hidden = +t.value === 1; }
    if (t.id === 'f-fixedId' && t.value) {
      var f = state.settings.fixed.find(function (x) { return x.id === t.value; });
      if (f && !num($('#f-amount').value)) $('#f-amount').value = f.amount;
      if (f && !$('#f-merchant').value) $('#f-merchant').value = f.name;
    }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id === 'shopForm') {
      e.preventDefault();
      var txt = $('#shopText').value, mq = txt.match(/\s*[×xX*]\s*(\d{1,3})\s*$/);
      var added = C.addShopItem(state, { name: mq ? txt.slice(0, mq.index) : txt, qty: mq ? +mq[1] : 1 });
      if (!added) return;
      return save().then(function () { render(); var i = $('#shopText'); if (i) i.focus(); });
    }
    if (e.target.id !== 'quick') return;
    e.preventDefault();
    var raw = $('#quickText').value;
    var r = C.quickAdd(state, raw, new Date());
    if (r.status === 'no_amount' || r.status === 'invalid') return toast(T('اكتب المبلغ مع الوصف، مثل: بنزين 5'));
    save(C.describeResult(state, r)).then(function (ok) { if (ok) { notifyAll(r.notifications); call('haptic', 'success'); } render(); });
  });

  function markPaid(id) {
    var f = state.settings.fixed.find(function (x) { return x.id === id; });
    if (!f) return;
    var r = C.addTxn(state, { type: 'debit', amount: +f.amount, currency: cur(), category: 'fixed', fixedId: f.id, merchant: f.name, source: 'manual', date: new Date().toISOString() }, new Date());
    save(T('سُجل دفع ') + f.name + ' ✓').then(function (ok) { if (ok) call('haptic', 'success'); render(); });
    return r;
  }

  function scan(method) {
    call(method, { base: cur() }).then(function (r) {
      if (!r) return;
      if (!r.total) toast(T('لم أجد الإجمالي. أدخله بيدك.'));
      openAdd('receipt', { type: 'debit', amount: r.total || '', currency: r.currency || cur(), merchant: r.merchant || '', date: r.date || new Date().toISOString() });
    }).catch(function (err) { toast(T('تعذرت القراءة: ') + (err && err.message || err)); });
  }

  var Actions = {
    eye: function () { state.settings.hideAmounts = !state.settings.hideAmounts; save().then(render); render(); },
    'f-save': function (el) {
      var f = readForm();
      if (!(f.amount > 0)) return toast(T('أدخل المبلغ'));
      if (el.dataset.id) {
        C.updateTxn(state, el.dataset.id, f);
        closeSheet(); save(T('حُفظ التعديل')).then(render);
        return;
      }
      f.source = el.dataset.src || 'manual';
      var r = C.addTxn(state, f, new Date());
      closeSheet();
      var msg = r.status === 'linked' ? T('رُبطت برسالة البنك المسجلة بالمبلغ نفسه') : r.txn && r.txn.fixed ? T('سُجل الالتزام، ولا يُحسب من المصروفات') : T('أضيفت الحركة');
      save(msg).then(function (ok) { if (ok) { notifyAll(r.notifications); call('haptic', 'success'); } render(); });
    },
    'f-ok': function (el) { C.confirmTxn(state, el.dataset.id); closeSheet(); save(tl('تأكدت الحركة', 'Confirmed')).then(render); },
    'f-del': function (el) {
      if (!confirm(T('حذف هذه الحركة؟'))) return;
      C.deleteTxn(state, el.dataset.id); closeSheet(); save(T('حُذفت')).then(render);
    },
    smsAdd: function () {
      var text = $('#smsText').value.trim();
      if (!text) return toast(T('الصق الرسالة أولا'));
      var r = C.ingestSms(state, { text: text, sender: 'manual', receivedAt: new Date().toISOString() }, new Date());
      var msg = C.describeResult(state, r);
      closeSheet();
      if (r.status === 'duplicate') return toast(msg);
      save(msg).then(function (ok) { if (ok) notifyAll(r.notifications.filter(function (n) { return n.id.indexOf('th-') === 0; })); render(); });
    },
    'b-edit': function () { openBudgetEdit(); },
    'b-save': function () {
      var st = state.settings;
      st.income = num($('#b-income').value);
      st.savings = num($('#b-savings').value);
      st.budget = num($('#b-budget').value);
      st.salaryDay = +$('#b-day').value;
      closeSheet(); save(T('حُفظت الميزانية')).then(render);
    },
    'b-suggest': function () {
      var l = C.suggestLimits(state, new Date());
      if (!Object.keys(l).length) return toast(T('لا يوجد صرف كافٍ للاقتراح بعد'));
      document.querySelectorAll('[data-limit]').forEach(function (i) { if (l[i.dataset.limit]) i.value = l[i.dataset.limit]; });
      toast(T('اقتراحات من متوسط صرفك مع هامش 5٪. راجعها ثم احفظ.'));
    },
    'b-limits': function () {
      var lim = {};
      document.querySelectorAll('[data-limit]').forEach(function (i) { var v = num(i.value); if (v > 0) lim[i.dataset.limit] = v; });
      state.settings.limits = lim; save(T('حُفظت الحدود')).then(render);
    },
    'fx-add': function () { openFixed(null); },
    'fx-add2': function () { openFixed(null); },
    'x-save': function (el) {
      var p = { name: $('#x-name').value.trim() || T('التزام'), amount: num($('#x-amount').value), every: +$('#x-every').value, day: +$('#x-day').value || null, dueMonth: +$('#x-month').value, match: $('#x-match').value.trim() };
      if (!(p.amount > 0)) return toast(T('أدخل المبلغ'));
      if (el.dataset.id) C.updateFixed(state, el.dataset.id, p); else C.addFixed(state, p);
      closeSheet(); save(T('حُفظ الالتزام')).then(render);
    },
    'x-pay': function (el) {
      var f = state.settings.fixed.find(function (x) { return x.id === el.dataset.id; });
      if (!f) return;
      openAdd('manual', { type: 'debit', amount: f.amount, category: 'fixed', fixedId: f.id, merchant: f.name, date: new Date().toISOString() });
    },
    'x-del': function (el) {
      if (!confirm(T('حذف هذا الالتزام؟ تبقى دفعاته المسجلة.'))) return;
      C.deleteFixed(state, el.dataset.id); closeSheet(); save(T('حُذف الالتزام')).then(render);
    },
    'acc-add': function () { openAccount(null); },
    'acc-add2': function () { openAccount(null); },
    'ac-save': function (el) {
      var p = { name: $('#ac-name').value.trim() || T('حساب'), type: $('#ac-type').value, currency: $('#ac-cur').value, opening: num($('#ac-opening').value) };
      var arch = $('#ac-arch'); if (arch) p.archived = arch.checked;
      if (el.dataset.id) C.updateAccount(state, el.dataset.id, p); else C.addAccount(state, p);
      closeSheet(); save(T('حُفظ الحساب')).then(render);
    },
    'ac-del': function (el) {
      if (!confirm(T('حذف هذا الحساب؟ تبقى حركاته لكنها تفقد ارتباطها به، وتُحذف التحويلات المرتبطة.'))) return;
      C.deleteAccount(state, el.dataset.id); closeSheet(); save(T('حُذف الحساب')).then(render);
    },
    'tr-open': function () { openTransfer(); },
    'tr-save': function () {
      var from = $('#tr-from').value, to = $('#tr-to').value;
      if (from === to) return toast(T('اختر حسابين مختلفين'));
      var amount = num($('#tr-amount').value);
      if (!(amount > 0)) return toast(T('أدخل المبلغ'));
      var r = C.addTransfer(state, { from: from, to: to, amount: amount, currency: $('#tr-cur').value,
        date: $('#tr-date').value ? new Date($('#tr-date').value).toISOString() : new Date().toISOString(), note: $('#tr-note').value.trim() }, new Date());
      if (r.status !== 'added') return toast(T('تعذّر التحويل'));
      closeSheet(); save(T('سُجّل التحويل')).then(function (ok) { if (ok) call('haptic', 'success'); render(); });
    },
    'sub-add': function () { openSubscription(null); },
    'sub-add2': function () { openSubscription(null); },
    'sb-save': function (el) {
      var stmt = $('#sb-stmt').value;
      var p = { name: $('#sb-name').value.trim() || T('اشتراك'), amount: num($('#sb-amount').value), currency: $('#sb-cur').value,
        every: +$('#sb-every').value, day: $('#sb-day').value ? +$('#sb-day').value : null, category: $('#sb-cat').value,
        statementDay: stmt ? +stmt : null, minPayment: num($('#sb-min').value) };
      if (el.dataset.id) C.updateSub(state, el.dataset.id, p); else C.addSub(state, p);
      closeSheet(); save(T('حُفظ الاشتراك')).then(render);
    },
    'sb-del': function (el) {
      if (!confirm(T('حذف هذا الاشتراك؟'))) return;
      C.deleteSub(state, el.dataset.id); closeSheet(); save(T('حُذف الاشتراك')).then(render);
    },
    'g-add': function () { openGoal(null); },
    'g-save': function (el) {
      var p = { name: $('#g-name').value.trim() || T('هدف'), target: num($('#g-target').value), saved: num($('#g-saved').value) };
      if (el.dataset.id) C.updateGoal(state, el.dataset.id, p); else C.addGoal(state, p);
      closeSheet(); save(T('حُفظ الهدف')).then(render);
    },
    'g-del': function (el) { C.deleteGoal(state, el.dataset.id); closeSheet(); save().then(render); },
    's-shortcuts': function () { call('openShortcuts'); },
    'rc-pick': function () { var a = $('#rc-acc'); recon.accountId = a ? a.value : ''; reconPick(); },
    'rc-reset': function () { recon.rows = null; recon.result = null; render(); },
    'rc-all': function () { recon.result.missing.forEach(function (r) { recon.pick[r.id] = true; }); render(); },
    'rc-import-sim': function () {
      var rows = recon.result.similar.map(function (m) { return m.row; }).filter(function (r) { return recon.pick[r.id]; });
      var n = C.importStatementRows(state, rows, { accountId: recon.accountId || undefined, force: true });
      save(tl('أضيفت ', 'Added ') + n + tl(' حركة من الكشف', ' from the statement')).then(function () { reconRun(); render(); });
    },
    'rc-import': function () {
      var rows = recon.result.missing.filter(function (r) { return recon.pick[r.id]; });
      var n = C.importStatementRows(state, rows, { accountId: recon.accountId || undefined });
      save(tl('أضيفت ', 'Added ') + n + tl(' حركة من الكشف', ' from the statement')).then(function () { reconRun(); render(); });
    },
    'sh-clear': function () { C.clearDoneShop(state); save().then(render); },
    'ct-scan': function () { scanItem(); },
    'ct-manual': function () { openCartItem({ qty: 1 }, true); },
    'ci-save': function (el) { saveCartItem(el); },
    'ci-del': function (el) { C.cartRemove(state, el.dataset.id); closeSheet(); save().then(render); },
    'ct-clear': function () { if (confirm(tl('تفريغ العربة؟', 'Empty the cart?'))) { C.cartClear(state); save().then(render); } },
    'ct-pay': function () { openPay(); },
    'pay-ok': function () {
      var r = C.cartCheckout(state, { merchant: $('#pay-store').value }, new Date());
      closeSheet();
      if (r.status === 'empty') return;
      save(tl('سُجّل ', 'Recorded ') + money(r.total) + (r.ticked ? tl(' · ✓ ', ' · ✓ ') + r.ticked : '')).then(function (ok) { if (ok) { notifyAll(r.notifications); call('haptic', 'success'); } render(); });
    },
    'ai-send': function () { var q = $('#ai-q'); aiSend(q && q.value); },
    'ai-new': function () { ai.msgs = []; ai.view = []; render(); },
    'ai-key-save': function () {
      var k = $('#ai-key').value;
      Promise.resolve(call('aiSaveKey', { key: k })).then(function () { toast(tl('حُفظ المفتاح', 'Key saved')); return aiRefresh(); }, function (e) { toast(String(e && e.message || e)); });
    },
    'ai-key-del': function () {
      if (!confirm(tl('حذف مفتاح Claude من الجهاز؟', 'Remove the Claude key from this device?'))) return;
      Promise.resolve(call('aiDeleteKey')).then(function () { ai.msgs = []; ai.view = []; return aiRefresh(); });
    },
    's-paste': function () { openAdd('sms'); },
    's-export': function () { call('exportBackup', { json: C.exportBackup(state), name: 'mezania-' + C.dayKey(new Date()) + '.json' }); },
    's-csv': function () {
      if (!state.txns.length) return toast(T('لا حركات للتصدير بعد'));
      call('exportFile', { text: C.exportCSV(state), name: 'mezania-' + C.dayKey(new Date()) + '.csv', mime: 'text/csv' });
    },
    's-print': function () { call('printReport'); },
    's-import': function () {
      call('importBackup').then(function (txt) {
        if (!txt) return;
        try {
          var s = C.importBackup(txt);
          if (!confirm(T('استبدال بياناتك الحالية بالنسخة (') + s.txns.length + T(' حركة)؟'))) return;
          var rev = state.rev; state = s; state.rev = rev;
          save(T('استُعيدت النسخة')).then(render);
        } catch (err) { toast(err.message); }
      });
    },
    's-wipe': function () {
      if (!confirm(T('حذف كل الحركات والإعدادات والأهداف نهائيا؟ لا يمكن التراجع.'))) return;
      var rev = state.rev; state = C.defaultState(); state.rev = rev;
      save(T('حُذفت البيانات')).then(function () { go('home'); onboarding(); });
    },
    'o-go': function () {
      var st = state.settings;
      st.currency = $('#o-cur').value; st.income = num($('#o-income').value); st.salaryDay = +$('#o-day').value; st.onboarded = true;
      closeSheet();
      call('requestNotifications');
      save(T('جاهز. أضف التزاماتك من صفحة الميزانية')).then(render);
    }
  };

  // ------------------------------------------------------------ التبويبات والعرض
  var TABS = [['home', 'home', 'الرئيسية'], ['txns', 'list', 'الحركات'], null, ['analysis', 'chart', 'التحليل'], ['budget', 'wallet', 'الميزانية']];
  function tabbar() {
    return TABS.map(function (t) {
      if (!t) return T('<button class="add" id="addBtn" aria-label="إضافة حركة">') + icon('plus') + '</button>';
      return '<button data-tab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + icon(t[1]) + '<span>' + T(t[2]) + '</span></button>';
    }).join('');
  }

  function go(t) { tab = t; window.scrollTo(0, 0); render(); }

  function render() {
    applyLang();
    applyTheme();
    var v = { home: viewHome, txns: viewTxns, analysis: viewAnalysis, budget: viewBudget, settings: viewSettings, shortcut: viewShortcut, ask: viewAsk, lists: viewLists, recon: viewRecon, theme: viewTheme }[tab]();
    $('#view').innerHTML = v;
    $('#tabbar').innerHTML = tabbar();
  }

  // ------------------------------------------------------------ البدء
  call('loadState').then(function (json) {
    state = C.migrate(json ? JSON.parse(json) : null);
    call('setLanguage', state.settings.lang);
    render();
    reschedule();
    if (!state.settings.onboarded) onboarding();
  });

  // للتجربة في المتصفح فقط
  if (!hasNative) window.__mezania = { get state() { return state; }, render: function () { render(); }, ingest: function (text) { var r = C.ingestSms(state, { text: text, sender: 'Bank', receivedAt: new Date().toISOString() }, new Date()); save(C.describeResult(state, r)).then(function () { notifyAll(r.notifications); render(); }); return r; } };
})();
