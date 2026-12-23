// يلف كل نص عربي في web/app.js بالدالة T() ويطبع المفاتيح التي لا ترجمة لها في web/i18n.js.
// node scripts/i18n-wrap.mjs        (يلف ويفحص)
// node scripts/i18n-wrap.mjs check  (يفحص فقط)
import fs from 'fs';
const file = new URL('../web/app.js', import.meta.url);
let src = fs.readFileSync(file, 'utf8');
const SKIP = new Set(['٫', 'العربية', 'Language · اللغة', 'الرئيسية', 'الحركات', 'التحليل', 'الميزانية']);
const lit = /(T\(\s*)?'((?:[^'\\\n]|\\.)*)'/g;
if (process.argv[2] !== 'check') {
  src = src.split('\n').map(line => {
    if (/^\s*\/\//.test(line)) return line;
    return line.replace(lit, (m, wrapped, body) => {
      if (wrapped || !/[\u0600-\u06FF]/.test(body) || SKIP.has(body)) return m;
      return "T('" + body + "')";
    });
  }).join('\n');
  fs.writeFileSync(file, src);
}
// نصوص تمر إلى T() من متغير (أسماء التبويبات)
const keys = ['الرئيسية', 'الحركات', 'التحليل', 'الميزانية']; let m;
const re = /T\('((?:[^'\\\n]|\\.)*)'\)/g;
while ((m = re.exec(src))) { const k = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'); if (!keys.includes(k)) keys.push(k); }
globalThis.window = {};
await import(new URL('../web/i18n.js', import.meta.url).href + '?' + Date.now()).catch(() => {});
const EN = globalThis.window.I18N_EN || {};
const missing = keys.filter(k => !(k in EN));
const unused = Object.keys(EN).filter(k => !keys.includes(k));
if (process.argv[2] === 'dump') { console.log(JSON.stringify(missing, null, 1)); process.exit(0); }
console.log(keys.length + ' keys, ' + missing.length + ' missing, ' + unused.length + ' unused');
missing.forEach(k => console.log('MISSING: ' + k));
unused.forEach(k => console.log('UNUSED: ' + k));
process.exit(missing.length ? 1 : 0);
