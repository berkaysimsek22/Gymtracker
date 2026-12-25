// Geçmiş bir gün açılınca setler o tarihin set_history kaydından gelir; bu
// haftanın setleri (workout_sets) ne okunur ne değişir.
const assert = require('assert');
const { fn, load, test } = require('./_extract');
require('./_globals');

const names = ['localDateStr', 'normalizeExName', 'stableUuid', 'buildSetHistoryRow', 'matchHistoryToDay'];
const api = load([...names.map(fn),
  'let setCache={a:1}, thisWeekSetCache=null;', fn('openPastWeek'), fn('closePastWeek'), 'const state=()=>({setCache,thisWeekSetCache});'],
  [...names, 'openPastWeek', 'closePastWeek', 'state']);
const date = new Date(2026, 11, 15, 12), day = { exercises: [{ name: 'Bench Press', sets: 3, reps: '8' }, { name: 'Dip', sets: 2, reps: '10' }] };
const row = (ei, si, w, day_ = day) => api.buildSetHistoryRow('u', day_, date, ei, si, { weight: w, reps: 8 }, date);
const old = (id, name, w, t) => ({ id, exercise_name: name, weight: w, reps: '8', logged_at: `2026-12-15T10:0${t}:00Z` });

test('kayıtlar kendi set kutusuna oturur, eksik set boş kalır', () => {
  const { sets, left } = api.matchHistoryToDay('u', day, date, [row(0, 2, 70), row(0, 0, 60), row(1, 1, 5)]);
  assert.deepStrictEqual(Object.keys(sets).sort(), ['0_0', '0_2', '1_1']);
  assert.strictEqual(sets['0_2'].weight, 70);
  assert.ok(sets['0_0'].done && !left.length);
});
test('rastgele kimlikli eski kayıtlar ada ve sıraya göre oturur', () => {
  const { sets } = api.matchHistoryToDay('u', day, date, [old('x2', 'bench press', 65, 2), old('x1', 'Bench Press', 60, 1)]);
  assert.strictEqual(sets['0_0'].weight, 60);
  assert.strictEqual(sets['0_1'].weight, 65);
  assert.strictEqual(sets['0_0'].hist_id, 'x1');
});
test('planda olmayan hareket ve fazla set ayrıca döner', () => {
  const { sets, left } = api.matchHistoryToDay('u', day, date, [old('s', 'Squat', 100, 1), old('d1', 'Dip', 0, 1), old('d2', 'Dip', 0, 2), old('d3', 'Dip', 0, 3)]);
  assert.deepStrictEqual(left.map(h => h.id), ['s', 'd3']);
  assert.strictEqual(sets['1_0'].weight, null);
});
test('kayıt yoksa ve gün dinlenmeyse boş', () => {
  assert.deepStrictEqual(api.matchHistoryToDay('u', day, date, []), { sets: {}, left: [] });
  assert.deepStrictEqual(api.matchHistoryToDay('u', { type: 'rest' }, date, []), { sets: {}, left: [] });
});
test('geçmişe geçince bu haftanın setleri kenarda bekler, dönünce geri gelir', () => {
  api.openPastWeek(); api.openPastWeek();
  assert.deepStrictEqual(api.state(), { setCache: {}, thisWeekSetCache: { a: 1 } });
  api.closePastWeek(); api.closePastWeek();
  assert.deepStrictEqual(api.state(), { setCache: { a: 1 }, thisWeekSetCache: null });
});
