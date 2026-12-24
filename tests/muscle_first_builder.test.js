// Birim testi: Workouts > Split > "Kendi Split'imi Oluştur" > "🎯 Kas
// Grubu Bazlı Oluştur" - boş bir haftadan başlayıp kas grubuna dokunarak,
// hareket seçip güne ekleyerek split oluşturma akışı.
//
// Çalıştırmak için: node tests/muscle_first_builder.test.js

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

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== buildBlankScheduleForDays ==');
{
  const parts = [
    extractConst('CUSTOM_SPLIT_PATTERNS'),
    extractConst('CUSTOM_SPLIT_WEEK_DAYS'),
    extractFunction('buildBlankScheduleForDays'),
  ].join('\n');
  const sandbox = {};
  new Function('exports', parts + '\nexports.buildBlankScheduleForDays = buildBlankScheduleForDays;')(sandbox);
  const { buildBlankScheduleForDays } = sandbox;

  test('4 günlük: tam olarak CUSTOM_SPLIT_PATTERNS[4] kadar gün, hepsi boş egzersiz listesiyle başlar', () => {
    const sched = buildBlankScheduleForDays(4);
    assert.strictEqual(sched.length, 7);
    sched.forEach(d => assert.deepStrictEqual(d.exercises, []));
  });
  test('rest günleri type:"rest", diğerleri type:"full" olur (pattern 4 gün için upper/lower/rest/upper/lower/rest/rest)', () => {
    const sched = buildBlankScheduleForDays(4);
    const types = sched.map(d => d.type);
    assert.deepStrictEqual(types, ['full', 'full', 'rest', 'full', 'full', 'rest', 'rest']);
  });
  test('bilinmeyen gün sayısı 4\'e düşer (hata fırlatmaz)', () => {
    assert.doesNotThrow(() => buildBlankScheduleForDays(99));
  });
  test('her gün dizisi BAĞIMSIZ (bir güne eklenen hareket diğerini etkilemez)', () => {
    const sched = buildBlankScheduleForDays(4);
    sched[0].exercises.push({ name: 'test' });
    assert.strictEqual(sched[1].exercises.length, 0);
  });
}

