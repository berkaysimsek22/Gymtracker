// Birim testi: Workouts > Split > [gün] düzenleme ekranındaki (showWoDayDetail)
// "📈 Bu Günün Analizi" butonu (showWoDayMuscleMap) - showDayMuscleMap ile AYNI
// modal mekanizmasını (_muscleModalState/renderMuscleModalForState) kullanır
// ama kaynağı activeProgram() değil _woSchedule'dır, böylece henüz
// UYGULANMAMIŞ bir split önizlemesinde de (Kendi Split'imi Oluştur akışı)
// günlük analiz görülebilir.
//
// Çalıştırmak için: node tests/wo_day_muscle_map.test.js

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

function makeHarness(schedule, dayDetailIdx) {
  const renderCalls = { count: 0 };
  const parts = ['let _muscleModalState = null;', extractFunction('showWoDayMuscleMap')].join('\n');
  const sandbox = {};
  const factory = new Function(
    'exports', '_woSchedule', '_woDayDetailIdx', 'renderMuscleModalForState',
    parts + '\nexports.showWoDayMuscleMap = showWoDayMuscleMap; exports.getState = () => _muscleModalState;'
  );
  factory(sandbox, schedule, dayDetailIdx, () => { renderCalls.count++; });
  return { ...sandbox, getRenderCount: () => renderCalls.count };
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== showWoDayMuscleMap ==');
test('_woSchedule[_woDayDetailIdx] için "day" modunda _muscleModalState kurar ve render eder', () => {
  const schedule = [{ day: 'Çarşamba', type: 'full', name: 'Full', exercises: [{ name: 'Back Squat', muscle: 'Quad', sets: 4 }] }];
  const h = makeHarness(schedule, 0);
  h.showWoDayMuscleMap();
  assert.deepStrictEqual(h.getState(), { prog: schedule, di: 0, mode: 'day' });
  assert.strictEqual(h.getRenderCount(), 1);
});
test('_woSchedule yoksa hata fırlatmaz, hiçbir şey yapmaz', () => {
  const h = makeHarness(null, 0);
  assert.doesNotThrow(() => h.showWoDayMuscleMap());
  assert.strictEqual(h.getState(), null);
  assert.strictEqual(h.getRenderCount(), 0);
});
test('dinlenme (rest) günü için açılmaz, state değişmez', () => {
  const schedule = [{ day: 'Pazartesi', type: 'rest', name: 'Dinlenme', exercises: [] }];
  const h = makeHarness(schedule, 0);
  h.showWoDayMuscleMap();
  assert.strictEqual(h.getState(), null);
  assert.strictEqual(h.getRenderCount(), 0);
});
test('geçersiz bir gün indexinde hata fırlatmaz', () => {
  const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Full', exercises: [] }];
  const h = makeHarness(schedule, 9);
  assert.doesNotThrow(() => h.showWoDayMuscleMap());
  assert.strictEqual(h.getState(), null);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
