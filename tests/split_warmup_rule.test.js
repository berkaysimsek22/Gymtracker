// Birim testi: "Split bağımsız, hangi hazır programı seçersen seç ısınma
// seti olsun - ama takip eden hareket AYNI kas grubuysa ısınma koyma"
// isteği. 10 hazır splitte (upper_lower ve berkay_split HARİÇ - onlarda
// warmup zaten vardı, bu PR'da dokunulmadı) her 'full' günün hareket
// sırası taranıyor: bir hareketin birincil kas grubu, bir ÖNCEKİ (aynı
// günde, abs/grip bitirici hareketler hariç tutularak) hareketin birincil
// kas grubundan FARKLIYSA ısınma seti (_woWarm) olmalı, AYNIYSA olmamalı
// (_woEx kalmalı).
//
// Çalıştırmak için: node tests/split_warmup_rule.test.js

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
  const marker = 'const ' + name + ' = ';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('const not found: ' + name);
  const i = idx + marker.length;
  const open = src[i];
  const close = open === '[' ? ']' : open === '{' ? '}' : (() => { throw new Error('unexpected opener for ' + name); })();
  const end = scanBalanced(src, i, open, close);
  return src.slice(idx, end);
}

const parts = [
  extractFunction('_woEx'),
  extractFunction('_woExDetailed'),
  extractFunction('_woWarm'),
  extractConst('POPULAR_SPLITS'),
].join('\n');
const sandbox = {};
new Function('exports', parts + '\nexports.POPULAR_SPLITS = POPULAR_SPLITS;')(sandbox);
const { POPULAR_SPLITS } = sandbox;

// Script'teki (add_warmups.js) AYNI eşleme - ilerideki bir düzenlemenin
// kuralı bozup bozmadığını bağımsızca doğrulamak için burada da tutuluyor.
function categoryOf(muscleStr) {
  const first = muscleStr.split(/[·(]/)[0].trim().toLowerCase();
  if (/göğüs|pectoral|chest/.test(first)) return 'chest';
  if (/trapez|traps/.test(first)) return 'traps';
  if (/sırt|latissimus|rhomboid|mid back|^lat$/.test(first)) return 'back';
  if (/omuz|deltoid|delt/.test(first)) return 'shoulder';
  if (/biceps/.test(first)) return 'biceps';
  if (/triceps/.test(first)) return 'triceps';
  if (/brachialis|ön kol|forearm|brachioradialis/.test(first)) return 'forearm';
  if (/quad/.test(first)) return 'quad';
  if (/hamstring/.test(first)) return 'hamstring';
  if (/glute/.test(first)) return 'glute';
  if (/baldır|calf|gastrocnemius|soleus/.test(first)) return 'calf';
  if (/karın|abs|core/.test(first)) return 'abs';
  return 'other:' + first;
}
const EXCLUDE_NAMES = new Set(['Plank', 'Cable Crunch', 'Hanging Leg Raise', 'Wrist Roller']);
const TARGET_IDS = ['full_body', 'ppl_x2', 'bro_split', 'arnold', 'phul', 'phat', '531', 'texas', 'starting_strength', 'upper_focus_ppl'];

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

console.log('== Split bağımsız ısınma kuralı (10 hazır split, upper_lower/berkay_split hariç) ==');

TARGET_IDS.forEach(splitId => {
  const split = POPULAR_SPLITS.find(s => s.id === splitId);
  test(`"${splitId}" split bulunur ve en az 1 antrenman günü vardır`, () => {
    assert.ok(split, 'split bulunamadı');
    assert.ok(split.schedule.some(d => d.type === 'full'));
  });

  split.schedule.filter(d => d.type === 'full').forEach(day => {
    test(`[${splitId}] "${day.name}" (${day.day}): ısınma kuralı doğru uygulanmış`, () => {
      let lastCat = null;
      day.exercises.forEach((ex, i) => {
        if (EXCLUDE_NAMES.has(ex.name)) {
          // Dinlenme/grip-bitirici hareketler ısınma almaz (warmup alanı false ya da
          // hiç yoksa - _woEx ile kurulduğu için - ikisi de kabul) VE kas zincirini bozmaz.
          assert.ok(!ex.warmup, `${ex.name} hiç ısınma almamalı`);
          return;
        }
        const cat = categoryOf(ex.muscle);
        const expectWarmup = lastCat === null || cat !== lastCat;
        assert.strictEqual(
          !!ex.warmup, expectWarmup,
          `[${splitId}/${day.name}] "${ex.name}" (kas: ${cat}, önceki: ${lastCat}) için warmup=${!!ex.warmup} beklenen=${expectWarmup}`
        );
        lastCat = cat;
      });
    });
  });
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