console.log('== exercisesForMuscleGroup ==');
{
  const parts = [
    extractConst('EXERCISE_DB'),
    extractConst('EXERCISE_TIER_ORDER'),
    extractConst('EXERCISE_TIER_COLORS'),
    extractConst('GROUP_TO_EXDB_TAG'),
    extractConst('COMPOUND_EXERCISE_NAMES'),
    extractConst('ISOLATION_EXERCISE_NAMES'),
    extractFunction('isCompoundExercise'),
    extractFunction('sortExercisesCompoundFirst'),
    "const WARMUP_EXCLUDE_NAMES = new Set(['Plank','Cable Crunch','Hanging Leg Raise','Wrist Roller']);",
    extractFunction('exerciseCategoryFor'),
    extractFunction('syncWarmupAdjacency'),
    'let customExerciseDB = [];',
    extractFunction('allExerciseDb'),
    extractFunction('exercisesForMuscleGroup'),
  ].join('\n');
  const sandbox = {};
  new Function('exports', parts + '\nexports.exercisesForMuscleGroup = exercisesForMuscleGroup; exports.setCustom = v => { customExerciseDB = v; };')(sandbox);
  const { exercisesForMuscleGroup, setCustom } = sandbox;

  test('"pectoral" (Göğüs) için EXERCISE_DB\'deki chest hareketleri döner', () => {
    setCustom([]);
    const list = exercisesForMuscleGroup('pectoral');
    assert.ok(list.length > 0);
    assert.ok(list.every(e => (e.muscles || []).includes('chest')));
    assert.ok(list.some(e => e.name === 'Incline Bench Press'));
  });
  test('kullanıcının kendi eklediği (custom) hareketler de doğru kas grubunda görünür', () => {
    setCustom([{ name: 'Spider Curl', muscle: 'Kol', muscles: ['biceps'], sets: 3, reps: '10-12', restSec: 90, tip: null, _custom: true, _customId: 'x' }]);
    const list = exercisesForMuscleGroup('biceps');
    assert.ok(list.some(e => e.name === 'Spider Curl' && e._custom));
  });
  test('bilinmeyen/eşleşmeyen bir groupId için boş dizi döner, hata fırlatmaz', () => {
    setCustom([]);
    assert.deepStrictEqual(exercisesForMuscleGroup('uydurma_grup'), []);
  });
  test('compound hareketler İZOLASYONLARDAN önce gelir (sortExercisesCompoundFirst uygulanmış)', () => {
    setCustom([]);
    const list = exercisesForMuscleGroup('pectoral');
    const idxBench = list.findIndex(e => e.name === 'Incline Bench Press'); // compound, S tier
    const idxFly = list.findIndex(e => e.name === 'Pec Deck'); // izolasyon, B tier
    assert.ok(idxBench !== -1 && idxFly !== -1);
    assert.ok(idxBench < idxFly, 'compound hareket izolasyondan once listelenmeli');
  });
  test('liste TIER\'e göre sıralanır: S önce, D en sona (aynı tier içinde compound-önce korunur)', () => {
    setCustom([]);
    const list = exercisesForMuscleGroup('pectoral');
    const idxInclineS = list.findIndex(e => e.name === 'Incline Bench Press'); // S
    const idxDipA = list.findIndex(e => e.name === 'Dip'); // A
    const idxFlyB = list.findIndex(e => e.name === 'Dumbbell Fly'); // B
    assert.ok(idxInclineS < idxDipA, 'S tier A tier\'den once gelmeli');
    assert.ok(idxDipA < idxFlyB, 'A tier B tier\'den once gelmeli');
  });
  test('EXERCISE_DB\'deki her hareketin geçerli bir tier\'i var (S/A/B/C/D)', () => {
    setCustom([]);
    const all = ['pectoral','lat','rhomboid','traps','front_delt','side_delt','rear_delt','biceps','triceps','brachialis','quad','hamstring','glute','calves','abs']
      .flatMap(g => exercisesForMuscleGroup(g));
    const dbOnly = all.filter(e => !e._custom);
    assert.ok(dbOnly.length > 0);
    dbOnly.forEach(e => assert.ok(['S','A','B','C','D'].includes(e.tier), `${e.name} gecersiz tier: ${e.tier}`));
  });
  test('kullanıcının kendi eklediği (custom) hareketlerde tier YOK ve listenin en sonuna düşer', () => {
    setCustom([{ name: 'Kullanıcının Özel Hareketi', muscle: 'Kol', muscles: ['biceps'], sets: 3, reps: '10-12', restSec: 90, tip: null, _custom: true, _customId: 'x' }]);
    const list = exercisesForMuscleGroup('biceps');
    assert.strictEqual(list[list.length - 1].name, 'Kullanıcının Özel Hareketi');
    assert.strictEqual(list[list.length - 1].tier, undefined);
  });
  test('Göğüs (pectoral) için artık 15\'ten fazla hareket var (genişletilmiş kütüphane)', () => {
    setCustom([]);
    const list = exercisesForMuscleGroup('pectoral');
    assert.ok(list.length >= 15, `beklenen >=15, bulunan: ${list.length}`);
  });
}

