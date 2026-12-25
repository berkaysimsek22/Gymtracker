// Birim testi: İstatistik sekmesindeki "⚠️ Antrenman Geçmişini Sıfırla"
// butonu (resetWorkoutStats). Kullanıcı bildirdi: split/hareket değişince
// eski bir hareketin ağırlığı yeni hareketin PR'iymiş gibi görünüyordu
// (workout_sets (day_index,exercise_index) ile tutuluyor, exercise_name
// NULL'sa - migration hiç çalıştırılmadıysa - uyuşmazlık tespit edilemiyor,
// bkz. isWorkoutSetRowStale). Elle tek tek düzeltmek yerine, kullanıcı tüm
// antrenman geçmişini (workout_sets + set_history + session_logs) toptan
// sıfırlayabilsin istedi - beslenme/kilo/program bundan ETKİLENMEMELİ.
//
// Çalıştırmak için: node tests/stats_reset.test.js

const fs = require('fs');
const path = require('path');
const assert = require('assert');
require('./_globals');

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

function makeDeleteChain(calls, table) {
  const obj = {
    delete: () => obj,
    eq: (col, val) => { if (col === 'user_id') calls.push({ table, userId: val }); return obj; },
    then: (resolve) => resolve({ error: null }),
  };
  return obj;
}

function makeHarness({ profile, initialSetCache = {}, confirmResults = [true, true] }) {
  const deleteCalls = [];
  const sb = { from: (table) => makeDeleteChain(deleteCalls, table) };
  const setCache = { ...initialSetCache };
  const renderCalls = { stats: 0, weekGrid: 0, dayContent: 0 };
  const alerts = [];
  let confirmIdx = 0;
  const parts = [
    'let sessionCache = [{fake:1}];',
    extractFunction('resetWorkoutStats'),
  ].join('\n');
  const factory = new Function(
    'exports', 'activeProfile', 'sb', 'setCache', 'confirm', 'alert', 'console',
    'renderStats', 'renderWeekGrid', 'renderDayContent', 'curDay', 'document',
    parts + '\nexports.resetWorkoutStats = resetWorkoutStats; exports.getSessionCache = () => sessionCache;'
  );
  const sandbox = {};
  factory(
    sandbox,
    () => profile,
    sb,
    setCache,
    () => confirmResults[confirmIdx++],
    (msg) => alerts.push(msg),
    console,
    async () => { renderCalls.stats++; },
    () => { renderCalls.weekGrid++; },
    () => { renderCalls.dayContent++; },
    0,
    { createElement: () => ({ style: {}, remove: () => {} }), body: { appendChild: () => {} } }
  );
  return { ...sandbox, deleteCalls, setCache, renderCalls, alerts };
}

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

(async () => {
  console.log('== resetWorkoutStats ==');

  await test('onaylanınca workout_sets + set_history + session_logs, SADECE bu kullanıcı için silinir', async () => {
    const h = makeHarness({ profile: { id: 'u1', name: 'Berkay' } });
    await h.resetWorkoutStats();
    const tables = h.deleteCalls.map(c => c.table).sort();
    assert.deepStrictEqual(tables, ['session_logs', 'set_history', 'workout_sets']);
    h.deleteCalls.forEach(c => assert.strictEqual(c.userId, 'u1'));
  });

  await test('nutrition_logs/weight_logs/programs tablolarına HİÇ dokunulmaz', async () => {
    const h = makeHarness({ profile: { id: 'u1' } });
    await h.resetWorkoutStats();
    const tables = h.deleteCalls.map(c => c.table);
    assert.ok(!tables.includes('nutrition_logs'));
    assert.ok(!tables.includes('weight_logs'));
    assert.ok(!tables.includes('programs'));
  });

  await test('bu kullanıcıya ait setCache girdileri temizlenir, BAŞKA kullanıcının kalır', async () => {
    const h = makeHarness({
      profile: { id: 'u1' },
      initialSetCache: { 'u1_0_0_0': { weight: 80 }, 'u1_2_1_0': { weight: 50 }, 'u2_0_0_0': { weight: 100 } },
    });
    await h.resetWorkoutStats();
    assert.deepStrictEqual(Object.keys(h.setCache), ['u2_0_0_0']);
  });

  await test('sessionCache boş diziye sıfırlanır', async () => {
    const h = makeHarness({ profile: { id: 'u1' } });
    await h.resetWorkoutStats();
    assert.deepStrictEqual(h.getSessionCache(), []);
  });

  await test('ekranlar yeniden çizilir (renderStats/renderWeekGrid/renderDayContent)', async () => {
    const h = makeHarness({ profile: { id: 'u1' } });
    await h.resetWorkoutStats();
    assert.strictEqual(h.renderCalls.stats, 1);
    assert.strictEqual(h.renderCalls.weekGrid, 1);
    assert.strictEqual(h.renderCalls.dayContent, 1);
  });

  await test('İLK onay diyaloğu REDDEDİLİRSE hiçbir şey silinmez', async () => {
    const h = makeHarness({ profile: { id: 'u1' }, confirmResults: [false] });
    await h.resetWorkoutStats();
    assert.deepStrictEqual(h.deleteCalls, []);
    assert.strictEqual(h.renderCalls.stats, 0);
  });

  await test('İKİNCİ (son) onay diyaloğu REDDEDİLİRSE hiçbir şey silinmez', async () => {
    const h = makeHarness({ profile: { id: 'u1' }, confirmResults: [true, false] });
    await h.resetWorkoutStats();
    assert.deepStrictEqual(h.deleteCalls, []);
  });

  await test('profil/uid yoksa hata fırlatmaz, hiçbir şey yapmaz', async () => {
    const h = makeHarness({ profile: null });
    await assert.doesNotReject(() => h.resetWorkoutStats());
    assert.deepStrictEqual(h.deleteCalls, []);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
