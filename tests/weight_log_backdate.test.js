// Birim testi: Profil > "⚖️ Kilo Takibi" kartına eklenen tarih seçici -
// kullanıcı eklemeyi unuttuğu bir günün kilosunu GERİYE DÖNÜK girebilsin.
// Kritik kural: profildeki "güncel kilo" alanı SADECE bugünün tarihiyle
// girilen bir ölçümde güncellenir - geçmiş bir tarih için girilen eski bir
// ölçüm, kullanıcının güncel kilosunu YANLIŞLIKLA ezmemeli.
//
// Çalıştırmak için: node tests/weight_log_backdate.test.js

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

const parts = [
  extractFunction('localDateStr'),
  extractFunction('saveWeightLog'),
  extractFunction('addWeightLog'),
].join('\n');

function makeWeightLogsChain(existingRows, errors, calls) {
  let mode = null;
  const obj = {
    select: () => { mode = 'select'; return obj; },
    eq: () => obj,
    update: (f) => { mode = 'update'; calls.update.push(f); return obj; },
    insert: (f) => { mode = 'insert'; calls.insert.push(f); return obj; },
    then: (resolve) => {
      if (mode === 'select') resolve({ data: existingRows, error: null });
      else if (mode === 'update') resolve({ error: errors.update || null });
      else resolve({ error: errors.insert || null });
    },
  };
  return obj;
}
function makeProfilesChain(errors, calls) {
  const obj = {
    update: (f) => { calls.profileUpdate.push(f); return obj; },
    eq: () => obj,
    then: (resolve) => resolve({ error: errors.profileUpdate || null }),
  };
  return obj;
}

function makeHarness({ existingRows = [], dateInpValue, weightInpValue = '76.5', errors = {}, profileWeight = 70 }) {
  const calls = { insert: [], update: [], profileUpdate: [] };
  const sb = {
    from: (table) => table === 'weight_logs'
      ? makeWeightLogsChain(existingRows, errors, calls)
      : makeProfilesChain(errors, calls),
  };
  const weightInp = { value: weightInpValue };
  const dateInp = { value: dateInpValue };
  const doc = {
    getElementById: (id) => (id === 'newWeightInp' ? weightInp : id === 'newWeightDateInp' ? dateInp : null),
  };
  const profile = { id: 'u1', weight: profileWeight };
  const alerts = [];
  const factory = new Function(
    'sb', 'document', 'activeProfile', 'renderWeightLogCard', 'renderAll', 'alert',
    parts + '\nreturn addWeightLog;'
  );
  const addWeightLog = factory(
    sb, doc, () => profile, () => {}, () => {}, (msg) => alerts.push(msg)
  );
  return { addWeightLog, calls, weightInp, profile, alerts };
}

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

(async () => {
  console.log('== addWeightLog - geriye dönük tarih ==');

  await test('tarih alanı BOŞ/seçilmemişse bugüne (insert ile) kaydeder, profil güncellenir', async () => {
    const h = makeHarness({ dateInpValue: undefined });
    await h.addWeightLog('u1');
    assert.strictEqual(h.calls.insert.length, 1);
    assert.strictEqual(h.profile.weight, 76.5, 'bugünün kaydı profildeki güncel kiloyu güncellemeli');
  });

  await test('GEÇMİŞ bir tarih seçilince o tarihle kaydeder ama profildeki GÜNCEL kiloyu EZMEZ', async () => {
    const h = makeHarness({ dateInpValue: '2024-01-01', profileWeight: 70 });
    await h.addWeightLog('u1');
    assert.strictEqual(h.calls.insert.length, 1);
    assert.strictEqual(h.calls.insert[0].date, '2024-01-01');
    assert.strictEqual(h.profile.weight, 70, 'geçmiş tarihli kayıt güncel kiloyu değiştirmemeli');
  });

  await test('o tarih için zaten bir kayıt VARSA, yeni satır değil GÜNCELLEME yapılır', async () => {
    const h = makeHarness({ dateInpValue: '2024-01-01', existingRows: [{ id: 'row-1' }] });
    await h.addWeightLog('u1');
    assert.strictEqual(h.calls.insert.length, 0, 'zaten kayıt varsa insert yapılmamalı');
    assert.strictEqual(h.calls.update.length, 1, 'zaten kayıt varsa update yapılmalı');
  });

  await test('GELECEK bir tarih (elle input değiştirip max sınırını aşarsa) bugüne düşürülür', async () => {
    const farFuture = '2999-01-01';
    const h = makeHarness({ dateInpValue: farFuture, profileWeight: 70 });
    await h.addWeightLog('u1');
    assert.notStrictEqual(h.calls.insert[0].date, farFuture, 'gelecek tarih kabul edilmemeli');
    assert.strictEqual(h.profile.weight, 76.5, 'bugüne düşünce profil de güncellenmeli');
  });

  await test('kilo alanı boş/geçersizse hiçbir şey kaydedilmez', async () => {
    const h = makeHarness({ dateInpValue: '2024-01-01', weightInpValue: '' });
    await h.addWeightLog('u1');
    assert.strictEqual(h.calls.insert.length, 0);
    assert.strictEqual(h.calls.update.length, 0);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
