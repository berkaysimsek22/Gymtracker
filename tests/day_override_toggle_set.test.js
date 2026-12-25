// Birim testi: Kullanıcı şikayeti - "Bugüne özel" (day override) bir günde
// setleri işaretliyor, ama "✓ Tamamlandı" durumu/hacim hesabı EKRANDA
// GÖRÜNENLE tutarsız davranıyordu. Kök sebep: renderDayContent zaten
// override-aware (isOverride ? dayOverride.day_data : prog[di]) davranırken
// toggleSet/autoFinishIfAllSetsDone/computeFinishDayStats/confirmFinishDay/
// finishDay/confirmUnfinishDay/showExerciseDetailModal/clearDayConfirm hâlâ
// DOĞRUDAN activeProgram()[di]'yi (BASE program) okuyordu - bir gün override
// edilmişse (ör. normalde farklı bir hareket listesi olan bir gün bugüne özel
// başka hareketlerle değiştirilmişse) bu fonksiyonlar EKRANDA GÖSTERİLENDEN
// FARKLI bir egzersiz listesine göre çalışıyordu: set_history'ye yanlış
// egzersiz adı yazılıyor, "Günü Tamamla" hacim/set sayısını yanlış hesaplıyor,
// otomatik tamamlama yanlış egzersiz listesine bakıp karar veriyordu.
//
// Düzeltme: hepsi artık merkezi effectiveDay(di) (override varsa override,
// yoksa activeProgram()[di]) yardımcısını kullanıyor.
//
// Çalıştırmak için: node tests/day_override_toggle_set.test.js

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
  extractFunction('effectiveDay'),
  extractFunction('thisWeekDay'),
  extractFunction('parseWeightStr'),
  extractFunction('toggleSet'),
].join('\n');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function makeFakeDoc(elements) {
  return { getElementById: (id) => elements[id] || null };
}

(async () => {
  console.log('== effectiveDay: override varsa override.day_data, yoksa activeProgram()[di] döner ==');

  await test('override YOKSA activeProgram()[di] döner', () => {
    const factory = new Function('getDayOverride', 'activeProgram', extractFunction('effectiveDay') + '\n' + extractFunction('thisWeekDay') + '\nreturn effectiveDay;');
    const baseDay = { name: 'Base' };
    const effectiveDay = factory(() => null, () => ([baseDay]));
    assert.strictEqual(effectiveDay(0), baseDay);
  });

  await test('override VARSA override.day_data döner, activeProgram()[di] DEĞİL', () => {
    const factory = new Function('getDayOverride', 'activeProgram', extractFunction('effectiveDay') + '\n' + extractFunction('thisWeekDay') + '\nreturn effectiveDay;');
    const baseDay = { name: 'Base' };
    const overrideDay = { name: 'Override' };
    const effectiveDay = factory(() => ({ day_data: overrideDay }), () => ([baseDay]));
    assert.strictEqual(effectiveDay(0), overrideDay);
  });

  console.log('\n== toggleSet: override günde EKRANDA GÖRÜNEN (override) egzersize göre çalışır, BASE\'e göre DEĞİL ==');

  await test('işaretlenen set, set geçmişine aynı gün/hareket/set konumuyla iletilir', async () => {
    const setCache = {};
    const historyLogs = [];
    const elements = {
      'sw_u1_0_0_0': { value: '40' },
      'sr2_u1_0_0_0': { value: '10' },
      'sr_u1_0_0_0': { classList: { add(){}, remove(){} } },
      'cb_u1_0_0_0': { classList: { add(){}, remove(){} }, textContent: '' },
      'mp_0_0': { textContent: '', className: '' },
      'ec_0_0': { classList: { add(){}, remove(){} } },
    };
    const doc = makeFakeDoc(elements);
    // BASE programda bu slotta FARKLI bir egzersiz var (ör. normalde
    // Tuesday'de yok ya da başka bir hareket) - override bugüne özel
    // "Hip Thrust" koymuş. toggleSet BASE'i değil override'ı görmeli.
    const baseDay = { exercises: [{ name: 'Overhead Press', sets: 3 }] };
    const overrideDay = { exercises: [{ name: 'Hip Thrust', sets: 3 }] };
    const factory = new Function(
      'setCache', 'document', 'getDayOverride', 'activeProgram', 'startRest', 'syncSetHistory',
      'loadWorkoutTimer', 'startWorkoutTimer', 'openRIRPopup', 'closeRIRPopup',
      'renderDayTabs', 'saveSetImmediate', 'autoFinishIfAllSetsDone', 'lastSetSaveError',
      parts + '\nreturn toggleSet;'
    );
    const toggleSet = factory(
      setCache, doc,
      () => ({ day_data: overrideDay }), () => ([baseDay]),
      () => {}, (...args) => historyLogs.push(args),
      () => true, () => {}, () => {}, () => {},
      () => {}, async () => true, async () => {}, null
    );
    await toggleSet('u1', 0, 0, 0, 90);
    assert.strictEqual(historyLogs.length, 1);
    assert.deepStrictEqual(historyLogs[0], ['u1', 0, 0, 0]);
  });

  await test('ilerleme rozeti (mp_di_ei) override\'daki set sayısına göre hesaplanır, BASE\'in set sayısına göre DEĞİL', async () => {
    const setCache = {};
    const elements = {
      'sw_u1_0_0_0': {}, 'sr2_u1_0_0_0': {},
      'sr_u1_0_0_0': { classList: { add(){}, remove(){} } },
      'cb_u1_0_0_0': { classList: { add(){}, remove(){} }, textContent: '' },
      'mp_0_0': { textContent: '', className: '' },
      'ec_0_0': { classList: { add(){}, remove(){} } },
    };
    const doc = makeFakeDoc(elements);
    // BASE'de bu egzersiz 5 set, override'da SADECE 1 set - rozet override'a
    // (1 sete) göre "1/1" (tamamlandı) göstermeli, BASE'e göre "1/5" DEĞİL.
    const baseDay = { exercises: [{ name: 'X', sets: 5 }] };
    const overrideDay = { exercises: [{ name: 'X', sets: 1 }] };
    const factory = new Function(
      'setCache', 'document', 'getDayOverride', 'activeProgram', 'startRest', 'syncSetHistory',
      'loadWorkoutTimer', 'startWorkoutTimer', 'openRIRPopup', 'closeRIRPopup',
      'renderDayTabs', 'saveSetImmediate', 'autoFinishIfAllSetsDone', 'lastSetSaveError',
      parts + '\nreturn toggleSet;'
    );
    const toggleSet = factory(
      setCache, doc,
      () => ({ day_data: overrideDay }), () => ([baseDay]),
      () => {}, () => {}, () => true, () => {}, () => {}, () => {},
      () => {}, async () => true, async () => {}, null
    );
    await toggleSet('u1', 0, 0, 0, 0);
    assert.strictEqual(elements['mp_0_0'].textContent, '1/1', 'rozet override\'daki (1) set sayısına göre olmalı, BASE\'in (5) DEĞİL');
    assert.ok(elements['mp_0_0'].className.includes('done-pill'), '1/1 tamamlandığı için done-pill sınıfı eklenmeli');
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
