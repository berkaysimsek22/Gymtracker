// Birim testi: "Weekly Coach Check-in & Student Monitoring" özelliği.
// Mimari not: Uygulamada genel bir coach/student tablosu YOK - tek admin
// (ADMIN_EMAIL) zaten her kullanıcıyı görebildiği için "koç" odur. Bu
// özellik, mevcut weekly_checkins (Haftalık Check-in) altyapısını genişletir:
// öğrencinin check-in'i aynı zamanda koça (admin'e) gönderilen bir talep
// haline gelir (status: pending/in_review/responded/completed).
//
// Test edilenler: programForDate/computeWeeklyCheckinData'nın switchViewUser
// çağırmadan BAŞKA bir profil için çalışabilmesi (forProfile), saveCheckinRecord'un
// coach_note/coach_target/responded_at'i ASLA ezmemesi, koç inceleme
// fonksiyonları (markCheckinInReview/saveCoachReview/markCheckinCompleted),
// durum rozet eşlemesi, coachStudentProfiles filtrelemesi ve
// saveCheckinFromModal'ın admin/öğrenci dallanması (status sadece öğrenci
// için 'pending' yapılır).
//
// Çalıştırmak için: node tests/coach_checkin.test.js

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

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ok -', name); }
  catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
}

(async () => {

console.log('== programForDate(d, uidOverride) ==');
{
  const parts = [extractFunction('isAltWeek'), extractFunction('isoWeekNumber'), extractFunction('programForDate')].join('\n');
  function run(activeId, programs, altPrograms) {
    const factory = new Function('activeProfile', 'programs', 'altPrograms', parts + '\nreturn programForDate;');
    return factory(() => (activeId ? { id: activeId } : null), programs, altPrograms || {});
  }
  test('uidOverride verilmezse activeProfile() kullanılır (eski davranış BOZULMADI)', () => {
    const programForDate = run('u1', { u1: ['A'], u2: ['B'] });
    assert.deepStrictEqual(programForDate(new Date('2024-01-17')), ['A']);
  });
  test('uidOverride verilirse activeProfile() YOK SAYILIR, override kullanılır', () => {
    const programForDate = run('u1', { u1: ['A'], u2: ['B'] });
    assert.deepStrictEqual(programForDate(new Date('2024-01-17'), 'u2'), ['B']);
  });
  test('uidOverride olan ama programs\'ta kaydı olmayan bir kullanıcı için boş dizi döner', () => {
    const programForDate = run('u1', { u1: ['A'] });
    assert.deepStrictEqual(programForDate(new Date('2024-01-17'), 'u3'), []);
  });
}

console.log('== computeWeeklyCheckinData(offset, forProfile) - switchViewUser gerektirmeden başka profil ==');
{
  const parts = [
    extractFunction('checkinWeekBounds'),
    extractFunction('checkinWeekDayStrs'),
    extractFunction('computeWeightTrend'),
    extractFunction('recentWeightLogsForTrend'),
    extractFunction('projectGoalDate'),
    extractFunction('idealDailyKgRateFromProgram'),
    extractFunction('computeTrendAccuracyPct'),
    extractFunction('effectiveGoalProjectionInput'),
    extractConst('NUTRITION_GOAL_RATES'),
    extractFunction('computeWeeklyCheckinData'),
  ].join('\n');

  function chain(resolveValue) {
    const obj = {
      select: () => obj, eq: () => obj, gte: () => obj, lt: () => obj, in: () => obj,
      order: () => obj, limit: () => obj,
      then: (resolve) => resolve(resolveValue),
    };
    return obj;
  }
  class FixedDate extends Date {
    constructor(...args) { if (args.length === 0) super('2024-01-17T12:00:00'); else super(...args); }
  }

  test('forProfile verilirse activeProfile() DEĞİL, forProfile kullanılır (programForDate çağrısı forProfile.id ile yapılır)', async () => {
    const programForDateCalls = [];
    const sb = { from: () => chain({ data: [], error: null }) };
    const factory = new Function(
      'Date', 'activeProfile', 'programForDate', 'dashMuscleRegion', 'sb', 'loadNutrition', 'localDateStr', 'todayStr', 'fmtShortDate',
      parts + '\nreturn computeWeeklyCheckinData;'
    );
    const compute = factory(
      FixedDate,
      () => ({ id: 'ACTIVE_PROFILE_WRONG_ID' }), // çağrılırsa test'i yakalayacağız
      (d, uid) => { programForDateCalls.push(uid); return []; },
      (m) => m, sb,
      async () => ({ targets: { kcal: 2000, protein: 150 } }),
      (d) => { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
      () => '2024-01-17',
      (d) => d.getDate() + '/' + (d.getMonth() + 1),
    );
    const forProfile = { id: 'STUDENT_ID' };
    const d = await compute(0, forProfile);
    assert.deepStrictEqual(programForDateCalls, ['STUDENT_ID'], 'programForDate activeProfile\'ın id\'siyle değil forProfile.id ile çağrılmalı');
    assert.strictEqual(d.weekStart, '2024-01-15');
  });

  test('forProfile verilmezse eski davranış korunur (activeProfile() kullanılır)', async () => {
    const programForDateCalls = [];
    const sb = { from: () => chain({ data: [], error: null }) };
    const factory = new Function(
      'Date', 'activeProfile', 'programForDate', 'dashMuscleRegion', 'sb', 'loadNutrition', 'localDateStr', 'todayStr', 'fmtShortDate',
      parts + '\nreturn computeWeeklyCheckinData;'
    );
    const compute = factory(
      FixedDate,
      () => ({ id: 'ACTIVE_PROFILE_ID' }),
      (d, uid) => { programForDateCalls.push(uid); return []; },
      (m) => m, sb,
      async () => ({ targets: { kcal: 2000, protein: 150 } }),
      (d) => { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
      () => '2024-01-17',
      (d) => d.getDate() + '/' + (d.getMonth() + 1),
    );
    await compute(0);
    assert.deepStrictEqual(programForDateCalls, ['ACTIVE_PROFILE_ID']);
  });
}

console.log('== saveCheckinRecord: coach_note/coach_target/responded_at ASLA ezilmez ==');
{
  const parts = extractFunction('saveCheckinRecord') + '\n' + extractFunction('saveCheckinToLocalStorage');
  function makeHarness() {
    const updateCalls = [], insertCalls = [];
    const sb = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ data: [{ id: 'row1' }], error: null }),
          }),
        }),
        update: (fields) => { updateCalls.push(fields); return { eq: () => Promise.resolve({ error: null }) }; },
        insert: (fields) => { insertCalls.push(fields); return Promise.resolve({ error: null }); },
      }),
    };
    const factory = new Function('sb', 'localStorage', 'console', parts + '\nreturn saveCheckinRecord;');
    const saveCheckinRecord = factory(sb, { getItem: () => null, setItem: () => {} }, console);
    return { saveCheckinRecord, updateCalls, insertCalls };
  }

  await test('extraFields verilmezse sadece data+note yazılır (eski çağrı şekli bozulmadı)', async () => {
    const h = makeHarness();
    await h.saveCheckinRecord('u1', '2024-01-15', { week: '2024-01-15' }, 'not');
    assert.deepStrictEqual(h.updateCalls[0], { data: { week: '2024-01-15' }, note: 'not' });
  });

  await test('extraFields {status,requested_at} verilirse UPDATE payload\'ına eklenir, ama coach_note/coach_target/responded_at HİÇ gönderilmez', async () => {
    const h = makeHarness();
    await h.saveCheckinRecord('u1', '2024-01-15', { week: '2024-01-15' }, 'not', { status: 'pending', requested_at: '2024-01-17T10:00:00.000Z', feedback: { energy: 4 } });
    const payload = h.updateCalls[0];
    assert.strictEqual(payload.status, 'pending');
    assert.strictEqual(payload.requested_at, '2024-01-17T10:00:00.000Z');
    assert.deepStrictEqual(payload.feedback, { energy: 4 });
    assert.ok(!('coach_note' in payload), 'coach_note payload\'da OLMAMALI');
    assert.ok(!('coach_target' in payload), 'coach_target payload\'da OLMAMALI');
    assert.ok(!('responded_at' in payload), 'responded_at payload\'da OLMAMALI');
  });
}

