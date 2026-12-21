// Birim testi: Kullanıcı şikayeti - "Elle tamamladım tek tek hala güne tik
// atmadı" (haftalık gridde "Geçen Hafta" görüntülenirken bir güne tıklayıp
// o günün antrenmanını tamamlamak, GEÇMİŞ haftanın o gününü değil, HER ZAMAN
// bu haftanın aynı gününü işaretliyordu).
//
// Kök sebep: selDW(i) (haftalık griddeki bir güne tıklama) sadece curDay'i
// (0-6 hafta-içi-gün indeksi) güncelliyordu, hangi HAFTADAN (weekOffset)
// tıklandığını hiç saklamıyordu. dateForDayIndex(di) de her zaman offset=0
// (bu hafta) varsayıyordu - "Geçen Hafta" gridinden SAT'a tıklayıp
// tamamlayınca, finishDay/session_logs kaydı bu haftanın Cumartesi'sine
// yazılıyordu, geçmiş haftanın gridi hiç değişmemiş gibi kalıyordu.
//
// Fix: yeni bir curDayOffset globali, selDW ile acilan gunun o anki
// weekOffset'ini hatirliyor; dateForDayIndex(di, offset) artik offset
// parametresi aliyor; tamamlama/okuma zincirindeki (finishDay,
// isDayDoneThisWeek, confirmUnfinishDay, showWorkoutCompleteModal,
// findExtraWorkoutLogForDay, finishAmrapDay, saveExtraWorkout) her
// dateForDayIndex(di) cagrisi artik dateForDayIndex(di, curDayOffset)
// kullaniyor.
//
// Çalıştırmak için: node tests/day_offset_completion.test.js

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

function makeFixedDateClass(fixedISO) {
  return class FixedDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(fixedISO);
      else super(...args);
    }
  };
}

function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

// ── dateForDayIndex(di, offset) ──
const dfdiCode = extractFunction('dateForDayIndex');
function runDfdi(fixedISO) {
  const factory = new Function('Date', dfdiCode + '\nreturn dateForDayIndex;');
  return factory(makeFixedDateClass(fixedISO));
}

test('bugün Pazartesi (2024-01-15) iken offset=-1 ile di=5 (Cumartesi) GEÇEN haftanın Cumartesi\'sini (13 Ocak) döner', () => {
  const dateForDayIndex = runDfdi('2024-01-15T09:00:00');
  assert.strictEqual(ymd(dateForDayIndex(5, -1)), '2024-01-13');
});

test('offset verilmezse (varsayılan 0) eski davranış korunur: di=5 bu haftanın Cumartesi\'si (20 Ocak)', () => {
  const dateForDayIndex = runDfdi('2024-01-15T09:00:00');
  assert.strictEqual(ymd(dateForDayIndex(5)), '2024-01-20');
});

test('offset=+1 ile di=0 (Pazartesi) GELECEK haftanın Pazartesi\'sini (22 Ocak) döner', () => {
  const dateForDayIndex = runDfdi('2024-01-15T09:00:00');
  assert.strictEqual(ymd(dateForDayIndex(0, 1)), '2024-01-22');
});

test('offset=-1 ile di=6 (Pazar) hafta ortasında bir günden bakılsa da GEÇEN haftanın Pazar\'ını (14 Ocak) döner', () => {
  const dateForDayIndex = runDfdi('2024-01-17T09:00:00'); // Çarşamba
  assert.strictEqual(ymd(dateForDayIndex(6, -1)), '2024-01-14');
});

// ── Kaynak metin doğrulamaları: curDayOffset'in doğru yerlerde kullanıldığı ──
// (finishDay/toggleSet gibi fonksiyonlar DOM/Supabase'e çok bağımlı olduğu
// için tam extraction yerine, week_grid_past_week_completion.test.js'teki
// yaklaşımla kaynak metin üzerinden doğrulanıyor.)

test('selDW tıklanan hücrenin o anki weekOffset\'ini curDayOffset\'e kopyalar', () => {
  const m = src.match(/function selDW\(i\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'selDW bulunamadı');
  assert.ok(/curDayOffset\s*=\s*weekOffset/.test(m[0]), 'selDW içinde curDayOffset=weekOffset atamasi yok');
});

test('selDay (gün sekmeleri) curDayOffset\'i 0\'a (bu hafta) sıfırlar', () => {
  const m = src.match(/async function selDay\(i\)\{[^\n]*\}/);
  assert.ok(m, 'selDay bulunamadı');
  assert.ok(/curDayOffset\s*=\s*0/.test(m[0]), 'selDay içinde curDayOffset=0 sıfırlaması yok');
});

test('finishDay, session_logs.logged_at için dateForDayIndex(di, curDayOffset) kullanır', () => {
  const fn = extractFunction('finishDay');
  assert.ok(/dateForDayIndex\(di,\s*curDayOffset\)/.test(fn), 'finishDay dateForDayIndex çağrısında curDayOffset geçmiyor');
});

test('isDayDoneThisWeek, hedef tarihi curDayOffset ile hesaplar', () => {
  const fn = extractFunction('isDayDoneThisWeek');
  assert.ok(/dateForDayIndex\(di,\s*curDayOffset\)/.test(fn), 'isDayDoneThisWeek curDayOffset kullanmıyor');
});

test('confirmUnfinishDay, hedef tarihi curDayOffset ile hesaplar', () => {
  const fn = extractFunction('confirmUnfinishDay');
  assert.ok(/dateForDayIndex\(di,\s*curDayOffset\)/.test(fn), 'confirmUnfinishDay curDayOffset kullanmıyor');
});

test('showWorkoutCompleteModal, gösterilen tarihi curDayOffset ile hesaplar', () => {
  const fn = extractFunction('showWorkoutCompleteModal');
  assert.ok(/dateForDayIndex\(di,\s*curDayOffset\)/.test(fn), 'showWorkoutCompleteModal curDayOffset kullanmıyor');
});

test('finishAmrapDay, session_logs.logged_at için curDayOffset kullanır', () => {
  const fn = extractFunction('finishAmrapDay');
  assert.ok(/dateForDayIndex\(di,\s*curDayOffset\)/.test(fn), 'finishAmrapDay curDayOffset kullanmıyor');
});

test('saveExtraWorkout, logged_at için curDay/curDayOffset kullanır (artık "new Date()" değil)', () => {
  const fn = extractFunction('saveExtraWorkout');
  assert.ok(/dateForDayIndex\(curDay,\s*curDayOffset\)/.test(fn), 'saveExtraWorkout curDay/curDayOffset kullanmıyor');
});

test('buildExCard içindeki "isDone" göstergesi artık weekOffset===curDayOffset karşılaştırır (sabit 0 değil)', () => {
  const fn = extractFunction('buildExCard');
  assert.ok(/weekOffset\s*===\s*curDayOffset\s*&&\s*!!sd\.done/.test(fn), 'buildExCard eski weekOffset===0 kapısını hâlâ kullanıyor');
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
