// Koçsuz kullanım: program üretimi, başlangıç akışı, tek sıradaki adım, kaçan antrenman, değerlendirme.
const assert = require('assert');
const { fn, constant, load, test } = require('./_extract');
const Info = require('../exercise-info.js'), Builder = require('../program-builder.js');
const names = ['onboardErrors', 'onboardPlan', 'programHasExercises', 'coachNextAction', 'shiftPlanWeek', 'findMissedWorkout', 'evaluateCheckin', 'monthlyGoal', 'computeNutritionProgram', 'deficitBlock'];
let prog = [];
const api = load([constant('MIN_SAFE_BMI'), constant('NUTRITION_GOAL_RATES'), constant('NUTRITION_DIET_TYPES'), constant('NUTRITION_CALORIE_FLOORS'), constant('NUTRITION_TRAINING_TYPES'),
  constant('NUTRITION_PROTEIN_PREFS'), constant('EXERCISE_DB'), fn('normalizeExName'), fn('localDateStr'), fn('bmiOf'), fn('minHealthyWeight'), ...names.map(fn)], names, { ProgramBuilder: Builder, activeProgram: () => prog });
const INJ = ['omuz', 'bel', 'diz', 'dirsek', 'kalca', 'boyun'], EQ = [['salon'], ['db'], ['yok'], ['bar', 'db', 'sehpa'], ['barfiks'], ['sehpa']];

test('üretici: her ekipman, gün, sakatlık ve seviye bileşiminde kurallara uyar', () => {
  for (const equipment of EQ) for (const g of [2, 3, 4, 5, 6]) for (const level of ['none', 'intermediate', 'advanced']) for (let m = 0; m < 64; m++) {
    const injuries = INJ.filter((_, i) => m >> i & 1), w = Builder.olustur({ goal: 'muscle_gain', level, trainingDays: g, equipment, injuries });
    assert.strictEqual(w.length, 7);
    const days = w.filter(d => d.type === 'full');
    assert.strictEqual(days.length, g);
    for (const d of days) {
      assert.ok(d.exercises.length >= 1, JSON.stringify({ equipment, injuries }));
      assert.strictEqual(new Set(d.exercises.map(e => e.name)).size, d.exercises.length);
      for (const e of d.exercises) { assert.ok(Info.uygun(Info.bul(e.name), { equipment, injuries }), e.name); assert.ok(e.sets > 0 && e.reps && e.restSec > 0); }
    }
  }
});
test('üretici: tek sakatlıkta günler en az 4 hareket', () => {
  for (const equipment of EQ) for (const inj of [[], ...INJ.map(x => [x])]) for (const g of [2, 3, 4, 5, 6])
    Builder.olustur({ level: 'beginner', trainingDays: g, equipment, injuries: inj }).filter(d => d.type === 'full').forEach(d => assert.ok(d.exercises.length >= 4, JSON.stringify([equipment, inj, g, d.exercises.length])));
});
test('üretici: boş bilgiyle de 3 günlük program verir, hamilelikte yatarak hareket yok', () => {
  assert.strictEqual(Builder.olustur({}).filter(d => d.type === 'full').length, 3);
  const all = [2, 3, 4, 5, 6].flatMap(g => Builder.olustur({ level: 'advanced', trainingDays: g, equipment: ['salon'], health_flags: ['pregnancy'] })).flatMap(d => d.exercises.map(e => e.name));
  for (const n of all) assert.ok(!/bench press|crunch|hip thrust|bridge|dead bug|lying|skull/i.test(n), n);
});
const base = { goal: 'weight_loss', gender: 'female', age: 30, height: 165, weight: 75, target_weight: 65, level: 'beginner', training_days: 3, equipment: ['salon'], injuries: [], health_flags: [] };
test('başlangıç: boş ve hatalı alanlar tek tek söylenir', () => {
  const empty = { goal: '', gender: '', age: '', height: '', weight: '', target_weight: '', level: '', training_days: '', equipment: [], injuries: [], health_flags: null };
  assert.deepStrictEqual(Object.keys(api.onboardErrors('goal', empty)), ['goal']);
  assert.deepStrictEqual(Object.keys(api.onboardErrors('body', empty)), ['gender', 'age', 'height', 'weight']);
  assert.deepStrictEqual(Object.keys(api.onboardErrors('health', empty)), ['health_flags']);
  assert.ok(api.onboardErrors('body', { ...base, target_weight: 80 }).target_weight);
  assert.ok(api.onboardErrors('body', { ...base, age: 12 }).age);
  for (const s of ['goal', 'body', 'training', 'equipment', 'health']) assert.deepStrictEqual(api.onboardErrors(s, base), {});
});
test('başlangıç: plan program ve hedef verir; kilo vermede açık vardır', () => {
  const p = api.onboardPlan(base);
  assert.ok(api.programHasExercises(p.program) && p.program.every(d => d.exercises.every(e => e.muscle)));
  assert.ok(p.nutrition.kcal < p.nutrition.tdee && p.nutrition.protein > 0 && p.nutrition.carb > 0 && p.nutrition.fat > 0);
  assert.strictEqual(p.block, null);
  assert.ok(api.onboardPlan({ ...base, goal: 'muscle_gain', target_weight: '' }).nutrition.kcal > p.nutrition.tdee);
});
for (const [ad, ek] of [['hamilelik', { health_flags: ['pregnancy'] }], ['sağlık durumu', { health_flags: ['medical'] }], ['18 yaş altı', { age: 16 }]])
  test(ad + ': otomatik kalori açığı yok, uzmana yönlendirir', () => {
    const p = api.onboardPlan({ ...base, ...ek });
    assert.strictEqual(p.nutrition.direction, 'maintain');
    assert.ok(p.nutrition.kcal >= p.nutrition.tdee - 1);
    assert.ok(/doktor|diyetisyen/i.test(p.block.text));
  });

