// Birim testi: "Bu Günü Düzenle" modalında kullanıcı isteği - "mevcut günü
// başka güne taşıma özelliği ekle, rest dayleride ona göre düzenle". Bu
// GÜN BAZLI (day_overrides, SADECE belirli bir takvim gününü programın
// kendisine dokunmadan override eden) özelliğe bir "🔀 Bu Günü Taşı"
// seçici eklendi (renderDayOverrideModal) - farklı bir gün seçip Kaydet'e
// basınca moveDayDataTo, array splice mantığıyla SADECE kaynak..hedef
// aralığını kaydırır (changeDay'deki TÜM haftayı dairesel döndüren
// rotateScheduleToStartDay'den FARKLI - burada "bir günü ertele" senaryosu
// hedeflendiği için aralık DIŞINDAKİ günlere dokunulmaz), aradaki günler
// (dinlenme günleri dahil) otomatik olarak yeni içeriklerini override
// olarak alır.
//
// Çalıştırmak için: node tests/day_override_move.test.js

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
  extractFunction('localDateStr'),
  extractFunction('migrateWorkoutSetsForDayPermutation'),
  extractFunction('_spliceMovePermutation'),
  extractFunction('moveDayDataTo'),
].join('\n');

const CUSTOM_SPLIT_WEEK_DAYS = new Function(extractConst('CUSTOM_SPLIT_WEEK_DAYS') + '\nreturn CUSTOM_SPLIT_WEEK_DAYS;')();

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}
async function atest(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

// dateForDayIndex gerçek "bugün"e göre hesaplandığı için testler gerçek
// tarihe bağımlı olmasın diye basit, deterministik bir sahte sürüm veriyoruz
// (0=Pazartesi..6=Pazar, sabit bir referans haftanın tarihleri).
const FAKE_DATES = ['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13'];
function fakeDateForDayIndex(i) { return new Date(FAKE_DATES[i] + 'T12:00:00'); }

function weekProg() {
  return CUSTOM_SPLIT_WEEK_DAYS.map((d, i) => ({
    day: d, name: d + ' Programı', type: i % 2 === 0 ? 'full' : 'rest',
    exercises: i % 2 === 0 ? [{ name: 'Ex' + i, sets: 3 }] : [],
  }));
}

function makeHarness({ overrides, alt, sbMock } = {}) {
  const saveCalls = [];
  const prog = weekProg();
  const altPrograms = alt ? { u1: weekProg() } : {};
  const setCache = {};
  const overrideStore = { ...(overrides || {}) };
  const factory = new Function(
    'activeProfile', 'activeProgram', 'getDayOverride', 'saveDayOverride', 'dateForDayIndex', 'altPrograms', 'isAltWeek', 'sb', 'setCache',
    parts + '\nreturn moveDayDataTo;'
  );
  const moveDayDataTo = factory(
    () => ({ id: 'u1' }),
    () => prog,
    (i) => overrideStore[FAKE_DATES[i]] ? { day_data: overrideStore[FAKE_DATES[i]] } : null,
    async (dateStr, dayData) => { overrideStore[dateStr] = dayData; saveCalls.push(dateStr); return true; },
    fakeDateForDayIndex,
    altPrograms,
    () => !!alt,
    sbMock || { from: () => ({ update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) }) },
    setCache
  );
  return { moveDayDataTo, prog, altPrograms, overrideStore, saveCalls, setCache };
}

console.log('== moveDayDataTo: SADECE kaynak..hedef aralığı kayar, dışarısına dokunulmaz ==');

