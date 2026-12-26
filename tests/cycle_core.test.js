// Döngü modülünün saf hesapları: evre, puan, gün tipi, güvenlik uyarıları.
const assert = require('assert');
const { test } = require('./_extract.js');
const C = require('../cycle.js');

test('ortalama döngü geçerli aralıklardan hesaplanır', () => {
  assert.strictEqual(C.avgCycleLength(['2026-01-01','2026-01-29','2026-02-28'], 28), 29);
  assert.strictEqual(C.avgCycleLength(['2026-01-01'], 30), 30);
  assert.strictEqual(C.avgCycleLength(['2026-01-01','2026-01-10','2026-02-07'], 28), 28); // 9 günlük aralık yok sayılır
});
test('evre tahmini 28 günlük döngüde', () => {
  const s = { lastStart:'2026-03-01', starts:['2026-03-01'], avgLen:28, contraception:'none' };
  assert.strictEqual(C.phaseFor(s, '2026-03-03').id, 'menstrual');
  assert.strictEqual(C.phaseFor(s, '2026-03-08').id, 'follicular');
  assert.strictEqual(C.phaseFor(s, '2026-03-14').id, 'ovulation');
  assert.strictEqual(C.phaseFor(s, '2026-03-20').id, 'early_luteal');
  assert.strictEqual(C.phaseFor(s, '2026-03-26').id, 'late_luteal');
  assert.strictEqual(C.phaseFor(s, '2026-03-26').lowConfidence, false);
});
test('hormonal yöntemde evre puana karışmaz', () => {
  const s = { lastStart:'2026-03-01', starts:['2026-03-01'], avgLen:28, contraception:'pill' };
  const ph = C.phaseFor(s, '2026-03-03');
  const c = { energy:5, sleep:5, mood:5, pain:'none' };
  assert.strictEqual(C.readiness(c, ph), 100);
});
test('his kaydı ana belirleyici, ağrı puanı düşürür', () => {
  const s = { lastStart:'2026-03-01', starts:['2026-03-01'], avgLen:28, contraception:'none' };
  const ph = C.phaseFor(s, '2026-03-02');
  assert.strictEqual(C.dayType(C.readiness({ energy:5, sleep:5, mood:5, pain:'none' }, ph)).id, 'strong'); // regl günü bile güçlü hissediyorsa
  assert.strictEqual(C.dayType(C.readiness({ energy:2, sleep:2, mood:3, pain:'strong' }, ph)).id, 'recovery');
  assert.strictEqual(C.dayType(C.readiness({ energy:3, sleep:3, mood:3, pain:'mild' }, ph)).id, 'light');
});
test('3 ay regl yoksa uyarı çıkar, hormonal yöntemde çıkmaz', () => {
  const s = { lastStart:'2026-01-01', starts:['2026-01-01'], avgLen:28, contraception:'none' };
  assert.ok(C.alerts(s, '2026-04-05').some(a => a.level === 'warn'));
  assert.ok(!C.alerts({ ...s, contraception:'hormonal_iud' }, '2026-04-05').some(a => a.level === 'warn'));
});
test('luteal kalori önerisi yalnız iştah artışında', () => {
  const s = { lastStart:'2026-03-01', starts:['2026-03-01'], avgLen:28, contraception:'none' };
  const ph = C.phaseFor(s, '2026-03-25');
  assert.ok(C.nutritionTips(ph, { appetite:true }).some(t => t.src === 'rmr'));
  assert.ok(!C.nutritionTips(ph, { appetite:false }).some(t => t.src === 'rmr'));
});
test('her uyarının kaynağı tanımlı', () => {
  const s = { lastStart:'2026-03-01', starts:['2026-03-01'], avgLen:28, contraception:'none' };
  for(const d of ['2026-03-02','2026-03-25']) C.nutritionTips(C.phaseFor(s, d), { appetite:true }).forEach(t => assert.ok(t.src === null || C.SOURCES[t.src]));
});
test('normal his (hepsi 3, ağrı yok) her evrede normal gün verir', () => {
  const s = { lastStart:'2026-03-01', starts:['2026-03-01'], avgLen:28, contraception:'none' };
  for(const d of ['2026-03-02','2026-03-08','2026-03-14','2026-03-20','2026-03-26'])
    assert.strictEqual(C.dayType(C.readiness({ energy:3, sleep:3, mood:3, pain:'none' }, C.phaseFor(s, d))).id, 'normal', d);
});
test('sabah kaydı yokken varsayılan evreye göre: her evrede normal gün, kaynaklı not', () => {
  const s = { lastStart:'2026-03-01', starts:['2026-03-01'], avgLen:28, contraception:'none' };
  for(const d of ['2026-03-02','2026-03-08','2026-03-14','2026-03-20','2026-03-26']){
    const def = C.phaseDefault(C.phaseFor(s, d));
    assert.strictEqual(def.day.id, 'normal', d);
    assert.ok(def.notes.length >= 1, d);
    def.notes.forEach(n => assert.ok(n.src === null || C.SOURCES[n.src]));
  }
  assert.deepStrictEqual(C.phaseDefault(C.phaseFor({ ...s, contraception:'pill' }, '2026-03-02')).notes, []);
});
