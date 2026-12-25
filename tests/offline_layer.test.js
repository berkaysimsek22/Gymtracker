// Çevrimdışı katmanın saf parçaları (uçtan uca davranış tarayıcıda denenir).
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { src, fn, load, test } = require('./_extract');
const { isNetworkError, outboxAdd, setOutboxId, isQueuedLogId } = load([fn('isNetworkError'), fn('outboxAdd'), fn('setOutboxId'), fn('isQueuedLogId')], ['isNetworkError', 'outboxAdd', 'setOutboxId', 'isQueuedLogId']);

test('bağlantı hatası sunucu hatasından ayrılır', () => {
  for (const m of ['TypeError: Failed to fetch', 'NetworkError when attempting to fetch resource.', 'TypeError: Load failed', 'AbortError: signal is aborted'])
    assert.ok(isNetworkError({ message: m }), m);
  for (const m of ['new row violates row-level security policy', 'duplicate key value', "Could not find the 'x' column"])
    assert.ok(!isNetworkError({ message: m }), m);
  assert.strictEqual(isNetworkError(null), false);
});
test('aynı setin bekleyen eski hali yenisiyle değişir, sıra sona geçer', () => {
  const id = setOutboxId('u', 1, 0, 2);
  const list = outboxAdd(outboxAdd(outboxAdd([], { id, v: 1 }), { id: 'b' }), { id, v: 2 });
  assert.deepStrictEqual(list, [{ id: 'b' }, { id, v: 2 }]);
});
test('bekleyen antrenman kaydı kimliği tanınır', () => {
  assert.deepStrictEqual([isQueuedLogId('queued_x'), isQueuedLogId('a1'), isQueuedLogId(5), isQueuedLogId(undefined)], [true, false, false, false]);
});
test('service worker kabuğundaki her dosya repoda var, sayfadaki kütüphaneler listede', () => {
  const root = path.join(__dirname, '..'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const files = [...sw.slice(sw.indexOf('const FILES'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map(m => m[1]);
  files.forEach(f => assert.ok(fs.existsSync(path.join(root, f)), f));
  [...src.matchAll(/<script src="(vendor\/[^"]+)"/g)].forEach(m => assert.ok(files.includes(m[1]), m[1]));
  assert.ok(sw.includes("'" + /const READ_CACHE = '([^']+)'/.exec(src)[1] + "'"), 'veri önbelleği adı sw.js ile aynı olmalı');
});
test('beslenme okuma önbelleğine girmez', () => {
  assert.ok(!/READ_CACHE_TABLES = new Set\(\[[^\]]*nutrition_logs/.test(src));
});
