// Gelecek hafta yalnız plan olarak gösterilir: bu haftanın işaretli setleri,
// ilerleme yüzdesi, süresi ve "Bugüne özel" günü oraya taşınmaz.
const assert = require('assert');
const { fn, load, test } = require('./_extract');
require('./_globals');

const days = names => names.map(n => ({ type: 'full', name: 'Full', day: n, exercises: [{ name: n + ' hareketi', muscle: '', sets: 3, reps: '10,8,5' }] }));
const A = days(['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6']), B = days(['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6']);
function setup({ offset, alt = false, overrides = {} }) {
  const deps = `let curDayOffset=${offset}, dayOverrideCache={};
    const A=${JSON.stringify(A)}, B=${JSON.stringify(B)};
    const canEdit=()=>true, effectiveDay=di=>getDayOverride(di)?.day_data||A[di];
    const programForDate=d=>${alt}&&localDateStr(d)>=localDateStr(dateForDayIndex(0,1))?B:A;
    const setCache={u_1_0_0:{done:true},u_1_0_1:{done:true},u_1_0_2:{done:true}};`;
  const names = ['localDateStr', 'dateForDayIndex', 'getDayOverride', 'futureOffset', 'viewedDay', 'renderFutureDay'];
  const api = load([deps, ...names.map(fn), 'function setOv(o){dayOverrideCache=o;}'], [...names, 'setOv']);
  const o = {}; for (const [off, d] of Object.entries(overrides)) o[api.localDateStr(api.dateForDayIndex(1, +off))] = { day_data: d };
  api.setOv(o);
  const el = {}; api.renderFutureDay(el, 1);
  return { api, html: el.innerHTML };
}
const ozel = n => ({ type: 'full', name: 'Özel', exercises: [{ name: n, sets: 2, reps: '8' }] });

test('gelecek haftada tik, yüzde, süre ve Günü Tamamla yok; plan var', () => {
  const { html } = setup({ offset: 1 });
  assert.ok(html.includes('a1 hareketi') && html.includes('3 × 10,8,5'));
  ['3/3', '%', 'woTimerPill', 'Günü Tamamla', 'completed', 'toggleSet'].forEach(x => assert.ok(!html.includes(x), x));
});
test('bu haftaya özel gün gelecek haftada görünmez', () => {
  const { api, html } = setup({ offset: 1, overrides: { 0: ozel('Bu hafta özel') } });
  assert.ok(!html.includes('Bu hafta özel') && !html.includes('📌'));
  assert.strictEqual(api.viewedDay(1).exercises[0].name, 'a1 hareketi');
});
test('gelecek haftaya özel gün kendi haftasında görünür', () => {
  const { html } = setup({ offset: 1, overrides: { 1: ozel('Gelecek hafta özel') } });
  assert.ok(html.includes('Gelecek hafta özel') && html.includes('📌 Bu güne özel'));
});
test('A/B programında gelecek haftanın kendi programı gösterilir', () => {
  assert.ok(setup({ offset: 1, alt: true }).html.includes('b1 hareketi'));
});
test('bu haftada açık gün, bugüne özel hali dahil eskisi gibi', () => {
  const { api } = setup({ offset: 0, overrides: { 0: ozel('Bu hafta özel') } });
  assert.strictEqual(api.viewedDay(1).exercises[0].name, 'Bu hafta özel');
});
