// Birim testi: PWA "standalone" modda native pull-to-refresh gelmediği için
// eklenen özel jestin EKRAN YÖNLENDİRME mantığı (refreshCurrentScreen) -
// hangi ekran aktifse o ekranın kendi render fonksiyonunu çağırmalı, VE
// yeniden çizmeden önce sessionCache'i (loadSessionLogs ile) tazelemeli.
//
// İkinci kısım, gerçek bir bug raporuna karşılık geliyor: admin başka bir
// kullanıcının (ör. "Ece") profilini açık tutarken, o kullanıcı kendi
// cihazında günü tamamlayınca admin tarafında YANSIMIYORDU - çünkü
// sessionCache sadece switchViewUser'da bir kere yükleniyor, sonrasında
// hiçbir render fonksiyonu onu yeniden sunucudan çekmiyordu. Artık
// pull-to-refresh bu bayatlamış veriyi de tazeliyor.
//
// Dokunma jestinin kendisi (initPullToRefresh) document-seviyesinde touch
// event'leri dinlediği için burada test edilmiyor.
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
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function makeHarness(activeScreenId, { activeSubtabIdx, uid = 'u1' } = {}) {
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
    'document', 'activeProfile', 'loadSessionLogs', 'renderDashboard', 'renderAll', 'renderStats', 'renderNutrition', 'renderProfileScreen', 'renderWoTab',
    extractFunction('refreshCurrentScreen') + '\nreturn refreshCurrentScreen;'
  );
  const refreshCurrentScreen = factory(
    doc,
    () => (uid ? { id: uid } : null),
    async (id) => { calls.push('loadSessionLogs:' + id); },
    () => calls.push('dashboard'),
    () => calls.push('workout'),
    () => calls.push('stats'),
    () => calls.push('nutrition'),
    () => calls.push('profile'),
    (tab) => calls.push('workouts:' + tab)
  );
  return { refreshCurrentScreen, calls };
}

(async () => {
  console.log('== refreshCurrentScreen - aktif ekrana göre doğru render fonksiyonunu çağırır ==');
  await test('screen-dashboard aktifken loadSessionLogs + renderDashboard çağrılır (bu sırayla)', async () => {
    const h = makeHarness('screen-dashboard');
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'dashboard']);
  });
  await test('screen-workout (Antrenman) aktifken loadSessionLogs + renderAll çağrılır', async () => {
    const h = makeHarness('screen-workout');
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'workout']);
  });
  await test('screen-stats aktifken loadSessionLogs + renderStats çağrılır', async () => {
    const h = makeHarness('screen-stats');
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'stats']);
  });
  await test('screen-nutrition aktifken renderNutrition çağrılır', async () => {
    const h = makeHarness('screen-nutrition');
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'nutrition']);
  });
  await test('screen-profile aktifken renderProfileScreen çağrılır', async () => {
    const h = makeHarness('screen-profile');
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'profile']);
  });
  await test('screen-workouts aktifken, aktif alt sekmeye göre doğru tab ile renderWoTab çağrılır (split)', async () => {
    const h = makeHarness('screen-workouts', { activeSubtabIdx: 0 });
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'workouts:split']);
  });
  await test('screen-workouts aktifken, challenge alt sekmesi seçiliyse onunla çağrılır', async () => {
    const h = makeHarness('screen-workouts', { activeSubtabIdx: 1 });
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'workouts:challenge']);
  });
  await test('screen-workouts aktifken, egzersizler alt sekmesi seçiliyse onunla çağrılır', async () => {
    const h = makeHarness('screen-workouts', { activeSubtabIdx: 2 });
    await h.refreshCurrentScreen();
    assert.deepStrictEqual(h.calls, ['loadSessionLogs:u1', 'workouts:exercises']);
  });
  await test('hiçbir .screen.active yoksa hata fırlatmaz, hiçbir şey çağırmaz (sessionCache bile tazelenmez)', async () => {
    const h = makeHarness(null);
    await assert.doesNotReject(() => h.refreshCurrentScreen());
    assert.deepStrictEqual(h.calls, []);
  });
  await test('uid yoksa (profil seçili değil) loadSessionLogs çağrılmaz, hata fırlatmaz', async () => {
    const h = makeHarness('screen-dashboard', { uid: null });
    await assert.doesNotReject(() => h.refreshCurrentScreen());
    assert.deepStrictEqual(h.calls, ['dashboard']);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
