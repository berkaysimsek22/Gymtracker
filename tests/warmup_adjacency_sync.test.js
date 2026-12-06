// Birim testi: Kullanıcı şikayeti - "Her sete ısınma koymussun calısan
// kasa koyma örnek hip thrust zaten göt ısındı rdl de gerek yok". "Kas
// Grubu Bazlı Oluştur" > "🔥 To Failure" akışında her hareket TEK TEK
// eklendiği için (buildPickedExercise) hangi hareketin ısınması gerçekten
// gerekli olduğu, günün SON (ekleme/silme/elle sıralama sonrası) hâline
// bakılmadan belirleniyordu - Hip Thrust (glute) hemen ardından Romanian
// Deadlift (glute) eklense bile RDL kendi ısınmasını alıyordu.
//
// syncWarmupAdjacency(day), tests/split_warmup_rule.test.js'te hazır
// splitler için doğrulanan AYNI kuralı ("takip eden hareketin kas
// kategorisi öncekiyle AYNIYSA ısınma koyma") günün o anki sırasına göre
// tam baştan (idempotent) uygular - hem artık gereksiz ısınmayı kaldırır
// hem sıralama/silme sonucu yeniden gerekli olan ısınmayı geri ekler.
//
// Çalıştırmak için: node tests/warmup_adjacency_sync.test.js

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
function extractStatement(name) {
  const marker = 'const ' + name + ' = ';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('const not found: ' + name);
  let i = idx + marker.length;
  let depth = 0, inStr = false, strCh = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === '\\') { i++; continue; } if (c === strCh) inStr = false; continue; }
    if (c === "'" || c === '"' || c === '`') { inStr = true; strCh = c; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === ';' && depth === 0) return src.slice(idx, i + 1);
  }
  throw new Error('unterminated statement: ' + name);
}

const parts = [
  extractStatement('WARMUP_EXCLUDE_NAMES'),
  extractFunction('exerciseCategoryFor'),
  extractFunction('syncWarmupAdjacency'),
  extractFunction('_woExDetailed'),
  extractFunction('buildPickedExercise'),
].join('\n');
const sandbox = {};
new Function('exports', parts + '\nexports.syncWarmupAdjacency=syncWarmupAdjacency; exports.buildPickedExercise=buildPickedExercise; exports.exerciseCategoryFor=exerciseCategoryFor;')(sandbox);
const { syncWarmupAdjacency, buildPickedExercise, exerciseCategoryFor } = sandbox;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function failureEx(name, muscle) {
  return buildPickedExercise({ name, muscle, restSec: 90 }, 'failure');
}
function standardEx(name, muscle) {
  return { name, muscle, sets: 3, reps: '12', restSec: 90, tip: null };
}
function hasWarmup(ex) {
  return !!(ex.setsDef && ex.setsDef[0] && ex.setsDef[0].type === 'warmup');
}

console.log('== syncWarmupAdjacency: aynı kas kategorisinde ardışık ısınma tekrarlanmaz ==');

test('exerciseCategoryFor: "Glute Maximus" ve "Glute Maximus · Hamstring" ikisi de glute', () => {
  assert.strictEqual(exerciseCategoryFor('Glute Maximus'), 'glute');
  assert.strictEqual(exerciseCategoryFor('Glute Maximus · Hamstring'), 'glute');
});

test('Hip Thrust (glute, failure) + Romanian Deadlift (glute, failure): SADECE ilki ısınma alır', () => {
  const day = { exercises: [
    failureEx('Hip Thrust', 'Glute Maximus'),
    failureEx('Romanian Deadlift', 'Glute Maximus · Hamstring'),
  ] };
  syncWarmupAdjacency(day);
  assert.strictEqual(hasWarmup(day.exercises[0]), true, 'Hip Thrust ısınmayı korumalı');
  assert.strictEqual(hasWarmup(day.exercises[1]), false, 'RDL artık kendi ısınmasını almamalı');
  assert.strictEqual(day.exercises[1].setsDef.length, 3, 'ısınma düşünce RDL 3 working sete inmeli');
  assert.strictEqual(day.exercises[1].sets, 3);
  assert.strictEqual(day.exercises[1].reps, '8,6,4');
});

test('Bench Press (chest, failure) + Hip Thrust (glute, failure): FARKLI kategori, ikisi de ısınma alır', () => {
  const day = { exercises: [
    failureEx('Bench Press', 'Pectoralis Major'),
    failureEx('Hip Thrust', 'Glute Maximus'),
  ] };
  syncWarmupAdjacency(day);
  assert.strictEqual(hasWarmup(day.exercises[0]), true);
  assert.strictEqual(hasWarmup(day.exercises[1]), true);
});

test('Silme sonrası geri-ekleme: Hip Thrust silinince RDL artık İLK sırada - ısınması GERİ gelmeli', () => {
  const day = { exercises: [
    failureEx('Hip Thrust', 'Glute Maximus'),
    failureEx('Romanian Deadlift', 'Glute Maximus · Hamstring'),
  ] };
  syncWarmupAdjacency(day); // RDL'nin ısınması düşer
  assert.strictEqual(hasWarmup(day.exercises[1]), false);
  day.exercises.splice(0, 1); // Hip Thrust silindi, RDL artık ilk sırada
  syncWarmupAdjacency(day);
  assert.strictEqual(hasWarmup(day.exercises[0]), true, 'ilk sıraya geçen RDL ısınmasını geri almalı');
  assert.strictEqual(day.exercises[0].sets, 4);
  assert.strictEqual(day.exercises[0].reps, '10,8,6,4');
});

test('Aradaki "Standart" şemalı hareket (setsDef yok) zinciri bozar: Hip Thrust > Leg Press(quad) > RDL ikisi de ısınma alır', () => {
  const day = { exercises: [
    failureEx('Hip Thrust', 'Glute Maximus'),
    standardEx('Leg Press', 'Quadriceps'),
    failureEx('Romanian Deadlift', 'Glute Maximus · Hamstring'),
  ] };
  syncWarmupAdjacency(day);
  assert.strictEqual(hasWarmup(day.exercises[0]), true);
  assert.strictEqual(hasWarmup(day.exercises[2]), true, 'araya quad hareketi girince glute zinciri koptu, RDL ısınmalı');
});

test('Hariç tutulan hareket (Plank) zinciri BOZMAZ: Hip Thrust > Plank > RDL yine ısınmasız kalır', () => {
  const day = { exercises: [
    failureEx('Hip Thrust', 'Glute Maximus'),
    standardEx('Plank', 'Karın'),
    failureEx('Romanian Deadlift', 'Glute Maximus · Hamstring'),
  ] };
  syncWarmupAdjacency(day);
  assert.strictEqual(hasWarmup(day.exercises[0]), true);
  assert.strictEqual(hasWarmup(day.exercises[2]), false, 'Plank araya girse de glute zinciri kopmamalı, RDL ısınmasız kalmalı');
});

test('Tek hareketli gün: ilk hareket her zaman ısınma alır', () => {
  const day = { exercises: [failureEx('Hip Thrust', 'Glute Maximus')] };
  syncWarmupAdjacency(day);
  assert.strictEqual(hasWarmup(day.exercises[0]), true);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
