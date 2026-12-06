// Birim testi: Beslenme/Profil/Ana Sayfa'ya eklenen özellikler -
// 1) Ana Sayfa'daki Ort. Protein/Karb/Yağ rakamlarının yanındaki yazısız
//    ok göstergesi (macroAverageArrow) - Beslenme sekmesindeki metinli
//    "Fazla/Hedefte/Eksik" göstergesi KALDIRILDI, yerine bu geldi.
// 2) Vücut Yağ Oranı (%) -> Yağsız Kütle (computeLeanMass)
// 3) Kilo Trendi + Hedef Tahmini (computeWeightTrend/projectGoalDate/
//    idealDailyKgRateFromProgram/computeTrendAccuracyPct)
//
// Çalıştırmak için: node tests/nutrition_features.test.js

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

const sandbox = {};
const parts = [
  extractConst('NUTRITION_GOAL_RATES'),
  extractFunction('macroAverageArrow'),
  extractFunction('computeLeanMass'),
  extractFunction('computeWeightTrend'),
  extractFunction('projectGoalDate'),
  extractFunction('idealDailyKgRateFromProgram'),
  extractFunction('computeTrendAccuracyPct'),
  extractFunction('effectiveGoalProjectionInput'),
].join('\n');
new Function('exports', parts + `
  exports.NUTRITION_GOAL_RATES = NUTRITION_GOAL_RATES;
  exports.macroAverageArrow = macroAverageArrow;
  exports.computeLeanMass = computeLeanMass;
  exports.computeWeightTrend = computeWeightTrend;
  exports.projectGoalDate = projectGoalDate;
  exports.idealDailyKgRateFromProgram = idealDailyKgRateFromProgram;
  exports.computeTrendAccuracyPct = computeTrendAccuracyPct;
  exports.effectiveGoalProjectionInput = effectiveGoalProjectionInput;
`)(sandbox);
const { macroAverageArrow, computeLeanMass, computeWeightTrend, projectGoalDate, idealDailyKgRateFromProgram, computeTrendAccuracyPct, effectiveGoalProjectionInput, NUTRITION_GOAL_RATES } = sandbox;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== macroAverageArrow (Ana Sayfa - yazısız ok göstergesi) ==');
test('ortalama hedefi karşılıyor/aşıyorsa yeşil ↑ döner', () => {
  assert.deepStrictEqual(macroAverageArrow(150, 150), { icon: '↑', color: '#34d399' });
  assert.deepStrictEqual(macroAverageArrow(160, 150), { icon: '↑', color: '#34d399' });
});
test('ortalama hedefin altındaysa kırmızı ↓ döner', () => {
  assert.deepStrictEqual(macroAverageArrow(120, 150), { icon: '↓', color: '#ef4444' });
});
test('ortalama ya da hedef tanımlı değilse (null/0) null döner - ok gösterilmez', () => {
  assert.strictEqual(macroAverageArrow(null, 150), null);
  assert.strictEqual(macroAverageArrow(120, 0), null);
  assert.strictEqual(macroAverageArrow(120, undefined), null);
});
test('sadece ikon/renk döner, METİN (Fazla/Hedefte/Eksik gibi) YOK', () => {
  const r = macroAverageArrow(160, 150);
  assert.deepStrictEqual(Object.keys(r).sort(), ['color', 'icon']);
});

console.log('== computeLeanMass (Vücut Yağ Oranı -> Yağsız Kütle) ==');
test('80kg, %20 yağ -> 64kg yağsız kütle', () => {
  assert.strictEqual(computeLeanMass(80, 20), 64);
});
test('geçersiz/eksik girdilerde null döner (0-50 aralığı dışı dahil)', () => {
  assert.strictEqual(computeLeanMass(80, null), null);
  assert.strictEqual(computeLeanMass(80, ''), null);
  assert.strictEqual(computeLeanMass(0, 20), null);
  assert.strictEqual(computeLeanMass(80, -1), null);
  assert.strictEqual(computeLeanMass(80, 51), null);
});
test('sınır değerler (0% ve 50%) kabul edilir', () => {
  assert.strictEqual(computeLeanMass(80, 0), 80);
  assert.strictEqual(computeLeanMass(80, 50), 40);
});