const ctx = { hasProfile: true, hasProgram: true, missed: null, today: { name: 'İtiş', type: 'full', count: 5, setsDone: 0, done: false }, checkinDue: false, daysSinceWeight: 1, foodLogged: true, next: { day: 'Cuma', name: 'Bacak' } };
test('sıradaki adım: her durumda tek adım ve doğru öncelik', () => {
  const id = x => api.coachNextAction({ ...ctx, ...x }).id, rest = { today: { type: 'rest', count: 0, setsDone: 0, done: false } }, m = { missed: { day: 'Salı', name: 'Çekiş' } };
  assert.strictEqual(id({ hasProgram: false }), 'setup');
  assert.strictEqual(id({}), 'workout');
  assert.strictEqual(id({ today: { ...ctx.today, setsDone: 3 }, ...m }), 'workout');
  assert.strictEqual(id(m), 'missed');
  assert.strictEqual(id({ ...rest, checkinDue: true, daysSinceWeight: null }), 'checkin');
  assert.strictEqual(id({ ...rest, daysSinceWeight: null, foodLogged: false }), 'weigh');
  assert.strictEqual(id({ ...rest, daysSinceWeight: 7 }), 'weigh');
  assert.strictEqual(id({ ...rest, foodLogged: false }), 'food');
  assert.strictEqual(id(rest), 'done');
  for (const x of [{}, m, rest, { hasProfile: false }]) { const a = api.coachNextAction({ ...ctx, ...x }); assert.ok(a.title && a.body && a.btn && a.run); }
  assert.strictEqual(api.coachNextAction({}).id, 'setup');
});

