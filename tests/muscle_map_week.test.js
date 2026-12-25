// Haftalık kas haritası: hesaplar (muscle-map.js), kas eşlemesi, sayaç ve seviyeye göre hedef.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { src, fn, constant, load, test } = require('./_extract.js');
const M = require('../muscle-map.js');
const Info = require('../exercise-info.js');

const cuma = new Date(2026, 11, 25, 14, 0); // Cuma
const hs = M.haftalar(cuma);
const kayit = (ad, d, ek) => ({ exercise_name: ad, logged_at: d.toISOString(), ...ek });

test('hafta pazartesi 00:00 başlar, pazar aynı haftadadır', () => {
  assert.strictEqual(M.haftaBasi(cuma).getTime(), new Date(2026, 11, 21).getTime());
  assert.strictEqual(M.haftaBasi(new Date(2026, 11, 27, 23, 59)).getTime(), new Date(2026, 11, 21).getTime());
  assert.strictEqual(M.haftaBasi(new Date(2026, 11, 28)).getTime(), new Date(2026, 11, 28).getTime());
  assert.deepStrictEqual(hs.map(h => h.sira), [-7, -6, -5, -4, -3, -2, -1, 0]);
  hs.slice(1).forEach((h, i) => assert.strictEqual(h.bas.getTime(), hs[i].bit.getTime()));
});
test('hafta adı ve sayfa sonu', () => {
  assert.strictEqual(M.haftaAdi(hs[7]), 'Bu hafta');
  assert.strictEqual(M.haftaAdi(hs[5]), '7–13 Ara');
  assert.strictEqual(M.haftaAdi(hs[3]), '23–29 Kas');
  assert.strictEqual(M.haftaAdi(hs[4]), '30 Kas – 6 Ara');
  assert.deepStrictEqual([0, -1, -7, -8, -15, -16].map(M.pencereSonu), [0, 0, 0, -8, -8, -16]);
});
test('setler doğru haftaya düşer, ısınma ve pencere dışı sayılmaz', () => {
  const s = M.dagit([
    kayit('Dip', new Date(2026, 11, 21, 0, 0)), kayit('Dip', new Date(2026, 11, 20, 23, 59)), kayit('Dip', cuma),
    kayit('Dip', cuma, { is_warmup: true }), kayit('Dip', new Date(2026, 5, 1)), null, { logged_at: cuma.toISOString() },
  ], hs);
  assert.deepStrictEqual(s.map(x => x.toplam), [0, 0, 0, 0, 0, 0, 1, 2]);
  assert.deepStrictEqual(s[7].hareketler, { Dip: 2 });
});
test('boş veri hata vermez', () => {
  assert.strictEqual(M.dagit(null, hs).reduce((a, x) => a + x.toplam, 0), 0);
  assert.strictEqual(M.egilim([]), null);
  assert.strictEqual(M.egilim(null), null);
  assert.match(M.egilimCumlesi([], 'toplam setin'), /3 tam hafta kayıt gerekiyor, şu an 0 var/);
});
test('durum sınırları', () => {
  assert.deepStrictEqual([0, 0.5, 9.5, 10, 20, 20.5].map(x => M.durum(x, 10, 20)), ['yok', 'az', 'az', 'hedef', 'hedef', 'fazla']);
});
test('eğilime yalnız bitmiş haftalar girer, ilk kayıttan öncesi boşluktur', () => {
  const s = M.tamHaftalar([9, 9, 9, 9, 10, 0, 12, 5], hs, new Date(2026, 11, 2).toISOString());
  assert.deepStrictEqual(s, [null, null, null, null, 10, 0, 12, null]);
  assert.deepStrictEqual(M.tamHaftalar([1, 1, 1, 1, 1, 1, 1, 1], hs, null), Array(8).fill(null));
});
test('eğilim: artan, azalan, sabit, eksik', () => {
  assert.ok(Math.abs(M.egilim([null, 10, 14, 18]).egim - 4) < 1e-9);
  assert.match(M.egilimCumlesi([null, 10, 14, 18], 'toplam setin'), /Son 3 tam haftada toplam setin haftada ortalama 4 artıyor/);
  assert.match(M.egilimCumlesi([18, 14, 10], 'göğüs'), /azalıyor/);
  assert.match(M.egilimCumlesi([40, 41, 40, 41], 'göğüs'), /aynı seviyede/);
  assert.match(M.egilimCumlesi([21, 22, 23, 24, 25], 'toplam setin'), /ortalama 1 artıyor/);
  assert.strictEqual(M.egilim([10, null, 14]), null);
  assert.strictEqual(M.egilim([0, 0, 0, 0]), null);
  assert.match(M.egilimCumlesi([0, 0, 0], 'göğüs'), /tam haftada kayıt yok/);
  const d = M.egilim([30, 5, 0, 0]); assert.ok(d.y0 >= 0 && d.y1 >= 0);
});
test('öneri: her durumda tek cümlelik yol, bir seferde en fazla 3 set', () => {
  const o = x => M.oneri({ min: 10, max: 20, buHafta: true, ...x });
  assert.match(o({ set: 12 }), /Hedeftesin/);
  assert.match(o({ set: 4, kalan: 6, plandaki: 'Dip' }), /planında 6 set daha var \(Dip\)/);
  assert.match(o({ set: 0, kalan: 0, plandaki: 'Dip' }), /Dip hareketine 3 set ekle/);
  assert.match(o({ set: 8, kalan: 1, plandaki: 'Dip' }), /1 set ekle/);
  assert.match(o({ set: 0, yeni: 'Shrug' }), /doğrudan çalıştıran hareket yok\. Shrug ile haftada 3 set/);
  assert.match(o({ set: 28, enCok: 'Dip' }), /8 set üstünde\. Gelecek hafta Dip hareketinden 3 set azalt/);
  assert.match(o({ set: 0, plandaki: 'Dip', dikkat: true }), /uzmana danış/);
  assert.match(o({ set: 0, plandaki: 'Dip', buHafta: false }), /Gelecek hafta için/);
  assert.match(o({ set: 0 }), /Haftada 3 set/);
});