console.log('== computeWeightTrend (lineer regresyon) ==');
test('tam doğrusal, günde -0.1kg azalan bir seri -> slope doğru hesaplanır', () => {
  // 10 gün arayla 0,10,20,30. kilo: 80, 79, 78, 77 (günde tam -0.1kg)
  const logs = [
    { date: '2026-01-01', weight: 80 },
    { date: '2026-01-11', weight: 79 },
    { date: '2026-01-21', weight: 78 },
    { date: '2026-01-31', weight: 77 },
  ];
  const t = computeWeightTrend(logs);
  assert.ok(Math.abs(t.slopePerDay - (-0.1)) < 1e-9, 'slope: ' + t.slopePerDay);
  assert.ok(Math.abs(t.interceptKg - 80) < 1e-9);
});
test('2\'den az kayıtla null döner', () => {
  assert.strictEqual(computeWeightTrend([]), null);
  assert.strictEqual(computeWeightTrend([{ date: '2026-01-01', weight: 80 }]), null);
});
test('sabit kilo (hiç değişmiyor) -> slope 0', () => {
  const logs = [
    { date: '2026-01-01', weight: 75 },
    { date: '2026-01-08', weight: 75 },
    { date: '2026-01-15', weight: 75 },
  ];
  const t = computeWeightTrend(logs);
  assert.strictEqual(t.slopePerDay, 0);
});

console.log('== projectGoalDate ==');
test('günde -0.1kg giden biri 76kg\'dan 70kg hedefe 60 günde ulaşır', () => {
  const trend = { slopePerDay: -0.1, interceptKg: 76, t0: new Date('2026-01-01').getTime() };
  const d = projectGoalDate(trend, 70);
  assert.ok(d);
  const expectedDays = (70 - 76) / -0.1; // 60
  assert.strictEqual(Math.round((d.getTime() - trend.t0) / 86400000), expectedDays);
});
test('trend yönü hedeften UZAKLAŞIYORSA (ör. kilo alıyor ama hedef daha düşükse) null döner', () => {
  const trend = { slopePerDay: 0.05, interceptKg: 76, t0: Date.now() }; // kilo ALIYOR
  assert.strictEqual(projectGoalDate(trend, 70), null); // ama hedef daha DÜŞÜK -> asla ulaşmaz
});
test('trend yatay (sıfıra çok yakın eğim) ise tahmin çıkarılamaz, null döner', () => {
  const trend = { slopePerDay: 0, interceptKg: 76, t0: Date.now() };
  assert.strictEqual(projectGoalDate(trend, 70), null);
});
test('trend null ise null döner (hata fırlatmaz)', () => {
  assert.strictEqual(projectGoalDate(null, 70), null);
});

console.log('== idealDailyKgRateFromProgram ==');
test('kilo verme (cut) hedefinde NEGATİF günlük oran döner', () => {
  const r = idealDailyKgRateFromProgram({ direction: 'cut', weeklyChangeKg: 0.35 });
  assert.ok(r < 0);
  assert.ok(Math.abs(r - (-0.05)) < 1e-9);
});
test('kilo alma (bulk) hedefinde POZİTİF günlük oran döner', () => {
  const r = idealDailyKgRateFromProgram({ direction: 'bulk', weeklyChangeKg: 0.35 });
  assert.ok(r > 0);
});
test('koruma (maintain) ya da program yoksa 0 döner', () => {
  assert.strictEqual(idealDailyKgRateFromProgram({ direction: 'maintain', weeklyChangeKg: 0 }), 0);
  assert.strictEqual(idealDailyKgRateFromProgram(null), 0);
});

console.log('== computeTrendAccuracyPct ==');
test('gerçek trend hedefle BİREBİR aynıysa %100 döner', () => {
  assert.strictEqual(computeTrendAccuracyPct(-0.05, -0.05), 100);
});
test('gerçek trend hedefin YARISI kadarsa %50 civarı döner', () => {
  const r = computeTrendAccuracyPct(-0.025, -0.05);
  assert.strictEqual(r, 50);
});
test('gerçek trend hedeften ÇOK uzaksa (ör. ters yönde) 0\'a sıkışır, negatif olmaz', () => {
  const r = computeTrendAccuracyPct(0.1, -0.05);
  assert.strictEqual(r, 0);
});
test('hedef oran 0 ise (koruma) null döner - yüzde anlamsız', () => {
  assert.strictEqual(computeTrendAccuracyPct(0.01, 0), null);
});

