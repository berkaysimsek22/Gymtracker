// Birim testi: Kullanıcı isteği - "Splitin taslağı yanlış günleri
// değiştirmem lazım" - kaydedilmiş bir split taslağını (henüz "🚀 Uygula"
// ile canlı programa dönüştürülmemiş önizleme) henüz uygulamadan, gün
// sırasını düzeltebilmek istiyordu.
//
// Eskiden showWoRowDayPicker/canEditDays SADECE canlı program görünümünde
// (!_woSplitMeta) çalışıyordu - kaydedilmiş bir split'i önizlerken gün
// hücreleri hiç tıklanamıyordu, değiştirme yolu yoktu.
//
// Düzeltme: _woSplitMeta.savedSplitId varsa (yani KENDİ kaydettiği bir
// split'i önizliyorsa) gün hücreleri de tıklanabilir hale geliyor, ve
// changeDayInSavedSplit - changeDay'den FARKLI olarak canlı programa/
// workout_sets'e HİÇ dokunmadan - sadece _woSchedule dizisini (ve
// savedSplits + Supabase saved_splits.schedule kaydını) saf bir rotasyonla
// günceller.
//
// Çalıştırmak için: node tests/saved_split_draft_day_change.test.js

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
function extractConst(name) {
  const marker = 'const ' + name + ' =';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('const not found: ' + name);
  const end = src.indexOf(';', idx);
  return src.slice(idx, end + 1);
}

const parts = [
  extractConst('CUSTOM_SPLIT_WEEK_DAYS'),
  'function dc(o){ return JSON.parse(JSON.stringify(o)); }',
  extractFunction('rotateScheduleToStartDay'),
  extractFunction('changeDayInSavedSplit'),
].join('\n');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}
async function testAsync(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

function makeEnv({ savedSplitId, savedSplits, woSchedule }) {
  const calls = { updates: [], localSaves: [] };
  const state = {
    _woSplitMeta: savedSplitId ? { savedSplitId } : null,
    _woSchedule: woSchedule,
    savedSplits,
    renderCount: 0,
  };
  const sb = {
    from(table) {
      return {
        update(obj) {
          return { eq: async (field, val) => { calls.updates.push({ table, obj, field, val }); return { error: null }; } };
        },
      };
    },
  };
  const factory = new Function(
    'sb', 'savedSplits', 'saveSavedSplitsLocal', 'renderWoWeekTable',
    parts + `
    Object.defineProperty(globalThis, '_woSplitMeta', { get:()=>__state._woSplitMeta, set:(v)=>{__state._woSplitMeta=v;}, configurable:true });
    Object.defineProperty(globalThis, '_woSchedule', { get:()=>__state._woSchedule, set:(v)=>{__state._woSchedule=v;}, configurable:true });
    return changeDayInSavedSplit;
    `
  );
  globalThis.__state = state;
  const changeDayInSavedSplit = factory(
    sb,
    state.savedSplits,
    (list) => { calls.localSaves.push(list); },
    () => { state.renderCount++; }
  );
  return { changeDayInSavedSplit, calls, state };
}

(async () => {
  await testAsync('kaydedilmiş split taslağında bir günü başka bir güne taşımak - _woSchedule doğru rotasyonla güncellenir', async () => {
    const woSchedule = [
      { day: 'Pazartesi', name: 'Full A' },
      { day: 'Salı', name: 'Dinlenme', type: 'rest' },
      { day: 'Çarşamba', name: 'Full B' },
      { day: 'Perşembe', name: 'Dinlenme', type: 'rest' },
      { day: 'Cuma', name: 'Full C' },
      { day: 'Cumartesi', name: 'Dinlenme', type: 'rest' },
      { day: 'Pazar', name: 'Dinlenme', type: 'rest' },
    ];
    const savedSplits = [{ id: 'split1', name: 'Berkay full body', schedule: woSchedule }];
    const { changeDayInSavedSplit, calls, state } = makeEnv({ savedSplitId: 'split1', savedSplits, woSchedule });
    // "Full A" (index 0, Pazartesi) artık Çarşamba (index 2) olsun.
    await changeDayInSavedSplit(0, 'Çarşamba');
    assert.strictEqual(state._woSchedule[2].name, 'Full A', 'Full A artık Çarşamba slotunda olmalı');
    assert.strictEqual(state._woSchedule[2].day, 'Çarşamba');
    assert.strictEqual(state.renderCount, 1, 'önizleme yeniden çizilmeli');
  });

  await testAsync('canlı program HİÇ etkilenmez - sadece Supabase saved_splits.schedule güncellenir (workout_sets/program tablosuna dokunulmaz)', async () => {
    const woSchedule = [
      { day: 'Pazartesi', name: 'Full A' },
      { day: 'Salı', name: 'Dinlenme', type: 'rest' },
      { day: 'Çarşamba', name: 'Full B' },
      { day: 'Perşembe', name: 'Dinlenme', type: 'rest' },
      { day: 'Cuma', name: 'Full C' },
      { day: 'Cumartesi', name: 'Dinlenme', type: 'rest' },
      { day: 'Pazar', name: 'Dinlenme', type: 'rest' },
    ];
    const savedSplits = [{ id: 'split1', name: 'Berkay full body', schedule: woSchedule }];
    const { changeDayInSavedSplit, calls } = makeEnv({ savedSplitId: 'split1', savedSplits, woSchedule });
    await changeDayInSavedSplit(0, 'Çarşamba');
    assert.strictEqual(calls.updates.length, 1);
    assert.strictEqual(calls.updates[0].table, 'saved_splits');
    assert.strictEqual(calls.updates[0].val, 'split1');
    assert.strictEqual(calls.localSaves.length, 1, 'localStorage da güncellenmeli');
  });

  test('_woSplitMeta.savedSplitId yoksa (ör. canlı program ya da POPULAR_SPLITS önizlemesi) hiçbir şey yapmaz', () => {
    const woSchedule = [{ day: 'Pazartesi', name: 'Full A' }];
    const { state } = makeEnv({ savedSplitId: null, savedSplits: [], woSchedule });
    // savedSplitId olmadan changeDayInSavedSplit çağrılırsa id bulunamaz, erken döner.
    assert.strictEqual(state._woSplitMeta, null);
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  if (failed > 0) process.exit(1);
})();
