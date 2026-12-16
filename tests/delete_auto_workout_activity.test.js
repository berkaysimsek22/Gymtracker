// Birim testi: Kullanıcı şikayeti - Ana Sayfa'daki "Antrenman (otomatik)"
// aktivite satırının yanındaki "✕" ile silmeye çalışınca satır geri
// geliyor ("Antrenmanı sil diyorum silmiyor orda kalıyor").
//
// Kök sebep: deleteActivityLog(id) sadece activity_logs satırını DB'den
// siliyordu, sonra renderDashCalCard() çağırıyordu - o da HER ZAMAN
// syncAutoWorkoutKcal()'ı çalıştırır, o da BUGÜN hâlâ işaretli (done=true)
// workout_sets varsa "workout_auto" satırını mevcut değilse SESSİZCE
// YENİDEN EKLER. Yani silme işlemi bir sonraki render'da anında geri
// alınıyordu.
//
// Düzeltme: deleteActivityLog artık, silinen satır workout_auto/
// workout_auto_edited tipindeyse, 0 kcal/0 dk'lık bir workout_auto_edited
// "sönük" satır bırakıyor - syncAutoWorkoutKcal'ın "elle düzenlendiyse
// üstüne yazma" kuralına takılıp bunu bir daha diriltmemesi için. Bu sönük
// satır, renderDashCalCard'ın aktivite listesinde ayrı bir filtre ile
// gizleniyor.
//
// Çalıştırmak için: node tests/delete_auto_workout_activity.test.js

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
async function testAsync(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function makeSb(row, calls) {
  return {
    from(table) {
      return {
        select() {
          return { eq() { return { single: async () => ({ data: row, error: null }) }; } };
        },
        delete() {
          return { eq: async (field, val) => { calls.deletes.push({ table, field, val }); return { error: null }; } };
        },
        insert: async (obj) => { calls.inserts.push({ table, obj }); return { error: null }; },
      };
    },
  };
}

function makeDeleteActivityLog({ row, confirmVal = true }) {
  const calls = { deletes: [], inserts: [] };
  const sb = makeSb(row, calls);
  const rendered = { count: 0 };
  const factory = new Function(
    'sb', 'confirm', 'alert', 'renderDashCalCard',
    extractFunction('deleteActivityLog') + '\nreturn deleteActivityLog;'
  );
  const deleteActivityLog = factory(
    sb,
    () => confirmVal,
    (msg) => { throw new Error('alert çağrıldı: ' + msg); },
    () => { rendered.count++; }
  );
  return { deleteActivityLog, calls, rendered };
}

(async () => {
  await testAsync('"workout_auto" tipindeki satır silinince, geri gelmesin diye 0 kcal/0 dk\'lık sönük bir "workout_auto_edited" satır bırakılır', async () => {
    const row = { id: 'a1', user_id: 'u1', date: '2026-12-16', activity_type: 'workout_auto', duration_min: 20, kcal_burned: 150 };
    const { deleteActivityLog, calls } = makeDeleteActivityLog({ row });
    await deleteActivityLog('a1');
    assert.strictEqual(calls.deletes.length, 1, 'silinen satır (id) tam olarak 1 kez silinmeli');
    assert.strictEqual(calls.deletes[0].val, 'a1');
    assert.strictEqual(calls.inserts.length, 1, 'yeniden dirilmeyi engelleyen sönük satır eklenmeli');
    const ins = calls.inserts[0].obj;
    assert.strictEqual(ins.activity_type, 'workout_auto_edited');
    assert.strictEqual(ins.kcal_burned, 0);
    assert.strictEqual(ins.duration_min, 0);
    assert.strictEqual(ins.user_id, 'u1');
    assert.strictEqual(ins.date, '2026-12-16');
  });

  await testAsync('"workout_auto_edited" (elle düzenlenmiş) satır silinirken de aynı koruma uygulanır', async () => {
    const row = { id: 'a2', user_id: 'u1', date: '2026-12-16', activity_type: 'workout_auto_edited', duration_min: 45, kcal_burned: 300 };
    const { deleteActivityLog, calls } = makeDeleteActivityLog({ row });
    await deleteActivityLog('a2');
    assert.strictEqual(calls.inserts.length, 1);
  });

  await testAsync('elle eklenen normal bir aktivite ("+ Aktivite Ekle") silinirken sönük satır EKLENMEZ (gerçek silme)', async () => {
    const row = { id: 'a3', user_id: 'u1', date: '2026-12-16', activity_type: 'Koşu', duration_min: 30, kcal_burned: 200 };
    const { deleteActivityLog, calls } = makeDeleteActivityLog({ row });
    await deleteActivityLog('a3');
    assert.strictEqual(calls.deletes.length, 1);
    assert.strictEqual(calls.inserts.length, 0, 'normal bir aktivite tamamen silinmeli, geri diriltilmemeli');
  });

  await testAsync('kullanıcı onay kutusunu reddederse hiçbir sb çağrısı yapılmaz', async () => {
    const row = { id: 'a4', user_id: 'u1', date: '2026-12-16', activity_type: 'workout_auto', duration_min: 20, kcal_burned: 150 };
    const { deleteActivityLog, calls } = makeDeleteActivityLog({ row, confirmVal: false });
    await deleteActivityLog('a4');
    assert.strictEqual(calls.deletes.length, 0);
    assert.strictEqual(calls.inserts.length, 0);
  });

  test('renderDashCalCard\'ın aktivite listesi filtresi, sönük (0 kcal/0 dk) workout_auto_edited satırını gizler', () => {
    const filterLineMatch = src.match(/const activities = \(await loadTodayActivityLogs\(uid\)\)\.filter\((a=>!\([\s\S]*?\))\);/);
    assert.ok(filterLineMatch, 'renderDashCalCard içindeki filtre satırı bulunamadı');
    const filterFn = new Function('return ' + filterLineMatch[1])();
    const activities = [
      { activity_type: 'workout_auto_edited', duration_min: 0, kcal_burned: 0 }, // sönük - gizlenmeli
      { activity_type: 'workout_auto_edited', duration_min: 45, kcal_burned: 300 }, // elle düzenlenmiş gerçek değer - görünmeli
      { activity_type: 'Koşu', duration_min: 30, kcal_burned: 200 }, // normal aktivite - görünmeli
    ];
    const visible = activities.filter(filterFn);
    assert.strictEqual(visible.length, 2);
    assert.ok(!visible.some(a => a.kcal_burned === 0 && a.duration_min === 0));
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