console.log('== Koç inceleme fonksiyonları (markCheckinInReview/saveCoachReview/markCheckinCompleted) ==');
{
  function makeSbSpy() {
    const calls = [];
    const sb = {
      from: () => ({
        update: (fields) => {
          const call = { fields, eqs: [] };
          calls.push(call);
          const builder = { eq: (col, val) => { call.eqs.push([col, val]); return builder; }, then: (resolve) => resolve({ error: null }) };
          return builder;
        },
      }),
    };
    return { sb, calls };
  }

  await test('markCheckinInReview: status=in_review olarak günceller, SADECE status=pending olan satırı hedefler', async () => {
    const { sb, calls } = makeSbSpy();
    const factory = new Function('sb', 'console', extractFunction('markCheckinInReview') + '\nreturn markCheckinInReview;');
    await factory(sb, console)('row1');
    assert.deepStrictEqual(calls[0].fields, { status: 'in_review' });
    assert.deepStrictEqual(calls[0].eqs, [['id', 'row1'], ['status', 'pending']]);
  });

  await test('saveCoachReview: coach_note/coach_target yazar, status=responded + responded_at yapar, true döner', async () => {
    const { sb, calls } = makeSbSpy();
    const factory = new Function('sb', 'console', 'Date', extractFunction('saveCoachReview') + '\nreturn saveCoachReview;');
    const ok = await factory(sb, console, Date)('row1', 'İyi gidiyorsun', 'Protein artır');
    assert.strictEqual(ok, true);
    assert.strictEqual(calls[0].fields.coach_note, 'İyi gidiyorsun');
    assert.strictEqual(calls[0].fields.coach_target, 'Protein artır');
    assert.strictEqual(calls[0].fields.status, 'responded');
    assert.ok(calls[0].fields.responded_at);
    assert.deepStrictEqual(calls[0].eqs, [['id', 'row1']]);
  });

  await test('saveCoachReview: boş not/hedef null olarak gönderilir (boş string DEĞİL)', async () => {
    const { sb, calls } = makeSbSpy();
    const factory = new Function('sb', 'console', 'Date', extractFunction('saveCoachReview') + '\nreturn saveCoachReview;');
    await factory(sb, console, Date)('row1', '', '');
    assert.strictEqual(calls[0].fields.coach_note, null);
    assert.strictEqual(calls[0].fields.coach_target, null);
  });

  await test('markCheckinCompleted: status=completed yapar, true döner', async () => {
    const { sb, calls } = makeSbSpy();
    const factory = new Function('sb', 'console', extractFunction('markCheckinCompleted') + '\nreturn markCheckinCompleted;');
    const ok = await factory(sb, console)('row1');
    assert.strictEqual(ok, true);
    assert.deepStrictEqual(calls[0].fields, { status: 'completed' });
  });

  await test('rowId verilmezse hiçbiri sorgu atmaz, hata fırlatmaz', async () => {
    const { sb, calls } = makeSbSpy();
    const factory = new Function(
      'sb', 'console', 'Date',
      [extractFunction('markCheckinInReview'), extractFunction('saveCoachReview'), extractFunction('markCheckinCompleted')].join('\n')
      + '\nreturn {markCheckinInReview, saveCoachReview, markCheckinCompleted};'
    );
    const fns = factory(sb, console, Date);
    await assert.doesNotReject(() => fns.markCheckinInReview(null));
    assert.strictEqual(await fns.saveCoachReview(null, 'x', 'y'), false);
    assert.strictEqual(await fns.markCheckinCompleted(null), false);
    assert.deepStrictEqual(calls, []);
  });
}

