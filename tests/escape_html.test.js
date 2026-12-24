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
  const tags = src.match(/<script[^>]+src="[^"]+"/g);
  assert.ok(tags.length && tags.every(t => /src="vendor\/[\w-]+\d+\.\d+\.\d+\.js"/.test(t)), tags.join());
});
