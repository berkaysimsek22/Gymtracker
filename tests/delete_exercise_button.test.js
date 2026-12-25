// Birim testi: Antrenman sekmesinde bir hareketi genişletince artık "🗑"
// (egzersizi sil) butonu HER ZAMAN görünür (canEdit() yeterli) - eskiden
// sadece gizli "⋯ > Egzersizleri Düzenle" ile açılan editMode açıkken
// görünüyordu, kullanıcı bunu bulamadığı için "egzersizi sil gelmiyor"
// diye bildirdi.
//
// Çalıştırmak için: node tests/delete_exercise_button.test.js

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
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

const parts = [extractFunction('buildExCard')].join('\n');

function makeFakeDoc() {
  return {
    createElement: () => ({ className: '', id: '', innerHTML: '' }),
  };
}

function buildCard({ canEditHere, editMode = false }) {
  const factory = new Function(
    'activeProfile', 'activeProgram', 'setCache', 'weekOffset', 'curDayOffset', 'editMode',
    'canEdit', 'dashMuscleRegion', 'findExerciseGif', 'document',
    parts + '\nreturn buildExCard;'
  );
  const buildExCard = factory(
    () => ({ id: 'u1' }),
    () => ([{ exercises: [{}, {}] }]),
    {},
    0,
    0,
    editMode,
    () => canEditHere,
    (m) => m,
    () => null,
    makeFakeDoc()
  );
  const ex = { name: 'Lateral Raise', muscle: 'Omuz', sets: 3, reps: '12-15' };
  return buildExCard(ex, 0, 5, null);
}

console.log('== buildExCard - egzersiz sil butonu ==');
test('canEdit() true ise, editMode KAPALIYKEN BİLE "🗑" sil butonu görünür', () => {
  const card = buildCard({ canEditHere: true, editMode: false });
  assert.ok(card.innerHTML.includes('delEx(0,5)'), 'delEx çağrısı header\'da bulunamadı');
  assert.ok(card.innerHTML.includes('Egzersizi sil'), 'sil butonunun title\'ı bulunamadı');
});
test('canEdit() false ise (başkasının profilini görüntülüyorsa) sil butonu YOK', () => {
  const card = buildCard({ canEditHere: false, editMode: false });
  assert.ok(!card.innerHTML.includes('delEx(0,5)'), 'canEdit false iken delEx butonu olmamalı');
});
test('editMode AÇIKKEN de sil butonu hâlâ (iki kez, header + edit alanı) görünür', () => {
  const card = buildCard({ canEditHere: true, editMode: true });
  const matches = card.innerHTML.match(/delEx\(0,5\)/g) || [];
  assert.ok(matches.length >= 1, 'editMode açıkken de header\'daki sil butonu kaybolmamalı');
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