console.log('== checkinStatusBadgeHtml / CHECKIN_STATUS_LABELS ==');
{
  const parts = [extractConst('CHECKIN_STATUS_LABELS'), extractConst('CHECKIN_STATUS_COLORS'), extractFunction('checkinStatusBadgeHtml')].join('\n');
  const sandbox = {};
  new Function('exports', parts + '\nexports.checkinStatusBadgeHtml = checkinStatusBadgeHtml;')(sandbox);
  const { checkinStatusBadgeHtml } = sandbox;
  test('4 durumun hepsi için bir rozet üretir', () => {
    ['pending', 'in_review', 'responded', 'completed'].forEach(s => {
      assert.ok(checkinStatusBadgeHtml(s).length > 0, s + ' için boş döndü');
    });
  });
  test('null/bilinmeyen durum için boş string döner (hata fırlatmaz)', () => {
    assert.strictEqual(checkinStatusBadgeHtml(null), '');
    assert.strictEqual(checkinStatusBadgeHtml(undefined), '');
    assert.strictEqual(checkinStatusBadgeHtml('garbage'), '');
  });
}

console.log('== coachStudentProfiles: admin kendi profilini listeden çıkarır ==');
{
  const parts = extractFunction('coachStudentProfiles');
  function run(allProfiles, currentId) {
    const factory = new Function('allProfiles', 'currentProfile', parts + '\nreturn coachStudentProfiles();');
    return factory(allProfiles, { id: currentId });
  }
  test('admin (currentProfile) listede varsa çıkarılır, diğerleri kalır', () => {
    const all = [{ id: 'admin1', name: 'Berkay' }, { id: 'u1', name: 'Ece' }, { id: 'u2', name: 'Semih' }];
    const students = run(all, 'admin1');
    assert.deepStrictEqual(students.map(s => s.id), ['u1', 'u2']);
  });
  test('tek kullanıcı varsa (sadece admin) boş dizi döner', () => {
    const all = [{ id: 'admin1' }];
    assert.deepStrictEqual(run(all, 'admin1'), []);
  });
}