console.log('== effectiveGoalProjectionInput (sihirbaz doldurulmamışsa bile Hedef Kilo yeterli olsun) ==');
test('"Beslenme Programı" sihirbazı doldurulmuşsa onun GERÇEK seçimleri kullanılır (isDefaulted:false)', () => {
  const p = { weight: 80, target_weight: 70, nutrition_program: { targetWeight: 72, direction: 'cut', weeklyChangeKg: 0.3 } };
  const r = effectiveGoalProjectionInput(p);
  assert.strictEqual(r.targetWeight, 72, 'sihirbazdaki hedef kilo (profildeki target_weight değil) kullanılmalı');
  assert.strictEqual(r.direction, 'cut');
  assert.strictEqual(r.weeklyChangeKg, 0.3);
  assert.strictEqual(r.isDefaulted, false);
});
test('BUG İSTEĞİ: sihirbaz hiç doldurulmamışsa, sadece "Hedef Kilo" (target_weight) doluysa standart hız varsayılır', () => {
  const p = { weight: 80, target_weight: 70, nutrition_program: null };
  const r = effectiveGoalProjectionInput(p);
  assert.strictEqual(r.targetWeight, 70);
  assert.strictEqual(r.direction, 'cut');
  assert.ok(Math.abs(r.weeklyChangeKg - 80 * (NUTRITION_GOAL_RATES.standard.pctBW / 100)) < 1e-9);
  assert.strictEqual(r.isDefaulted, true, 'varsayılan hızdan geldiği işaretlenmeli');
});
test('hedef kilo mevcut kiloya çok yakınsa (fark < 0.1kg) direction "maintain" olur', () => {
  const p = { weight: 80, target_weight: 80.05, nutrition_program: null };
  assert.strictEqual(effectiveGoalProjectionInput(p).direction, 'maintain');
});
test('kilo ALMA hedefinde (target > weight) direction "bulk" olur', () => {
  const p = { weight: 70, target_weight: 80, nutrition_program: null };
  assert.strictEqual(effectiveGoalProjectionInput(p).direction, 'bulk');
});
test('ne sihirbaz ne de hedef kilo varsa null döner (panel hiç gösterilmez)', () => {
  assert.strictEqual(effectiveGoalProjectionInput({ weight: 80, target_weight: null }), null);
  assert.strictEqual(effectiveGoalProjectionInput({ weight: null, target_weight: 70 }), null);
  assert.strictEqual(effectiveGoalProjectionInput(null), null);
});

