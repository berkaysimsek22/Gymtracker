// Birim testi: Kullanıcı şikayeti - "Overhead Press" egzersizinde hedef
// tekrar şeması "10,8,5×3" (piramit: set1=10, set2=8, set3=5) olduğu
// halde, her üç setin TEKRAR alanındaki silik (placeholder) değer hep
// "10" görünüyordu ("Set sayıları 8,5 olmalıyken silik 10 geliyor?").
//
// Kök sebep: buildExCard'taki repTarget hesaplaması, setsDef yoksa
// ex.reps.split(/[-,]/)[0] kullanıyordu - yani VİRGÜLLE ayrılmış
// "10,8,5" listesinde de, TİRE'li "8-12" ARALIĞINDA da HER ZAMAN sadece
// İLK değeri alıyordu, set indeksi (s) hiç hesaba katılmıyordu.
//
// Düzeltme: virgüllü liste (her set için farklı hedef) ile tireli aralık
// (her set için aynı hedef) ayrıştırılıyor; virgüllü listede s. setin
// hedefi parts[s] (yoksa son değer) olarak alınıyor.
//
// Çalıştırmak için: node tests/per_set_rep_target_placeholder.test.js

require('./_globals');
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

const parts = [
  extractFunction('dashMuscleRegion'),
  extractFunction('buildExCard'),
].join('\n');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function buildCard(ex) {
  const fakeDoc = {
    createElement: () => ({
      set className(v) {}, set id(v) {},
      set innerHTML(v) { this._html = v; }, get innerHTML() { return this._html; },
    }),
  };
  const factory = new Function(
    'document', 'activeProfile', 'setCache', 'activeProgram', 'canEdit', 'editMode', 'weekOffset', 'curDayOffset', 'findExerciseGif',
    parts + '\nreturn buildExCard;'
  );
  const buildExCard = factory(
    fakeDoc,
    () => ({ id: 'u1' }),
    {},
    () => ([{ exercises: [ex] }]),
    () => false,
    false,
    0,
    0,
    () => null
  );
  return buildExCard(ex, 0, 0, null, false);
}

function placeholdersOf(html) {
  return [...html.matchAll(/id="sr2_[^"]*"[^>]*placeholder="([^"]*)"/g)].map(m => m[1])
    .concat([...html.matchAll(/placeholder="([^"]*)"[^>]*id="sr2_[^"]*"/g)].map(m => m[1]));
}

test('virgüllü piramit şeması ("10,8,5") - her setin placeholder\'ı KENDİ hedefini gösterir, hepsi "10" olmaz', () => {
  const ex = { name: 'Overhead Press', sets: 3, reps: '10,8,5', muscle: 'Omuz', restSec: 90 };
  const card = buildCard(ex);
  const placeholders = placeholdersOf(card.innerHTML);
  assert.strictEqual(placeholders.length, 3, 'üç set satırı olmalı');
  assert.deepStrictEqual(placeholders, ['10', '8', '5']);
});

test('set sayısı, virgüllü listedeki değer sayısından FAZLAYSA son değer tekrarlanır (hata vermez)', () => {
  const ex = { name: 'Leg Press', sets: 4, reps: '12,10,8', muscle: 'Bacak', restSec: 90 };
  const card = buildCard(ex);
  const placeholders = placeholdersOf(card.innerHTML);
  assert.deepStrictEqual(placeholders, ['12', '10', '8', '8']);
});

test('tireli ARALIK şeması ("8-12") - regresyon yok, her set için AYNI (ilk sınır) değer gösterilir', () => {
  const ex = { name: 'Lat Pulldown', sets: 3, reps: '8-12', muscle: 'Sırt', restSec: 90 };
  const card = buildCard(ex);
  const placeholders = placeholdersOf(card.innerHTML);
  assert.deepStrictEqual(placeholders, ['8', '8', '8']);
});

test('tek bir sayı ("10") - regresyon yok, her set için aynı değer gösterilir', () => {
  const ex = { name: 'Bench Press', sets: 3, reps: '10', muscle: 'Göğüs', restSec: 90 };
  const card = buildCard(ex);
  const placeholders = placeholdersOf(card.innerHTML);
  assert.deepStrictEqual(placeholders, ['10', '10', '10']);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
