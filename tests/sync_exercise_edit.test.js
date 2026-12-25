// Birim testi: Antrenman ekranında (✏️ Düzenle modu) bir hareketin
// alanlarını (isim/kas/set/tekrar/dinlenme) düzenleyince - kullanıcı
// isteği ("bir hareketi değiştirince sonraki günlere de eklesin, hangi
// günlere diye sorsun") - AYNI hareketin bu haftaki DİĞER günlerdeki
// eşleşmeleri bulunup, varsa "hangi günlere de uygulayayım?" diye
// sorulduğunu, seçilen günlerde AYNI alanın güncellendiğini, isim
// değişikliğinde eşleşmenin ESKİ isme göre yapıldığını doğrular.
//
// Çalıştırmak için: node tests/sync_exercise_edit.test.js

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
  const marker = 'function ' + name + '(';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('function not found: ' + name);
  const parenEnd = scanBalanced(src, idx + marker.length - 1, '(', ')');
  let i = parenEnd;
  while (src[i] !== '{') i++;
  const bodyEnd = scanBalanced(src, i, '{', '}');
  return src.slice(idx, bodyEnd);
}

const parts = [
  extractFunction('normalizeExName'),
  extractFunction('findOtherDaysWithExercise'),
  extractFunction('showSyncExerciseEditModal'),
  extractFunction('confirmSyncExerciseEdit'),
  extractFunction('editExerciseFieldWithSync'),
].join('\n');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function weekProg() {
  return [
    { day: 'Pazartesi', type: 'full', name: 'Gün A', exercises: [{ name: 'Squat', muscle: 'Quad', sets: 4, reps: '8-10', restSec: 120 }] },
    { day: 'Salı', type: 'rest', name: 'Dinlenme', exercises: [] },
    { day: 'Çarşamba', type: 'full', name: 'Gün B', exercises: [{ name: '  squat  ', muscle: 'Quad', sets: 4, reps: '8-10', restSec: 120 }, { name: 'Leg Press', muscle: 'Quad', sets: 3, reps: '10' }] },
    { day: 'Perşembe', type: 'full', name: 'Gün C', exercises: [{ name: 'Hip Thrust', muscle: 'Glute', sets: 3, reps: '10' }] },
    { day: 'Cuma', type: 'full', name: 'Gün D', exercises: [{ name: 'Squat', muscle: 'Quad', sets: 4, reps: '8-10', restSec: 120 }] },
    { day: 'Cumartesi', type: 'rest', name: 'Dinlenme', exercises: [] },
    { day: 'Pazar', type: 'rest', name: 'Dinlenme', exercises: [] },
  ];
}

function makeFakeDoc(checkedDis) {
  const checkboxes = (checkedDis || []).map(v => ({ value: String(v), checked: true }));
  const modal = { remove: () => {} };
  return {
    getElementById: (id) => (id === 'syncExEditModal' ? modal : null),
    createElement: () => ({ style: {}, innerHTML: '', remove: () => {} }),
    body: { appendChild: () => {} },
    querySelectorAll: (sel) => (sel === '#syncExEditList input:checked' ? checkboxes : []),
  };
}

function makeHarness({ checkedDis } = {}) {
  const prog = weekProg();
  const toastCalls = [];
  const saveCalls = [];
  const renderCalls = [];
  const doc = makeFakeDoc(checkedDis !== undefined ? checkedDis : [0, 2, 4]);
  const factory = new Function(
    'document', 'activeProfile', 'activeProgram', 'saveProgram', 'renderDayContent', 'curDay',
    parts + '\nreturn { editExerciseFieldWithSync, findOtherDaysWithExercise, confirmSyncExerciseEdit };'
  );
  const api = factory(
    doc,
    () => ({ id: 'u1' }),
    () => prog,
    (uid) => { saveCalls.push(uid); return Promise.resolve(); },
    (di) => renderCalls.push(di),
    0
  );
  return { ...api, prog, saveCalls, renderCalls };
}

console.log('== findOtherDaysWithExercise: isim bazlı, büyük/küçük harf-boşluk duyarsız ==');

