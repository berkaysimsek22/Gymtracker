// Birim testi: Kullanıcı isteği - "haftayı pazartesi pazar yap pazar
// cumartesi olmasın" (haftalık grid Pazar ile başlayıp Cumartesi'yle
// bitmesin, Pazartesi'den başlasın) + "günler hala ✓ olmadı" (bazı günler
// hâlâ yanlış tamamlanma durumu gösteriyordu).
//
// Kök sebep (iki sorun da AYNI köke bağlıydı): renderWeekGrid'in
// `days = ['Sun','Mon',...,'Sat']` dizisi Pazar'ı Pazartesi'den ÖNCE
// gösteriyordu (prog[]'un Pazartesi-indeksli olmasına rağmen), ve her
// hücrenin GERÇEK takvim tarihi "i - bugünün getDay()'i" ile BUGÜNE GÖRECELİ
// hesaplanıyordu. Bu iki şey birleşince, dizinin ilk hücresi olan "Pazar"
// sütunu hep YANLIŞ takvim gününe (bu haftanın değil, bir ÖNCEKİ haftanın
// Pazar'ına) eşleniyordu - o hücrenin tamamlanma/override durumu hep yanlış
// çıkıyordu. Ayrıca "bugün" vurgusu (today-d) sütun KONUMUNA göre
// kontrol ediliyordu, bu da "Geçen Hafta" gibi başka bir hafta
// görüntülenirken de yanlışlıkla bir hücreyi turuncu ("bugün") gösteriyordu.
//
// Düzeltme: days artık Pazartesi'den başlıyor (prog[] ile birebir aynı
// sıra), her hücrenin tarihi DOĞRUDAN weekStartDisplay (bu haftanın
// Pazartesi'si) + i gün olarak hesaplanıyor, "bugün" vurgusu da sütun
// konumu yerine hücrenin GERÇEK takvim tarihinin bugüne eşit olup
// olmadığına bakıyor.
//
// Çalıştırmak için: node tests/week_grid_monday_start.test.js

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

function makeFixedDateClass(fixedISO) {
  return class FixedDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(fixedISO);
      else super(...args);
    }
  };
}

const parts = [extractFunction('localDateStr'), extractFunction('renderWeekGrid')].join('\n');

function renderGrid({ fixedISO, offsetValue, progDays, sessionLogs, curDayVal }) {
  const elements = {};
  ['weekGrid', 'weekGridWO', 'weekLabel', 'weekLabelWO'].forEach(id => { elements[id] = { innerHTML: '', textContent: '' }; });
  const doc = { getElementById: (id) => elements[id] || null };
  const header = `let weekOffset = ${offsetValue};
    let dayOverrideCache = {};
    let sessionCache = ${JSON.stringify(sessionLogs || [])};
    let weekSessionCacheExtra = {};
    let curDay = ${curDayVal || 0};
    let editMode = false;
    function todayStr(){ return localDateStr(); }
  `;
  const factory = new Function(
    'Date', 'document', 'activeProfile', 'programForDate', 'canEdit', 'ensureWeekSessionsLoaded',
    header + parts + '\nreturn renderWeekGrid;'
  );
  const renderWeekGrid = factory(
    makeFixedDateClass(fixedISO), doc,
    () => ({ id: 'u1' }),
    () => progDays,
    () => true,
    () => {}
  );
  renderWeekGrid();
  const html = elements.weekGrid.innerHTML;
  // "<div class=\"wday" hem disaridaki hucre div'inde hem ic ice gecen
  // "wday-dot"/"wday-name"/"wday-lbl" div'lerinde de gectigi icin bununla
  // bolmek hucreleri DOGRU ayirmiyordu - her hucrede SADECE BIR KERE gecen
  // 'onclick="selDW(' ile bolunuyor.
  const cells = html.split('onclick="selDW(').slice(1); // iterasyon sirasiyla (Pzt..Paz)
  return { html, cells };
}

const fullDay = (name) => ({ type: 'full', name, exercises: [{ name: 'X', sets: 1, reps: '10' }] });
const restDay = { type: 'rest', name: 'Dinlenme' };
const progMonSun = [fullDay('Full'), restDay, fullDay('Full'), restDay, fullDay('Full'), restDay, fullDay('Full')]; // Mon..Sun

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

// Persembe 2024-01-18 -> bu haftanin Pazartesi'si 2024-01-15, Pazar'i 2024-01-21.
const THURSDAY = '2024-01-18T12:00:00';

test('hafta Pazartesi ile baslayip Pazar ile bitiyor (Pazar artik Pazartesi\'den ONCE gosterilmiyor)', () => {
  const { html } = renderGrid({ fixedISO: THURSDAY, offsetValue: 0, progDays: progMonSun });
  const monIdx = html.indexOf('>Mon<');
  const sunIdx = html.indexOf('>Sun<');
  assert.ok(monIdx !== -1 && sunIdx !== -1, 'Mon/Sun etiketleri bulunamadı');
  assert.ok(monIdx < sunIdx, 'Pazartesi, Pazar\'dan ÖNCE gösterilmeli: ' + html);
});

test('Pazar hucresinin tarihi bu haftanin Pazar\'i (21 Oca), bir ONCEKI haftanin Pazar\'i (14 Oca) DEGIL', () => {
  const { cells } = renderGrid({ fixedISO: THURSDAY, offsetValue: 0, progDays: progMonSun });
  const sunCell = cells[6]; // Pazartesi-indeksli sirada son hucre = Pazar
  assert.ok(sunCell.includes('21 Oca'), 'Pazar hücresi 21 Ocak göstermeli: ' + sunCell);
  assert.ok(!sunCell.includes('14 Oca'), 'Pazar hücresi YANLIŞLIKLA bir önceki haftanın (14 Ocak) tarihini göstermemeli');
});

test('bugun (Persembe, 18 Oca) tamamlanmamissa "bugun" vurgusu (today-d) SADECE o hucrede gorunur', () => {
  const { cells } = renderGrid({ fixedISO: THURSDAY, offsetValue: 0, progDays: progMonSun });
  const todayCells = cells.filter(c => c.includes('today-d'));
  assert.strictEqual(todayCells.length, 1, 'tam olarak 1 hücre "bugün" olarak işaretlenmeli, bulunan: ' + todayCells.length);
  assert.ok(todayCells[0].includes('18 Oca'), '"bugün" vurgusu 18 Ocak hücresinde olmalı: ' + todayCells[0]);
});

test('bu haftanin Pazar gunu (21 Oca) tamamlanmissa, Pazar hucresi ✓ gosterir (eskiden yanlis tarihe baktigi icin hic gostermiyordu)', () => {
  const { cells } = renderGrid({
    fixedISO: THURSDAY, offsetValue: 0, progDays: progMonSun,
    sessionLogs: [{ day_name: 'Full', logged_at: '2024-01-21T10:00:00' }],
  });
  const sunCell = cells[6];
  assert.ok(sunCell.includes('done-d'), 'Pazar hücresi tamamlanmış (done-d) görünmeli: ' + sunCell);
});

test('"Geçen Hafta" (weekOffset=-1) goruntulenirken HICBIR hucre yanlislikla "bugun" olarak isaretlenmez', () => {
  const { cells } = renderGrid({ fixedISO: THURSDAY, offsetValue: -1, progDays: progMonSun });
  const todayCells = cells.filter(c => c.includes('today-d'));
  assert.strictEqual(todayCells.length, 0, 'geçmiş bir haftada hiçbir hücre "bugün" olmamalı, bulunan: ' + todayCells.length);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
