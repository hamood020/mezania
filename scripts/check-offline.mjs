// يتأكد أن التطبيق لا يتصل بالإنترنت: لا شبكة في Swift ولا في صفحات الويب، وسياسة CSP تمنع الاتصال.
// node scripts/check-offline.mjs
import fs from 'fs';
import path from 'path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const errors = [];
function walk(dir, ext) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, ext) : ext.includes(path.extname(p)) ? [p] : [];
  });
}
function scan(files, rules) {
  for (const f of files) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '');
      for (const [re, why] of rules) if (re.test(code)) errors.push(`${path.relative(root, f)}:${i + 1}  ${why}`);
    });
  }
}
scan(walk(path.join(root, 'ios'), ['.swift']), [
  [/\bURLSession\b/, 'URLSession'], [/\bURLRequest\b/, 'URLRequest'], [/\bNWConnection\b|import\s+Network\b/, 'Network framework'],
  [/\bCFStream|\bStream\.getStreamsToHost/, 'sockets'], [/https?:\/\//, 'web address']
]);
scan(walk(path.join(root, 'web'), ['.js', '.html']), [
  [/\bfetch\s*\(/, 'fetch'], [/XMLHttpRequest/, 'XHR'], [/\bWebSocket\b/, 'WebSocket'], [/\bEventSource\b/, 'EventSource'],
  [/sendBeacon/, 'sendBeacon'], [/(src|href)\s*=\s*["']https?:/, 'remote resource'], [/@import\s+url\(\s*["']?https?:/, 'remote CSS'], [/\bimportScripts\b/, 'importScripts']
]);
const html = fs.readFileSync(path.join(root, 'web', 'index.html'), 'utf8');
const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || '';
if (!/connect-src 'none'/.test(csp)) errors.push("web/index.html  CSP lacks connect-src 'none'");
if (!/default-src 'none'|default-src 'self'/.test(csp)) errors.push('web/index.html  CSP lacks a restrictive default-src');
if (errors.length) { console.error('Network use found:\n' + errors.join('\n')); process.exit(1); }
console.log('OK: no network use in Swift or web files, CSP blocks connections.');