console.log('== addMuscleFirstExerciseToDay ==');
{
  const parts = [
    extractConst('COMPOUND_EXERCISE_NAMES'),
    extractConst('ISOLATION_EXERCISE_NAMES'),
    extractFunction('isCompoundExercise'),
    extractFunction('sortExercisesCompoundFirst'),
    "const WARMUP_EXCLUDE_NAMES = new Set(['Plank','Cable Crunch','Hanging Leg Raise','Wrist Roller']);",
    extractFunction('exerciseCategoryFor'),
    extractFunction('syncWarmupAdjacency'),
    extractFunction('_woExDetailed'),
    extractFunction('buildPickedExercise'),
    extractFunction('addMuscleFirstExerciseToDay'),
  ].join('\n');

  function makeHarness(schedule, pendingExercise, pendingScheme) {
    const removedIds = [];
    const renderCalls = { count: 0 };
    const win = { _mfPendingExercise: pendingExercise, _mfPendingScheme: pendingScheme || 'standard' };
    const doc = { getElementById: () => ({ remove: () => removedIds.push(1) }) };
    const fn = new Function(
      '_woSchedule', 'window', 'document', 'renderMuscleFirstBuilder',
      parts + '\nreturn addMuscleFirstExerciseToDay;'
    );
    const addMuscleFirstExerciseToDay = fn(schedule, win, doc, () => { renderCalls.count++; });
    return { addMuscleFirstExerciseToDay, win, removedIds, getRenderCount: () => renderCalls.count };
  }

  test('seçilen hareket, varsayılan set/tekrar/dinlenme ile doğru güne eklenir', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Antrenman', exercises: [] }];
    const h = makeHarness(schedule, { name: 'Hip Thrust', muscle: 'Glute', sets: 4, reps: '10-12', restSec: 90, tip: 'Kalçayı sık' });
    h.addMuscleFirstExerciseToDay(0);
    assert.strictEqual(schedule[0].exercises.length, 1);
    assert.strictEqual(schedule[0].exercises[0].name, 'Hip Thrust');
    assert.strictEqual(schedule[0].exercises[0].sets, 4);
  });
  test('hareketin sets/reps/restSec bilgisi yoksa makul varsayılanlara düşer (3 set, 10-12, 90sn)', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Antrenman', exercises: [] }];
    const h = makeHarness(schedule, { name: 'Özel Hareketim' });
    h.addMuscleFirstExerciseToDay(0);
    const added = schedule[0].exercises[0];
    assert.strictEqual(added.sets, 3);
    assert.strictEqual(added.reps, '10-12');
    assert.strictEqual(added.restSec, 90);
  });
  test('bekleyen hareket yoksa (window._mfPendingExercise null) hiçbir şey eklenmez, hata fırlatmaz', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Antrenman', exercises: [] }];
    const h = makeHarness(schedule, null);
    assert.doesNotThrow(() => h.addMuscleFirstExerciseToDay(0));
    assert.strictEqual(schedule[0].exercises.length, 0);
  });
  test('eklendikten sonra pending hareket temizlenir ve ekran yeniden render edilir', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Antrenman', exercises: [] }];
    const h = makeHarness(schedule, { name: 'Squat' });
    h.addMuscleFirstExerciseToDay(0);
    assert.strictEqual(h.win._mfPendingExercise, null);
    assert.strictEqual(h.getRenderCount(), 1);
  });
  test('olmayan bir gün indexine eklemeye çalışmak hata fırlatmaz', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Antrenman', exercises: [] }];
    const h = makeHarness(schedule, { name: 'Squat' });
    assert.doesNotThrow(() => h.addMuscleFirstExerciseToDay(5));
  });
  test('"failure" şeması: ısınma (10 tekrar) + 8-5 working set (2 working set), ikinci set failure notu', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Antrenman', exercises: [] }];
    const h = makeHarness(schedule, { name: 'Bench Press', muscle: 'Göğüs', restSec: 120 }, 'failure');
    h.addMuscleFirstExerciseToDay(0);
    const added = schedule[0].exercises[0];
    assert.strictEqual(added.warmup, true);
    assert.deepStrictEqual(added.setsDef.map(s => s.reps), ['10', '8', '5']);
    assert.strictEqual(added.setsDef[0].type, 'warmup');
    assert.deepStrictEqual(added.setsDef.slice(1).map(s => s.type), ['working', 'working']);
    assert.strictEqual(added.sets, 3);
    assert.strictEqual(added.reps, '10,8,5');
    assert.ok(/ikinci set/i.test(added.tip), 'tip "ikinci set...failure" mantığını içermeli');
    assert.strictEqual(added.restSec, 120);
  });
  test('"standard" şeması (ya da şema verilmezse) eski davranış aynen korunur', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Antrenman', exercises: [] }];
    const h = makeHarness(schedule, { name: 'Squat', sets: 5, reps: '5', restSec: 150 }, 'standard');
    h.addMuscleFirstExerciseToDay(0);
    const added = schedule[0].exercises[0];
    assert.strictEqual(added.sets, 5);
    assert.strictEqual(added.reps, '5');
    assert.strictEqual(added.setsDef, undefined);
  });
}

