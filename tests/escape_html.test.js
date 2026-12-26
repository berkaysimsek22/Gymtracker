// Kullanıcı metni ekrana kod olarak girmemeli.
const assert = require('assert');
const { src, fn, constant, load, test } = require('./_extract');
const { escapeHtml, jsArg, cleanJson } = load([fn('escapeHtml'), fn('jsArg'), constant('FREE_TEXT_KEYS'), fn('cleanJson')], ['escapeHtml', 'jsArg', 'cleanJson']);
const decode = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));

test('escapeHtml etiket ve tırnak bırakmaz, Türkçe metni bozmaz', () => {
  assert.ok(!/[<>"'`]/.test(escapeHtml(`<img src=x onerror="a('b')">\``)));
  assert.strictEqual(escapeHtml('Şınav · 12,5 kg'), 'Şınav · 12,5 kg');
});
test('escapeHtml boş, null, undefined ve sayı', () => {
  assert.deepStrictEqual([escapeHtml(''), escapeHtml(null), escapeHtml(undefined), escapeHtml(0)], ['', '', '', '0']);
});
test('jsArg her metni tek bir JS metni olarak taşır', () => {
  for (const v of ["Cindy's", 'a"b', "');alert(1);//", '</script>', 'x\\', 'satır\nsonu']) {
    const attr = jsArg(v);
    assert.ok(!/[<>"']/.test(attr));
    assert.strictEqual(new Function('return ' + decode(attr))(), v);
  }
});
test('cleanJson yapısal alanlardaki işaretleri siler, serbest metne ve sayılara dokunmaz', () => {
  const out = cleanJson({ type: '"><b>', name: "Farmer's <Walk>", sets: 3, done: true, list: [{ day: '<i>' }], bos: null });
  assert.deepStrictEqual(out, { type: 'b', name: "Farmer's <Walk>", sets: 3, done: true, list: [{ day: 'i' }], bos: null });
});
test('cleanJson boş girdiler', () => {
  assert.strictEqual(cleanJson(null), null);
  assert.strictEqual(cleanJson(undefined), undefined);
  assert.deepStrictEqual(cleanJson([]), []);
});
test('kütüphaneler repodan, sürümü adında yazılı dosyalardan yüklenir', () => {
  // Kendi dosyalarımız sürümsüz ve repoda; geri kalan her şey sürümlü kütüphane olmalı
  const own = /src="(exercise-anim|exercise-info|program-builder|muscle-map|food-db|cycle|form-coach)\.js"/;
  const tags = src.match(/<script[^>]+src="[^"]+"/g).filter(t => !own.test(t));
  assert.ok(tags.length && tags.every(t => /src="vendor\/[\w-]+\d+\.\d+\.\d+\.js"/.test(t)), tags.join());
});

test('aktivite türü sunucudan işaretleme içeremez', async () => {
  const { constant, load } = require('./_extract');
  const row = { activity_type: '<img src=x onerror=1>', duration_min: 5 };
  const q = { select: () => q, eq: () => q, order: async () => ({ data: [row], error: null }) };
  const { loadTodayActivityLogs } = load([constant('FREE_TEXT_KEYS'), fn('cleanJson'), fn('loadTodayActivityLogs')], ['loadTodayActivityLogs'], { sb: { from: () => q }, todayStr: () => '2026-01-01' });
  assert.ok(!/[<>]/.test((await loadTodayActivityLogs('u'))[0].activity_type));
});
