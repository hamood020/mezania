// يرسم أيقونة التطبيق 1024×1024 بلا شفافية: تدرج أزرق وحلقة ميزانية بيضاء.
// node scripts/make-icon.mjs
import fs from 'fs';
import zlib from 'zlib';
const N = 1024, out = Buffer.alloc((N * 3 + 1) * N);
const lerp = (a, b, t) => a + (b - a) * t;
const top = [47, 127, 208], bot = [13, 63, 120];
const cx = N / 2, cy = N / 2, R = 300, W = 92;
const START = -Math.PI / 2, SPAN = Math.PI * 2 * 0.72; // 72٪ من الحلقة
function sample(x, y) {
  const t = Math.min(1, Math.max(0, (x * 0.35 + y) / (N * 1.35)));
  let c = [lerp(top[0], bot[0], t), lerp(top[1], bot[1], t), lerp(top[2], bot[2], t)];
  const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
  if (Math.abs(d - R) <= W / 2) {
    let a = Math.atan2(dy, dx) - START; if (a < 0) a += Math.PI * 2;
    // الحلقة تسير عكس عقارب الساعة كي تقرأ من اليمين إلى اليسار
    a = Math.PI * 2 - a; if (a >= Math.PI * 2) a -= Math.PI * 2;
    c = a <= SPAN ? [255, 255, 255] : [lerp(c[0], 255, .22), lerp(c[1], 255, .22), lerp(c[2], 255, .22)];
  }
  // رأسا الجزء الأبيض مستديران
  for (const ang of [START, START - SPAN]) {
    const ex = cx + R * Math.cos(ang), ey = cy + R * Math.sin(ang);
    if (Math.hypot(x - ex, y - ey) <= W / 2) c = [255, 255, 255];
  }
  // نقطة في الوسط
  if (d <= 70) c = [255, 255, 255];
  return c;
}
const S = [0.25, 0.75];
for (let y = 0; y < N; y++) {
  out[y * (N * 3 + 1)] = 0;
  for (let x = 0; x < N; x++) {
    let r = 0, g = 0, b = 0;
    for (const sy of S) for (const sx of S) { const c = sample(x + sx, y + sy); r += c[0]; g += c[1]; b += c[2]; }
    const o = y * (N * 3 + 1) + 1 + x * 3;
    out[o] = Math.round(r / 4); out[o + 1] = Math.round(g / 4); out[o + 2] = Math.round(b / 4);
  }
}
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
const dir = new URL('../ios/Mezania/Assets.xcassets/AppIcon.appiconset/', import.meta.url);
fs.writeFileSync(new URL('icon-1024.png', dir), png);
fs.writeFileSync(new URL('Contents.json', dir), JSON.stringify({ images: [{ filename: 'icon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } }, null, 2));
fs.writeFileSync(new URL('../Contents.json', dir), JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2));
console.log('icon written', png.length, 'bytes');
