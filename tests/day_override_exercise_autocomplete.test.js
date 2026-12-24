// Birim testi: Kullanıcı şikayeti - "📝 Bu Günü Düzenle" modalında
// (ekran görüntüsünde "GÜN ADI" / "BU GÜNÜ TAŞI" / "EGZERSİZLER" başlıklı
// panel) "+ Egzersiz Ekle" ile eklenen satırın adı kutusu EXERCISE_DB'ye
// karşı hiç öneri göstermiyordu - "Egzersizleri bulmuyor ... kendin
// giriyosun seçsin" - kullanıcı adı TAMAMEN kendi eline yazmak zorundaydı.
// Ana Antrenman ekranındaki "+ Yeni Egzersiz Ekle" formunda zaten var olan
// EXERCISE_DB otomatik-tamamlama burada hiç uygulanmamıştı.
//
// Düzeltme: filterDayOverrideEx(i, query) / selectDayOverrideEx(i, mi) -
// filterExercises/selectExercise ile AYNI EXERCISE_DB eşlemesini, bu
// modalin "egzersiz başına bir satır" yapısına uyarlıyor.
//
// Çalıştırmak için: node tests/day_override_exercise_autocomplete.test.js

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

const code = [
  extractFunction('updateDayOverrideEx'),
  extractFunction('filterDayOverrideEx'),
  extractFunction('selectDayOverrideEx'),
].join('\n') + '\nmodule.exports = { filterDayOverrideEx, selectDayOverrideEx };';

const modPath = path.join(__dirname, '_tmp_day_override_ex_autocomplete.js');

function makeFakeEl() {
  return { style: {}, innerHTML: '', value: '' };
}

function loadWithMocks({ _dayOverrideEdit, EXERCISE_DB, elements }) {
  const header = `
    let _dayOverrideEdit = ${JSON.stringify(_dayOverrideEdit)};
    const EXERCISE_DB = ${JSON.stringify(EXERCISE_DB)};
    const window = {};
    const document = { getElementById: (id) => (${JSON.stringify(Object.keys(elements))}.includes(id) ? global.__elements[id] : null) };
  `;
  global.__elements = elements;
  fs.writeFileSync(modPath, header + code);
  delete require.cache[require.resolve(modPath)];
  const mod = require(modPath);
  return { ...mod, getState: () => global.__state };
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

const EXERCISE_DB = [
  { name: 'Hip Thrust', muscle: 'Glute', sets: 3, reps: '10' },
  { name: 'Romanian Deadlift', muscle: 'Hamstring', sets: 3, reps: '8' },
];

test('bos sorguda oneri kutusu gizli kalir', () => {
  const sugg = makeFakeEl();
  const { filterDayOverrideEx } = loadWithMocks({
    _dayOverrideEdit: { exercises: [{ name: '', sets: 3, reps: '10' }] },
    EXERCISE_DB,
    elements: { 'doexSugg-0': sugg },
  });
  filterDayOverrideEx(0, '');
  assert.strictEqual(sugg.style.display, 'none');
});

test('"hip" yazilinca EXERCISE_DB\'den eslesen oneriler listelenir', () => {
  const sugg = makeFakeEl();
  const { filterDayOverrideEx } = loadWithMocks({
    _dayOverrideEdit: { exercises: [{ name: '', sets: 3, reps: '10' }] },
    EXERCISE_DB,
    elements: { 'doexSugg-0': sugg },
  });
  filterDayOverrideEx(0, 'hip');
  assert.strictEqual(sugg.style.display, 'block');
  assert.ok(sugg.innerHTML.includes('Hip Thrust'), 'Hip Thrust önerisi görünmeli: ' + sugg.innerHTML);
  assert.ok(!sugg.innerHTML.includes('Romanian Deadlift'), 'eşleşmeyen hareket listelenmemeli');
});

test('oneriye tiklaninca (selectDayOverrideEx) satirin adi EXERCISE_DB\'deki tam isimle degisir, kullanicinin yazdigi yarim metinle DEGIL', () => {
  const nameInput = makeFakeEl();
  const sugg = makeFakeEl();
  const { filterDayOverrideEx, selectDayOverrideEx } = loadWithMocks({
    _dayOverrideEdit: { exercises: [{ name: 'hip', sets: 3, reps: '10' }] },
    EXERCISE_DB,
    elements: { 'doexSugg-0': sugg, 'doex-name-0': nameInput },
  });
  filterDayOverrideEx(0, 'hip');
  selectDayOverrideEx(0, 0);
  assert.strictEqual(nameInput.value, 'Hip Thrust');
  assert.strictEqual(sugg.style.display, 'none');
});

try { fs.unlinkSync(modPath); } catch (e) {}

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
