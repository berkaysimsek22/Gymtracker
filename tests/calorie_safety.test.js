// 18 yaş altı, düşük kilolu ya da sağlıksız hedef kilolu kişiye otomatik kalori
// açığı verilmez; haftada birden fazla otomatik güncelleme yapılmaz.
const assert = require('assert');
const { fn, constant, load, test } = require('./_extract');
const names = ['bmiOf', 'minHealthyWeight', 'deficitBlock', 'estimateMaintenanceKcal', 'computeGoalCalorieTarget', 'computeNutritionProgram',
  'recomputeAdaptiveMacros', 'computeAdaptiveTargetUpdate', 'reportCalorieGoal', 'dailyKcalTarget', 'starterTargets'];
const api = load([constant('MIN_SAFE_BMI'), constant('NUTRITION_GOAL_RATES'), constant('NUTRITION_DIET_TYPES'), constant('NUTRITION_CALORIE_FLOORS'),
  constant('NUTRITION_TRAINING_TYPES'), constant('NUTRITION_PROTEIN_PREFS'), constant('ADAPTIVE_WEEKLY_CAP_KCAL'), constant('ADAPTIVE_MIN_CARB_G'),
  fn('localDateStr'), ...names.map(fn)], names);
const adult = { age: 30, height: 180, weight: 80, target_weight: 75, gender: 'male', activity: 'moderate' };
const teen = { ...adult, age: 15, height: 165, weight: 60, target_weight: 50 };
const thin = { ...adult, height: 175, weight: 50, target_weight: 40 };
const riskyTarget = { ...adult, target_weight: 55 };

test('sağlıklı yetişkinde açık sürer', () => {
  assert.strictEqual(api.deficitBlock(adult, 75), null);
  assert.ok(api.computeGoalCalorieTarget(adult) < api.estimateMaintenanceKcal(adult));
});
for (const [ad, p, reason] of [['18 yaş altı', teen, 'age'], ['düşük kilolu', thin, 'underweight'], ['hedefi sağlıksız', riskyTarget, 'target']]) {
  test(ad + ': hiçbir hesap yolu açık üretmez, sebep yazılır', () => {
    const b = api.deficitBlock(p, p.target_weight);
    assert.strictEqual(b.reason, reason);
    assert.ok(b.text.length > 20);
    const maint = api.estimateMaintenanceKcal(p);
    assert.strictEqual(api.computeGoalCalorieTarget(p), maint);
    const prog = api.computeNutritionProgram(p, { targetWeight: p.target_weight, trainingTypeId: 'lifting' });
    assert.strictEqual(prog.direction, 'maintain');
    assert.ok(prog.kcal >= prog.tdee - 1 && prog.estEndDate === null);
    assert.strictEqual(api.reportCalorieGoal('weight_loss', 2000, p), 2000);
  });
}
test('17 yaşında kilo alma hedefi engellenmez', () => {
  const p = { ...teen, age: 17, target_weight: 65 };
  assert.ok(api.computeGoalCalorieTarget(p) > api.estimateMaintenanceKcal(p));
});
test('adaptif güncelleme: eski açık hedefi olan genç, haftalık sınır beklenmeden korumaya çıkar', () => {
  const res = { status: 'ok', trendWeight: 60, adaptiveTDEE: 2100, formulaTDEE: 2300, measuredTDEE: 2000, trendKgPerWeek: 0, confidence: 'Orta' };
  const u = api.computeAdaptiveTargetUpdate({ ...teen, nutrition_program: { direction: 'cut', targetWeight: 50 } }, res, 1200, 0);
  assert.strictEqual(u.newKcal, 2300);
  assert.strictEqual(u.safety.reason, 'age');
  const n = api.computeAdaptiveTargetUpdate({ ...adult, nutrition_program: { direction: 'cut', targetWeight: 75 } }, { ...res, trendWeight: 80 }, 2100, 0);
  assert.ok(n.newKcal >= 1900 && n.newKcal < 2100 && !n.safety);
});
test('eksik profil: engel ya da hesap uydurulmaz', () => {
  assert.strictEqual(api.deficitBlock(null, 60), null);
  assert.strictEqual(api.deficitBlock({}, undefined), null);
  assert.strictEqual(api.computeGoalCalorieTarget({}), null);
  assert.strictEqual(api.minHealthyWeight(undefined), null);
});
test('günlük hedef: kayıtlı hedef önce gelir, yoksa profilden hesaplanır', () => {
  assert.strictEqual(api.dailyKcalTarget({ targets: { kcal: '1500' } }, adult), 1500);
  assert.strictEqual(api.dailyKcalTarget({ targets: {} }, adult), api.computeGoalCalorieTarget(adult));
  assert.strictEqual(api.dailyKcalTarget(null, {}), null);
});
test('ilk hedefler profilden gelir, profil boşsa genel değerler', () => {
  assert.strictEqual(api.starterTargets(adult).kcal, api.computeGoalCalorieTarget(adult));
  assert.strictEqual(api.starterTargets(undefined).kcal, 2000);
  assert.strictEqual(api.starterTargets({ nutrition_program: { kcal: 1800, protein: 1, carb: 2, fat: 3 } }).kcal, 1800);
});
