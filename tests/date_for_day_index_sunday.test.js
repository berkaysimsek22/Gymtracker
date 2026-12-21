// Birim testi: Kullanıcı şikayeti - "Yanlış güne tik atmış gibi" (haftalık
// gridde bir günün tamamlanma işareti beklenenden farklı bir hücrede
// görünüyordu).
//
// Kök sebep: dateForDayIndex(di) (prog[]/day_overrides/session_logs gibi
// HER ŞEYİN "di indeksi -> gerçek takvim tarihi" çevirisi için kullandığı
// merkezi yardımcı), "(di+1)%7 - bugünün getDay()'i" ile BUGÜNE GÖRECELİ
// hesaplanıyordu. Bu, Pazar (di=6) için - bugün Pazar'ın KENDİSİ DEĞİLSE -
// hep GERİYE (bir ÖNCEKİ haftanın Pazar'ına) sapıyordu: "Bu Günü Taşı",
// day_overrides, session_logs.logged_at gibi BUNU KULLANAN her şey (günü
// tamamlama, override kaydetme) Pazar günü için, bugün Pazar olmayan her
// günde YANLIŞ takvim tarihine yazıyordu/okuyordu.
//
// Aynı sınıf bug renderWeekGrid'in hücre tarihi hesabı için daha önce
// düzeltilmişti (bkz. tests/week_grid_monday_start.test.js) - dateForDayIndex
// o düzeltmeden kaçmıştı; bu test onu da AYNI (weekStartDisplay/monday + i
// gün) mantığa göre doğruluyor.
//
// Çalıştırmak için: node tests/date_for_day_index_sunday.test.js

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

const code = extractFunction('dateForDayIndex');

function run(fixedISO) {
  const factory = new Function('Date', code + '\nreturn dateForDayIndex;');
  return factory(makeFixedDateClass(fixedISO));
}

function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

// Pazartesi 2024-01-15 -> bu haftanin Pazartesi'si kendisi, Pazar'i 2024-01-21.
test('bugün Pazartesi iken di=6 (Pazar) BU HAFTANIN Pazar\'ını (21 Ocak) döner, bir ÖNCEKİ haftanın Pazar\'ını (14 Ocak) DEĞİL', () => {
  const dateForDayIndex = run('2024-01-15T09:00:00');
  assert.strictEqual(ymd(dateForDayIndex(6)), '2024-01-21');
});

test('bugün Çarşamba iken di=6 (Pazar) YİNE bu haftanın Pazar\'ını (21 Ocak) döner', () => {
  const dateForDayIndex = run('2024-01-17T09:00:00'); // Carsamba
  assert.strictEqual(ymd(dateForDayIndex(6)), '2024-01-21');
});

test('bugün Cumartesi iken di=6 (Pazar) YİNE bu haftanın Pazar\'ını (21 Ocak) döner', () => {
  const dateForDayIndex = run('2024-01-20T09:00:00'); // Cumartesi
  assert.strictEqual(ymd(dateForDayIndex(6)), '2024-01-21');
});

test('bugün Pazar iken (regresyon) di=6 kendi gününü (bugünü) döner', () => {
  const dateForDayIndex = run('2024-01-21T09:00:00'); // Pazar
  assert.strictEqual(ymd(dateForDayIndex(6)), '2024-01-21');
});

test('di=0 (Pazartesi), bugün ne olursa olsun bu haftanın Pazartesi\'sini (15 Ocak) döner', () => {
  ['2024-01-15T09:00:00', '2024-01-17T09:00:00', '2024-01-20T09:00:00'].forEach(iso => {
    const dateForDayIndex = run(iso);
    assert.strictEqual(ymd(dateForDayIndex(0)), '2024-01-15', 'fixedISO=' + iso);
  });
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
