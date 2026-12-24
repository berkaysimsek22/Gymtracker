// Birim testi: Antrenman sekmesinde uzun egzersiz adları (ör. "Chest
// Supported Row", "Seated DB Shoulder Press") + yapılandırılmış set
// metinleri (ör. "10,10,8,8×4") tek satırda sıkışınca isim metni
// ikon/buton grubuyla ÇAKIŞIYORDU (hepsi aynı flex satırında, dar ekranda
// isim 2-3 satıra sarıyor, butonlar üstüne biniyordu - "çöp kutusu
// yazıları taşırmış" şikayeti). Başlık artık iki satır: üst satır
// rozet+isim+ok, alt satır pil/butonlar - böylece isim ne kadar uzun
// olursa olsun butonlarla asla çakışmaz.
//
// Çalıştırmak için: node tests/ex_card_header_layout.test.js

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
  return { createElement: () => ({ className: '', id: '', innerHTML: '' }) };
}

function buildCard(ex) {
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
    false,
    () => true,
    (m) => m,
    () => null,
    makeFakeDoc()
  );
  return buildExCard(ex, 0, 5, null);
}

console.log('== buildExCard - başlık iki satıra bölündü (isim/butonlar çakışmasın) ==');

test('CSS: .ex-header artık dikey (column) yönlü, .ex-header-top ve .ex-header-actions ayrı satırlar', () => {
  assert.ok(/\.ex-header\{[^}]*flex-direction:column/.test(src), '.ex-header column yönlü olmalı');
  assert.ok(src.includes('.ex-header-top{'), '.ex-header-top kuralı eksik');
  assert.ok(src.includes('.ex-header-actions{'), '.ex-header-actions kuralı eksik');
});

test('markup: rozet+isim+ok ".ex-header-top" içinde, pil/ikon butonları ".ex-header-actions" içinde', () => {
  const ex = { name: 'Chest Supported Row', muscle: 'Sırt', sets: 4, reps: '10,10,8,8', restSec: 90 };
  const card = buildCard(ex);
  const topStart = card.innerHTML.indexOf('ex-header-top');
  const actionsStart = card.innerHTML.indexOf('ex-header-actions');
  const nameIdx = card.innerHTML.indexOf('ex-name-display');
  const metaIdx = card.innerHTML.indexOf('ex-meta');
  const delIdx = card.innerHTML.indexOf('delEx(0,5)');
  assert.ok(topStart !== -1 && actionsStart !== -1, 'her iki sarmalayıcı da bulunmalı');
  assert.ok(topStart < nameIdx && nameIdx < actionsStart, 'isim ex-header-top İÇİNDE, ex-header-actions\'tan ÖNCE olmalı');
  assert.ok(actionsStart < metaIdx && actionsStart < delIdx, 'meta pilleri ve sil butonu ex-header-actions İÇİNDE olmalı');
});

test('uzun isimli bir hareket için de aynı yapı korunur (ör. "Seated DB Shoulder Press")', () => {
  const ex = { name: 'Seated DB Shoulder Press', muscle: 'Omuz', sets: 4, reps: '10-12', restSec: 90 };
  const card = buildCard(ex);
  assert.ok(card.innerHTML.includes('ex-header-top'));
  assert.ok(card.innerHTML.includes('ex-header-actions'));
  assert.ok(card.innerHTML.includes(ex.name));
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