console.log('== saveCheckinFromModal: status/requested_at SADECE öğrenci için yazılır ==');
{
  function makeHarness({ adminFlag }) {
    const saveCalls = [];
    const parts = [
      'const _checkinData = {weekStart:"2024-01-15", workout:{days:3,targetDays:3}, nutrition:{avgKcal:2000,targetKcal:2000,avgProtein:150}, weight:{change:0.2}};',
      'let _checkinFeedback = {energy:4, sleep:3};',
      'const evaluateCheckin = () => ({name:"x", lines:[], next:[]}), renderCoachCard = () => {};',
      extractFunction('saveCheckinFromModal'),
    ].join('\n');
    const elements = { checkinNoteInp: { value: 'haftalık not' } };
    const fakeDoc = {
      getElementById: (id) => elements[id] || null,
      createElement: () => ({ style: {}, textContent: '', remove: () => {} }),
      body: { appendChild: () => {} },
    };
    const factory = new Function(
      'activeProfile', 'isAdmin', 'document', 'saveCheckinRecord', 'localStorage', 'closeCheckinModal',
      'dismissCheckinBanner', 'renderCheckinCard', 'console',
      parts + '\nreturn saveCheckinFromModal;'
    );
    const fn = factory(
      () => ({ id: 'u1' }),
      () => adminFlag,
      fakeDoc,
      async (userId, weekStart, record, note, extra) => { saveCalls.push({ userId, weekStart, record, note, extra }); },
      { setItem: () => {}, getItem: () => null },
      () => {}, () => {}, () => {}, console,
    );
    return { fn, saveCalls };
  }

  await test('öğrenci (isAdmin=false) kaydedince status=pending + requested_at + feedback gönderilir', async () => {
    const h = makeHarness({ adminFlag: false });
    await h.fn();
    assert.strictEqual(h.saveCalls.length, 1);
    const { extra } = h.saveCalls[0];
    assert.strictEqual(extra.status, 'pending');
    assert.ok(extra.requested_at);
    assert.deepStrictEqual(extra.feedback, { energy: 4, sleep: 3 });
  });

  await test('admin kendi check-in\'ini kaydederken status/requested_at HİÇ gönderilmez (koç iş akışına girmez)', async () => {
    const h = makeHarness({ adminFlag: true });
    await h.fn();
    const { extra } = h.saveCalls[0];
    assert.ok(!('status' in extra), 'admin için status gönderilmemeli');
    assert.ok(!('requested_at' in extra), 'admin için requested_at gönderilmemeli');
    assert.deepStrictEqual(extra.feedback, { energy: 4, sleep: 3 });
  });
}

console.log(`\n${passed} geçti, ${failed} başarısız.`);
if (failed > 0) process.exit(1);

})();
