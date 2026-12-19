// Birim testi: Kullanıcı şikayeti - "Bu ekrandan çıkamıyorum" ("HAFTALIK
// RAPOR" panelinde). Ekran görüntüsünde telefonun saat/pil durum çubuğu
// panelin başlığının ("HAFTALIK RAPOR") ve ✕ kapatma düğmesinin ÜSTÜNE
// biniyordu - bu da ✕'e dokunuşların düğmeye değil durum çubuğuna gitmesine
// yol açıyordu.
//
// Kök sebep: #ptReportModal (#mainApp'in DIŞINDA, doğrudan body'e eklenmiş
// tam ekran bir panel) #mainApp'in miras aldığı
// `padding-top:env(safe-area-inset-top)` kuralını almıyordu - tıpkı daha
// önce AYNI sebeple düzeltilmiş #extraWorkoutModal gibi (bkz. gym_tracker.html
// satır ~176 yorumu). Sabit `padding:20px 16px 40px` notch/durum çubuğu
// güvenli alanını hiç hesaba katmıyordu.
//
// Düzeltme: #extraWorkoutModal'daki AYNI desen - padding-top artık
// `max(20px, calc(env(safe-area-inset-top) + 14px))`.
//
// Çalıştırmak için: node tests/pt_report_modal_safe_area.test.js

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

test('#ptReportModal, #extraWorkoutModal gibi, padding-top\'ta env(safe-area-inset-top) kullanıyor (notch/durum çubuğunun altında kalmasın)', () => {
  const m = src.match(/<div id="ptReportModal"[^>]*style="([^"]*)"/);
  assert.ok(m, '#ptReportModal elementi bulunamadı');
  const style = m[1];
  assert.ok(/padding:\s*max\([^)]*env\(safe-area-inset-top\)/.test(style),
    'ptReportModal\'ın padding\'i env(safe-area-inset-top) içermeli, bulunan: ' + style);
});

test('regresyon kontrolü: #extraWorkoutModal\'ın safe-area kuralı hâlâ CSS\'te duruyor', () => {
  assert.ok(src.includes("#extraWorkoutModal{padding-top:max(24px, calc(env(safe-area-inset-top) + 14px)) !important}"),
    '#extraWorkoutModal safe-area kuralı kayboldu/değişti');
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
