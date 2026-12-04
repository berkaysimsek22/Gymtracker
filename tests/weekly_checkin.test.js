// Birim testi: Haftalık Check-in özelliği (checkinWeekBounds, isCheckinDueToday,
// loadCheckinSettings/saveCheckinSettingsField, checkinRingSvg,
// checkinAdherenceColor, computeWeeklyCheckinData).
//
// Zamana bağlı fonksiyonlar (checkinWeekBounds/isCheckinDueToday) "new Date()"
// çağırır - bunu deterministik test edebilmek için Function constructor'a
// "Date" parametresi olarak SABİT bir tarihe sahip bir Date alt sınıfı
// geçiliyor (no-arg constructor sabit tarihi döner, diğer tüm çağrılar
// gerçek Date'e devrediliyor) - localStorage/sb gibi diğer mock'larla AYNI
// "bağımlılıkları parametre olarak geç" yöntemi.
//
// Çalıştırmak için: node tests/weekly_checkin.test.js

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

function makeFixedDateClass(fixedISO) {
  return class FixedDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(fixedISO);
      else super(...args);
    }
  };
}
function makeLocalStorage(initial) {
  const store = { ...(initial || {}) };
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    _store: store,
  };
}

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

(async () => {

console.log('== checkinWeekBounds / checkinWeekDayStrs ==');
{
  const parts = [extractFunction('checkinWeekBounds'), extractFunction('checkinWeekDayStrs'), extractFunction('localDateStr')].join('\n');
  function run(fixedISO) {
    const factory = new Function('Date', parts + '\nreturn {checkinWeekBounds, checkinWeekDayStrs};');
    return factory(makeFixedDateClass(fixedISO));
  }
  test('Çarşamba (2024-01-17) -> hafta Pazartesi 2024-01-15\'te başlar', () => {
    const { checkinWeekBounds } = run('2024-01-17T15:00:00');
    const { monday, nextMonday } = checkinWeekBounds(0);
    assert.strictEqual(monday.toISOString().slice(0, 10), '2024-01-15');
    assert.strictEqual(nextMonday.toISOString().slice(0, 10), '2024-01-22');
  });
  test('Pazar (2024-01-21) -> YİNE AYNI haftanın (15 Ocak başlayan) Pazarı sayılır', () => {
    const { checkinWeekBounds } = run('2024-01-21T09:00:00');
    const { monday } = checkinWeekBounds(0);
    assert.strictEqual(monday.toISOString().slice(0, 10), '2024-01-15');
  });
  test('offset=-1 ile geçen haftanın Pazartesi\'si döner', () => {
    const { checkinWeekBounds } = run('2024-01-17T15:00:00');
    const { monday } = checkinWeekBounds(-1);
    assert.strictEqual(monday.toISOString().slice(0, 10), '2024-01-08');
  });
  test('checkinWeekDayStrs 7 ardışık tarih döner', () => {
    const { checkinWeekBounds, checkinWeekDayStrs } = run('2024-01-17T15:00:00');
    const { monday } = checkinWeekBounds(0);
    const strs = checkinWeekDayStrs(monday);
    assert.deepStrictEqual(strs, ['2024-01-15', '2024-01-16', '2024-01-17', '2024-01-18', '2024-01-19', '2024-01-20', '2024-01-21']);
  });
}

console.log('== loadCheckinSettings / saveCheckinSettingsField ==');
{
  const parts = [extractConst('CUSTOM_SPLIT_WEEK_DAYS'), extractFunction('loadCheckinSettings'), extractFunction('saveCheckinSettingsField')].join('\n');
  function run(ls) {
    const factory = new Function('localStorage', parts + '\nreturn {loadCheckinSettings, saveCheckinSettingsField};');
    return factory(ls);
  }
  test('hiç ayar yoksa varsayılan: Pazar / bildirim kapalı', () => {
    const { loadCheckinSettings } = run(makeLocalStorage());
    assert.deepStrictEqual(loadCheckinSettings(), { day: 'Pazar', notify: false });
  });
  test('geçersiz/bilinmeyen bir gün değeri varsayılan Pazar\'a düşer (hata fırlatmaz)', () => {
    const ls = makeLocalStorage({ checkinSettings: JSON.stringify({ day: 'Monday', notify: true }) });
    const { loadCheckinSettings } = run(ls);
    assert.deepStrictEqual(loadCheckinSettings(), { day: 'Pazar', notify: true });
  });
  test('saveCheckinSettingsField tek alanı günceller, diğerini korur', () => {
    const ls = makeLocalStorage();
    const { loadCheckinSettings, saveCheckinSettingsField } = run(ls);
    saveCheckinSettingsField('day', 'Çarşamba');
    saveCheckinSettingsField('notify', true);
    assert.deepStrictEqual(loadCheckinSettings(), { day: 'Çarşamba', notify: true });
  });
  test('bozuk JSON varsa hata fırlatmaz, varsayılana düşer', () => {
    const ls = makeLocalStorage({ checkinSettings: '{bozuk' });
    const { loadCheckinSettings } = run(ls);
    assert.doesNotThrow(() => loadCheckinSettings());
  });
}

console.log('== isCheckinDueToday ==');
{
  const parts = [
    extractConst('CUSTOM_SPLIT_WEEK_DAYS'),
    extractFunction('loadCheckinSettings'),
    extractFunction('checkinWeekBounds'),
    extractFunction('isCheckinDueToday'),
  ].join('\n');
  function run(fixedISO, ls) {
    const factory = new Function('Date', 'localStorage', parts + '\nreturn isCheckinDueToday;');
    return factory(makeFixedDateClass(fixedISO), ls);
  }
  test('bugün check-in günü DEĞİLSE false döner', () => {
    // 2024-01-17 Çarşamba, ayar Pazar
    const isDue = run('2024-01-17T10:00:00', makeLocalStorage({ checkinSettings: JSON.stringify({ day: 'Pazar' }) }));
    assert.strictEqual(isDue(), false);
  });
  test('bugün check-in günüyse VE hiç check-in yapılmamışsa true döner', () => {
    // 2024-01-21 Pazar, ayar Pazar, lastCheckin yok
    const isDue = run('2024-01-21T10:00:00', makeLocalStorage({ checkinSettings: JSON.stringify({ day: 'Pazar' }) }));
    assert.strictEqual(isDue(), true);
  });
  test('bu haftanın check-in\'i ZATEN yapılmışsa (lastCheckin bu haftanın Pazartesi\'sinden SONRA) false döner', () => {
    const isDue = run('2024-01-21T10:00:00', makeLocalStorage({
      checkinSettings: JSON.stringify({ day: 'Pazar' }),
      lastCheckin: '2024-01-16T12:00:00.000Z', // bu haftanın Salı günü
    }));
    assert.strictEqual(isDue(), false);
  });
  test('lastCheckin GEÇEN haftadansa (bu haftanın Pazartesi\'sinden ÖNCE) true döner', () => {
    const isDue = run('2024-01-21T10:00:00', makeLocalStorage({
      checkinSettings: JSON.stringify({ day: 'Pazar' }),
      lastCheckin: '2024-01-08T12:00:00.000Z', // önceki hafta
    }));
    assert.strictEqual(isDue(), true);
  });
}

console.log('== checkinRingSvg ==');
{
  const parts = extractFunction('checkinRingSvg');
  const sandbox = {};
  new Function('exports', parts + '\nexports.checkinRingSvg = checkinRingSvg;')(sandbox);
  const { checkinRingSvg } = sandbox;
  test('pct=100 -> stroke-dashoffset 0', () => {
    assert.ok(checkinRingSvg(100, 'green').includes('stroke-dashoffset="0"'));
  });
  test('pct=0 -> stroke-dashoffset tam çevre (251)', () => {
    assert.ok(checkinRingSvg(0, 'red').includes('stroke-dashoffset="251"'));
  });
  test('pct=50 -> yaklaşık yarısı dolu', () => {
    const svg = checkinRingSvg(50, 'yellow');
    const m = /stroke-dashoffset="(\d+)"/.exec(svg);
    assert.ok(m, 'stroke-dashoffset bulunamadı');
    assert.ok(Math.abs(parseInt(m[1]) - 125) <= 1);
  });
  test('negatif/100 üstü değerler clamp edilir, hata fırlatmaz', () => {
    assert.doesNotThrow(() => checkinRingSvg(-20, 'red'));
    assert.doesNotThrow(() => checkinRingSvg(140, 'green'));
    assert.ok(checkinRingSvg(-20, 'red').includes('stroke-dashoffset="251"'));
    assert.ok(checkinRingSvg(140, 'green').includes('stroke-dashoffset="0"'));
  });
  test('renk eşlemesi doğru (green/yellow/red -> hex)', () => {
    assert.ok(checkinRingSvg(50, 'green').includes('#34d399'));
    assert.ok(checkinRingSvg(50, 'yellow').includes('#f7c948'));
    assert.ok(checkinRingSvg(50, 'red').includes('#ff5c38'));
  });
}

console.log('== checkinAdherenceColor ==');
{
  const sandbox = {};
  new Function('exports', extractFunction('checkinAdherenceColor') + '\nexports.checkinAdherenceColor = checkinAdherenceColor;')(sandbox);
  const { checkinAdherenceColor } = sandbox;
  test('>=80 yeşil, 60-79 sarı, <60 kırmızı', () => {
    assert.strictEqual(checkinAdherenceColor(100), '#34d399');
    assert.strictEqual(checkinAdherenceColor(80), '#34d399');
    assert.strictEqual(checkinAdherenceColor(79), '#f7c948');
    assert.strictEqual(checkinAdherenceColor(60), '#f7c948');
    assert.strictEqual(checkinAdherenceColor(59), '#ff5c38');
    assert.strictEqual(checkinAdherenceColor(0), '#ff5c38');
  });
}

console.log('== computeWeeklyCheckinData (entegrasyon) ==');
{
  const parts = [
    extractFunction('checkinWeekBounds'),
    extractFunction('checkinWeekDayStrs'),
    extractFunction('computeWeightTrend'),
    extractFunction('recentWeightLogsForTrend'),
    extractFunction('projectGoalDate'),
    extractFunction('idealDailyKgRateFromProgram'),
    extractFunction('computeTrendAccuracyPct'),
    extractFunction('effectiveGoalProjectionInput'),
    extractConst('NUTRITION_GOAL_RATES'),
    extractFunction('computeWeeklyCheckinData'),
  ].join('\n');

  function chain(resolveValue) {
    const obj = {
      select: () => obj, eq: () => obj, gte: () => obj, lt: () => obj, in: () => obj,
      order: () => obj, limit: () => obj,
      then: (resolve) => resolve(resolveValue),
    };
    return obj;
  }

  function makeHarness({ fixedISO, profile, prog, sessions, nutRows, weightRows, targets }) {
    const sb = {
      from: (table) => {
        if (table === 'session_logs') return chain({ data: sessions || [], error: null });
        if (table === 'nutrition_logs') return chain({ data: nutRows || [], error: null });
        if (table === 'weight_logs') return chain({ data: weightRows || [], error: null });
        return chain({ data: [], error: null });
      },
    };
    const factory = new Function(
      'Date', 'activeProfile', 'programForDate', 'dashMuscleRegion', 'sb', 'loadNutrition', 'localDateStr', 'todayStr', 'fmtShortDate',
      parts + '\nreturn computeWeeklyCheckinData;'
    );
    return factory(
      makeFixedDateClass(fixedISO),
      () => profile,
      () => prog,
      (muscleStr) => (muscleStr || '').split(' ')[0] || 'Diğer',
      sb,
      async () => ({ targets: targets || { kcal: 2000, protein: 150 } }),
      (d) => { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
      () => '2024-01-17',
      (d) => d.getDate() + '/' + (d.getMonth() + 1),
    );
  }

  const sampleProg = [
    { name: 'Full A', type: 'full', exercises: [{ name: 'Squat', muscle: 'Bacak' }, { name: 'Bench', muscle: 'Göğüs' }] },
    { name: 'Dinlenme', type: 'rest', exercises: [] },
    { name: 'Full B', type: 'full', exercises: [{ name: 'Row', muscle: 'Sırt' }] },
    { name: 'Dinlenme', type: 'rest', exercises: [] },
    { name: 'Full C', type: 'full', exercises: [{ name: 'Press', muscle: 'Omuz' }] },
    { name: 'Dinlenme', type: 'rest', exercises: [] },
    { name: 'Dinlenme', type: 'rest', exercises: [] },
  ];

  await test('hedef gün sayısı program içindeki rest-olmayan gün sayısına eşittir (3)', async () => {
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1' }, prog: sampleProg, sessions: [], nutRows: [], weightRows: [] });
    const d = await compute(0);
    assert.strictEqual(d.workout.targetDays, 3);
  });

  await test('tüm hedef günler tamamlandıysa (3/3) "Harika hafta!" ve yeşil', async () => {
    const sessions = [
      { day_name: 'Full A', sets_done: 10, volume: 1000, logged_at: '2024-01-15T18:00:00Z' },
      { day_name: 'Full B', sets_done: 8, volume: 800, logged_at: '2024-01-16T18:00:00Z' },
      { day_name: 'Full C', sets_done: 6, volume: 600, logged_at: '2024-01-17T18:00:00Z' },
    ];
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1' }, prog: sampleProg, sessions, nutRows: [], weightRows: [] });
    const d = await compute(0);
    assert.strictEqual(d.workout.days, 3);
    assert.strictEqual(d.workout.color, 'green');
    assert.strictEqual(d.workout.verdict, 'Harika hafta! 💪');
    assert.strictEqual(d.workout.totalSets, 24);
    assert.strictEqual(d.workout.totalVolume, 2400);
  });

  await test('hiç antrenman yapılmadıysa (0/3) kırmızı ve "Hiç antrenman yok"', async () => {
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1' }, prog: sampleProg, sessions: [], nutRows: [], weightRows: [] });
    const d = await compute(0);
    assert.strictEqual(d.workout.days, 0);
    assert.strictEqual(d.workout.color, 'red');
    assert.strictEqual(d.workout.verdict, 'Hiç antrenman yok ⚠️');
  });

  await test('1 gün eksikse (2/3) sarı, "Eksik kaldı" mesajı', async () => {
    const sessions = [
      { day_name: 'Full A', sets_done: 10, volume: 1000, logged_at: '2024-01-15T18:00:00Z' },
      { day_name: 'Full B', sets_done: 8, volume: 800, logged_at: '2024-01-16T18:00:00Z' },
    ];
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1' }, prog: sampleProg, sessions, nutRows: [], weightRows: [] });
    const d = await compute(0);
    assert.strictEqual(d.workout.color, 'yellow');
    assert.strictEqual(d.workout.verdict, 'Eksik kaldı, bu hafta tamamla 🎯');
  });

  await test('tamamlanan günlerin kasları musclesTrained\'e, yapılmayanlar musclesMissed\'e girer', async () => {
    const sessions = [{ day_name: 'Full A', sets_done: 10, volume: 1000, logged_at: '2024-01-15T18:00:00Z' }];
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1' }, prog: sampleProg, sessions, nutRows: [], weightRows: [] });
    const d = await compute(0);
    assert.ok(d.workout.musclesTrained.includes('Bacak'));
    assert.ok(d.workout.musclesTrained.includes('Göğüs'));
    assert.ok(d.workout.musclesMissed.includes('Sırt'));
    assert.ok(d.workout.musclesMissed.includes('Omuz'));
  });

  await test('beslenme: hedefin ±200 kcal içindeki günler uyum yüzdesine sayılır, dışındakiler/loglanmayanlar sayılmaz', async () => {
    const nutRows = [
      { date: '2024-01-15', data: { meals: [{ foods: [{ kcal: 2050, protein: 150 }] }] } }, // hedefe yakın (2000, fark 50)
      { date: '2024-01-16', data: { meals: [{ foods: [{ kcal: 2600, protein: 120 }] }] } }, // uzak (fark 600)
      // diğer 5 gün hiç loglanmamış
    ];
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1' }, prog: sampleProg, sessions: [], nutRows, weightRows: [], targets: { kcal: 2000, protein: 150 } });
    const d = await compute(0);
    assert.strictEqual(d.nutrition.loggedDays, 2);
    assert.strictEqual(d.nutrition.adherencePct, Math.round(1 / 7 * 100), '7 günden sadece 1\'i hedefin ±200 kcal içinde');
    assert.strictEqual(d.nutrition.avgKcal, Math.round((2050 + 2600) / 2));
  });

  await test('kilo: bu haftaki en son ölçüm - geçen haftaki en son ölçüm = değişim', async () => {
    const weightRows = [
      { date: '2024-01-16', weight: 70.5 }, // bu hafta
      { date: '2024-01-15', weight: 70.8 }, // bu hafta
      { date: '2024-01-10', weight: 71.5 }, // geçen hafta
    ];
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1', weight: 70.5 }, prog: sampleProg, sessions: [], nutRows: [], weightRows });
    const d = await compute(0);
    assert.strictEqual(d.weight.change, Math.round((70.5 - 71.5) * 10) / 10);
  });

  await test('hiç kilo ölçümü yoksa change null döner, hata fırlatmaz', async () => {
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: { id: 'u1' }, prog: sampleProg, sessions: [], nutRows: [], weightRows: [] });
    const d = await compute(0);
    assert.strictEqual(d.weight.change, null);
  });

  await test('profil/uid yoksa hata fırlatmaz, güvenli varsayılanlara düşer', async () => {
    const compute = makeHarness({ fixedISO: '2024-01-17T12:00:00', profile: null, prog: [], sessions: [], nutRows: [], weightRows: [] });
    await assert.doesNotReject(() => compute(0));
  });
}

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);

})();