console.log("== showMfBuilderSchemeModal / chooseMfBuilderScheme: split başında BİR KERE sorulan şema ==");
{
  // Kullanıcı isteği: "Failure mı standart mı olduğunu başında sor, ona göre
  // setleri koy" - önceden her hareket eklenirken AYRI AYRI "Standart"/"To
  // Failure" soruluyordu (bkz. openMuscleExercisePicker testleri). Artık
  // "Kas Grubu Bazlı Oluştur"a girerken BİR KERE soruluyor (_mfBuilderScheme),
  // split boyunca hep o şema kullanılıyor - rozetten istenirse değiştirilebilir.
  function makeFakeDoc() {
    const schemeModal = { id: '', innerHTML: '', style: {}, remove: () => {} };
    let schemeCreated = false;
    return {
      _schemeModal: schemeModal,
      getElementById: (id) => (id === 'mfSchemeModal' && schemeCreated ? schemeModal : null),
      createElement: () => { schemeCreated = true; return schemeModal; },
      body: { appendChild: () => {} },
    };
  }

  function makeHarness() {
    const doc = makeFakeDoc();
    const renderCalls = [];
    const factory = new Function(
      'document', 'renderMuscleFirstBuilder', 'buildBlankScheduleForDays',
      `let _woSchedule, _woSplitMeta, _woShowAlt, _woPreviewEditMode, _customBuilderDays;
      ${extractFunction('startMuscleFirstBuilder')}
      let _mfBuilderScheme = 'standard';
      ${extractFunction('showMfBuilderSchemeModal')}
      ${extractFunction('chooseMfBuilderScheme')}
      return { startMuscleFirstBuilder, showMfBuilderSchemeModal, chooseMfBuilderScheme, getScheme: () => _mfBuilderScheme };`
    );
    const api = factory(
      doc,
      (...args) => renderCalls.push(args),
      (days) => ({ _blankFor: days })
    );
    return { ...api, doc, renderCalls };
  }

  test('startMuscleFirstBuilder, render ETMEDEN ÖNCE şema modalını açar (render henüz çağrılmaz)', () => {
    const h = makeHarness();
    h.startMuscleFirstBuilder();
    assert.strictEqual(h.renderCalls.length, 0, 'şema seçilmeden önce split ekranı render edilmemeli');
    assert.ok(h.doc._schemeModal.innerHTML.includes('To Failure'), 'şema modalı DOM\'a eklenmiş olmalı');
  });

  test('chooseMfBuilderScheme("failure"): şema kaydedilir, modal kapanır, split ekranı render edilir', () => {
    const h = makeHarness();
    h.startMuscleFirstBuilder();
    h.chooseMfBuilderScheme('failure');
    assert.strictEqual(h.getScheme(), 'failure');
    assert.strictEqual(h.renderCalls.length, 1, 'şema seçilince split ekranı TAM OLARAK bir kere render edilmeli');
  });

  test('chooseMfBuilderScheme("standard"): varsayılan şema olarak kaydedilir', () => {
    const h = makeHarness();
    h.chooseMfBuilderScheme('standard');
    assert.strictEqual(h.getScheme(), 'standard');
  });

  test('chooseMfBuilderScheme(undefined): güvenli varsayılan olarak "standard"a düşer', () => {
    const h = makeHarness();
    h.chooseMfBuilderScheme(undefined);
    assert.strictEqual(h.getScheme(), 'standard');
  });
}

