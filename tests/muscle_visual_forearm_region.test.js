// Birim testi: "Çalışan Kaslar" modalı (showMuscleVisual) - kullanıcı
// bildirimi: "forearm" etiketli bir hareket (ör. Hammer Curl'ün ikincil
// kası, ya da Reverse Curl/Farmer's Carry gibi salt ön kol hareketleri)
// "Kol" bölgesine değil, ayrı bir "Diğer" kartına "forearm" (çevrilmemiş,
// ham etiket) olarak düşüyordu. Kök sebep: showMuscleVisual içindeki
// REGION_MAP'te forearm hiç yoktu (biceps/triceps'in aksine), ISOLATE_LABEL'de
// de Türkçe karşılığı yoktu - oysa dashMuscleRegion (bkz. gym_tracker.html)
// ve "Kol" filtre butonunun kendi tag listesi (tags:['biceps','triceps',
// 'forearm']) forearm'ı zaten "Kol" sayıyordu, showMuscleVisual bu ikisiyle
// TUTARSIZDI.
//
// Çalıştırmak için: node tests/muscle_visual_forearm_region.test.js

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
function extractConst(name) {
  const marker = 'const ' + name + '=';
  let idx = src.indexOf(marker);
  let i;
  if (idx !== -1) { i = idx + marker.length; }
  else {
    const marker2 = 'const ' + name + ' = ';
    idx = src.indexOf(marker2);
    if (idx === -1) throw new Error('const not found: ' + name);
    i = idx + marker2.length;
  }
  const open = src[i];
  const close = open === '[' ? ']' : open === '{' ? '}' : (() => { throw new Error('unexpected opener for ' + name); })();
  const end = scanBalanced(src, i, open, close);
  return src.slice(idx, end);
}

const parts = [
  extractConst('EXDB_TAG_TO_GROUP'),
  extractConst('BODY_MUSCLE_PATHS'), extractConst('BODY_DETAIL_PATHS'), extractConst('MUSCLE_HEAT_COLORS'), "const BODY_HEAD_PATH='M1 1',BODY_OUTLINE_PATH='M1 1';",
  extractFunction('escapeHtml'), extractFunction('withTraps'), extractFunction('mirrorBodyPath'), extractFunction('bothSides'),
  extractFunction('muscleHeatLevel'), extractFunction('muscleHeatColors'),
  extractFunction('bodySvg'),
  extractFunction('muscleVolumeColor'),
  extractFunction('muscleVolumeLabel'),
  extractFunction('dailyMuscleVolumeColor'),
  extractFunction('dailyMuscleVolumeLabel'),
  extractFunction('showMuscleVisual'),
].join('\n');

function makeFakeDoc() {
  const modal = { id: '', innerHTML: '', style: {}, remove: () => {} };
  return {
    getElementById: () => null,
    createElement: () => modal,
    body: { appendChild: () => {} },
    _modal: modal,
  };
}

function run(doc) {
  const factory = new Function('document', parts + '\nreturn showMuscleVisual;');
  return factory(doc);
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== showMuscleVisual (Günlük mod): forearm "Kol" bölgesine girer, "Diğer"e düşmez ==');

test('biceps + forearm aynı günde çalışınca TEK "Kol" kartında birleşir (ayrı bir "Diğer" kartı OLUŞMAZ)', () => {
  const doc = makeFakeDoc();
  const showMuscleVisual = run(doc);
  const muscleSets = { biceps: 6, forearm: 2 };
  const muscleExercises = {
    biceps: new Map([['Hammer Curl', 6]]),
    forearm: new Map([["Farmer's Carry", 2]]),
  };
  showMuscleVisual(['biceps', 'forearm'], muscleSets, muscleExercises, 'day', null);
  const html = doc._modal.innerHTML;
  assert.ok(html.includes('>Kol<'), '"Kol" kartı olmalı');
  assert.ok(!html.includes('>Diğer<'), 'ayrı bir "Diğer" kartı OLUŞMAMALI');
  assert.ok(html.includes('8 set'), 'Kol kartı biceps(6)+forearm(2) toplamı 8 set göstermeli');
});

test('SADECE forearm çalışılan bir günde de "Diğer" değil "Kol" kartı çıkar', () => {
  const doc = makeFakeDoc();
  const showMuscleVisual = run(doc);
  const muscleSets = { forearm: 3 };
  const muscleExercises = { forearm: new Map([['Wrist Curl', 3]]) };
  showMuscleVisual(['forearm'], muscleSets, muscleExercises, 'day', null);
  const html = doc._modal.innerHTML;
  assert.ok(html.includes('>Kol<'));
  assert.ok(!html.includes('>Diğer<'));
});

console.log('== showMuscleVisual (Haftalık mod): forearm satırının alt-etiketi "forearm" (ham) değil "Ön Kol"+"Kol" olur ==');

test('haftalık modda forearm satırının alt başlığı "Kol" bölgesini gösterir, izole etiketi "Ön Kol" olur (ham "forearm" DEĞİL)', () => {
  const doc = makeFakeDoc();
  const showMuscleVisual = run(doc);
  const muscleSets = { forearm: 4 };
  const muscleExercises = { forearm: new Map([['Reverse Curl', 4]]) };
  showMuscleVisual(['forearm'], muscleSets, muscleExercises, 'week', null);
  const html = doc._modal.innerHTML;
  assert.ok(html.includes('>Ön Kol<'), 'izole kas etiketi "Ön Kol" olmalı, ham "forearm" sızmamalı');
  assert.ok(html.includes('>Kol<'), 'alt başlıkta bölge "Kol" olmalı');
  assert.ok(!html.includes('>forearm<'), 'çevrilmemiş ham etiket ASLA görünmemeli');
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