console.log('== recentWeightLogsForTrend (BUG: aylarca süren düz dönem trend/hedef tahminini gerçek dışı uzağa düşürüyordu) ==');
{
  // new Date() (argümansız) çağrısı test içinde SABİT bir "bugün"e göre
  // çalışsın diye, Date gerçek sınıfı saran ve argümansız çağrıldığında
  // sabit tarih döndüren bir alt sınıf "Date" parametresi olarak geçiliyor
  // (localStorage/sb gibi diğer bağımlılıkları parametre olarak geçme
  // yöntemiyle AYNI).
  function makeFixedDateClass(fixedISO) {
    return class FixedDate extends Date {
      constructor(...args) { if (args.length === 0) super(fixedISO); else super(...args); }
    };
  }
  const parts2 = extractFunction('recentWeightLogsForTrend');
  function run(fixedISO) {
    const factory = new Function('Date', parts2 + '\nreturn recentWeightLogsForTrend;');
    return factory(makeFixedDateClass(fixedISO));
  }
  const recentWeightLogsForTrend = run('2026-12-04T12:00:00');

  test('son 21 günün İÇİNDEKİ kayıtlar tutulur, DIŞINDAKİLER (ör. aylar önceki düz dönem) elenir', () => {
    const logs = [
      { date: '2026-06-11', weight: 76.6 }, // ~6 ay önce - elenmeli
      { date: '2026-10-08', weight: 76.6 }, // ~2 ay önce - elenmeli
      { date: '2026-11-20', weight: 77.5 }, // 14 gün önce - kalmalı
      { date: '2026-12-02', weight: 79.0 }, // 2 gün önce - kalmalı
      { date: '2026-12-04', weight: 79.2 }, // bugün - kalmalı
    ];
    const recent = recentWeightLogsForTrend(logs);
    assert.deepStrictEqual(recent.map(l => l.date), ['2026-11-20', '2026-12-02', '2026-12-04']);
  });

  test('son 21 günde 2\'den AZ kayıt varsa (ör. ayda bir tartılan biri), TÜM kayıtlara düşülür - tahmin tamamen kaybolmasın', () => {
    const logs = [
      { date: '2026-06-11', weight: 76.6 },
      { date: '2026-10-08', weight: 77.0 },
      { date: '2026-12-04', weight: 79.2 }, // son 21 günde TEK başına
    ];
    const recent = recentWeightLogsForTrend(logs);
    assert.strictEqual(recent.length, 3, 'yetersiz güncel veri varken tüm geçmişe düşülmeli');
  });

  test('2. BİLDİRİM - BUG SENARYOSU: seyrek tartılan biri için "tüm geçmişe" fallback de ARTIK SINIRSIZ DEĞİL (en fazla son 6 kayıt)', () => {
    // Neredeyse bir yıl boyunca aynı kiloda (düz dönem) + son tartımda
    // gerçek bir yükseliş, ama son 21 günde (11-13'ten sonrası) yalnızca
    // BUGÜNKÜ (12-04) kayıt var (seyrek tartılıyor, bir öncekiki tartım
    // 10-25'te - 21 günden daha eski) - fallback tetiklenir. Toplam 8 kayıt
    // (maxPoints'ten fazla) olduğu için eski kod TÜMÜNÜ (neredeyse 1 yıllık
    // düz dönem dahil) kullanıp trend'i aşırı suluyordu - hedefe (80kg)
    // sadece 0.8kg kalmış olsa bile "hâlâ aylarca uzak" bir tarih üretiyordu.
    const allLogs = [
      { date: '2026-01-01', weight: 76.6 },
      { date: '2026-02-15', weight: 76.6 },
      { date: '2026-04-01', weight: 76.6 },
      { date: '2026-06-01', weight: 76.6 },
      { date: '2026-08-01', weight: 76.6 },
      { date: '2026-09-15', weight: 76.6 },
      { date: '2026-10-25', weight: 78.5 }, // 21 günden eski (10-25 < 11-13 kesim noktası)
      { date: '2026-12-04', weight: 79.2 }, // bugün, son 21 günde TEK kayıt
    ];
    const recent = recentWeightLogsForTrend(allLogs);
    assert.strictEqual(recent.length, 6, 'fallback en fazla son 6 kayda sıkışmalı (maxPoints varsayılanı)');
    assert.deepStrictEqual(recent.map(l => l.date), ['2026-04-01', '2026-06-01', '2026-08-01', '2026-09-15', '2026-10-25', '2026-12-04']);
    // En eski (çok eski düz dönemin başlangıcı) 2 kayıt tamamen elenmiş olmalı
    assert.ok(!recent.some(l => l.date === '2026-01-01'), 'en eski kayıt artık pencerede olmamalı');
    assert.ok(!recent.some(l => l.date === '2026-02-15'), 'ikinci en eski kayıt da artık pencerede olmamalı');
    const fullSlope = computeWeightTrend(allLogs).slopePerDay;
    const cappedSlope = computeWeightTrend(recent).slopePerDay;
    assert.ok(cappedSlope > fullSlope * 1.5, `sınırlı fallback eğimi (${cappedSlope}) sınırsız tüm-geçmiş eğiminden (${fullSlope}) belirgin şekilde büyük olmalı`);
  });

  test('2\'den az kayıt (0 veya 1) hiç filtrelenmeden olduğu gibi döner, hata fırlatmaz', () => {
    assert.deepStrictEqual(recentWeightLogsForTrend([]), []);
    const single = [{ date: '2026-12-04', weight: 79 }];
    assert.deepStrictEqual(recentWeightLogsForTrend(single), single);
  });

  test('BUG SENARYOSU: uzun düz dönem + son 3 haftada hızlı artış - filtrelenince trend GERÇEK güncel hıza çok daha yakın çıkar', () => {
    const allLogs = [
      { date: '2026-06-11', weight: 76.6 },
      { date: '2026-08-10', weight: 76.6 },
      { date: '2026-10-08', weight: 76.6 }, // aylarca aynı kilo (düz dönem)
      { date: '2026-11-20', weight: 77.5 },
      { date: '2026-11-27', weight: 78.3 },
      { date: '2026-12-04', weight: 79.2 }, // son 3 haftada hızlı artış
    ];
    const fullTrendSlope = computeWeightTrend(allLogs).slopePerDay;
    const recentTrendSlope = computeWeightTrend(recentWeightLogsForTrend(allLogs)).slopePerDay;
    // Son 3 haftaya daraltılan trend, TÜM geçmişe göre hesaplanandan
    // belirgin şekilde daha HIZLI (daha büyük eğim) olmalı - düz dönemin
    // sulandırma etkisi ortadan kalkmalı.
    assert.ok(recentTrendSlope > fullTrendSlope * 2, `son-3-hafta eğimi (${recentTrendSlope}) tüm-geçmiş eğiminden (${fullTrendSlope}) belirgin şekilde büyük olmalı`);
  });
}

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
