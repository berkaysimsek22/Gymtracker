// Birim testi: Kullanıcı şikayeti - "Hiç bir gün tamamlanmış gözükmüyor"
// (ekran görüntüsü: Antrenman ekranında "‹ Geçen Hafta ›" sayfalanmış, o
// haftanın hiçbir gününde ✓ işareti yok).
//
// Kök sebep: renderWeekGrid, tamamlanma durumunu HER ZAMAN sessionCache'ten
// (loadSessionLogs'un .limit(50) ile çektiği, SADECE en son 50 session_logs
// satırı) filtreliyordu. Sık antrenman yapan/çok kayıtlı bir hesapta bu 50
// satır birkaç hafta içinde dolup taşıyor - "Geçen Hafta" (ya da daha eskisi)
// görüntülenince o haftada GERÇEKTEN tamamlanmış günler bile artık
// sessionCache'te yer almadığı için hiç ✓ görünmüyordu.
//
// Düzeltme: weekSessionCacheExtra (hafta başlangıcı -> o haftaya ait
// session_logs) + ensureWeekSessionsLoaded, computeWeeklyCheckinData'daki
// gte/lt sorgusuyla AYNI desenle görüntülenen haftayı doğrudan Supabase'den
// çeker; renderWeekGrid artık o haftanın verisi yüklendiyse sessionCache
// yerine onu kullanır.
//
// Bu test, renderWeekGrid'in (gerçek DOM/Supabase'siz) sadece "tamamlanma
// kaynağı seçimi" mantığını izole bir yardımcı olarak doğruluyor - render
// fonksiyonunun kendisi ağır DOM bağımlılıkları taşıdığı için, asıl
// (dosyadan çıkarılan) seçim ifadesinin doğru kaynağı seçtiğini kontrol
// ediyoruz.
//
// Çalıştırmak için: node tests/week_grid_past_week_completion.test.js

require('./_globals');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const FILE = path.join(__dirname, '..', 'gym_tracker.html');
const src = fs.readFileSync(FILE, 'utf-8');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

test('renderWeekGrid, weekSessionCacheExtra[weekKey] varsa sessionCache DEĞİL onu kullanır', () => {
  assert.ok(
    src.includes("const completedSource = weekSessionCacheExtra[weekKey] || sessionCache;"),
    'renderWeekGrid artık weekSessionCacheExtra[weekKey]\'i sessionCache\'e tercih eden bir completedSource kullanmalı'
  );
});

test('weekOffset!==0 iken renderWeekGrid, henüz yüklenmemiş haftayı ensureWeekSessionsLoaded ile Supabase\'den çeker', () => {
  assert.ok(
    src.includes("if(weekOffset!==0 && !weekSessionCacheExtra[weekKey]) ensureWeekSessionsLoaded(weekOffset);"),
    'renderWeekGrid, görüntülenen hafta onbellekte yoksa ensureWeekSessionsLoaded çağırmalı'
  );
});

test('loadSessionLogs, weekSessionCacheExtra\'yı sıfırlar (profil değişimi/mutasyon sonrası eski/yanlış profile ait veri kalmasın)', () => {
  const idx = src.indexOf('async function loadSessionLogs(userId)');
  assert.ok(idx !== -1, 'loadSessionLogs bulunamadı');
  const body = src.slice(idx, src.indexOf('\n}', idx));
  assert.ok(body.includes('weekSessionCacheExtra = {};'), 'loadSessionLogs weekSessionCacheExtra\'yı sıfırlamalı: ' + body);
});

test('ensureWeekSessionsLoaded, sorgu dönerken profil değişmişse sonucu ortak onbelleğe YAZMAZ', () => {
  const idx = src.indexOf('async function ensureWeekSessionsLoaded(offsetVal)');
  assert.ok(idx !== -1, 'ensureWeekSessionsLoaded bulunamadı');
  const body = src.slice(idx, idx + 1200);
  assert.ok(body.includes("if(activeProfile()?.id !== uid) return;"), 'profil değişimi korunması eksik: ' + body);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
