// "Kas Haritası" düğmesi, "Bugüne özel" (override) günde sessizce hiçbir şey
// yapmıyordu; ve vücut figürünün her kas etiketini gerçekten çizdiği.
const assert = require('assert');
const { fn, constant, load, test } = require('./_extract');

function openMap(override, program) {
  const env = { effectiveDay: i => (i === 4 && override) || program[i], activeProgram: () => program, calls: [], };
  const api = load(['let _muscleModalState=null; function renderMuscleModalForState(){ calls.push(1); }', fn('showDayMuscleMap')],
    ['showDayMuscleMap', 'state:()=>_muscleModalState'], env);
  api.showDayMuscleMap(4);
  return { state: api.state(), calls: env.calls.length };
}
const rest = Array.from({ length: 7 }, () => ({ type: 'rest', exercises: [] }));
const full = { type: 'full', exercises: [{ name: 'Dip', sets: 2 }] };

test('program dinlenme, gün override ile antrenman: pencere override günüyle açılır', () => {
  const r = openMap(full, rest);
  assert.strictEqual(r.calls, 1);
  assert.strictEqual(r.state.prog[4], full);
  assert.strictEqual(rest[4].type, 'rest', 'asıl program değişmemeli');
});
test('gerçek dinlenme günü: açılmaz', () => assert.strictEqual(openMap(null, rest).calls, 0));

const body = load([constant('BODY_HEAD_PATH'), constant('BODY_OUTLINE_PATH'), constant('BODY_MUSCLE_PATHS'), constant('BODY_DETAIL_PATHS'),
  constant('MUSCLE_HEAT_COLORS'), constant('EXDB_TAG_TO_GROUP'), constant('ANALYSIS_MUSCLE_GROUPS'), constant('BODY_KEYS_FOR_GROUP'),
  fn('withTraps'), fn('mirrorBodyPath'), fn('bothSides'), fn('bodySvg'), fn('muscleHeatLevel'), fn('muscleHeatColors')],
  ['BODY_MUSCLE_PATHS', 'EXDB_TAG_TO_GROUP', 'ANALYSIS_MUSCLE_GROUPS', 'BODY_KEYS_FOR_GROUP', 'bodySvg', 'mirrorBodyPath', 'muscleHeatLevel', 'muscleHeatColors']);
const drawn = new Set([...Object.keys(body.BODY_MUSCLE_PATHS.front), ...Object.keys(body.BODY_MUSCLE_PATHS.back)]);

test('her EXERCISE_DB etiketi ve her analiz grubu figürde çizili', () => {
  Object.keys(body.EXDB_TAG_TO_GROUP).forEach(t => assert.ok(drawn.has(t), t));
  body.ANALYSIS_MUSCLE_GROUPS.forEach(g => (body.BODY_KEYS_FOR_GROUP[g.id] || [g.id]).forEach(m => assert.ok(drawn.has(m), m)));
});
test('ayna: iki kez uygulanınca aynı yol, x=100 sabit', () => {
  assert.strictEqual(body.mirrorBodyPath('M100 54 L89 52'), 'M100 54 L111 52');
  assert.strictEqual(body.mirrorBodyPath(body.mirrorBodyPath('M84.5 155')), 'M84.5 155');
});
test('ısı seviyesi: boş/0 set renksiz, sınır değerler', () => {
  assert.deepStrictEqual(body.muscleHeatColors({}, 'day'), {});
  assert.deepStrictEqual(body.muscleHeatColors(undefined, 'day'), {});
  assert.deepStrictEqual([0, undefined, 4, 5, 9, 15].map(n => body.muscleHeatLevel(n, 'day')), [-1, -1, 0, 1, 2, 3]);
  assert.deepStrictEqual([5, 6, 13, 21].map(n => body.muscleHeatLevel(n, 'week')), [0, 1, 2, 3]);
});
test('mid_back rengi trapeze de yansır', () => {
  assert.ok(/data-muscle="traps"[^>]*fill="red"/.test(body.bodySvg('back', 100, { mid_back: 'red' })));
});
