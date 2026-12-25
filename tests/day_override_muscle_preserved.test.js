// Birim testi: Kullanıcı şikayeti - "Bu Günü Düzenle"/"Bu Günü Taşı" ile bir
// günü düzenleyince/taşıyınca egzersizlerin kas grubu etiketi (muscle)
// kayboluyor, ekranda "Diğer" (dashMuscleRegion'ın boş/tanınmayan muscle
// için döndüğü varsayılan) görünüyordu. Kök sebep: openDayOverrideModal
// programdaki gerçek egzersizi _dayOverrideEdit'e kopyalarken SADECE
// name/sets/reps alıyordu (muscle/restSec/tip atlanıyordu), saveDayOverrideFromModal
// de dayData'yı kurarken muscle:'' olarak SABİT yazıyordu - "Bu Günü Düzenle"
// modalında muscle'ı DÜZENLEMEK için zaten bir alan yok, o yüzden bu bilgi
// her zaman olduğu gibi KORUNMALI, boşaltılmamalı.
//
// Çalıştırmak için: node tests/day_override_muscle_preserved.test.js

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
function extractConst(name) {
  const marker = 'const ' + name + ' = ';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('const not found: ' + name);
  const i = idx + marker.length;
  const open = src[i];
  const close = open === '[' ? ']' : open === '{' ? '}' : (() => { throw new Error('unexpected opener for ' + name); })();
  const end = scanBalanced(src, i, open, close);
  return src.slice(idx, end);
}

const parts = [
  extractConst('CUSTOM_SPLIT_WEEK_DAYS'),
  extractFunction('dc'),
  extractFunction('localDateStr'),
  'const futureOffset = () => 0;',
  extractFunction('dateForDayIndex'),
  extractFunction('rotateScheduleToStartDay'),
  extractFunction('migrateWorkoutSetsForDayPermutation'),
  extractFunction('_spliceMovePermutation'),
  extractFunction('moveDayDataTo'),
  'let _dayOverrideEdit = null;',
  extractFunction('openDayOverrideModal'),
  extractFunction('renderDayOverrideModal'),
  extractFunction('closeDayOverrideModal'),
  extractFunction('setDayOverrideMoveTarget'),
  extractFunction('setDayOverrideType'),
  extractFunction('setDayOverrideName'),
  extractFunction('addDayOverrideEx'),
  extractFunction('delDayOverrideEx'),
  extractFunction('updateDayOverrideEx'),
  extractFunction('addDayOverrideAmrapEx'),
  extractFunction('delDayOverrideAmrapEx'),
  extractFunction('updateDayOverrideAmrapEx'),
  extractFunction('saveDayOverrideFromModal'),
].join('\n');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}
async function atest(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function makeFakeDoc() {
  return {
    getElementById: () => null,
    createElement: () => ({ style: {}, innerHTML: '', remove: () => {} }),
    body: { appendChild: () => {} },
  };
}

function weekProg() {
  return CUSTOM_SPLIT_WEEK_DAYS_REAL.map((d, i) => ({
    day: d, name: 'Gün ' + d, type: 'full',
    exercises: [{ name: 'Hip Thrust', muscle: 'Glute Maximus', sets: 3, reps: '10,8,5', restSec: 90, tip: 'Kalçayı sık' }],
  }));
}
// CUSTOM_SPLIT_WEEK_DAYS gerçek kaynaktan çıkarılan sabit dizi - dışarıdan
// (weekProg içinde) kullanabilmek için ayrı bir isimle değerlendiriliyor.
const CUSTOM_SPLIT_WEEK_DAYS_REAL = new Function(extractConst('CUSTOM_SPLIT_WEEK_DAYS') + '\nreturn CUSTOM_SPLIT_WEEK_DAYS;')();

function makeHarness({ overrideForDi } = {}) {
  const prog = weekProg();
  const saveOverrideCalls = [];
  const overrideStore = {};
  if (overrideForDi !== undefined) overrideStore[overrideForDi] = { day_data: prog[overrideForDi] };
  const doc = makeFakeDoc();
  const factory = new Function(
    'document', 'activeProfile', 'activeProgram', 'getDayOverride', 'saveDayOverride', 'renderDayContent', 'renderWeekGrid', 'renderAll', 'closeDayMenu', 'alert', 'altPrograms', 'isAltWeek', 'sb', 'setCache',
    parts + `
    return {
      openDayOverrideModal, saveDayOverrideFromModal, updateDayOverrideEx, setDayOverrideMoveTarget,
      getEdit: () => _dayOverrideEdit,
    };`
  );
  const api = factory(
    doc,
    () => ({ id: 'u1' }),
    () => prog,
    (di) => overrideStore[di] || null,
    async (dateStr, dayData) => { saveOverrideCalls.push({ dateStr, dayData }); overrideStore[dateStr] = { day_data: dayData }; return true; },
    () => {}, () => {}, async () => {}, () => {}, () => {},
    {}, () => false,
    { from: () => ({ update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) }) },
    {}
  );
  return { ...api, prog, saveOverrideCalls, overrideStore };
}

console.log('== openDayOverrideModal: programdan yüklenen egzersiz muscle/restSec/tip\'i KORUR ==');

test('_dayOverrideEdit.exercises, Hip Thrust\'ın muscle/restSec/tip bilgisini name/sets/reps ile BİRLİKTE taşır', () => {
  const h = makeHarness();
  h.openDayOverrideModal(0);
  const ex = h.getEdit().exercises[0];
  assert.strictEqual(ex.name, 'Hip Thrust');
  assert.strictEqual(ex.muscle, 'Glute Maximus', 'muscle KAYBOLMAMALI');
  assert.strictEqual(ex.restSec, 90);
  assert.strictEqual(ex.tip, 'Kalçayı sık');
});

console.log('== saveDayOverrideFromModal: kaydedilen dayData\'da muscle BOŞ ("") YAZILMAZ ==');

(async () => {
  await atest('düzenleyip (sadece set sayısı değiştirip) kaydedince, Hip Thrust hâlâ "Glute Maximus" muscle\'ına sahip - "Diğer" olmaz', async () => {
    const h = makeHarness();
    h.openDayOverrideModal(0);
    h.updateDayOverrideEx(0, 'sets', '5');
    await h.saveDayOverrideFromModal();
    assert.strictEqual(h.saveOverrideCalls.length, 1);
    const savedEx = h.saveOverrideCalls[0].dayData.exercises[0];
    assert.strictEqual(savedEx.muscle, 'Glute Maximus', 'kaydedilen egzersizde muscle KORUNMALI, boş string OLMAMALI');
    assert.strictEqual(savedEx.sets, 5);
  });

  await atest('"Bu Günü Taşı" ile başka güne taşınınca da (moveDayDataTo zincirine giren veri) muscle KORUNUR', async () => {
    const h = makeHarness();
    h.openDayOverrideModal(0);
    h.setDayOverrideMoveTarget(2);
    await h.saveDayOverrideFromModal();
    // moveDayDataTo, kaynak..hedef aralığındaki (0..2) HER gün için saveDayOverride çağırır.
    const movedCall = h.saveOverrideCalls.find(c => c.dayData.name === 'Gün ' + CUSTOM_SPLIT_WEEK_DAYS_REAL[0] || c.dayData.exercises.some(e => e.name === 'Hip Thrust'));
    assert.ok(movedCall, 'Hip Thrust içeren bir taşıma kaydı bulunmalı');
    const movedEx = movedCall.dayData.exercises.find(e => e.name === 'Hip Thrust');
    assert.strictEqual(movedEx.muscle, 'Glute Maximus', 'taşınan günde de muscle KORUNMALI');
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
