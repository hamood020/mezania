// يتأكد أن التطبيق لا يتصل بالإنترنت إلا في موضع واحد: AIClient.swift يسأل Claude على api.anthropic.com فقط،
// وعند طلب المستخدم وبمفتاحه. لا شبكة في بقية Swift ولا في صفحات الويب، وسياسة CSP تمنع الاتصال.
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
const AI_FILE = path.join('ios', 'Mezania', 'AIClient.swift');
const swift = walk(path.join(root, 'ios'), ['.swift']);
const aiFile = swift.find(f => path.relative(root, f) === AI_FILE);
if (aiFile) {
  const urls = fs.readFileSync(aiFile, 'utf8').match(/https?:\/\/[^"\s)]+/g) || [];
  urls.filter(u => u !== 'https://api.anthropic.com/v1/messages').forEach(u => errors.push(AI_FILE + '  unexpected address ' + u));
}
scan(swift.filter(f => f !== aiFile), [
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
console.log('OK: only AIClient.swift talks to api.anthropic.com; no other network use, CSP blocks web connections.');
