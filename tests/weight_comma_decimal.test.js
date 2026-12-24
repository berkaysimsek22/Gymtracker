// Birim testi: Semih'in bildirdiği "hareketde kg ve tekrarı girince
// tıkladığın zaman kaydetmeme" şikayeti. Kök sebep: ağırlık alanı
// type="number" idi; Türkçe/mobil klavyelerde ondalık ayracı virgül
// ("82,5") - HTML5 spesifikasyonuna göre bu GEÇERSİZ bir "floating-point
// number" sayılır ve tarayıcı input.value'yu SESSİZCE ""'e sıfırlar.
// toggleSet (✓ butonuna tıklanınca) bu durumda `if(sw&&sw.value)` false
// olduğu için weight alanını fields'a HİÇ EKLEMİYOR - set done=true olarak
// kaydediliyor ama kullanıcının girdiği kg sessizce kayboluyor, hiçbir
// hata/uyarı da çıkmıyor (bu yüzden fark edilmesi zor).
//
// Düzeltme: alan type="text" oldu, virgül/nokta ayrıştırması kendi
// parseWeightStr() fonksiyonumuzda yapılıyor (hem qSave hem toggleSet
// bunu kullanıyor).
//
// Çalıştırmak için: node tests/weight_comma_decimal.test.js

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

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

// Markup regresyonu: ağırlık alanı artık type="number" DEĞİL (virgüllü
// girdiyi sessizce "" yapan asıl sebep buydu).
function markupHasWeightInputAsText() {
  const m = /id="sw_\$\{k\}"/.exec(src);
  assert.ok(m, 'sw_${k} input bulunamadı');
  const lineStart = src.lastIndexOf('<input', m.index);
  const tag = src.slice(lineStart, m.index + 40);
  assert.ok(tag.includes('type="text"'), 'ağırlık alanı type="text" olmalı, hâlâ type="number" görünüyor');
  assert.ok(!tag.includes('type="number"'), 'ağırlık alanında artık type="number" OLMAMALI');
}

(async () => {
  console.log('== parseWeightStr - virgüllü/noktalı ağırlık girdisi ==');

  const parseWeightStr = new Function(extractFunction('parseWeightStr') + '\nreturn parseWeightStr;')();

  await test('"82,5" (virgül) -> 82.5', () => {
    assert.strictEqual(parseWeightStr('82,5'), 82.5);
  });
  await test('"82.5" (nokta) -> 82.5 (zaten calisan durum bozulmadi)', () => {
    assert.strictEqual(parseWeightStr('82.5'), 82.5);
  });
  await test('"82" (tam sayi) -> 82', () => {
    assert.strictEqual(parseWeightStr('82'), 82);
  });
  await test('"" (bos) -> null', () => {
    assert.strictEqual(parseWeightStr(''), null);
  });
  await test('null -> null', () => {
    assert.strictEqual(parseWeightStr(null), null);
  });
  await test('"abc" (gecersiz) -> null', () => {
    assert.strictEqual(parseWeightStr('abc'), null);
  });
  await test('"82," (yazarken ara durum, virgulden sonra hic rakam yok) -> 82', () => {
    assert.strictEqual(parseWeightStr('82,'), 82);
  });

  console.log('\n== Ağırlık inputu artık type="text" (type="number" + virgül sessiz "" yapmıyor) ==');
  await test('markup: sw_${k} inputu type="text"', markupHasWeightInputAsText);

  console.log('\n== qSave: virgüllü ağırlık girdisi doğru şekilde ayrıştırılıp saveSet\'e gidiyor ==');
  await test('qSave("weight","82,5") -> saveSet 82.5 (sayı) ile çağrılır, virgüllü string ile DEĞİL', () => {
    const calls = [];
    const factory = new Function(
      'saveSet', 'setCache',
      extractFunction('parseWeightStr') + '\n' + extractFunction('qSave') + '\nreturn qSave;'
    );
    const qSave = factory((uid, di, ei, si, fields) => calls.push(fields), {});
    qSave('u1', 0, 0, 0, 'weight', '82,5');
    assert.deepStrictEqual(calls, [{ weight: 82.5 }]);
  });
  await test('qSave("reps", ...) davranışı değişmedi (olduğu gibi geçiyor)', () => {
    const calls = [];
    const factory = new Function(
      'saveSet', 'setCache',
      extractFunction('parseWeightStr') + '\n' + extractFunction('qSave') + '\nreturn qSave;'
    );
    const qSave = factory((uid, di, ei, si, fields) => calls.push(fields), {});
    qSave('u1', 0, 0, 0, 'reps', '10');
    assert.deepStrictEqual(calls, [{ reps: '10' }]);
  });

  console.log('\n== toggleSet: virgüllü kg girişi artık checkmark\'a tıklayınca KAYBOLMUYOR ==');
  await test('sw.value="82,5" ile tıklanınca saveSetImmediate\'e fields.weight=82.5 gider (eskiden hiç gitmiyordu)', async () => {
    const savedFieldsCalls = [];
    const setCache = {};
    const elements = {
      'sw_u1_0_0_0': { value: '82,5' },
      'sr2_u1_0_0_0': { value: '8' },
      'sr_u1_0_0_0': { classList: { add(){}, remove(){} } },
      'cb_u1_0_0_0': { classList: { add(){}, remove(){} }, textContent: '' },
      'mp_0_0': { textContent: '', className: '' },
      'ec_0_0': { classList: { add(){}, remove(){} } },
    };
    const fakeDoc = { getElementById: (id) => elements[id] || null };
    const factory = new Function(
      'setCache', 'document', 'activeProgram', 'effectiveDay', 'startRest', 'syncSetHistory',
      'loadWorkoutTimer', 'startWorkoutTimer', 'openRIRPopup', 'closeRIRPopup',
      'renderDayTabs', 'saveSetImmediate', 'autoFinishIfAllSetsDone', 'lastSetSaveError',
      extractFunction('parseWeightStr') + '\n' + extractFunction('toggleSet') + '\nreturn toggleSet;'
    );
    const day = { exercises: [{ name: 'Bench Press', sets: 1 }] };
    const toggleSet = factory(
      setCache, fakeDoc,
      () => ([day]), () => day,
      () => {}, () => {}, () => true, () => {}, () => {}, () => {}, () => {},
      async (uid, di, ei, si, fields) => { savedFieldsCalls.push(fields); return true; },
      async () => {}, null
    );
    await toggleSet('u1', 0, 0, 0, 90);
    assert.strictEqual(savedFieldsCalls.length, 1);
    assert.strictEqual(savedFieldsCalls[0].weight, 82.5, 'virgüllü kg girişi kaydedilen fields içinde 82.5 olarak gelmeli');
    assert.strictEqual(savedFieldsCalls[0].done, true);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
