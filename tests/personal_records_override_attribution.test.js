// Birim testi: Kullanıcı şikayeti - İstatistik sekmesindeki "Kişisel
// Rekorlar" listesinde hiç yapmadığı hareketler için ("Incline DB Curl"
// yapmadım dedi, daha önce de "Incline Dumbbell Press 127 kg" aynı şekilde
// şüpheliydi) bugünün tarihiyle rekor görünüyordu.
//
// Kök sebep: computePersonalRecords (eskiden renderStats içine gömülüydü)
// activeProgram()[di]'yi (BASE program) okuyordu, ama o slotun GÜNCEL
// ağırlığı setCache'ten geliyordu - bugüne özel (override) bir günde o
// slota yazılan ağırlık/tarih, aynı slotu BASE programda işgal eden FARKLI
// bir egzersizin adı altında gösteriliyordu. Örnek: override'da "Hip
// Thrust" slotu BASE'de "Incline Dumbbell Press"in slotuyla aynıysa, Hip
// Thrust'a girilen ağırlık "Incline Dumbbell Press" rekoru gibi görünüyordu.
//
// Düzeltme: computePersonalRecords artık effectiveDay(di) (override varsa
// override, yoksa BASE) kullanıyor. Ayrıca her kayıt kendi slot anahtarını
// (k) taşıyor, böylece kullanıcı yanlış bir rekoru clearPersonalRecordEntry
// ile silebiliyor (set_history'den silen deleteExDetailSession'dan AYRI bir
// yol - bu liste set_history'den değil workout_sets/setCache'ten besleniyor).
//
// Çalıştırmak için: node tests/personal_records_override_attribution.test.js

const fs = require('fs');
const path = require('path');
const assert = require('assert');
require('./_globals');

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
  extractFunction('effectiveDay'),
  extractFunction('thisWeekDay'),
  extractFunction('computePersonalRecords'),
].join('\n');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function makeComputePersonalRecords({ baseDay, overrideDay, setCache }) {
  const factory = new Function(
    'getDayOverride', 'activeProgram', 'setCache',
    parts + '\nreturn computePersonalRecords;'
  );
  return factory(
    (di) => (di === 1 && overrideDay ? { day_data: overrideDay } : null),
    () => Array.from({ length: 7 }, (_, i) => (i === 1 ? baseDay : { exercises: [] })),
    setCache
  );
}

(async () => {
  console.log('== computePersonalRecords: override günde slot, override EGZERSİZİNE göre atfedilir ==');

  await test('override VARSA, aynı slottaki ağırlık BASE\'deki değil override\'daki egzersiz adıyla raporlanır', () => {
    // BASE Salı (di=1): ei=0 "Incline Dumbbell Press". Override Salı: ei=0
    // "Hip Thrust". Kullanıcı bugün Hip Thrust'a 60 kg girdi (slot u1_1_0_0).
    const baseDay = { exercises: [{ name: 'Incline Dumbbell Press', sets: 1 }] };
    const overrideDay = { exercises: [{ name: 'Hip Thrust', sets: 1 }] };
    const setCache = { 'u1_1_0_0': { weight: 60, done_at: '2026-12-15T10:00:00.000Z' } };
    const prs = makeComputePersonalRecords({ baseDay, overrideDay, setCache })('u1');
    assert.ok(prs['Hip Thrust'], 'Hip Thrust (override\'daki gerçek egzersiz) rekorlarda olmalı');
    assert.strictEqual(prs['Hip Thrust'].w, 60);
    assert.ok(!prs['Incline Dumbbell Press'], 'Incline Dumbbell Press (BASE\'deki, kullanıcının YAPMADIĞI egzersiz) rekorlarda OLMAMALI');
  });

  await test('override YOKSA eskisi gibi BASE programa göre çalışır (regresyon yok)', () => {
    const baseDay = { exercises: [{ name: 'Bench Press', sets: 1 }] };
    const setCache = { 'u1_1_0_0': { weight: 80, done_at: '2026-12-10T10:00:00.000Z' } };
    const prs = makeComputePersonalRecords({ baseDay, overrideDay: null, setCache })('u1');
    assert.ok(prs['Bench Press']);
    assert.strictEqual(prs['Bench Press'].w, 80);
  });

  await test('her kayıt kendi slot anahtarını (k) taşır - clearPersonalRecordEntry bunu hedefleyebilsin diye', () => {
    const baseDay = { exercises: [{ name: 'Squat', sets: 1 }] };
    const setCache = { 'u1_1_0_0': { weight: 100, done_at: null } };
    const prs = makeComputePersonalRecords({ baseDay, overrideDay: null, setCache })('u1');
    assert.strictEqual(prs['Squat'].k, 'u1_1_0_0');
  });

  await test('done_at yoksa tarih "—" olur (silinmiş/hiç tamamlanmamış set yanlışlıkla bir tarih göstermez)', () => {
    const baseDay = { exercises: [{ name: 'Deadlift', sets: 1 }] };
    const setCache = { 'u1_1_0_0': { weight: 100, done_at: null } };
    const prs = makeComputePersonalRecords({ baseDay, overrideDay: null, setCache })('u1');
    assert.strictEqual(prs['Deadlift'].d, '—');
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