const kas = load([
  ...['EXERCISE_DB', 'ANALYSIS_MUSCLE_GROUPS', 'EXDB_TAG_TO_GROUP', 'EFFECTIVE_MUSCLE_MAP', 'BODY_MUSCLE_PATHS', 'BODY_KEYS_FOR_GROUP'].map(constant),
  ...['normalizeExName', 'classifyExerciseMuscles', 'classifyExerciseName', 'lookupEffectiveMuscleMap', 'addEffectiveSets', 'computeEffectiveMuscleVolume', 'getEffectiveVolumeSettings'].map(fn),
], ['EXERCISE_DB', 'ANALYSIS_MUSCLE_GROUPS', 'EFFECTIVE_MUSCLE_MAP', 'BODY_MUSCLE_PATHS', 'BODY_KEYS_FOR_GROUP', 'normalizeExName', 'lookupEffectiveMuscleMap', 'computeEffectiveMuscleVolume', 'getEffectiveVolumeSettings'],
{ MuscleMap: M, activeProfile: () => globalThis.__p, localStorage: { getItem: () => globalThis.__ayar || null } });

test('ana kas 1, yardımcı kas 0,5 set alır', () => {
  const v = kas.computeEffectiveMuscleVolume([{ name: 'Flat Bench Press', sets: 4 }]);
  assert.deepStrictEqual([v.pectoral.effective, v.triceps.effective, v.front_delt.effective, v.quad.effective], [4, 2, 2, 0]);
});
test('katalogdaki her hareket en az bir kasa yazılır (boyun hariç)', () => {
  const eksik = Info.LISTE.map(l => l.ad || l[0]).filter(n => !/Neck/.test(n) && !kas.lookupEffectiveMuscleMap(n, '').primary.length);
  assert.deepStrictEqual(eksik, []);
});
test('bütün göğüs ve omuz presleri yardımcı kas taşır', () => {
  Info.LISTE.map(l => l.ad || l[0]).filter(n => /(Bench|Chest|Dumbbell|Shoulder|Overhead) Press$/.test(n))
    .forEach(n => assert.ok(kas.lookupEffectiveMuscleMap(n, '').secondary.includes('triceps'), n));
});
test('eşlemede geçersiz kas ya da iki kez sayılan kas yok', () => {
  const ids = kas.ANALYSIS_MUSCLE_GROUPS.map(g => g.id);
  Object.entries(kas.EFFECTIVE_MUSCLE_MAP).forEach(([n, m]) => {
    const hepsi = [...m.primary, ...m.secondary];
    assert.ok(hepsi.every(x => ids.includes(x)), n);
    assert.strictEqual(new Set(hepsi).size, hepsi.length, n);
    assert.strictEqual(kas.normalizeExName(n), n);
  });
});
test('listedeki 15 kas analizle aynı ve figürde çizili', () => {
  assert.deepStrictEqual(M.KASLAR.map(k => k.id).sort(), kas.ANALYSIS_MUSCLE_GROUPS.map(g => g.id).sort());
  M.KASLAR.forEach(k => assert.ok((kas.BODY_KEYS_FOR_GROUP[k.id] || [k.id]).some(b => kas.BODY_MUSCLE_PATHS[k.yon][b]), k.id));
});
test('hedef seviyeye göre, kullanıcının kendi ayarı önce gelir', () => {
  globalThis.__p = { level: 'beginner' };
  assert.deepStrictEqual(kas.getEffectiveVolumeSettings(), { coef: 0.5, min: 4, max: 10 });
  globalThis.__p = null;
  assert.deepStrictEqual(kas.getEffectiveVolumeSettings(), { coef: 0.5, min: 10, max: 20 });
  globalThis.__p = { level: 'beginner' }; globalThis.__ayar = '{"coef":0.4,"min":8,"max":15}';
  assert.deepStrictEqual(kas.getEffectiveVolumeSettings(), { coef: 0.4, min: 8, max: 15 });
});
test('açık unutulan ya da önceki haftadan kalan sayaç yok sayılır', () => {
  const { freshWorkoutTimer: f } = load([fn('freshWorkoutTimer'), fn('mondayOf')], ['freshWorkoutTimer']);
  const now = cuma.getTime(), sa = 3600e3;
  assert.ok(f({ running: true, start: now - 2 * sa }, now));
  assert.strictEqual(f({ running: true, start: now - 7 * sa }, now), null);
  assert.ok(f({ running: false, frozenSec: 3000, at: now - 48 * sa }, now));
  assert.strictEqual(f({ running: false, frozenSec: 3000, at: now - 7 * 24 * sa }, now), null);
  assert.strictEqual(f({ running: false, frozenSec: 3000 }, now), null);
  assert.strictEqual(f(null, now), null);
});
test('gün adı açık olan programa yazılır, yeni dosya çevrimdışı kabuktadır', () => {
  const b = [{ name: 'B1' }]; let kaydedildi = 0;
  load([fn('changeDayNameOnly')], ['changeDayNameOnly'], { activeProfile: () => ({ id: 'u' }), activeProgram: () => b, saveProgram: () => kaydedildi++ }).changeDayNameOnly(0, 'Yeni');
  assert.deepStrictEqual([b[0].name, kaydedildi], ['Yeni', 1]);
  assert.ok(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8').includes("'muscle-map.js'"));
  assert.ok(src.includes('<script src="muscle-map.js"></script>'));
});
