// Testlerin ortak yardımcısı: gym_tracker.html içinden bir const/let ya da
// fonksiyonu kaynak metni olarak çıkarır.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'gym_tracker.html'), 'utf-8');

function scanBalanced(i, open, close) {
  let depth = 0, inStr = false, strCh = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === '\\') { i++; continue; } if (c === strCh) inStr = false; continue; }
    if (c === '/' && src[i + 1] === '/') { const nl = src.indexOf('\n', i); i = nl === -1 ? src.length : nl; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e === -1 ? src.length : e + 1; continue; }
    if (c === "'" || c === '"' || c === '`') { inStr = true; strCh = c; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return i + 1; }
  }
  throw new Error('dengelenmemiş blok: ' + open);
}
function fn(name) {
  const m = new RegExp('^(async )?function ' + name + '\\(', 'm').exec(src);
  if (!m) throw new Error('fonksiyon yok: ' + name);
  let i = scanBalanced(m.index + m[0].length - 1, '(', ')');
  while (src[i] !== '{') i++;
  return src.slice(m.index, scanBalanced(i, '{', '}'));
}
function constant(name) {
  const m = new RegExp('^(const|let) ' + name + ' ?= ?', 'm').exec(src);
  if (!m) throw new Error('sabit yok: ' + name);
  const i = m.index + m[0].length, open = src[i];
  // '{' / '[' ile başlamıyorsa (sayı, metin, new Set(...)) ilk ';'e kadar
  const end = open === '{' ? scanBalanced(i, '{', '}') : open === '[' ? scanBalanced(i, '[', ']') : src.indexOf(';', i);
  return src.slice(m.index, end) + ';';
}
// parts'ı tek kapsamda çalıştırıp istenen adları döndürür; env dışarıdan verilen sahte bağımlılıklar.
function load(parts, names, env = {}) {
  return new Function(...Object.keys(env), parts.join('\n') + '\nreturn {' + names.join(',') + '};')(...Object.values(env));
}
let passed = 0, failed = 0;
const queue = [];
function test(name, run) { queue.push([name, run]); }
process.on('beforeExit', async () => {
  if (!queue.length) return;
  for (const [name, run] of queue.splice(0)) {
    try { await run(); passed++; console.log('  ok -', name); }
    catch (e) { failed++; console.error('  FAIL -', name, '\n    ', e.message); }
  }
  console.log(`\n${passed} geçti, ${failed} başarısız.`);
  process.exitCode = failed ? 1 : 0;
});
module.exports = { src, fn, constant, load, test };
