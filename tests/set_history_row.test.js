// Set geçmişi satırı: aynı set her zaman aynı kimliği alır.
const assert = require('assert');
const { fn, load, test } = require('./_extract');
const { stableUuid, buildSetHistoryRow } = load([fn('localDateStr'), fn('normalizeExName'), fn('stableUuid'), fn('buildSetHistoryRow')], ['stableUuid', 'buildSetHistoryRow']);
const now = new Date(2026, 11, 25, 18, 30), noon = d => new Date(2026, 11, d, 12);
const day = { exercises: [{ name: 'Bench Press', setsDef: [{ type: 'warmup' }, { type: 'working' }] }, { name: 'Dip' }, { name: 'Bench Press' }] };
const row = (o = {}) => buildSetHistoryRow('u1', o.day || day, o.date || noon(25), o.ei ?? 0, o.si ?? 0, o.set || { weight: 60, reps: 8 }, now);

test('kimlik geçerli uuid biçiminde ve binlerce girdide çakışmaz', () => {
  const ids = new Set();
  for (let i = 0; i < 20000; i++) ids.add(stableUuid('u|2026-12-25|bench press|0|' + i));
  assert.strictEqual(ids.size, 20000);
  assert.match([...ids][0], /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
});
test('kilo değişse de kimlik aynı; gün, set, kullanıcı ya da tekrar eden hareket değişince farklı', () => {
  assert.strictEqual(row().id, row({ set: { weight: 80, reps: 5 } }).id);
  assert.strictEqual(new Set([row().id, row({ si: 1 }).id, row({ ei: 1 }).id, row({ ei: 2 }).id, row({ date: noon(24) }).id]).size, 5);
});
test('hareketin sırası değişince kimlik değişmez', () => {
  const moved = { exercises: [day.exercises[1], day.exercises[0], day.exercises[2]] };
  assert.strictEqual(row({ ei: 1 }).id, row({ day: moved, ei: 0 }).id);
});
test('bugünün seti şu ana, geçmiş günün seti o güne yazılır', () => {
  assert.strictEqual(row().logged_at, now.toISOString());
  assert.strictEqual(row({ date: noon(22) }).logged_at, noon(22).toISOString());
});
test('kilosuz ve boş set', () => {
  assert.deepStrictEqual([row({ ei: 1, set: { reps: '12' } }).weight, row({ ei: 1, set: { reps: '12' } }).reps], [0, '12']);
  assert.strictEqual(row({ set: {} }).reps, null);
});
test('ısınma seti işaretlenir', () => {
  assert.deepStrictEqual([row({ si: 0 }).is_warmup, row({ si: 1 }).is_warmup, row({ ei: 1 }).is_warmup], [true, false, false]);
});
test('hareket ya da kullanıcı yoksa satır üretilmez', () => {
  assert.strictEqual(row({ ei: 9 }), null);
  assert.strictEqual(buildSetHistoryRow(null, day, noon(25), 0, 0, {}, now), null);
  assert.strictEqual(buildSetHistoryRow('u1', undefined, noon(25), 0, 0, {}, now), null);
});
