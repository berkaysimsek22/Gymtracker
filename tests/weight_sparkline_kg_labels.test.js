// Birim testi: Ana Sayfa "Kilo Trendi (7g)" kartındaki mini SVG grafik
// artık her noktanın ÜZERİNDE kg değerini de yazıyor (eskiden sadece
// nokta + çizgi vardı, sayı yoktu).
//
// Çalıştırmak için: node tests/weight_sparkline_kg_labels.test.js

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const FILE = path.join(__dirname, '..', 'gym_tracker.html');
const src = fs.readFileSync(FILE, 'utf-8');

function scanBalanced(s, i, open, close) {
  let depth = 0, inStr = false, strCh = null;
  for (; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (c === '\\') { i++; continue; } if (c === strCh) inStr = false; continue; }
    if (c === '/' && s[i + 1] === '/') { let nl = s.indexOf('\n', i); i = (nl === -1 ? s.length : nl); continue; }
    if (c === '/' && s[i + 1] === '*') { let end = s.indexOf('*/', i + 2); i = (end === -1 ? s.length : end + 1); continue; }
    if (c === "'" || c === '"' || c === '`') { inStr = true; strCh = c; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return i + 1; }
  }
  throw new Error('dengelenmemiş blok (open=' + open + ')');
}
function extractFunction(name) {
  let marker = 'async function ' + name + '(';
  let idx = src.indexOf(marker);
  if (idx === -1) { marker = 'function ' + name + '('; idx = src.indexOf(marker); }
  if (idx === -1) throw new Error('function not found: ' + name);
  const parenEnd = scanBalanced(src, idx + marker.length - 1, '(', ')');
  let i = parenEnd;
  while (src[i] !== '{') i++;
  const bodyEnd = scanBalanced(src, i, '{', '}');
  return src.slice(idx, bodyEnd);
}

const sandbox = {};
new Function('exports', extractFunction('buildWeightSparklineSvgParts') + '\nexports.buildWeightSparklineSvgParts = buildWeightSparklineSvgParts;')(sandbox);
const { buildWeightSparklineSvgParts } = sandbox;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== buildWeightSparklineSvgParts ==');
test('her nokta için kg değeri 1 ondalıkla SVG metin etiketi olarak üretilir', () => {
  const { kgLabels } = buildWeightSparklineSvgParts([72.0, 71.5, 70.8]);
  assert.ok(kgLabels.includes('>72.0<'), 'ilk değer etiketlerde yok');
  assert.ok(kgLabels.includes('>71.5<'), 'orta değer etiketlerde yok');
  assert.ok(kgLabels.includes('>70.8<'), 'son değer etiketlerde yok');
  assert.strictEqual((kgLabels.match(/<text/g) || []).length, 3, 'nokta sayısı kadar etiket olmalı');
});
test('etiketler kendi noktasının NOKTA KOORDİNATININ ÜZERİNDE (daha küçük y) konumlanır', () => {
  const { dots, kgLabels } = buildWeightSparklineSvgParts([80, 78]);
  const dotYs = [...dots.matchAll(/cy="([\d.]+)"/g)].map(m => parseFloat(m[1]));
  const labelYs = [...kgLabels.matchAll(/y="([\d.]+)"/g)].map(m => parseFloat(m[1]));
  dotYs.forEach((y, i) => assert.ok(labelYs[i] < y, `etiket ${i} noktanın üzerinde değil`));
});
test('tek bir değer için bölme hatası (0/0) olmaz, hata fırlatmaz', () => {
  assert.doesNotThrow(() => buildWeightSparklineSvgParts([75]));
});
test('tüm değerler AYNIYSA (range=0) hata fırlatmaz, düz bir çizgi üretir', () => {
  const { pathD, kgLabels } = buildWeightSparklineSvgParts([70, 70, 70]);
  assert.ok(pathD.length > 0);
  assert.strictEqual((kgLabels.match(/>70\.0</g) || []).length, 3);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
