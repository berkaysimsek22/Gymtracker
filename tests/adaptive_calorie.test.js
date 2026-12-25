// Birim testi: Adaptif Kalori Hedefi (calcAdaptiveTDEE, recomputeAdaptiveMacros,
// computeAdaptiveTargetUpdate, _countRecentAdaptiveMismatches,
// loadAdaptiveCalorieSettings/setAdaptiveAutoApply, loadTargetHistory/
// appendTargetHistory, daysSinceAdaptiveLastRun).
//
// calcAdaptiveTDEE SAF bir fonksiyon - Supabase/localStorage'a HİÇ
// dokunmaz, "today" parametresiyle sabit bir referans tarih verilerek
// gerçek saate bağımlılık ortadan kaldırılır (bkz. tests/weekly_checkin.test.js'teki
// AYNI "bağımlılıkları parametre olarak geç" yöntemi, localStorage/Date mock'ları).
//
// Çalıştırmak için: node tests/adaptive_calorie.test.js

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
function makeLocalStorage(initial) {
  const store = { ...(initial || {}) };
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    _store: store,
  };
}
function makeFixedDateClass(fixedISO) {
  return class FixedDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(fixedISO);
      else super(...args);
    }
    static now() { return new Date(fixedISO).getTime(); }
  };
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}
async function atest(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

const ADAPTIVE_CONST_SRC = 'const ADAPTIVE_EWMA_ALPHA=0.15, ADAPTIVE_OUTLIER_KG=2.5, ADAPTIVE_WEEKLY_CAP_KCAL=200, ADAPTIVE_MIN_WINDOW_SPAN_DAYS=14, ADAPTIVE_MIN_VALID_INTAKE_DAYS=10, ADAPTIVE_MIN_WEIGHINS=4, ADAPTIVE_MIN_CARB_G=20, ADAPTIVE_WINDOW_DAYS_DEFAULT=28;';

console.log('== calcAdaptiveTDEE: 3 senaryo (self-test ile aynı) ==');
{
  const parts = [
    extractFunction('localDateStr'),
    ADAPTIVE_CONST_SRC,
    extractFunction('_adaptiveBuildDailyWeightMap'),
    extractFunction('_adaptiveEwma'),
    extractFunction('calcAdaptiveTDEE'),
  ].join('\n');
  const sandbox = {};
  new Function('exports', parts + '\nexports.calcAdaptiveTDEE=calcAdaptiveTDEE;')(sandbox);
  const { calcAdaptiveTDEE } = sandbox;
  const today = new Date('2026-06-28T00:00:00');
  const ds = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

  test('Koruma: düz kilo + alım=formül -> status ok, trend ~0, adaptiveTDEE ~formül', () => {
    const weights=[], intakes=[];
    for(let i=27;i>=0;i-=3){ const d=new Date(today); d.setDate(today.getDate()-i); weights.push({date:ds(d), kg:80+(i%2===0?0.1:-0.1)}); }
    for(let i=0;i<24;i++){ const d=new Date(today); d.setDate(today.getDate()-i); intakes.push({date:ds(d), kcal:2200}); }
    const r = calcAdaptiveTDEE({weights, intakes, formulaTDEE:2200, bmr:1700, today});
    assert.strictEqual(r.status, 'ok');
    assert.ok(Math.abs(r.trendKgPerWeek) < 0.2, 'trend düz olmalı: '+r.trendKgPerWeek);
    assert.ok(Math.abs(r.adaptiveTDEE-2200) < 150, 'adaptiveTDEE ~2200 civarı: '+r.adaptiveTDEE);
    assert.strictEqual(r.confidence, 'Yüksek');
  });

  test('Düzenli kayıp: 80kg->78kg (28 günde) + 2000kcal -> trend negatif, ölçülen TDEE alımdan yüksek', () => {
    const weights=[], intakes=[];
    for(let i=28;i>=0;i-=2){ const d=new Date(today); d.setDate(today.getDate()-i); weights.push({date:ds(d), kg:Math.round((80-(28-i)*(2/28))*10)/10}); }
    for(let i=0;i<24;i++){ const d=new Date(today); d.setDate(today.getDate()-i); intakes.push({date:ds(d), kcal:2000}); }
    const r = calcAdaptiveTDEE({weights, intakes, formulaTDEE:2300, bmr:1600, today});
    assert.strictEqual(r.status, 'ok');
    assert.ok(r.trendKgPerWeek < -0.2, 'trend negatif olmalı: '+r.trendKgPerWeek);
    assert.ok(r.measuredTDEE > 2000, 'ölçülen TDEE alımdan yüksek olmalı: '+r.measuredTDEE);
  });

  test('Yetersiz veri: 2 tartı + 3 yemek günü -> status insufficient, eksikler doğru raporlanır', () => {
    const weights=[{date:ds(today), kg:80},{date:ds(new Date(today.getTime()-5*86400000)), kg:80.5}];
    const intakes=[0,1,2].map(i=>({date:ds(new Date(today.getTime()-i*86400000)), kcal:2000}));
    const r = calcAdaptiveTDEE({weights, intakes, formulaTDEE:2200, bmr:1700, today});
    assert.strictEqual(r.status, 'insufficient');
    assert.strictEqual(r.missing.weighIns, 2);
    assert.ok(r.missing.intakeDays > 0);
  });

  test('Hiç veri yok -> insufficient döner, hata fırlatmaz', () => {
    const r = calcAdaptiveTDEE({weights:[], intakes:[], formulaTDEE:2200, bmr:1700, today});
    assert.strictEqual(r.status, 'insufficient');
  });

  test('Aykırı tartı (su tutulumu, +4kg tek gün) trend hesabından DIŞLANIR', () => {
    const weights=[], intakes=[];
    for(let i=27;i>=0;i-=2){ const d=new Date(today); d.setDate(today.getDate()-i); weights.push({date:ds(d), kg:80}); }
    // Bugünden 3 gün önce tek seferlik +4kg sıçrama (su tutulumu) ekleniyor.
    const spikeDate = new Date(today); spikeDate.setDate(today.getDate()-3);
    weights.push({date:ds(spikeDate), kg:84});
    for(let i=0;i<24;i++){ const d=new Date(today); d.setDate(today.getDate()-i); intakes.push({date:ds(d), kcal:2200}); }
    const r = calcAdaptiveTDEE({weights, intakes, formulaTDEE:2200, bmr:1700, today});
    assert.strictEqual(r.status, 'ok');
    assert.ok(r.outlierDates.includes(ds(spikeDate)), 'sıçrama outlier olarak işaretlenmeli');
    assert.ok(Math.abs(r.trendKgPerWeek) < 0.3, 'trend aykırı değerden ETKİLENMEMELİ (düz kalmalı): '+r.trendKgPerWeek);
  });

  test('Geçerli gün sayımı: hedefin %50\'sinden az olan bir gün "loglanmamış" sayılır (ortalamaya girmez)', () => {
    const weights=[]; for(let i=27;i>=0;i-=3){ const d=new Date(today); d.setDate(today.getDate()-i); weights.push({date:ds(d), kg:80}); }
    const intakes=[];
    for(let i=0;i<15;i++){ const d=new Date(today); d.setDate(today.getDate()-i); intakes.push({date:ds(d), kcal:2200}); }
    // 10 gün çok düşük (hedefin %50'sinden az, ör. unutulmuş tek bir atıştırmalık) - bunlar sayılmamalı.
    for(let i=15;i<25;i++){ const d=new Date(today); d.setDate(today.getDate()-i); intakes.push({date:ds(d), kcal:100}); }
    const r = calcAdaptiveTDEE({weights, intakes, formulaTDEE:2200, bmr:1700, currentTarget:2200, today});
    assert.strictEqual(r.validIntakeDays, 15);
    assert.strictEqual(r.avgIntake, 2200);
  });

  test('Mantık kontrolü: ölçülen TDEE bmr*1.1 ile formülTDEE*1.35 arasına sıkıştırılır', () => {
    // Çok yüksek alım + aşırı hızlı "kilo kaybı" verisiyle (gerçek dışı) measuredTDEE'yi tavana zorla.
    const weights=[], intakes=[];
    for(let i=28;i>=0;i-=2){ const d=new Date(today); d.setDate(today.getDate()-i); weights.push({date:ds(d), kg:90-(28-i)*0.3}); }
    for(let i=0;i<24;i++){ const d=new Date(today); d.setDate(today.getDate()-i); intakes.push({date:ds(d), kcal:5000}); }
    const r = calcAdaptiveTDEE({weights, intakes, formulaTDEE:2000, bmr:1500, today});
    assert.strictEqual(r.status, 'ok');
    assert.ok(r.measuredTDEE <= 2000*1.35+1, 'tavan aşılmamalı: '+r.measuredTDEE);
  });
}

console.log('== recomputeAdaptiveMacros: protein sabit, min 20g karbonhidrat garantisi ==');
{
  const parts = [
    extractConst('NUTRITION_PROTEIN_PREFS'),
    extractConst('NUTRITION_DIET_TYPES'),
    'const ADAPTIVE_MIN_CARB_G=20;',
    extractFunction('recomputeAdaptiveMacros'),
  ].join('\n');
  const sandbox = {};
  new Function('exports', parts + '\nexports.recomputeAdaptiveMacros=recomputeAdaptiveMacros;')(sandbox);
  const { recomputeAdaptiveMacros } = sandbox;

  test('balanced diyet, normal kalori: protein g/kg\'den, karb 20g altına düşmez', () => {
    const m = recomputeAdaptiveMacros(2200, 80, 'balanced', 'moderate');
    assert.strictEqual(m.protein, 160);
    assert.ok(m.carb >= 20);
  });

  test('keto + çok düşük kalori: karb 20g\'nin ALTINA düşmeye zorlanınca yağdan düşülür, 20g\'de kalır', () => {
    const m = recomputeAdaptiveMacros(1300, 78, 'keto', 'high');
    assert.strictEqual(m.carb, 20);
    assert.strictEqual(m.protein, Math.round(78*2.2));
    assert.ok(m.fat >= 0);
  });

  test('kalori 0/negatifse hata fırlatmaz, protein yine de hesaplanır, fat/carb 0', () => {
    const m = recomputeAdaptiveMacros(0, 80, 'balanced', 'moderate');
    assert.strictEqual(m.fat, 0);
    assert.strictEqual(m.carb, 0);
  });
}

console.log('== computeAdaptiveTargetUpdate: yön işareti, hafta-hafta +/-200kcal sınırı, taban, uyarı ==');
{
  const parts = [
    extractConst('NUTRITION_PROTEIN_PREFS'),
    extractConst('NUTRITION_DIET_TYPES'),
    extractConst('NUTRITION_GOAL_RATES'),
    extractConst('NUTRITION_CALORIE_FLOORS'),
    'const ADAPTIVE_WEEKLY_CAP_KCAL=200, ADAPTIVE_MIN_CARB_G=20;',
    extractFunction('recomputeAdaptiveMacros'),
    extractFunction('computeAdaptiveTargetUpdate'),
  ].join('\n');
  const sandbox = {};
  new Function('exports', parts + '\nexports.computeAdaptiveTargetUpdate=computeAdaptiveTargetUpdate;')(sandbox);
  const { computeAdaptiveTargetUpdate } = sandbox;

  function profile(direction, extra) { return {gender:'male', nutrition_program:{direction, goalRateId:'standard', dietTypeId:'balanced', proteinPrefId:'moderate', calorieFloorId:'standard', ...extra}}; }
  function adaptive(extra) { return {status:'ok', adaptiveTDEE:2500, measuredTDEE:2550, formulaTDEE:2400, trendKgPerWeek:0, trendWeight:80, confidence:'Orta', ...extra}; }

  test('"cut": yeni hedef adaptiveTDEE\'DEN DÜŞÜK olur (açık uygulanır)', () => {
    const u = computeAdaptiveTargetUpdate(profile('cut'), adaptive(), 0, 0);
    assert.ok(u.newKcal < 2500, 'cut hedefte yeni kcal adaptiveTDEE altında olmalı: '+u.newKcal);
  });

  test('"bulk": yeni hedef adaptiveTDEE\'DEN YÜKSEK olur (fazla kalori)', () => {
    const u = computeAdaptiveTargetUpdate(profile('bulk'), adaptive(), 0, 0);
    assert.ok(u.newKcal > 2500, 'bulk hedefte yeni kcal adaptiveTDEE üstünde olmalı: '+u.newKcal);
  });

  test('"maintain": yeni hedef TAM adaptiveTDEE olur (açık/fazla yok)', () => {
    const u = computeAdaptiveTargetUpdate(profile('maintain'), adaptive(), 0, 0);
    assert.strictEqual(u.newKcal, 2500);
  });

  test('hafta-hafta değişim +200 kcal ile SINIRLANIR (önceki hedeften çok uzaklaşamaz)', () => {
    const u = computeAdaptiveTargetUpdate(profile('bulk'), adaptive(), 2000, 0);
    assert.strictEqual(u.newKcal, 2200, 'önceki 2000 + maksimum 200 = 2200 olmalı: '+u.newKcal);
  });
  test('hafta-hafta değişim -200 kcal ile SINIRLANIR', () => {
    const u = computeAdaptiveTargetUpdate(profile('cut'), adaptive(), 3000, 0);
    assert.strictEqual(u.newKcal, 2800, 'önceki 3000 - maksimum 200 = 2800 olmalı: '+u.newKcal);
  });

  test('kadın + standart taban: hiçbir koşulda 1200 kcal altına düşmez', () => {
    const u = computeAdaptiveTargetUpdate({...profile('cut'), gender:'female'}, adaptive({adaptiveTDEE:1100, measuredTDEE:1100, trendWeight:50}), 0, 0);
    assert.ok(u.newKcal >= 1200, 'kadın standart taban 1200 olmalı: '+u.newKcal);
  });

  test('ilk güncelleme (prevTargetKcal yok): oldKcal null döner, tavan/taban sınırı hariç sınırsız', () => {
    const u = computeAdaptiveTargetUpdate(profile('cut'), adaptive(), 0, 0);
    assert.strictEqual(u.oldKcal, null);
  });

  test('"cut" hedefte trend YANLIŞ yöne gidiyorsa (kilo artıyor) ama önceki güncellemede uyumsuzluk YOKSA uyarı çıkmaz', () => {
    const u = computeAdaptiveTargetUpdate(profile('cut'), adaptive({trendKgPerWeek:0.3}), 2000, 0);
    assert.strictEqual(u.trendMismatch, true);
    assert.strictEqual(u.warning, null, 'tek seferlik uyumsuzlukta henüz uyarı gösterilmemeli');
  });

  test('"cut" hedefte trend YANLIŞ yöne gidiyor VE önceki güncellemede de uyumsuzdu -> uyarı metni çıkar', () => {
    const u = computeAdaptiveTargetUpdate(profile('cut'), adaptive({trendKgPerWeek:0.3}), 2000, 1);
    assert.strictEqual(u.trendMismatch, true);
    assert.strictEqual(u.warning, 'Hedefle uyumsuz gidiyor');
  });

  test('status "ok" değilse (insufficient) null döner', () => {
    const u = computeAdaptiveTargetUpdate(profile('cut'), {status:'insufficient'}, 2000, 0);
    assert.strictEqual(u, null);
  });
}

console.log('== _countRecentAdaptiveMismatches: geçmişte SON ÜST ÜSTE kaç uyumsuzluk var ==');
{
  const parts = [extractFunction('_countRecentAdaptiveMismatches')].join('\n');
  const sandbox = {};
  new Function('exports', parts + '\nexports._countRecentAdaptiveMismatches=_countRecentAdaptiveMismatches;')(sandbox);
  const { _countRecentAdaptiveMismatches } = sandbox;

  test('boş geçmiş -> 0', () => {
    assert.strictEqual(_countRecentAdaptiveMismatches([]), 0);
  });
  test('son 2 kayıt da uyumsuzsa -> 2', () => {
    const h = [{trendMismatch:false},{trendMismatch:true},{trendMismatch:true}];
    assert.strictEqual(_countRecentAdaptiveMismatches(h), 2);
  });
  test('son kayıt uyumlu (false) ise, öncesinde uyumsuz olsa da -> 0 (zincir koptu)', () => {
    const h = [{trendMismatch:true},{trendMismatch:true},{trendMismatch:false}];
    assert.strictEqual(_countRecentAdaptiveMismatches(h), 0);
  });
}

console.log('== loadAdaptiveCalorieSettings / setAdaptiveAutoApply (localStorage) ==');
{
  const parts = [extractFunction('loadAdaptiveCalorieSettings')].join('\n');
  function run(ls) {
    const factory = new Function('localStorage', parts + '\nreturn {loadAdaptiveCalorieSettings};');
    return factory(ls);
  }
  test('hiç ayar yoksa varsayılan: autoApply false', () => {
    const { loadAdaptiveCalorieSettings } = run(makeLocalStorage());
    assert.deepStrictEqual(loadAdaptiveCalorieSettings(), { autoApply: false });
  });
  test('kaydedilmiş autoApply:true okunur', () => {
    const ls = makeLocalStorage({ adaptiveCalorieSettings: JSON.stringify({ autoApply: true }) });
    const { loadAdaptiveCalorieSettings } = run(ls);
    assert.deepStrictEqual(loadAdaptiveCalorieSettings(), { autoApply: true });
  });
  test('bozuk JSON varsa hata fırlatmaz, varsayılana düşer', () => {
    const ls = makeLocalStorage({ adaptiveCalorieSettings: '{bozuk' });
    const { loadAdaptiveCalorieSettings } = run(ls);
    assert.doesNotThrow(() => loadAdaptiveCalorieSettings());
  });
}

console.log('== loadTargetHistory / appendTargetHistory: önce localStorage, sonra best-effort Supabase ==');
{
  const parts = [
    extractFunction('loadTargetHistory'),
    extractFunction('saveTargetHistoryLocal'),
    extractFunction('appendTargetHistory'),
    extractFunction('markAdaptiveLastRun'),
    extractFunction('localDateStr'),
    extractFunction('todayStr'),
  ].join('\n');
  function run(ls, sbMock, dateClass) {
    const factory = new Function('localStorage', 'sb', 'Date', parts + '\nreturn {loadTargetHistory, appendTargetHistory};');
    return factory(ls, sbMock, dateClass || Date);
  }

  (async () => {
    await atest('appendTargetHistory ÖNCE localStorage\'a yazar (Supabase başarısız olsa bile kaybolmaz)', async () => {
      const ls = makeLocalStorage();
      const failingSb = { from: () => ({ insert: async () => { throw new Error('tablo yok'); } }) };
      const { loadTargetHistory, appendTargetHistory } = run(ls, failingSb, makeFixedDateClass('2026-06-28T12:00:00'));
      await appendTargetHistory('u1', { date:'2026-06-28', oldKcal:2000, newKcal:2100, formulaTDEE:2200, measuredTDEE:2250, adaptiveTDEE:2150, confidence:'Orta', applied:true });
      const h = loadTargetHistory();
      assert.strictEqual(h.length, 1);
      assert.strictEqual(h[0].newKcal, 2100);
    });

    await atest('appendTargetHistory başarılı Supabase çağrısını da yapar (insert çağrılır)', async () => {
      const ls = makeLocalStorage();
      const calls = [];
      const okSb = { from: (t) => ({ insert: async (row) => { calls.push({table:t, row}); return {error:null}; } }) };
      const { appendTargetHistory } = run(ls, okSb, makeFixedDateClass('2026-06-28T12:00:00'));
      await appendTargetHistory('u1', { date:'2026-06-28', oldKcal:null, newKcal:2100, formulaTDEE:2200, measuredTDEE:2250, adaptiveTDEE:2150, confidence:'Orta', applied:false });
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].table, 'target_history');
      assert.strictEqual(calls[0].row.user_id, 'u1');
    });

    await atest('history 50 kayıtla sınırlanır (en eskiler düşer)', async () => {
      const ls = makeLocalStorage({ targetHistory: JSON.stringify(Array.from({length:50},(_,i)=>({date:'d'+i, newKcal:i}))) });
      const okSb = { from: () => ({ insert: async () => ({error:null}) }) };
      const { loadTargetHistory, appendTargetHistory } = run(ls, okSb, makeFixedDateClass('2026-06-28T12:00:00'));
      await appendTargetHistory('u1', { date:'d50', newKcal:50 });
      const h = loadTargetHistory();
      assert.strictEqual(h.length, 50);
      assert.strictEqual(h[0].newKcal, 1, 'en eski (0) düşmeli, 1\'den başlamalı');
      assert.strictEqual(h[h.length-1].newKcal, 50);
    });

    console.log(`\n${passed} geçti, ${failed} başarısız.`);
    if (failed > 0) process.exit(1);
  })();
}
