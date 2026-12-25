// Birim testi: Kullanıcı isteği - "Isınma setlerini setten saymayalım
// bence". Isınma seti (setsDef[0].type==='warmup', ör. "To Failure" şeması
// veya POPULAR_SPLITS'teki _woWarm) GERÇEKTEN yapılır ve ekranda
// işaretlenebilir (ex.sets hâlâ ısınma dahil, buildExCard hâlâ o kadar set
// satırı çizer) - ama kas HACMİ (Etkili Hacim, Çalışan Kaslar, haftalık
// rapor, Ana Sayfa'daki "bugün çalışan kaslar" özeti) artık ısınmayı
// SAYMIYOR, sadece working setler sayılıyor. workingSetCount(ex) bu ayrımı
// tek bir yerde yapan paylaşılan yardımcı fonksiyon.
//
// Çalıştırmak için: node tests/warmup_not_counted.test.js

const fs = require('fs');
const path = require('path');
const assert = require('assert');
globalThis.MuscleMap = require('../muscle-map.js');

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
  extractConst('EXERCISE_DB'),
  extractConst('EFFECTIVE_MUSCLE_MAP'),
  extractConst('ANALYSIS_MUSCLE_GROUPS'),
  extractFunction('normalizeExName'),
  extractFunction('classifyExerciseMuscles'),
  extractFunction('classifyExerciseName'),
  extractFunction('lookupEffectiveMuscleMap'),
  extractFunction('addEffectiveSets'),
  "function getEffectiveVolumeSettings(){ return {coef:0.5,min:10,max:20}; }",
  extractFunction('computeEffectiveMuscleVolume'),
  extractFunction('workingSetCount'),
  extractFunction('programWeeklyEntries'),
  extractFunction('computePlannedEffectiveMuscleVolume'),
  extractFunction('_woExDetailed'),
  extractFunction('buildPickedExercise'),
  extractFunction('computeActualWeeklyEffectiveVolume'),
].join('\n');

const sandbox = {};
new Function(
  'exports', 'activeProgram', 'sb',
  parts + `
  exports.workingSetCount = workingSetCount;
  exports.programWeeklyEntries = programWeeklyEntries;
  exports.computePlannedEffectiveMuscleVolume = computePlannedEffectiveMuscleVolume;
  exports.buildPickedExercise = buildPickedExercise;
  exports.computeActualWeeklyEffectiveVolume = computeActualWeeklyEffectiveVolume;
  `
)(sandbox, () => [], {});
const { workingSetCount, programWeeklyEntries, computePlannedEffectiveMuscleVolume, buildPickedExercise } = sandbox;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}
async function atest(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== workingSetCount: ısınma seti hariç tutuluyor ==');

test('setsDef VARSA: sadece type!=="warmup" olan setler sayılır', () => {
  const ex = buildPickedExercise({ name: 'Hip Thrust', muscle: 'Glute Maximus' }, 'failure');
  assert.strictEqual(ex.sets, 3, 'ex.sets (render için) hâlâ ısınma DAHİL 3 olmalı');
  assert.strictEqual(workingSetCount(ex), 2, 'workingSetCount ısınmayı HARİÇ tutup 2 dönmeli');
});

test('setsDef YOKSA ("Standart" şema): ex.sets aynen kullanılır, ısınma kavramı yok', () => {
  const ex = { name: 'Leg Press', muscle: 'Quad', sets: 4, reps: '10-12' };
  assert.strictEqual(workingSetCount(ex), 4);
});

test('ex null/undefined ise 0 döner, hata fırlatmaz', () => {
  assert.strictEqual(workingSetCount(null), 0);
  assert.strictEqual(workingSetCount(undefined), 0);
});

console.log('== programWeeklyEntries / computePlannedEffectiveMuscleVolume: ısınma hacme katılmaz ==');

test('"To Failure" ile eklenen hareket (1 ısınma + 2 working) sadece 2 set olarak hacme sayılır', () => {
  const day = { type: 'full', exercises: [buildPickedExercise({ name: 'Hip Thrust', muscle: 'Glute Maximus' }, 'failure')] };
  const entries = programWeeklyEntries([day]);
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].sets, 2, 'ısınma seti HESABA KATILMAMALI, sadece 2 working set sayılmalı');
});

test('Etkili Hacim (computePlannedEffectiveMuscleVolume) da aynı şekilde sadece working seti sayar', () => {
  const day = { type: 'full', exercises: [buildPickedExercise({ name: 'Hip Thrust', muscle: 'Glute Maximus' }, 'failure')] };
  const r = computePlannedEffectiveMuscleVolume([day], 0.5);
  assert.strictEqual(r.glute.direct, 2, 'Hip Thrust glute primary - direct 3 değil 2 olmalı (ısınma hariç)');
});

test('AYNI gündeki birden fazla "To Failure" hareket: toplamda sadece working setler toplanır', () => {
  const day = { type: 'full', exercises: [
    buildPickedExercise({ name: 'Hip Thrust', muscle: 'Glute Maximus' }, 'failure'),
    buildPickedExercise({ name: 'Leg Press', muscle: 'Quad' }, 'failure'),
  ] };
  const r = computePlannedEffectiveMuscleVolume([day], 0.5);
  assert.strictEqual(r.glute.direct, 2);
  assert.strictEqual(r.quad.direct, 2);
});

console.log('== computeActualWeeklyEffectiveVolume: GERÇEKTE loglanan ısınma seti de hacme katılmaz ==');

function mondayOfThisWeek() {
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - (now.getDay() === 0 ? 6 : now.getDay() - 1)); monday.setHours(12, 0, 0, 0);
  return monday;
}

(async () => {
  await atest('Hip Thrust: ısınma seti (set_index 0) loglanıp done=true olsa bile actual hacme SAYILMAZ, working setler (1,2) sayılır', async () => {
    const ex = buildPickedExercise({ name: 'Hip Thrust', muscle: 'Glute Maximus' }, 'failure');
    const prog = [{ exercises: [ex] }, {}, {}, {}, {}, {}, {}];
    const doneAt = mondayOfThisWeek().toISOString();
    const rows = [
      { user_id: 'u1', day_index: 0, exercise_index: 0, set_index: 0, done: true, done_at: doneAt }, // ısınma
      { user_id: 'u1', day_index: 0, exercise_index: 0, set_index: 1, done: true, done_at: doneAt }, // working
      { user_id: 'u1', day_index: 0, exercise_index: 0, set_index: 2, done: true, done_at: doneAt }, // working
    ];
    const fakeSb = { from: () => ({ select: () => ({ eq: () => ({ eq: async () => ({ data: rows }) }) }) }) };
    const factory = new Function('thisWeekDay', 'sb', parts + '\nreturn computeActualWeeklyEffectiveVolume;');
    const fn = factory(i => prog[i], fakeSb);
    const r = await fn('u1', 0.5);
    assert.strictEqual(r.glute.direct, 2, 'sadece 2 working set sayılmalı, ısınma seti dahil 3 DEĞİL');
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
