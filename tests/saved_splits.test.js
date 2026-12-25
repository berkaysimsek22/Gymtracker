// Birim testi: "Workouts > Split" ekranı - kullanıcı isteği ("bu şu anki
// programım menüsü bunun günlerini değiştirebilir hale getir ve split
// olarak eklenebilme direkt seçilebilme özelliği ekle"):
// 1) "Şu Anki Programım" görünümünde gün etiketine dokununca o günü başka
//    bir güne taşıyabilme (showWoRowDayPicker/changeDayFromWoWeekTable,
//    changeDay ile AYNI rotasyon mekanizması - bkz. PR #153).
// 2) Canlı programı "💾 Split Olarak Kaydet" ile kaydedip, Split
//    listesinden POPULAR_SPLITS gibi DOĞRUDAN seçip önizleyebilme/
//    uygulayabilme (savedSplits, loadSavedSplits/saveCurrentProgramAsSplit/
//    deleteSavedSplit/showSavedSplitDetail/applySavedSplit).
//
// Çalıştırmak için: node tests/saved_splits.test.js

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
function extractConst(name) {
  const marker = 'const ' + name + ' = ';
  const idx = src.indexOf(marker);
  if (idx === -1) throw new Error('const not found: ' + name);
  const i = idx + marker.length;
  const open = src[i];
  const close = open === '[' ? ']' : open === '{' ? '}' : (() => { throw new Error('unexpected opener for ' + name); })();
  const end = scanBalanced(src, i, open, close);
  return src.slice(idx, end);
}
function makeLocalStorage(initial) {
  const store = { ...(initial || {}) };
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    _store: store,
  };
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}
async function atest(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

const dataParts = [
  extractFunction('dc'),
  extractFunction('loadSavedSplitsLocal'),
  extractFunction('saveSavedSplitsLocal'),
  'const _splitUploads = new Set(); const currentUser = {id: "u1"};',
  extractFunction('uploadLocalSplits'),
  extractFunction('loadSavedSplits'),
  extractFunction('saveCurrentProgramAsSplit'),
  extractFunction('deleteSavedSplit'),
  extractFunction('showSavedSplitDetail'),
].join('\n');

function makeDataHarness({ ls, sbMock, promptReturn, confirmReturn } = {}) {
  const docCalls = [];
  const fakeDoc = { getElementById: () => null, createElement: () => ({ style: {}, remove: () => {} }), body: { appendChild: (el) => docCalls.push(el) } };
  const renderCalls = [];
  const factory = new Function(
    'localStorage', 'sb', 'activeProfile', 'document', 'prompt', 'confirm', 'renderWoSplit', 'renderWoWeekTable',
    'let savedSplits = [];\nlet _woSchedule = null, _woSplitMeta = null, _woShowAlt = false;\n' + dataParts + `
    return {
      loadSavedSplits, saveCurrentProgramAsSplit, deleteSavedSplit, showSavedSplitDetail,
      getSavedSplits: () => savedSplits,
      setWoSchedule: (s) => { _woSchedule = s; },
      getWoSplitMeta: () => _woSplitMeta,
      getWoSchedule: () => _woSchedule,
    };`
  );
  const api = factory(
    ls || makeLocalStorage(), sbMock || { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [] }) }) }) }) },
    () => ({ id: 'u1' }),
    fakeDoc,
    () => (promptReturn !== undefined ? promptReturn : 'Test Split'),
    () => (confirmReturn !== undefined ? confirmReturn : true),
    (...a) => renderCalls.push(['renderWoSplit', a]),
    (...a) => renderCalls.push(['renderWoWeekTable', a])
  );
  return { ...api, renderCalls };
}

console.log('== loadSavedSplits: localStorage önce, Supabase best-effort ==');

