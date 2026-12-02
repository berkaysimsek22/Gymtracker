// Birim testi: PWA "standalone" modda native pull-to-refresh gelmediği için
// eklenen özel jestin EKRAN YÖNLENDİRME mantığı (refreshCurrentScreen) -
// hangi ekran aktifse o ekranın kendi render fonksiyonunu çağırmalı.
// Dokunma jestinin kendisi (initPullToRefresh) document-seviyesinde touch
// event'leri dinlediği için burada test edilmiyor - sadece "hangi ekran
// aktifken hangi fonksiyon çağrılır" mantığı saf bir şekilde doğrulanıyor.
//
// Çalıştırmak için: node tests/pull_to_refresh.test.js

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

function makeHarness(activeScreenId, activeSubtabIdx) {
  const calls = [];
  const fakeEl = (id) => ({ id, classList: { contains: (c) => c === 'active' } });
  const subtabs = [0, 1, 2].map(i => ({ classList: { contains: (c) => c === 'active' && i === activeSubtabIdx } }));
  const doc = {
    querySelector: (sel) => {
      if (sel === '.screen.active') return activeScreenId ? fakeEl(activeScreenId) : null;
      return null;
    },
    querySelectorAll: (sel) => (sel === '#woSubtabs .wo-subtab' ? subtabs : []),
  };
  const factory = new Function(
    'document', 'renderDashboard', 'renderAll', 'renderStats', 'renderNutrition', 'renderProfileScreen', 'renderWoTab',
    extractFunction('refreshCurrentScreen') + '\nreturn refreshCurrentScreen;'
  );
  const refreshCurrentScreen = factory(
    doc,
    () => calls.push('dashboard'),
    () => calls.push('workout'),
    () => calls.push('stats'),
    () => calls.push('nutrition'),
    () => calls.push('profile'),
    (tab) => calls.push('workouts:' + tab)
  );
  return { refreshCurrentScreen, calls };
}

console.log('== refreshCurrentScreen - aktif ekrana göre doğru render fonksiyonunu çağırır ==');
test('screen-dashboard aktifken renderDashboard çağrılır', () => {
  const h = makeHarness('screen-dashboard');
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['dashboard']);
});
test('screen-workout (Antrenman) aktifken renderAll çağrılır', () => {
  const h = makeHarness('screen-workout');
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['workout']);
});
test('screen-stats aktifken renderStats çağrılır', () => {
  const h = makeHarness('screen-stats');
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['stats']);
});
test('screen-nutrition aktifken renderNutrition çağrılır', () => {
  const h = makeHarness('screen-nutrition');
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['nutrition']);
});
test('screen-profile aktifken renderProfileScreen çağrılır', () => {
  const h = makeHarness('screen-profile');
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['profile']);
});
test('screen-workouts aktifken, aktif alt sekmeye göre doğru tab ile renderWoTab çağrılır (split)', () => {
  const h = makeHarness('screen-workouts', 0);
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['workouts:split']);
});
test('screen-workouts aktifken, challenge alt sekmesi seçiliyse onunla çağrılır', () => {
  const h = makeHarness('screen-workouts', 1);
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['workouts:challenge']);
});
test('screen-workouts aktifken, egzersizler alt sekmesi seçiliyse onunla çağrılır', () => {
  const h = makeHarness('screen-workouts', 2);
  h.refreshCurrentScreen();
  assert.deepStrictEqual(h.calls, ['workouts:exercises']);
});
test('hiçbir .screen.active yoksa hata fırlatmaz, hiçbir şey çağırmaz', () => {
  const h = makeHarness(null);
  assert.doesNotThrow(() => h.refreshCurrentScreen());
  assert.deepStrictEqual(h.calls, []);
});

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);
