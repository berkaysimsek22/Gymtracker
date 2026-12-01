// Birim testi: Profil ekranı yeniden tasarımı - hedef ilerleme yüzdesi
// (computeGoalProgressPct) ve avatar baş harfleri (getInitials).
//
// Çalıştırmak için: node tests/profile_redesign.test.js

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
const parts = [
  extractFunction('getInitials'),
  extractFunction('computeGoalProgressPct'),
].join('\n');
new Function('exports', parts + '\nexports.getInitials = getInitials; exports.computeGoalProgressPct = computeGoalProgressPct;')(sandbox);
const { getInitials, computeGoalProgressPct } = sandbox;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== getInitials ==');
test('ad+soyad -> ikisinin baş harfi', () => {
  assert.strictEqual(getInitials('Berkay Şimşek'), 'BŞ');
});
test('tek isim -> tek harf', () => {
  assert.strictEqual(getInitials('Berkay'), 'B');
});
test('fazladan boşluklu çok kelimeli isimde İLK ve SON kelime kullanılır', () => {
  assert.strictEqual(getInitials('  Ali Veli Kaya  '), 'AK');
});
test('boş/eksik isimde "?" döner, hata fırlatmaz', () => {
  assert.strictEqual(getInitials(''), '?');
  assert.strictEqual(getInitials(null), '?');
  assert.strictEqual(getInitials(undefined), '?');
});

console.log('== computeGoalProgressPct (dürüst ilerleme yüzdesi) ==');
test('kilo VERME: 80->70 hedefte, 75\'teyken %50', () => {
  assert.strictEqual(computeGoalProgressPct(80, 75, 70), 50);
});
test('kilo ALMA: 70->80 hedefte, 75\'teyken %50', () => {
  assert.strictEqual(computeGoalProgressPct(70, 75, 80), 50);
});
test('hedefe TAM ulaşılmışsa %100', () => {
  assert.strictEqual(computeGoalProgressPct(80, 70, 70), 100);
});
test('henüz hiç başlanmamışsa (current===start) %0', () => {
  assert.strictEqual(computeGoalProgressPct(80, 80, 70), 0);
});
test('hedefi AŞMAK (fazla kilo vermek) %100\'de sabitlenir, 100\'ü geçmez', () => {
  assert.strictEqual(computeGoalProgressPct(80, 65, 70), 100);
});
test('TERS yönde gitmek (kilo verirken kilo almak) %0\'da sabitlenir, negatif olmaz', () => {
  assert.strictEqual(computeGoalProgressPct(80, 85, 70), 0);
});
test('start===target (koruma/hedef farkı yok) -> %100, bölme hatası (0/0) olmaz', () => {
  assert.strictEqual(computeGoalProgressPct(75, 75, 75), 100);
  assert.strictEqual(computeGoalProgressPct(75, 76, 75.02), 100);
});
test('eksik veri (null) ile null döner, hata fırlatmaz', () => {
  assert.strictEqual(computeGoalProgressPct(null, 75, 70), null);
  assert.strictEqual(computeGoalProgressPct(80, null, 70), null);
  assert.strictEqual(computeGoalProgressPct(80, 75, null), null);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
