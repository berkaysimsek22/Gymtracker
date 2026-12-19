// Birim testi: "AI personal trainer coach" özelliğinin ilk adımı - Beslenme
// ekranında, o güne ait mevcut kalan kalori/protein verisini yorumlayıp tek
// satırlık bir "şu an ne yapmalıyım" kartı gösteren coachGetNutritionLine saf
// fonksiyonu.
//
// Not: Bu özellik YENİ bir coachState/coach_actions veri modeli EKLEMİYOR -
// zaten var olan Beslenme hedefleri/kayıtlarını (loadNutrition) sarıyor.
// coachGetNutritionLine DOM/Supabase'e dokunmuyor - sadece {remainingKcal,
// remainingProtein} alıp bir karar objesi döndürüyor, bu yüzden burada gerçek
// fonksiyon dosyadan çıkarılıp mock girdilerle test edilebiliyor.
//
// Çalıştırmak için: node tests/coach_nutrition_line.test.js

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

const code = extractFunction('coachGetNutritionLine') + '\nmodule.exports = { coachGetNutritionLine };';
const modPath = path.join(__dirname, '_tmp_coach_nutrition_line.js');
fs.writeFileSync(modPath, code);
const { coachGetNutritionLine } = require(modPath);
fs.unlinkSync(modPath);

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

test('kalori hedefi aşılmışsa (remainingKcal<=0) over_budget döner', () => {
  const r = coachGetNutritionLine({ remainingKcal: -120, remainingProtein: 10 });
  assert.strictEqual(r.type, 'over_budget');
  assert.ok(r.body.includes('120'));
});

test('kalori tam hedefteyse (remainingKcal===0) de over_budget sayılır', () => {
  const r = coachGetNutritionLine({ remainingKcal: 0, remainingProtein: 0 });
  assert.strictEqual(r.type, 'over_budget');
});

test('kalori bütçesi kaldıysa ama protein belirgin eksikse protein_focus döner', () => {
  const r = coachGetNutritionLine({ remainingKcal: 600, remainingProtein: 40 });
  assert.strictEqual(r.type, 'protein_focus');
  assert.ok(r.body.includes('40'));
  assert.ok(r.body.includes('600'));
});

test('kalori ve protein ikisi de hedefe yakınsa on_track döner', () => {
  const r = coachGetNutritionLine({ remainingKcal: 300, remainingProtein: 5 });
  assert.strictEqual(r.type, 'on_track');
  assert.ok(r.body.includes('300'));
});

test('protein zaten hedefi geçmişse (negatif remainingProtein) on_track sayılır', () => {
  const r = coachGetNutritionLine({ remainingKcal: 200, remainingProtein: -20 });
  assert.strictEqual(r.type, 'on_track');
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
