// Birim testi: Kullanıcı şikayeti - "Tamamlandıktan sonra kutlama ekranı
// gelmiyor". Gün günü tamamlanıp kaydediliyordu (haftalık grid "✓" gösteriyor)
// ama "Harika!" kutlama kartı (konfeti + yıldızlar) hiç açılmıyordu.
//
// Kök sebep: computeSessionPRCount, exerciseRows'u ÜRETEN
// computeFinishDayExerciseSummary'nin aksine günü doğrudan
// activeProgram()[di]'den (BASE program) okuyordu. Bugün "📝 Bu Günü
// Düzenle" ile override edilmişse (ör. BASE'de Rest olan bugün override ile
// Full'a çevrilmişse) BASE günün 'exercises' alanı hiç yoktu/daha kısaydı -
// "prog.exercises[ei]" undefined dönüp "ex.sets" erişiminde patlıyordu. Bu da
// finishDay() sonundaki "await showWorkoutCompleteModal(...)" -> "await
// computeSessionPRCount(...)" zincirini SESSİZCE reddediyordu: gün veritabanına
// kaydediliyordu ama kutlama modalı (showConfetti + "Harika!" kartı) hiç
// render edilmiyordu.
//
// Düzeltme: computeSessionPRCount (ve showWorkoutCompleteModal) artık
// activeProgram()[di] yerine effectiveDay(di) kullanıyor - tıpkı
// computeFinishDayExerciseSummary/finishDay'in zaten yaptığı gibi.
//
// Çalıştırmak için: node tests/finish_day_override_celebration.test.js

require('./_globals');
global.curDayOffset = 0;
global.dateForDayIndex = () => new Date();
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
  extractFunction('effectiveDay'),
  extractFunction('thisWeekDay'),
  extractFunction('computeSessionPRCount'),
].join('\n');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

(async () => {
  await test('bugün override EDİLMİŞSE (BASE: Rest, override: Full), computeSessionPRCount ÇÖKMEDEN sonuç döner', async () => {
    const baseDay = { type: 'rest' }; // Rest gününün 'exercises' alanı YOK
    const overrideDay = { type: 'full', name: 'Bugüne Özel İtiş', exercises: [{ name: 'Bench Press', sets: 2, reps: '10' }] };
    const setCache = {
      'u1_0_0_0': { done: true, weight: '60', reps: '8' },
      'u1_0_0_1': { done: true, weight: '65', reps: '6' },
    };
    const sbStub = { from: () => ({ select: () => ({ eq: () => ({ in: () => ({ lt: async () => ({ data: [] }) }) }) }) }) };
    const factory = new Function(
      'activeProgram', 'getDayOverride', 'activeProfile', 'setCache', 'sb',
      parts + '\nreturn computeSessionPRCount;'
    );
    const computeSessionPRCount = factory(
      () => ([baseDay]),
      () => ({ day_data: overrideDay }),
      () => ({ id: 'u1' }),
      setCache,
      sbStub
    );
    const exRows = [{ ei: 0, name: 'Bench Press', doneCount: 2, best: { weight: 65, reps: '6' } }];
    const prCount = await computeSessionPRCount('u1', 0, exRows);
    assert.strictEqual(prCount, 2, 'geçmişi olmayan egzersizde yapılan 2 set de PR sayılmalı');
  });

  await test('override YOKSA, BASE programdaki egzersizlere göre doğru PR sayısı hesaplanır (regresyon)', async () => {
    const baseDay = { type: 'full', name: 'İtiş', exercises: [{ name: 'Overhead Press', sets: 1, reps: '10' }] };
    const setCache = { 'u1_0_0_0': { done: true, weight: '40', reps: '8' } };
    const sbStub = { from: () => ({ select: () => ({ eq: () => ({ in: () => ({ lt: async () => ({ data: [{ exercise_name: 'Overhead Press', weight: '35', logged_at: '2020-01-01' }] }) }) }) }) }) };
    const factory = new Function(
      'activeProgram', 'getDayOverride', 'activeProfile', 'setCache', 'sb',
      parts + '\nreturn computeSessionPRCount;'
    );
    const computeSessionPRCount = factory(
      () => ([baseDay]),
      () => null,
      () => ({ id: 'u1' }),
      setCache,
      sbStub
    );
    const exRows = [{ ei: 0, name: 'Overhead Press', doneCount: 1, best: { weight: 40, reps: '8' } }];
    const prCount = await computeSessionPRCount('u1', 0, exRows);
    assert.strictEqual(prCount, 1, '40kg > geçmiş en iyi 35kg olduğu için 1 PR sayılmalı');
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
