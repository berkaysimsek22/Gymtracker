// Birim testi: Kullanıcı şikayeti - "Antrenman bugün yaptım bak ana sayfa
// değişmedi". Ekran görüntüsünde haftalık grid bugünü (bugüne özel
// düzenlenmiş) "Full" antrenman günü olarak gösterirken, Ana Sayfa'daki
// "BUGÜNÜN PROGRAMI" kartı hâlâ "Dinlenme" yazıyordu.
//
// Kök sebep: renderDashTodayCard, renderWeekGrid/renderDayContent'in aksine,
// günü DOĞRUDAN activeProgram()[todayIdx]'den (BASE program) okuyordu - bir
// gün "📝 Bu Günü Düzenle" ile override edilmişse (ör. normalde Rest olan
// bugün override ile Full'a çevrilmişse) bu değişikliği hiç görmüyordu. Aynı
// sınıf bug daha önce toggleSet/confirmFinishDay/vb. için effectiveDay(di) ile
// düzeltilmişti (bkz. gym_tracker.html içindeki effectiveDay yorumu) ama
// renderDashTodayCard o düzeltmeden kaçmıştı.
//
// Düzeltme: renderDashTodayCard artık activeProgram()[todayIdx] yerine
// effectiveDay(todayIdx) kullanıyor.
//
// Çalıştırmak için: node tests/dash_today_card_override.test.js

require('./_globals');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const FILE = path.join(__dirname, '..', 'gym_tracker.html');
const src = fs.readFileSync(FILE, 'utf-8');

function scanBalanced(s, i, open, close) {
  let depth = 0, inStr = false, strCh = null;
  for (; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (c === '\\') { i++; continue; } if (c === strCh) inStr = false; continue; }
    if (c === '/' && s[i + 1] === '/') { let nl = s.indexOf('\n', i); i = (nl === -1 ? s.length : nl); continue; }
    if (c === '/' && s[i + 1] === '*') { let end = s.indexOf('*/', i + 2); i = (end === -1 ? s.length : end + 1); continue; }
    if (c === "'" || c === '"' || c === '`') { inStr = true; strCh = c; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return i + 1; }
  }
  throw new Error('dengelenmemiş blok (open=' + open + ')');
}
function extractFunction(name) {
  let marker = 'async function ' + name + '(';
  let idx = src.indexOf(marker);
  if (idx === -1) { marker = 'function ' + name + '('; idx = src.indexOf(marker); }
  if (idx === -1) throw new Error('function not found: ' + name);
  const parenEnd = scanBalanced(src, idx + marker.length - 1, '(', ')');
  let i = parenEnd;
  while (src[i] !== '{') i++;
  const bodyEnd = scanBalanced(src, i, '{', '}');
  return src.slice(idx, bodyEnd);
}

const parts = [
  extractFunction('effectiveDay'),
  extractFunction('thisWeekDay'),
  extractFunction('renderDashTodayCard'),
].join('\n');

function makeFakeEl() {
  return { innerHTML: '', querySelectorAll: () => [] };
}

function buildRenderDashTodayCard({ getDayOverride, activeProgram, uid, loadSetsForDay }) {
  const el = makeFakeEl();
  const doc = { getElementById: (id) => (id === 'dashTodayCard' ? el : null) };
  const factory = new Function(
    'document', 'activeProfile', 'getDayOverride', 'activeProgram', 'loadSetsForDay',
    'dashMuscleRegion', 'workingSetCount', 'setCache', 'requestAnimationFrame',
    parts + '\nreturn renderDashTodayCard;'
  );
  const fn = factory(
    doc, () => (uid ? { id: uid } : null),
    getDayOverride, activeProgram,
    loadSetsForDay || (async () => {}),
    (m) => m || 'Diğer', (ex) => ex.sets, {}, () => {}
  );
  return { fn, el };
}

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

(async () => {
  await test('bugün override EDİLMİŞSE (Rest -> Full), karttaki gün BASE\'e (Rest) göre DEĞİL override\'a (Full) göre render edilir', async () => {
    const baseDay = { type: 'rest' };
    const overrideDay = { type: 'full', name: 'Bugüne Özel İtiş', exercises: [{ name: 'Bench Press', sets: 3, muscle: 'chest' }] };
    const { fn, el } = buildRenderDashTodayCard({
      getDayOverride: () => ({ day_data: overrideDay }),
      activeProgram: () => Array(7).fill(baseDay),
      uid: 'u1',
    });
    await fn();
    assert.ok(el.innerHTML.includes('Bugünün Antrenmanı'), 'Full günü için antrenman kartı render edilmeli, Dinlenme kartı DEĞİL: ' + el.innerHTML);
    assert.ok(!el.innerHTML.includes('Dinlenme'), 'override Full iken "Dinlenme" metni görünmemeli');
  });

  await test('override YOKSA, BASE programdaki gün (Rest) olduğu gibi render edilir (regresyon)', async () => {
    const baseDay = { type: 'rest' };
    const { fn, el } = buildRenderDashTodayCard({
      getDayOverride: () => null,
      activeProgram: () => Array(7).fill(baseDay),
      uid: 'u1',
    });
    await fn();
    assert.ok(el.innerHTML.includes('Dinlenme'), 'override yokken BASE\'deki Rest günü gösterilmeli: ' + el.innerHTML);
  });

  await test('override VARSA ama profil yoksa (uid yok) hata fırlatmadan BASE/override\'a göre render eder', async () => {
    const overrideDay = { type: 'rest' };
    const { fn, el } = buildRenderDashTodayCard({
      getDayOverride: () => ({ day_data: overrideDay }),
      activeProgram: () => Array(7).fill({ type: 'full', name: 'X', exercises: [{ name: 'Y', sets: 1, muscle: 'back' }] }),
      uid: null,
    });
    await fn();
    assert.ok(el.innerHTML.includes('Dinlenme'), 'override Rest ise uid olmasa da Dinlenme render edilmeli: ' + el.innerHTML);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