const D = (name, i) => ({ name, type: 'full', day: 'g' + i, exercises: [{ name: 'Plank', sets: 1 }] }), R = i => ({ name: 'Dinlenme', type: 'rest', day: 'g' + i, exercises: [] });
const week = [D('A', 0), D('B', 1), R(2), D('C', 3), R(4), D('E', 5), R(6)];
test('plan kaydırma: hiçbir antrenman kaybolmaz, gün adları yerinde kalır', () => {
  for (let src = 0; src < 7; src++) for (let today = src + 1; today < 7; today++) {
    if (week[src].type === 'rest') continue;
    const r = api.shiftPlanWeek(week, src, today);
    assert.strictEqual(r.week[today].name, week[src].name);
    assert.strictEqual(r.week[src].type, 'rest');
    assert.deepStrictEqual(r.week.map(d => d.name).sort(), week.map(d => d.name).sort());
    assert.deepStrictEqual(r.week.map(d => d.day), week.map(d => d.day));
    assert.deepStrictEqual(r.perm.map(x => x.from).sort(), r.perm.map(x => x.to).sort());
    r.perm.forEach(x => assert.strictEqual(r.week[x.to].name, week[x.from].name));
    for (let i = 0; i < today; i++) if (i !== src) assert.strictEqual(r.week[i].name, week[i].name);
  }
  assert.strictEqual(api.shiftPlanWeek([D('A', 0), D('B', 1), D('C', 2), D('E', 3), D('F', 4), D('G', 5), D('H', 6)], 0, 1), null);
});
test('kaçan antrenman: yapılan, reddedilen ve plandan önceki gün sayılmaz', () => {
  const f = (s, t, since, no) => api.findMissedWorkout(week, s, t, since, no)?.name || null;
  assert.strictEqual(f([], 0), null);
  assert.strictEqual(f([], 2), 'B');
  assert.strictEqual(f([{ di: 1, name: 'B' }], 2), 'A');
  assert.strictEqual(f([{ di: 0, name: 'A' }, { di: 1, name: 'B' }], 2), null);
  assert.strictEqual(f([{ di: 2, name: 'B' }, { di: 0, name: 'A' }], 3), null, 'başka gün yapıldı');
  assert.strictEqual(f([], 2, 2), null, 'plan bugün başladı');
  assert.strictEqual(f([], 2, 0, [1]), 'A');
  assert.strictEqual(f([], 2, 0, [0, 1]), null);
});

const full = { workout: { days: 3, targetDays: 3 }, nutrition: { loggedDays: 6, avgKcal: 1900, targetKcal: 1950, avgProtein: 120, targetProtein: 125 }, weight: { change: -0.4, current: 80 } };
test('değerlendirme: veri yoksa yorum yapmaz, eksiği söyler', () => {
  for (const d of [undefined, {}, { workout: {}, nutrition: { loggedDays: 0 }, weight: { change: null } }]) {
    const e = api.evaluateCheckin(d);
    assert.ok(e.lines.length === 3 && e.lines.every(l => l.tone === 'info') && e.next.length >= 1);
    assert.ok(!/NaN|undefined|null/.test(JSON.stringify(e)));
  }
});
test('değerlendirme: iyi hafta, hızlı kilo kaybı, az yeme, az antrenman, kötü uyku', () => {
  const ev = (x, fb, p) => api.evaluateCheckin({ ...full, ...x }, fb, p || { weight: 80, height: 180, age: 30, target_weight: 75 });
  assert.strictEqual(ev({}).lines.filter(l => l.tone === 'warn').length, 0);
  assert.ok(/200 kcal/.test(ev({ weight: { change: -1.2, current: 80 } }).next[0].note));
  assert.ok(/doktor/.test(ev({}, {}, { weight: 80, height: 180, age: 16, target_weight: 75 }).next[0].note));
  assert.ok(/altında yiyorsun/.test(ev({ nutrition: { ...full.nutrition, avgKcal: 1300 } }).next[0].note));
  assert.ok(/2 gün hedefle/.test(ev({ workout: { days: 1, targetDays: 5 } }).next[0].note));
  assert.ok(/uykun/.test(ev({}, { sleep: 1, energy: 1 }).next[0].note));
  assert.ok(ev({ workout: { days: 0, targetDays: 4 }, nutrition: { loggedDays: 1 } }, { sleep: 1, motivation: 1 }).next.length === 2);
});
test('değerlendirme metni kayıttan dönünce bozulmaz', () => {
  const { cleanJson } = load([constant('FREE_TEXT_KEYS'), fn('cleanJson')], ['cleanJson']);
  const e = api.evaluateCheckin({ ...full, weight: { change: -1.2, current: 80 } }, {}, { weight: 80 });
  assert.deepStrictEqual(cleanJson(e), e);
});
test('aylık hedef programdaki gün sayısından gelir, boş programda 12', () => {
  prog = []; assert.strictEqual(api.monthlyGoal(), 12);
  prog = week; assert.strictEqual(api.monthlyGoal(), 16);
});
