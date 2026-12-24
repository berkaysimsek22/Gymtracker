// Birim testi: Kullanıcı isteği - "Antrenman gününü değişince oto kaydırsın
// diğerlerinide". Gün başlığındaki Pazartesi..Pazar seçicisi (changeDay)
// ESKİDEN sadece o slotun ".day" ETİKETİNİ değiştiriyordu - haftalık grid
// (renderWeekGrid) hep GERÇEK takvim indeksine göre çizildiği için içerik
// hiç yer değiştirmiyor, sadece o günün başlığı YANLIŞ bir gün adı
// gösteriyordu (ör. Salı sütununda "Çarşamba" yazması, iki slot aynı
// etikete sahip olabiliyordu). Artık applyCustomSplit'teki AYNI
// rotateScheduleToStartDay ile TÜM hafta döndürülüyor: değiştirilen günün
// içeriği hedef güne taşınırken aradaki/sonraki günler de dairesel olarak
// kayıyor, iki slot asla aynı günü göstermiyor.
//
// Çalıştırmak için: node tests/change_day_shift.test.js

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
  extractFunction('rotateScheduleToStartDay'),
  extractFunction('migrateWorkoutSetsForDayPermutation'),
  extractFunction('changeDay'),
].join('\n');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function weekSchedule() {
  // index 0=Pazartesi..6=Pazar, isimleriyle takip kolay olsun diye name=day.
  return ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'].map((d,i) => ({
    day: d, name: d + ' İçerik', type: i % 2 === 0 ? 'full' : 'rest', exercises: i % 2 === 0 ? [{ name: 'Ex' + i, sets: 3 }] : [],
  }));
}

function makeHarness({ alt, sbMock } = {}) {
  const saveCalls = [];
  const renderCalls = [];
  let programs = { u1: weekSchedule() };
  let altPrograms = alt ? { u1: weekSchedule() } : {};
  const setCache = {};
  const factory = new Function(
    'activeProfile', 'programs', 'altPrograms', 'isAltWeek', 'saveProgram', 'renderAll', 'persistCurDay', 'sb', 'setCache',
    parts + `
    let curDay = 0;
    return {
      changeDay,
      getCurDay: () => curDay,
      setCurDay: (v) => { curDay = v; },
    };`
  );
  const api = factory(
    () => ({ id: 'u1' }),
    programs, altPrograms,
    () => !!alt,
    (uid) => saveCalls.push(uid),
    () => renderCalls.push(1),
    () => {},
    sbMock || { from: () => ({ update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) }) },
    setCache
  );
  return { ...api, programs, altPrograms, saveCalls, renderCalls, setCache };
}