console.log('== scheduledExerciseInfo / openMuscleExercisePicker: zaten eklenmiş hareketler gösterilir ==');
{
  // Kullanıcı isteği: "Eklediklerini de göstersin" - hareket listesinde
  // zaten _woSchedule'a eklenmiş olanların yanında hangi gün(ler)e, kaç set
  // eklendiği görünsün, kullanıcı "bunu eklemiş miydim?" diye hatırlamak
  // zorunda kalmasın.
  const parts = [
    extractConst('EXERCISE_DB'),
    extractConst('EXERCISE_TIER_ORDER'),
    extractConst('EXERCISE_TIER_COLORS'),
    extractConst('GROUP_TO_EXDB_TAG'),
    extractConst('ANALYSIS_MUSCLE_GROUPS'),
    extractConst('COMPOUND_EXERCISE_NAMES'),
    extractConst('ISOLATION_EXERCISE_NAMES'),
    extractFunction('isCompoundExercise'),
    extractFunction('sortExercisesCompoundFirst'),
    "const WARMUP_EXCLUDE_NAMES = new Set(['Plank','Cable Crunch','Hanging Leg Raise','Wrist Roller']);",
    extractFunction('exerciseCategoryFor'),
    extractFunction('syncWarmupAdjacency'),
    'let customExerciseDB = [];',
    extractFunction('allExerciseDb'),
    extractFunction('exercisesForMuscleGroup'),
    extractFunction('normalizeExName'),
    extractFunction('scheduledExerciseInfo'),
    extractFunction('openMuscleExercisePicker'),
  ].join('\n');

  function makeFakeDoc() {
    const modal = { id: '', innerHTML: '', style: {}, onclick: null, remove: () => {} };
    let created = false;
    return {
      _modal: modal,
      // İlk çağrı (fonksiyonun başındaki temizlik) henüz oluşturulmamış
      // modal'ı null olarak görmeli (?.remove() hiç çağrılmaz) - oluşturma
      // sonrası (document.body.appendChild sonrası aramalar) gerçek modal'ı
      // döner, gerçek DOM'daki "id ile bul" davranışının AYNI taklidi.
      getElementById: (id) => (id === 'mfExModal' && created ? modal : null),
      createElement: () => { created = true; return modal; },
      body: { appendChild: () => {} },
    };
  }

  function run(schedule, pickerContext, builderScheme) {
    const doc = makeFakeDoc();
    const win = {};
    const factory = new Function(
      'document', 'window', '_woSchedule', 'MUSCLE_GROUP_ICONS', '_mfPickerContext', '_mfBuilderScheme',
      parts + '\nreturn openMuscleExercisePicker;'
    );
    const openMuscleExercisePicker = factory(doc, win, schedule, {}, pickerContext || 'builder', builderScheme || 'standard');
    return { openMuscleExercisePicker, doc, win };
  }

  test('hiçbir yere eklenmemiş bir kas grubunda hiçbir "✓ Eklendi" göstergesi çıkmaz', () => {
    const { openMuscleExercisePicker, doc } = run([{ day: 'Pazartesi', type: 'full', name: 'Gün', exercises: [] }]);
    openMuscleExercisePicker('pectoral');
    assert.ok(!doc._modal.innerHTML.includes('Eklendi'));
  });

  test('zaten bir güne eklenmiş hareketin yanında "✓ Eklendi: <gün> (<set> set)" gösterilir', () => {
    const schedule = [
      { day: 'Pazartesi', type: 'full', name: 'Gün A', exercises: [{ name: 'Incline Bench Press', muscle: 'Göğüs', sets: 4, reps: '8-10', restSec: 90 }] },
      { day: 'Çarşamba', type: 'full', name: 'Gün B', exercises: [] },
    ];
    const { openMuscleExercisePicker, doc } = run(schedule);
    openMuscleExercisePicker('pectoral');
    assert.ok(doc._modal.innerHTML.includes('✓ Eklendi: Pazartesi (4 set)'), 'Pazartesi/4 set bilgisi görünmeli');
  });

  test('aynı hareket BİRDEN FAZLA güne eklenmişse hepsi listelenir', () => {
    const ex = { name: 'Incline Bench Press', muscle: 'Göğüs', sets: 3, reps: '8-10', restSec: 90 };
    const schedule = [
      { day: 'Pazartesi', type: 'full', name: 'Gün A', exercises: [{ ...ex, sets: 3 }] },
      { day: 'Perşembe', type: 'full', name: 'Gün B', exercises: [{ ...ex, sets: 5 }] },
    ];
    const { openMuscleExercisePicker, doc } = run(schedule);
    openMuscleExercisePicker('pectoral');
    assert.ok(doc._modal.innerHTML.includes('Pazartesi (3 set)'));
    assert.ok(doc._modal.innerHTML.includes('Perşembe (5 set)'));
  });

  test('isim büyük/küçük harf veya boşluk farkına rağmen eşleşir (normalizeExName)', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Gün A', exercises: [{ name: '  incline BENCH press  ', muscle: 'Göğüs', sets: 4, reps: '8-10', restSec: 90 }] }];
    const { openMuscleExercisePicker, doc } = run(schedule);
    openMuscleExercisePicker('pectoral');
    assert.ok(doc._modal.innerHTML.includes('✓ Eklendi'));
  });

  test('"builder" bağlamında (Kas Grubu Bazlı Oluştur) TEK "➕ Ekle" butonu çıkar, seçili şema kullanılır', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Gün', exercises: [] }];
    const { openMuscleExercisePicker, doc } = run(schedule, 'builder', 'failure');
    openMuscleExercisePicker('pectoral');
    assert.ok(doc._modal.innerHTML.includes('➕ Ekle'), '"➕ Ekle" butonu görünmeli');
    assert.ok(!doc._modal.innerHTML.includes('>Standart<'), 'builder bağlamında ayrı "Standart" butonu OLMAMALI');
    assert.ok(!doc._modal.innerHTML.includes('🔥 To Failure'), 'builder bağlamında ayrı "To Failure" butonu OLMAMALI');
    assert.ok(doc._modal.innerHTML.includes("pickMuscleFirstExercise(0,'failure')"), "seçili şema (failure) butona gömülü olmalı");
  });

  test('"dayDetail" bağlamında (Gün Detayı > Kas Grubuna Göre Ekle) hâlâ İKİ ayrı buton çıkar', () => {
    const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Gün', exercises: [] }];
    const { openMuscleExercisePicker, doc } = run(schedule, 'dayDetail', 'failure');
    openMuscleExercisePicker('pectoral');
    assert.ok(doc._modal.innerHTML.includes('>Standart<'), 'dayDetail bağlamında "Standart" butonu olmalı');
    assert.ok(doc._modal.innerHTML.includes('🔥 To Failure'), 'dayDetail bağlamında "To Failure" butonu olmalı');
    assert.ok(!doc._modal.innerHTML.includes('➕ Ekle'), 'dayDetail bağlamında tekli "➕ Ekle" butonu OLMAMALI');
  });

  test('scheduledExerciseInfo: _woSchedule boş/null ise hata fırlatmaz, boş obje döner', () => {
    const factory = new Function('_woSchedule', extractFunction('normalizeExName') + '\n' + extractFunction('scheduledExerciseInfo') + '\nreturn scheduledExerciseInfo;');
    assert.deepStrictEqual(factory(null)(), {});
    assert.deepStrictEqual(factory([])(), {});
  });
}

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