(async () => {
  await atest('Supabase hata verirse localStorage\'daki kayıt korunur, hata fırlatmaz', async () => {
    const ls = makeLocalStorage({ savedSplits: JSON.stringify([{ id: 'local_1', name: 'Eski Split', createdAt: '2026-01-01', schedule: [] }]) });
    const failingSb = { from: () => ({ select: () => ({ eq: () => ({ order: async () => { throw new Error('tablo yok'); } }) }) }) };
    const h = makeDataHarness({ ls, sbMock: failingSb });
    await assert.doesNotReject(() => h.loadSavedSplits('u1'));
    assert.strictEqual(h.getSavedSplits().length, 1);
    assert.strictEqual(h.getSavedSplits()[0].name, 'Eski Split');
  });

  await atest('Supabase başarılı dönerse savedSplits ORADAN kurulur (localStorage ile senkron edilir)', async () => {
    const ls = makeLocalStorage();
    const okSb = { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [{ id: 'remote_1', name: 'Uzak Split', created_at: '2026-02-01', schedule: [{ type: 'rest' }] }] }) }) }) }) };
    const h = makeDataHarness({ ls, sbMock: okSb });
    await h.loadSavedSplits('u1');
    assert.strictEqual(h.getSavedSplits().length, 1);
    assert.strictEqual(h.getSavedSplits()[0].id, 'remote_1');
    assert.strictEqual(JSON.parse(ls.getItem('savedSplits'))[0].name, 'Uzak Split', 'localStorage da güncellenmeli');
  });

  const twoSplits = () => makeLocalStorage({ savedSplits: JSON.stringify([
    { id: 'local_1', name: 'Yalnız cihazda', createdAt: '2026-01-01', schedule: [] }, { id: 'eski_uzak', name: 'Silinmiş', createdAt: '2026-01-01', schedule: [] }]) });
  const tableSb = (inserted, fail) => ({ from: () => ({
    select: () => ({ eq: () => ({ order: async () => ({ data: [] }) }) }),
    insert: (row) => ({ select: () => ({ single: async () => { if (fail) return { error: new Error('yazılamadı') }; inserted.push(row); return { data: { id: 'r' + inserted.length } }; } }) }),
  }) });
  await atest('sunucu boş dönerse yalnız cihazda duran split silinmez, bir kez yüklenir', async () => {
    const ls = twoSplits(), inserted = [];
    const h = makeDataHarness({ ls, sbMock: tableSb(inserted) });
    await Promise.all([h.loadSavedSplits('u1'), h.loadSavedSplits('u1')]);
    assert.deepStrictEqual(inserted.map(r => [r.user_id, r.name]), [['u1', 'Yalnız cihazda']]);
    assert.deepStrictEqual(JSON.parse(ls.getItem('savedSplits')).map(s => s.name), ['Yalnız cihazda']);
  });
  await atest('yükleme başarısızsa split cihazda kalır; koç öğrenciyi açınca öğrenciye yüklenmez', async () => {
    const ls = twoSplits();
    const h = makeDataHarness({ ls, sbMock: tableSb([], true) });
    await h.loadSavedSplits('u1');
    assert.strictEqual(JSON.parse(ls.getItem('savedSplits'))[0].id, 'local_1');
    const inserted = [], h2 = makeDataHarness({ ls: twoSplits(), sbMock: tableSb(inserted) });
    await h2.loadSavedSplits('ogrenci');
    assert.strictEqual(inserted.length, 0);
  });

  console.log('== saveCurrentProgramAsSplit: isim sorulur, DEEP CLONE olarak kaydedilir ==');

  await atest('_woSchedule\'ı klonlayıp (referans DEĞİL) savedSplits\'in başına ekler, localStorage\'a yazar', async () => {
    const ls = makeLocalStorage();
    const okSb = { from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'remote_new' } }) }) }) }) };
    const h = makeDataHarness({ ls, sbMock: okSb, promptReturn: 'Benim Splitim' });
    const schedule = [{ type: 'full', name: 'Full', exercises: [{ name: 'Squat' }] }];
    h.setWoSchedule(schedule);
    await h.saveCurrentProgramAsSplit();
    assert.strictEqual(h.getSavedSplits().length, 1);
    assert.strictEqual(h.getSavedSplits()[0].name, 'Benim Splitim');
    assert.strictEqual(h.getSavedSplits()[0].id, 'remote_new', 'Supabase başarılıysa gerçek id\'yi almalı');
    assert.notStrictEqual(h.getSavedSplits()[0].schedule, schedule, 'KLON olmalı, aynı referans OLMAMALI');
    assert.deepStrictEqual(h.getSavedSplits()[0].schedule, schedule);
    assert.ok(JSON.parse(ls.getItem('savedSplits')).length === 1);
  });

  await atest('boş/iptal edilen isimle (prompt null döner) HİÇBİR ŞEY kaydedilmez', async () => {
    const h = makeDataHarness({ promptReturn: null });
    h.setWoSchedule([{ type: 'full', exercises: [] }]);
    await h.saveCurrentProgramAsSplit();
    assert.strictEqual(h.getSavedSplits().length, 0);
  });

  console.log('== deleteSavedSplit: onay ister, listeden çıkarır ==');

  await atest('confirm true ise listeden silinir, localStorage güncellenir, ekran yeniden çizilir', async () => {
    const ls = makeLocalStorage({ savedSplits: JSON.stringify([{ id: 'x1', name: 'Silinecek', createdAt: '2026-01-01', schedule: [] }]) });
    const okSb = { from: () => ({ delete: () => ({ eq: async () => ({ error: null }) }) }) };
    const h = makeDataHarness({ ls, sbMock: okSb, confirmReturn: true });
    await h.loadSavedSplits(); // userId verilmeden localStorage'dan yükler
    await h.deleteSavedSplit('x1');
    assert.strictEqual(h.getSavedSplits().length, 0);
    assert.deepStrictEqual(JSON.parse(ls.getItem('savedSplits')), []);
    assert.ok(h.renderCalls.some(c => c[0] === 'renderWoSplit'));
  });

  await atest('confirm false ise HİÇBİR ŞEY silinmez', async () => {
    const ls = makeLocalStorage({ savedSplits: JSON.stringify([{ id: 'x1', name: 'Kalacak', createdAt: '2026-01-01', schedule: [] }]) });
    const h = makeDataHarness({ ls, confirmReturn: false });
    await h.loadSavedSplits();
    await h.deleteSavedSplit('x1');
    assert.strictEqual(h.getSavedSplits().length, 1);
  });

  console.log('== showSavedSplitDetail: önizleme için _woSplitMeta/_woSchedule KURAR, KOPYASINI alır ==');

  await atest('_woSplitMeta.savedSplitId doğru set edilir, isCustom YOKTUR (geri butonu Split Listesi\'ne dönsün diye)', async () => {
    const ls = makeLocalStorage({ savedSplits: JSON.stringify([{ id: 'x1', name: 'Önizlenecek', createdAt: '2026-01-01', schedule: [{ type: 'full', exercises: [{ name: 'Squat' }] }] }]) });
    const h = makeDataHarness({ ls });
    await h.loadSavedSplits();
    h.showSavedSplitDetail('x1');
    const meta = h.getWoSplitMeta();
    assert.strictEqual(meta.savedSplitId, 'x1');
    assert.strictEqual(meta.isCustom, undefined, 'isCustom olmamalı, aksi halde geri butonu yanlış yere gider');
    assert.strictEqual(meta.name, 'Önizlenecek');
    assert.ok(h.renderCalls.some(c => c[0] === 'renderWoWeekTable'));
  });

  await atest('_woSchedule, kaydedilen schedule\'ın KLONUDUR - önizlemede değişiklik yapılsa bile kayıtlı veri bozulmaz', async () => {
    const storedSchedule = [{ type: 'full', exercises: [{ name: 'Squat' }] }];
    const ls = makeLocalStorage({ savedSplits: JSON.stringify([{ id: 'x1', name: 'Önizlenecek', createdAt: '2026-01-01', schedule: storedSchedule }]) });
    const h = makeDataHarness({ ls });
    await h.loadSavedSplits();
    h.showSavedSplitDetail('x1');
    h.getWoSchedule()[0].exercises[0].name = 'DEĞİŞTİRİLDİ';
    assert.strictEqual(h.getSavedSplits()[0].schedule[0].exercises[0].name, 'Squat', 'kayıtlı orijinal veri ETKİLENMEMELİ');
  });

  console.log(`\n${passed} geçti, ${failed} başarısız.`);

  // ---- renderWoWeekTable / renderWoSplit markup ----
  console.log('== renderWoWeekTable: gün etiketi SADECE canlı programda ve canEdit() iken tıklanabilir ==');
  {
    const uiParts = [
      extractConst('CUSTOM_SPLIT_WEEK_DAYS'),
      extractFunction('_woDayMeta'),
      extractFunction('showWoRowDayPicker'),
      extractFunction('changeDayFromWoWeekTable'),
      extractFunction('renderWoWeekTable'),
    ].join('\n');

    function makeUiHarness({ splitMeta, canEditVal, schedule } = {}) {
      const el = { innerHTML: '' };
      const fakeDoc = {
        getElementById: (id) => (id === 'woContent' ? el : null),
        createElement: () => ({ style: {}, remove: () => {} }),
        body: { appendChild: () => {} },
      };
      const renderAllCalls = [];
      const factory = new Function(
        'document', 'canEdit', 'activeProgram', 'changeDay', 'renderAll', 'showProgramMuscleAnalysis', 'saveCurrentProgramAsSplit', 'applyCustomSplit', 'applyPopularSplit', 'applySavedSplit', 'renderMuscleFirstBuilder', 'renderCustomSplitBuilder', 'renderWoSplit', 'toggleWoAltPreview', 'showWoDayDetail',
        `let _woSchedule = ${JSON.stringify(schedule)}, _woSplitMeta = ${JSON.stringify(splitMeta || null)}, _woShowAlt = false;
        ${uiParts}
        return { renderWoWeekTable, showWoRowDayPicker, changeDayFromWoWeekTable, getWoSchedule: () => _woSchedule };`
      );
      let progRef = schedule;
      const api = factory(
        fakeDoc, () => !!canEditVal, () => progRef,
        (di, d) => { progRef = progRef.map((day, i) => i === di ? { ...day, day: d } : day); },
        () => renderAllCalls.push(1),
        () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}
      );
      return { ...api, renderAllCalls, getEl: () => el };
    }

    test('canlı program + düzenlenebilir: gün hücresi tıklanabilir (showWoRowDayPicker çağrılır)', () => {
      const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Full', exercises: [{}] }];
      const h = makeUiHarness({ splitMeta: null, canEditVal: true, schedule });
      h.renderWoWeekTable();
      assert.ok(h.getEl().innerHTML.includes('showWoRowDayPicker(0)'), 'gün hücresi tıklanabilir olmalı');
      assert.ok(h.getEl().innerHTML.includes('💾 Split Olarak Kaydet'), '"Split Olarak Kaydet" butonu canlı programda görünmeli');
    });

    test('split ÖNİZLEMESİNDE (henüz uygulanmamış) gün hücresi tıklanamaz, kaydet butonu da çıkmaz', () => {
      const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Full', exercises: [{}] }];
      const h = makeUiHarness({ splitMeta: { id: 'ppl', name: 'PPL', tagline: 'x' }, canEditVal: true, schedule });
      h.renderWoWeekTable();
      assert.ok(!h.getEl().innerHTML.includes('showWoRowDayPicker'), 'önizlemede gün taşıma olmamalı');
      assert.ok(!h.getEl().innerHTML.includes('💾 Split Olarak Kaydet'));
    });

    test('canEdit() false ise (başka birinin programını görüntülüyor) gün hücresi tıklanamaz', () => {
      const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Full', exercises: [{}] }];
      const h = makeUiHarness({ splitMeta: null, canEditVal: false, schedule });
      h.renderWoWeekTable();
      assert.ok(!h.getEl().innerHTML.includes('showWoRowDayPicker'));
    });

    test('kaydedilmiş split önizlemesinde "Uygula" butonu applySavedSplit\'e gider (applyPopularSplit\'e DEĞİL)', () => {
      const schedule = [{ day: 'Pazartesi', type: 'full', name: 'Full', exercises: [{}] }];
      const h = makeUiHarness({ splitMeta: { id: 'saved_x1', name: 'Kayıtlı', tagline: 'x', savedSplitId: 'x1' }, canEditVal: true, schedule });
      h.renderWoWeekTable();
      assert.ok(h.getEl().innerHTML.includes("applySavedSplit('x1')"));
      assert.ok(!h.getEl().innerHTML.includes("applyPopularSplit"));
    });

    console.log('== changeDayFromWoWeekTable: changeDay çağırır, _woSchedule\'ı activeProgram()\'dan TAZELER ==');
    test('changeDay çağrılır, sonra _woSchedule yeni (rotated) activeProgram() ile güncellenir', () => {
      const schedule = [{ day: 'Pazartesi', type: 'full', name: 'A', exercises: [] }, { day: 'Salı', type: 'rest', name: 'Dinlenme', exercises: [] }];
      const h = makeUiHarness({ splitMeta: null, canEditVal: true, schedule });
      h.changeDayFromWoWeekTable(0, 'Salı');
      assert.strictEqual(h.getWoSchedule()[0].day, 'Salı', 'changeDay sonrası taze activeProgram() yansımalı');
    });

    console.log(`\n${passed} geçti, ${failed} başarısız.`);
    if (failed > 0) process.exit(1);
  }
})();
