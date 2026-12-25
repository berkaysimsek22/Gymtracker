// Birim testi: Kullanıcı şikayeti - "− Son Seti Sil" butonuna basıyor, onay
// veriyor, ekran yeniden çiziliyor ama set sayısı değişmiyormuş gibi
// görünüyor ("sayfayı yeniliyor ve silmiyor").
//
// Kök sebep: buildExCard'taki "+ Set Ekle"/"− Son Seti Sil"/"🗑 Egzersizi
// Sil" düğmeleri SADECE canEdit()'e bakıyordu - renderDayContent'in
// editArea için kasıtlı olarak kullandığı canEditHere (= canEdit() &&
// !isOverride) KURALINA uymuyordu. Bugüne özel (override) bir günde bu
// düğmelere tıklamak activeProgram()[di]'yi (BASE program - o günün HER
// HAFTA tekrarlanan hali) sessizce mutasyona uğratıyordu, ama EKRANDA
// override gösterildiği için (renderDayContent: day = isOverride ?
// dayOverride.day_data : prog[di]) hiçbir değişiklik görünmüyordu -
// kullanıcıya "tıkladım, hiçbir şey olmadı" izlenimi veriyordu.
//
// Düzeltme: buildExCard artık isOverride parametresi alıyor,
// canEditStruct = canEdit() && !isOverride ile bu üç düğme (ve editArea)
// override günlerinde gösterilmiyor.
//
// Çalıştırmak için: node tests/ex_card_override_struct_edit.test.js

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
  extractFunction('dashMuscleRegion'),
  extractFunction('buildExCard'),
].join('\n');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function makeBuildExCard({ editMode, canEditVal }) {
  const elements = {};
  const fakeDoc = {
    createElement: () => ({
      set className(v) {}, set id(v) {},
      set innerHTML(v) { this._html = v; }, get innerHTML() { return this._html; },
    }),
  };
  const factory = new Function(
    'document', 'activeProfile', 'setCache', 'activeProgram', 'canEdit', 'editMode', 'weekOffset', 'curDayOffset', 'findExerciseGif',
    parts + '\nreturn buildExCard;'
  );
  return factory(
    fakeDoc,
    () => ({ id: 'u1' }),
    {},
    () => ([{ exercises: [{ name: 'X', sets: 3, reps: '10', muscle: 'Göğüs', restSec: 90 }] }]),
    () => canEditVal,
    editMode,
    0,
    0,
    () => null
  );
}

const ex = { name: 'Chin-Up', sets: 3, reps: '10,8,5', muscle: 'Sırt', restSec: 90 };

test('override YOK, düzenleme yetkisi var -> "− Son Seti Sil" / "+ Set Ekle" GÖRÜNÜR', () => {
  const buildExCard = makeBuildExCard({ editMode: false, canEditVal: true });
  const card = buildExCard(ex, 0, 0, null, false);
  assert.ok(card.innerHTML.includes('removeSetFromEx'), 'override yokken "− Son Seti Sil" görünmeli');
  assert.ok(card.innerHTML.includes('addSetToEx'), 'override yokken "+ Set Ekle" görünmeli');
});

test('BUGÜNE ÖZEL (override) günde "− Son Seti Sil" / "+ Set Ekle" GÖRÜNMEZ (BASE programı sessizce bozmasın diye)', () => {
  const buildExCard = makeBuildExCard({ editMode: false, canEditVal: true });
  const card = buildExCard(ex, 0, 0, null, true);
  assert.ok(!card.innerHTML.includes('removeSetFromEx'), 'override günde "− Son Seti Sil" GÖRÜNMEMELİ');
  assert.ok(!card.innerHTML.includes('addSetToEx'), 'override günde "+ Set Ekle" GÖRÜNMEMELİ');
});

test('BUGÜNE ÖZEL günde "🗑 Egzersizi Sil" (üst köşe) de GÖRÜNMEZ', () => {
  const buildExCard = makeBuildExCard({ editMode: false, canEditVal: true });
  const card = buildExCard(ex, 0, 0, null, true);
  assert.ok(!card.innerHTML.includes("delEx(0,0)"), 'override günde egzersiz silme düğmesi GÖRÜNMEMELİ');
});

test('editMode GLOBAL olarak true kalmışken (başka günden geçişte sıfırlanmadıysa) bile override günde editArea GÖRÜNMEZ', () => {
  // selDW ile gün değiştirince editMode sıfırlanmıyor - bu senaryoyu simüle eder.
  const buildExCard = makeBuildExCard({ editMode: true, canEditVal: true });
  const card = buildExCard(ex, 0, 0, null, true);
  assert.ok(!card.innerHTML.includes('ex-edit-area'), 'override günde, editMode açık kalmış olsa bile düzenleme alanı GÖRÜNMEMELİ');
});

test('override YOK ve editMode true ise editArea (ad/kas/set/tekrar/dinlenme düzenleme) GÖRÜNÜR (regresyon yok)', () => {
  const buildExCard = makeBuildExCard({ editMode: true, canEditVal: true });
  const card = buildExCard(ex, 0, 0, null, false);
  assert.ok(card.innerHTML.includes('ex-edit-area'), 'override yokken editMode açıksa düzenleme alanı görünmeli');
});

test('düzenleme yetkisi yoksa (canEdit()=false) override durumundan bağımsız hiçbiri görünmez', () => {
  const buildExCard = makeBuildExCard({ editMode: false, canEditVal: false });
  const card = buildExCard(ex, 0, 0, null, false);
  assert.ok(!card.innerHTML.includes('removeSetFromEx'));
  assert.ok(!card.innerHTML.includes("delEx(0,0)"));
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