(async () => {
  await atest('Salı (1) -> Perşembe (3): Salı\'nın içeriği Perşembe\'ye taşınır, Çarşamba/Perşembe bir geri kayar', async () => {
    const h = makeHarness();
    const movedContent = { type: 'full', name: 'Taşınan Antrenman', day: 'Salı', exercises: [{ name: 'Moved Ex', sets: 4 }] };
    await h.moveDayDataTo(1, 3, movedContent);
    // Hedef (Perşembe, index3) artık taşınan içeriği taşımalı
    assert.strictEqual(h.overrideStore[FAKE_DATES[3]].name, 'Taşınan Antrenman');
    assert.strictEqual(h.overrideStore[FAKE_DATES[3]].day, 'Perşembe');
    // Aradaki Çarşamba (index2, eskiden "full"/Ex2) artık eski Salı'nın
    // YERİNE değil, splice mantığıyla bir geri kayan eski Çarşamba... hayır:
    // splice(1,1) ile Salı çıkar, index2(Çarşamba) index1'e, index3(Perşembe)
    // index2'ye kayar, sonra taşınan öğe index3'e eklenir. Yani:
    assert.strictEqual(h.overrideStore[FAKE_DATES[1]].name, 'Çarşamba Programı', 'eski Çarşamba artık Salı\'da olmalı');
    assert.strictEqual(h.overrideStore[FAKE_DATES[1]].day, 'Salı');
    assert.strictEqual(h.overrideStore[FAKE_DATES[2]].name, 'Perşembe Programı', 'eski Perşembe artık Çarşamba\'da olmalı');
    assert.strictEqual(h.overrideStore[FAKE_DATES[2]].day, 'Çarşamba');
  });

  await atest('Aralık DIŞINDAKİ günlere (Pazartesi, Cuma..Pazar) HİÇ dokunulmaz', async () => {
    const h = makeHarness();
    await h.moveDayDataTo(1, 3, { type: 'full', name: 'X', day: 'Salı', exercises: [] });
    assert.deepStrictEqual(h.saveCalls.sort(), [FAKE_DATES[1], FAKE_DATES[2], FAKE_DATES[3]].sort());
    assert.strictEqual(h.overrideStore[FAKE_DATES[0]], undefined, 'Pazartesi\'ye yazılmamalı');
    assert.strictEqual(h.overrideStore[FAKE_DATES[4]], undefined, 'Cuma\'ya yazılmamalı');
  });

  await atest('"Rest" (dinlenme) günü de aralığa giriyorsa kayan yeni içeriğini override olarak alır', async () => {
    const h = makeHarness();
    // Hip Thrust günü (full, index2=Çarşamba) Cumartesi\'ye (index5, normalde
    // rest) taşınıyor - aradaki Perşembe/Cuma/Cumartesi hepsi kaymalı.
    const movedContent = { type: 'full', name: 'Taşınan Gün', day: 'Çarşamba', exercises: [{ name: 'Hip Thrust', sets: 3 }] };
    await h.moveDayDataTo(2, 5, movedContent);
    assert.strictEqual(h.overrideStore[FAKE_DATES[5]].name, 'Taşınan Gün', 'hedef gün (eskiden rest) artık taşınan içeriği göstermeli');
    assert.strictEqual(h.overrideStore[FAKE_DATES[5]].type, 'full');
    // Eski Cumartesi (rest) günü artık bir öncekine (Cuma, index4) kaymalı
    assert.strictEqual(h.overrideStore[FAKE_DATES[4]].name, 'Cumartesi Programı');
    assert.strictEqual(h.overrideStore[FAKE_DATES[4]].type, 'rest', 'eski Cumartesi rest türünü de taşımalı');
  });

  await atest('Hedef, kaynaktan ÖNCEki bir gün olursa da (geriye taşıma) doğru çalışır', async () => {
    const h = makeHarness();
    const movedContent = { type: 'full', name: 'Geri Taşınan', day: 'Cuma', exercises: [] };
    await h.moveDayDataTo(4, 1, movedContent); // Cuma (4) -> Salı (1)
    assert.strictEqual(h.overrideStore[FAKE_DATES[1]].name, 'Geri Taşınan');
    assert.strictEqual(h.overrideStore[FAKE_DATES[1]].day, 'Salı');
    // Eski Salı/Çarşamba/Perşembe bir ileri kaymalı
    assert.strictEqual(h.overrideStore[FAKE_DATES[2]].name, 'Salı Programı');
    assert.strictEqual(h.overrideStore[FAKE_DATES[3]].name, 'Çarşamba Programı');
    assert.strictEqual(h.overrideStore[FAKE_DATES[4]].name, 'Perşembe Programı');
  });

  await atest('Zaten mevcut bir override varsa, taşınan aralık onun ÜZERİNE yazar (cascade)', async () => {
    const h = makeHarness({ overrides: { [FAKE_DATES[2]]: { type: 'hiit', name: 'Eski Özel HIIT', day: 'Çarşamba', exercises: [] } } });
    const movedContent = { type: 'full', name: 'Yeni İçerik', day: 'Salı', exercises: [] };
    await h.moveDayDataTo(1, 2, movedContent);
    assert.strictEqual(h.overrideStore[FAKE_DATES[2]].name, 'Yeni İçerik');
  });

  await atest('hedef == kaynak ise hiçbir şey yapmaz (no-op), saveDayOverride hiç çağrılmaz', async () => {
    const h = makeHarness();
    const ok = await h.moveDayDataTo(2, 2, { type: 'full', name: 'X', day: 'Çarşamba', exercises: [] });
    assert.strictEqual(ok, true);
    assert.deepStrictEqual(h.saveCalls, []);
  });

  console.log('== moveDayDataTo: workout_sets/setCache İÇERİKLE BİRLİKTE taşınır ==');

  await atest('işaretli bir set (setCache), taşınan günle AYNI yeni konuma gider, eskisi yetim kalmaz', async () => {
    const h = makeHarness();
    h.setCache['u1_1_0_0'] = { done: true, weight: 40 }; // Salı (index1), eski egzersiz
    await h.moveDayDataTo(1, 3, { type: 'full', name: 'Taşınan', day: 'Salı', exercises: [{ name: 'Moved Ex', sets: 4 }] });
    assert.strictEqual(h.setCache['u1_1_0_0'], undefined, 'eski (di=1) anahtar silinmeli');
    assert.deepStrictEqual(h.setCache['u1_3_0_0'], { done: true, weight: 40 }, 'taşınan içerikle birlikte yeni (di=3) konuma gitmeli');
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
