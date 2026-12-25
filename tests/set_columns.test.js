// workout_sets'e yalnız tabloda bulunan sütunlar yazılır; bellekteki ekrana özel
// alanlar (ts, hist_id...) kaydın tamamını reddettirmesin.
const assert = require('assert');
const { src, fn, constant, load, test } = require('./_extract.js');
const { setRowForDb, SET_COLUMNS } = load([constant('SET_COLUMNS'), fn('setRowForDb')], ['setRowForDb', 'SET_COLUMNS']);

test('fazla alan atılır, null korunur, tanımsız alan yazılmaz', () => {
  assert.deepStrictEqual(
    setRowForDb({ user_id: 'u', day_index: 0, weight: null, done: false, reps: undefined, db_id: 1, ts: 2, hist_id: 'x', yeni: 1 }),
    { user_id: 'u', day_index: 0, weight: null, done: false });
  assert.strictEqual(new Set(SET_COLUMNS).size, 11);
});
test('set yazan üç yol da süzgeçten geçer', () => {
  ['performSetSave', 'queueSetOffline', 'sendOutboxItem'].forEach(n => assert.ok(fn(n).includes('setRowForDb('), n));
  assert.ok(!/\.\.\.cacheable/.test(src));
});
