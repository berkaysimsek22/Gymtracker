// Besin listesi, arama, ölçü dönüşümü ve besin seçme ekranının saf parçaları.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { fn, constant, load, test } = require('./_extract.js');
const F = require('../food-db.js');
const ilk = (q, n = 1) => F.ara(q).slice(0, n).map(b => b.ad);

test('liste geniş, ad tekrarı ve bozuk satır yok', () => {
  assert.ok(F.LISTE.length >= 600);
  assert.deepStrictEqual([...F.GRUPLAR].sort(), [...new Set(F.LISTE.map(b => b.grup))].sort());
  const adlar = F.LISTE.map(b => F.sade(b.ad));
  assert.strictEqual(new Set(adlar).size, adlar.length);
  F.LISTE.forEach(b => {
    assert.ok(F.makul(b), b.ad);
    assert.ok(Object.values(b.olcu).length && Object.values(b.olcu).every(x => x > 0), b.ad);
    assert.ok(!('undefined' in b.olcu), b.ad);
  });
});
test('kalori, protein + karbonhidrat + yağ + alkol ile tutarlı', () => {
  // Lifli ve asitli gıdalarda hesap yüksek çıkar; onlar için sınır geniş.
  const genis = new Set(['Sebze', 'Meyve', 'Protein ve takviye', 'Yağ ve sos']);
  F.LISTE.forEach(b => {
    const h = 4 * b.protein + 4 * b.carb + 9 * b.fat + 7 * b.alkol, fark = Math.abs(h - b.kcal);
    assert.ok(fark <= Math.max(genis.has(b.grup) || /sakız/.test(b.ad) ? 20 : 16, b.kcal * (genis.has(b.grup) || /sakız/.test(b.ad) ? 0.95 : 0.16)), `${b.ad}: ${b.kcal} / ${Math.round(h)}`);
  });
});
test('şarap ve öbür içecekler bulunur, yazım farkı önemsiz', () => {
  ['şarap', 'sarap', 'ŞARAP', 'Şarap '].forEach(q => assert.deepStrictEqual(ilk(q, 2), ['Kırmızı şarap', 'Beyaz şarap'], q));
  assert.strictEqual(ilk('raki')[0], 'Rakı');
  assert.strictEqual(ilk('BİRA')[0], 'Bira');
  assert.strictEqual(ilk('ice tea')[0], 'Soğuk çay');
  assert.strictEqual(ilk('kola zero')[0], 'Şekersiz kola');
  assert.strictEqual(ilk('kirmizi sar')[0], 'Kırmızı şarap');
  assert.ok(ilk('şarpa', 3).includes('Kırmızı şarap'));
});
test('benzer yazılışlı yanlış besin gelmez', () => {
  assert.strictEqual(F.bul('balkabağı').ad, 'Balkabağı');
  assert.strictEqual(F.bul('bal').ad, 'Bal');
  assert.strictEqual(F.bul('şar'), null);
  assert.deepStrictEqual(F.ara('zzqx'), []);
  assert.deepStrictEqual(F.ara(''), []);
  assert.deepStrictEqual(F.ara(null), []);
});
test('grup seçimi ve kendi besinleri', () => {
  assert.ok(F.ara('', { grup: 'Alkollü içecek' }).length > 25);
  const ozel = [{ ad: 'Şarap (ev)', kcal: 80, protein: 0, carb: 2, fat: 0, per: 100, unit: 'ml', es: [] }];
  assert.ok(F.ara('şarap', { ozel }).some(b => b.ad === 'Şarap (ev)'));
});
test('ölçüler: kadeh, adet, bardak, gram', () => {
  const s = F.bul('kırmızı şarap');
  assert.deepStrictEqual(F.varsayilan(s), { birim: 'kadeh', miktar: 1 });
  assert.strictEqual(F.hesapla(s, 'kadeh', 1).kcal, 128);
  assert.strictEqual(F.hesapla(s, 'ml', 100).kcal, 85);
  assert.strictEqual(F.hesapla(F.bul('süt'), 'su bardağı', 1).kcal, 122);
  assert.strictEqual(F.hesapla(F.bul('hurma'), 'adet', 1).kcal, 55);
  assert.strictEqual(F.hesapla(s, 'dilim', 1), null);
  assert.deepStrictEqual(F.birimler(null), {});
  const eski = { kcal: 200, protein: 20, carb: 20, fat: 6, per: 1, unit: 'adet (60g)' };
  assert.deepStrictEqual(F.varsayilan(eski), { birim: 'adet', miktar: 1 });
  assert.strictEqual(F.hesapla(eski, 'adet', 2).kcal, 400);
});
test('imkânsız değer kabul edilmez', () => {
  const b = { kcal: 100, protein: 1, carb: 1, fat: 1, per: 100 };
  assert.ok(F.makul(b));
  assert.ok(!F.makul({ ...b, kcal: 2000 }) && !F.makul({ ...b, carb: 101 }) && !F.makul({ ...b, fat: -1 }) && !F.makul({ ...b, kcal: NaN }) && !F.makul({ ...b, protein: undefined }));
});
const app = load([constant('isWeightUnit'), fn('convertFoodUnit'), fn('foodsFromOpenFoodFacts')], ['convertFoodUnit', 'foodsFromOpenFoodFacts'], { FoodDB: F });
test('birim değişince değerler yeniden hesaplanır', () => {
  const f = { name: 'Süt', unit: 'su bardağı', amount: '1', kcal: '122' };
  assert.ok(app.convertFoodUnit(f, 'ml', F.bul('süt')));
  assert.deepStrictEqual([f.amount, f.kcal, f.unit], ['100', '61', 'ml']);
  assert.ok(app.convertFoodUnit(f, 'su bardağı', F.bul('süt')));
  assert.deepStrictEqual([f.amount, f.kcal], ['1', '122']);
  assert.strictEqual(app.convertFoodUnit(f, 'dilim', F.bul('süt')), false);
});
test('listede olmayan besin porsiyona çevrilip geri alınır', () => {
  const f = { name: 'Ev yemeği', unit: 'gram', amount: '250', kcal: '400', protein: '20', carb: '40', fat: '10' };
  assert.ok(app.convertFoodUnit(f, 'porsiyon', null));
  assert.deepStrictEqual([f.amount, f.kcal, f.protein], ['1', '400', '20']);
  assert.ok(app.convertFoodUnit(f, 'gram', null));
  assert.deepStrictEqual([f.amount, f.kcal, f.protein], ['250', '400', '20']);
  assert.strictEqual(app.convertFoodUnit({ unit: 'adet', amount: '1', kcal: '50' }, 'gram', null), false);
});
test('internet sonuçları: eksik, imkânsız ve tekrar eden atılır', () => {
  const p = (ad, kcal, ek) => ({ product_name: ad, brands: 'Marka,X', nutriments: { 'energy-kcal_100g': kcal, proteins_100g: 1, carbohydrates_100g: 10, fat_100g: 0 }, ...ek });
  const r = app.foodsFromOpenFoodFacts([p('Bisküvi', 450), p('Bisküvi', 450), p('Kaçık', 9000), p('', 10), { product_name: 'Değersiz' }, p('Suyu', 45, { nutrition_data_per: '100ml' })]);
  assert.deepStrictEqual(r.map(b => [b.ad, b.unit]), [['Bisküvi (Marka)', 'gram'], ['Suyu (Marka)', 'ml']]);
  assert.deepStrictEqual(app.foodsFromOpenFoodFacts(null), []);
});
test('dosya çevrimdışı kabuktadır', () => {
  assert.ok(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8').includes("'food-db.js'"));
});