test('"Squat" için Pazartesi (kendisi) hariç, Çarşamba ve Cuma bulunur (Çarşamba\'daki "  squat  " de eşleşir)', () => {
  const h = makeHarness();
  const others = h.findOtherDaysWithExercise(0, 'Squat');
  const dis = others.map(o => o.di).sort();
  assert.deepStrictEqual(dis, [2, 4]);
});

test('eşleşme yoksa (ör. Hip Thrust sadece Perşembe\'de) boş dizi döner', () => {
  const h = makeHarness();
  const others = h.findOtherDaysWithExercise(3, 'Hip Thrust');
  assert.deepStrictEqual(others, []);
});

console.log('== editExerciseFieldWithSync: tek günlük düzenleme + diğer günlere uygulama ==');

test('eşleşme YOKSA (Leg Press tek yerde) modal hiç açılmaz, sadece o gün güncellenir', () => {
  const h = makeHarness();
  h.editExerciseFieldWithSync(2, 1, 'sets', '5');
  assert.strictEqual(h.prog[2].exercises[1].sets, 5);
  // Başka hiçbir günün Leg Press'i yok, modal açılmadığı için saveProgram
  // sadece BİR kere (ilk kaydetme) çağrılmış olmalı.
  assert.deepStrictEqual(h.saveCalls, ['u1']);
});

test('"sets" değişince: seçilen günlerdeki AYNI hareket de aynı yeni set sayısını alır', () => {
  const h = makeHarness({ checkedDis: [2, 4] }); // Çarşamba ve Cuma seçili, Pazartesi'nin kendisi listede yok
  h.editExerciseFieldWithSync(0, 0, 'sets', '6');
  h.confirmSyncExerciseEdit(); // kullanıcı "Uygula" butonuna bastı
  assert.strictEqual(h.prog[0].exercises[0].sets, 6, 'düzenlenen günün kendisi güncellenmeli');
  assert.strictEqual(h.prog[2].exercises[0].sets, 6, 'Çarşamba\'daki Squat da güncellenmeli');
  assert.strictEqual(h.prog[4].exercises[0].sets, 6, 'Cuma\'daki Squat da güncellenmeli');
  assert.strictEqual(h.prog[2].exercises[1].sets, 3, 'Leg Press (farklı hareket) ETKİLENMEMELİ');
  // ilk kaydetme + senkron sonrası ikinci kaydetme
  assert.deepStrictEqual(h.saveCalls, ['u1', 'u1']);
});

test('sadece BAZI günler seçilirse (ör. sadece Çarşamba), seçilmeyenler (Cuma) değişmez', () => {
  const h = makeHarness({ checkedDis: [2] });
  h.editExerciseFieldWithSync(0, 0, 'reps', '12-10-8');
  h.confirmSyncExerciseEdit();
  assert.strictEqual(h.prog[2].exercises[0].reps, '12-10-8');
  assert.strictEqual(h.prog[4].exercises[0].reps, '8-10', 'Cuma seçilmediği için eski haliyle kalmalı');
});

test('"name" değişince: eşleşme ESKİ isme göre yapılır, seçilen günlerdeki hareket de YENİ ismi alır', () => {
  const h = makeHarness({ checkedDis: [2, 4] });
  h.editExerciseFieldWithSync(0, 0, 'name', 'Front Squat');
  h.confirmSyncExerciseEdit();
  assert.strictEqual(h.prog[0].exercises[0].name, 'Front Squat');
  assert.strictEqual(h.prog[2].exercises[0].name, 'Front Squat', 'Çarşamba\'daki eski "squat" da yeni isme güncellenmeli');
  assert.strictEqual(h.prog[4].exercises[0].name, 'Front Squat');
});

test('"Sadece Bu Gün" (hiçbir checkbox seçilmemiş) seçilirse sadece düzenlenen gün değişir', () => {
  const h = makeHarness({ checkedDis: [] });
  h.editExerciseFieldWithSync(0, 0, 'sets', '7');
  assert.strictEqual(h.prog[0].exercises[0].sets, 7);
  assert.strictEqual(h.prog[2].exercises[0].sets, 4, 'hiçbir gün seçilmediyse Çarşamba etkilenmemeli');
  assert.strictEqual(h.prog[4].exercises[0].sets, 4, 'hiçbir gün seçilmediyse Cuma etkilenmemeli');
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
