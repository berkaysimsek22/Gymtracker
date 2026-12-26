// Form koçunun saf tekrar sayacı: sentetik vücut noktalarıyla tekrar ve hata tespiti.
const assert = require('assert');
const { test } = require('./_extract.js');
global.ExInfo = require('../exercise-info.js').ExInfo || global.ExInfo;
const F = require('../form-coach.js');

// Önden görünüm, iki kol simetrik. armDeg: gövdeye göre kol açısı.
function raisePose(armDeg, earY = 0.30){
  const lm = Array.from({ length:33 }, () => ({ x:.5, y:.5, visibility:1 }));
  const sh = { l:{ x:.42, y:.40 }, r:{ x:.58, y:.40 } };
  const rad = armDeg * Math.PI / 180;
  lm[7] = { x:.45, y:earY, visibility:1 }; lm[8] = { x:.55, y:earY, visibility:1 };
  lm[11] = { ...sh.l, visibility:1 }; lm[12] = { ...sh.r, visibility:1 };
  lm[23] = { x:.44, y:.70, visibility:1 }; lm[24] = { x:.56, y:.70, visibility:1 };
  lm[13] = { x:sh.l.x - Math.sin(rad) * .15, y:sh.l.y + Math.cos(rad) * .15, visibility:1 };
  lm[14] = { x:sh.r.x + Math.sin(rad) * .15, y:sh.r.y + Math.cos(rad) * .15, visibility:1 };
  return lm;
}
function run(mode, poses){
  const a = F.createAnalyzer(mode); const out = [];
  poses.forEach((lm, i) => { const e = a.feed(i * 0.1, lm); if(e.type === 'rep') out.push(e); });
  return { reps:out, sum:a.summary() };
}
const sweep = (from, to, n) => Array.from({ length:n }, (_, i) => from + (to - from) * i / (n - 1));

test('hareket adı doğru moda eşlenir', () => {
  assert.strictEqual(F.modeFor('Cable Lateral Raise'), 'raise');
  assert.strictEqual(F.modeFor('Overhead Press'), 'ohp');
  assert.strictEqual(F.modeFor('Pull-Up'), 'vpull');
  assert.strictEqual(F.modeFor('Back Squat'), 'squat');
  assert.strictEqual(F.modeFor('Bayesian Cable Curl'), null);
});
test('temiz lateral raise tekrarı tam puan alır', () => {
  const up = sweep(10, 90, 12), down = sweep(90, 10, 12);
  const { reps } = run('raise', [...sweep(10,10,8), ...up, ...down, ...up, ...down].map(d => raisePose(d)));
  assert.strictEqual(reps.length, 2);
  reps.forEach(r => assert.deepStrictEqual(r.faults, []));
  assert.strictEqual(reps[0].score, 100);
});
test('yarım lateral raise ve omuz silkme yakalanır', () => {
  const poses = [...sweep(10,10,8).map(d => raisePose(d)),
    ...sweep(10, 60, 10).map(d => raisePose(d, 0.30 + (d - 10) / 50 * 0.08)),
    ...sweep(60, 10, 10).map(d => raisePose(d))];
  const { reps } = run('raise', poses);
  assert.strictEqual(reps.length, 1);
  assert.ok(reps[0].faults.includes('low_raise'));
  assert.ok(reps[0].faults.includes('shrug'));
  assert.ok(reps[0].score < 70);
});
test('görünmeyen noktalarda tekrar sayılmaz', () => {
  const lm = raisePose(80); lm[11].visibility = 0.1;
  const a = F.createAnalyzer('raise');
  assert.strictEqual(a.feed(0, lm).type, 'novis');
});
test('her hatanın uyarısı var, kaynak varsa tanımlı', () => {
  Object.values(F.FAULTS).forEach(f => { assert.ok(f.cue.length > 5); if(f.src) assert.ok(F.SOURCES[f.src]); });
});
