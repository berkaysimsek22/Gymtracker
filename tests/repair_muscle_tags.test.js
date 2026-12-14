// Birim testi: "Yenileyince değişmedi diğer duruyo" - PR #156'daki düzeltme
// (openDayOverrideModal/saveDayOverrideFromModal artık muscle'ı koruyor)
// SADECE bundan sonraki kayıtları etkiliyor; "Bu Günü Düzenle"/"Bu Günü
// Taşı" ile daha ÖNCE bozulmuş (muscle:'') veri Supabase'de öylece
// duruyordu. repairMissingMuscleTags() bu eski/bozuk veriyi TEK SEFERLİK
// onarır: canlı programdaki (A/B) ve bu haftaki gün override'larındaki
// muscle'ı boş olan her hareket, isim eşleşmesiyle (allExerciseDb) kendi
// kütüphane kaydındaki muscle ile doldurulur.
//
// Çalıştırmak için: node tests/repair_muscle_tags.test.js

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
  extractConst('EXERCISE_DB'),
  'let customExerciseDB = [];',
  extractFunction('allExerciseDb'),
  extractFunction('normalizeExName'),
  extractFunction('repairMissingMuscleTags'),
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

function makeHarness({ programs, altPrograms, dayOverrideCache } = {}) {
  const saveProgramCalls = [];
  const saveDayOverrideCalls = [];
  const alerts = [];
  const warnings = [];
  const programsObj = programs || {};
  const altProgramsObj = altPrograms || {};
  const overrideCache = dayOverrideCache || {};
  const factory = new Function(
    'activeProfile', 'programs', 'altPrograms', 'dayOverrideCache', 'saveProgram', 'saveDayOverride', 'renderAll', 'closeDayMenu', 'alert', 'console',
    parts + '\nreturn { repairMissingMuscleTags };'
  );
  const fakeConsole = { warn: (...a) => warnings.push(a), log: () => {}, error: () => {} };
  const api = factory(
    () => ({ id: 'u1' }),
    programsObj, altProgramsObj, overrideCache,
    async (uid) => { saveProgramCalls.push(uid); },
    async (dateStr, dayData) => { saveDayOverrideCalls.push({ dateStr, dayData }); return true; },
    () => {}, () => {}, (msg) => alerts.push(msg), fakeConsole
  );
  return { ...api, programsObj, altProgramsObj, overrideCache, saveProgramCalls, saveDayOverrideCalls, alerts, warnings };
}

console.log('== repairMissingMuscleTags: canlı program + gün override\'larındaki boş muscle onarılır ==');

(async () => {
  await atest('canlı programda muscle:\'\' olan Hip Thrust/Pull-Up kendi kütüphane kaydından onarılır, saveProgram çağrılır', async () => {
    const day = { day: 'Pazartesi', type: 'full', name: 'Full', exercises: [
      { name: 'Hip Thrust', muscle: '', sets: 3, reps: '10,8,5' },
      { name: 'Pull-Up', muscle: '', sets: 3, reps: '10,8,5' },
      { name: 'Leg Extension', muscle: 'Quadriceps', sets: 3, reps: '12' }, // zaten dolu, dokunulmamalı
    ] };
    const h = makeHarness({ programs: { u1: [day] } });
    await h.repairMissingMuscleTags();
    assert.strictEqual(day.exercises[0].muscle, 'Glute Maximus');
    assert.strictEqual(day.exercises[1].muscle, 'Latissimus Dorsi · Biceps');
    assert.strictEqual(day.exercises[2].muscle, 'Quadriceps', 'zaten dolu olan DEĞİŞMEMELİ');
    assert.deepStrictEqual(h.saveProgramCalls, ['u1']);
  });

  await atest('bu haftaki gün override\'larındaki (dayOverrideCache) boş muscle de onarılır, saveDayOverride çağrılır', async () => {
    const overrideDay = { day: 'Salı', type: 'full', name: 'Full', exercises: [
      { name: 'Overhead Press', muscle: '', sets: 3, reps: '10,8,5' },
    ] };
    const h = makeHarness({
      programs: { u1: [{ type: 'rest', exercises: [] }] },
      dayOverrideCache: { '2026-12-15': { day_data: overrideDay } },
    });
    await h.repairMissingMuscleTags();
    assert.strictEqual(overrideDay.exercises[0].muscle, 'Anterior Deltoid · Triceps');
    assert.strictEqual(h.saveDayOverrideCalls.length, 1);
    assert.strictEqual(h.saveDayOverrideCalls[0].dateStr, '2026-12-15');
  });

  await atest('alternan (B) programdaki boş muscle de onarılır', async () => {
    const dayA = { type: 'rest', exercises: [] };
    const dayB = { day: 'Çarşamba', type: 'full', name: 'Full', exercises: [{ name: 'Chest Supported Row', muscle: '', sets: 3, reps: '10' }] };
    const h = makeHarness({ programs: { u1: [dayA] }, altPrograms: { u1: [dayB] } });
    await h.repairMissingMuscleTags();
    assert.strictEqual(dayB.exercises[0].muscle, 'Rhomboids · Mid Back');
  });

  await atest('eşleşmeyen (kütüphanede olmayan) bir isim ATLANIR, hata fırlatmaz, console.warn ile raporlanır', async () => {
    const day = { type: 'full', exercises: [{ name: 'Tamamen Uydurma Hareket XYZ', muscle: '', sets: 3, reps: '10' }] };
    const h = makeHarness({ programs: { u1: [day] } });
    await assert.doesNotReject(() => h.repairMissingMuscleTags());
    assert.strictEqual(day.exercises[0].muscle, '', 'eşleşmeyen hareketin muscle\'ı boş kalmalı, YANLIŞ bir tahmin yazılmamalı');
    assert.ok(h.warnings.length > 0, 'eşleşmeyen isim console.warn ile raporlanmalı');
  });

  await atest('onarılacak bir şey yoksa saveProgram/saveDayOverride HİÇ çağrılmaz', async () => {
    const day = { type: 'full', exercises: [{ name: 'Hip Thrust', muscle: 'Glute Maximus', sets: 3, reps: '10' }] };
    const h = makeHarness({ programs: { u1: [day] } });
    await h.repairMissingMuscleTags();
    assert.deepStrictEqual(h.saveProgramCalls, []);
    assert.deepStrictEqual(h.saveDayOverrideCalls, []);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
