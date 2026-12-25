// Her hareketin animasyonu ve anlatımı var mı, "Değiştir" doğru seçenek veriyor mu?
const assert = require('assert');
const { src, constant, fn, load, test } = require('./_extract');
const Info = require('../exercise-info.js'), Anim = require('../exercise-anim.js');
const { EXERCISE_DB } = load([constant('EXERCISE_DB')], ['EXERCISE_DB']);

test('EXERCISE_DB: her hareketin animasyonu, 3 adımı ve en az 2 hatası var', () => {
  const bad = EXERCISE_DB.filter(e => {
    const h = Info.bul(e.name), a = h && Info.anlat(e.name);
    return !h || !Anim.LIST[h.anim] || a.adimlar.length < 3 || a.hatalar.length < 2;
  }).map(e => e.name);
  assert.deepStrictEqual(bad, []);
});
test('koddaki hazır programlarda geçen her hareket tanınır', () => {
  const names = new Set([...src.matchAll(/\{name:'([^']+)',\s*muscle:/g)].map(m => m[1]));
  names.delete('Yeni Egzersiz');
  assert.ok(names.size > 100);
  assert.deepStrictEqual([...names].filter(n => !Info.bul(n)), []);
});
test('katalogdaki her hareket EXERCISE_DB\'de aranabilir (seçilince kas etiketi gelir)', () => {
  const have = new Set(EXERCISE_DB.map(e => Info.bul(e.name).ad));
  const missing = Info.LISTE.filter(h => h.kalip !== 'neck' && !have.has(h.ad)).map(h => h.ad);
  assert.deepStrictEqual(missing, []);
});
test('kısmi ad eşleşmez, büyük/küçük harf ve tire fark etmez', () => {
  assert.strictEqual(Info.bul('Row'), null);
  assert.strictEqual(Info.bul(''), null);
  assert.strictEqual(Info.bul('pull up').ad, Info.bul('Pull-Up').ad);
});
test('Değiştir: ekipman ve sakatlığa uyar, günde olanı ve kendisini önermez', () => {
  const k = { equipment: ['db'], injuries: ['omuz'], level: 'beginner' };
  for (const h of Info.LISTE) for (const m of Info.muadiller(h.ad, k, ['Push-Up'])) {
    assert.ok(Info.uygun(m, k), `${h.ad} > ${m.ad}`);
    assert.ok(m.ad !== h.ad && m.ad !== 'Push-Up');
  }
  assert.ok(Info.muadiller('Back Squat', { equipment: ['salon'] }, []).length >= 3);
});
test('GIF önbelleği yalnız tam adla eşleşir', () => {
  const { exInfo, findExerciseDbRow, exerciseGifCache } = load([fn('normalizeExName'), 'const exerciseGifCache=new Map([["band squat row",{gif_url:"x"}],["barbell row",{gif_url:"y"}]]);', fn('exInfo'), fn('findExerciseDbRow')],
    ['exInfo', 'findExerciseDbRow', 'exerciseGifCache'], { ExInfo: Info, ExAnim: Anim });
  assert.ok(exInfo('Barbell Row') && exerciseGifCache.size === 2);
  assert.strictEqual(findExerciseDbRow('Row'), null);
  assert.strictEqual(findExerciseDbRow('Barbell Row').gif_url, 'y');
});
test('hareket değişince set ve dinlenme kalır; süreli harekette hedef değişir', () => {
  const { swappedExercise } = load([constant('EXERCISE_DB'), fn('normalizeExName'), fn('swappedExercise')], ['swappedExercise']);
  const a = swappedExercise({ name: 'Back Squat', sets: 5, reps: '5', restSec: 180, muscle: 'x', setsDef: [1] }, 'Leg Press');
  assert.deepStrictEqual([a.name, a.sets, a.reps, a.restSec, a.setsDef.length], ['Leg Press', 5, '5', 180, 1]);
  const b = swappedExercise({ name: 'Crunch', sets: 3, reps: '15', restSec: 45, setsDef: [1] }, 'Plank');
  assert.ok(/sn/.test(b.reps) && !b.setsDef);
});
test('parantezli ad kendi hareketini bulur, tanınmayan parantez düz ada düşer', () => {
  assert.strictEqual(Info.bul('Seated Cable Row (Flared Elbows)').anim, 'flarerow');
  assert.strictEqual(Info.bul('seated cable row flared elbows').anim, 'flarerow');
  assert.strictEqual(Info.bul('Seated Cable Row').anim, 'cablerow');
  assert.strictEqual(Info.bul('Seated Cable Row (Geniş)').anim, 'cablerow');
  assert.strictEqual(Info.bul('Seated W Raise').anim, 'wraise');
});