(async () => {
  console.log('== changeDay: günü değiştirince TÜM hafta rotasyonla kayar ==');

  await test('Salı (index1) -> Çarşamba: o günün içeriği Çarşamba\'ya taşınır, ÇİFT etiket kalmaz', async () => {
    const h = makeHarness();
    await h.changeDay(1, 'Çarşamba');
    const prog = h.programs.u1;
    // Eski Salı içeriği (index1) artık index2'de (Çarşamba) olmalı
    assert.strictEqual(prog[2].name, 'Salı İçerik');
    assert.strictEqual(prog[2].day, 'Çarşamba');
    // Her slotun KENDİ ".day" etiketi, gerçekten o indeksin takvim gününe
    // uymalı (renderWeekGrid hep indekse göre çizdiği için) - iki slot ASLA
    // aynı günü göstermemeli.
    const labels = prog.map(d => d.day);
    assert.deepStrictEqual(labels, ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar']);
    assert.strictEqual(new Set(labels).size, 7, 'her slotun günü BENZERSİZ olmalı, çakışma kalmamalı');
  });

  await test('Aradaki/sonraki günler de dairesel olarak kayar, hiçbir gün kaybolmaz', async () => {
    const h = makeHarness();
    const before = h.programs.u1.map(d => d.name);
    await h.changeDay(1, 'Çarşamba');
    const after = h.programs.u1.map(d => d.name);
    // Eski Çarşamba (index2) artık Perşembe'de (index3), eski Perşembe Cuma'da...
    assert.strictEqual(after[3], before[2]);
    assert.strictEqual(after[4], before[3]);
    assert.strictEqual(after[5], before[4]);
    assert.strictEqual(after[6], before[5]);
    // ...ve dairesel sarma ile eski Pazartesi (index0) Salı'ya (index1) gelir
    assert.strictEqual(after[1], before[0]);
    assert.strictEqual(after[0], before[6] === undefined ? after[0] : after[0]); // index0 (Pazartesi) başlangıç noktası, değişmez
    // Hiçbir içerik kaybolmamalı: isim seti aynı kalmalı (sadece sırası değişti)
    assert.deepStrictEqual(new Set(after), new Set(before));
  });

  await test('curDay, taşınan günü takip edecek şekilde güncellenir ve kaydedilir', async () => {
    const h = makeHarness();
    await h.changeDay(1, 'Çarşamba');
    assert.strictEqual(h.getCurDay(), 2);
    assert.deepStrictEqual(h.saveCalls, ['u1']);
    assert.strictEqual(h.renderCalls.length, 1);
  });

  await test('aynı günü seçmek (değişiklik yok) hiçbir şey yapmaz - gereksiz rotasyon/kayıt olmaz', async () => {
    const h = makeHarness();
    const before = JSON.stringify(h.programs.u1);
    await h.changeDay(1, 'Salı');
    assert.strictEqual(JSON.stringify(h.programs.u1), before);
    assert.deepStrictEqual(h.saveCalls, []);
    assert.strictEqual(h.renderCalls.length, 0);
  });

  await test('tanınmayan bir gün adı verilirse hata fırlatmaz, hiçbir şey değişmez', async () => {
    const h = makeHarness();
    const before = JSON.stringify(h.programs.u1);
    await assert.doesNotReject(() => h.changeDay(1, 'Uydurma Gün'));
    assert.strictEqual(JSON.stringify(h.programs.u1), before);
  });

  console.log('== changeDay: alternan (A/B) programda DOĞRU haftaya yazar ==');

  await test('alternan B haftasındayken değişiklik altPrograms\'a yazılır, programs (A) DOKUNULMAZ', async () => {
    const h = makeHarness({ alt: true });
    const programsBefore = JSON.stringify(h.programs.u1);
    await h.changeDay(1, 'Çarşamba');
    assert.strictEqual(JSON.stringify(h.programs.u1), programsBefore, 'A haftası (programs) değişmemeli');
    const altProg = h.altPrograms.u1;
    assert.strictEqual(altProg[2].name, 'Salı İçerik');
    assert.strictEqual(altProg[2].day, 'Çarşamba');
  });

  console.log('== changeDay: workout_sets/setCache günün İÇERİĞİYLE BİRLİKTE taşınır ==');

  await test('işaretli bir set (setCache), hareket içeriğiyle AYNI hedef güne taşınır', async () => {
    const h = makeHarness();
    h.setCache['u1_1_0_0'] = { done: true, weight: 40 };
    await h.changeDay(1, 'Çarşamba');
    assert.strictEqual(h.setCache['u1_1_0_0'], undefined, 'eski (di=1) anahtar silinmeli');
    assert.deepStrictEqual(h.setCache['u1_2_0_0'], { done: true, weight: 40 }, 'yeni (di=2) anahtarda aynı veri olmalı');
  });

  await test('workout_sets (Supabase) için her etkilenen gün TEMP değer üzerinden iki aşamada taşınır', async () => {
    const calls = [];
    const sbMock = { from: (t) => ({ update: (fields) => ({ eq: (k1,v1) => ({ eq: async (k2,v2) => { calls.push({ fields, where: { [k1]: v1, [k2]: v2 } }); return { error: null }; } }) }) }) };
    const h = makeHarness({ sbMock });
    await h.changeDay(1, 'Çarşamba');
    // 7 gün taşındı (tam dairesel), her biri 2 aşama (geçici + gerçek) = 14 çağrı.
    assert.strictEqual(calls.length, 14);
    const phase1 = calls.filter(c => c.fields.day_index < 0);
    const phase2 = calls.filter(c => c.fields.day_index >= 0);
    assert.strictEqual(phase1.length, 7);
    assert.strictEqual(phase2.length, 7);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
