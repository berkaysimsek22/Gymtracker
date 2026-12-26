// "Koç" — kamerayla canlı form analizi. Video kaydedilmez, hiçbir yere gönderilmez:
// vücut noktaları telefonda (MediaPipe Pose Landmarker) bulunur, tekrarlar burada
// sayılıp puanlanır, set sonunda yalnız sayılar (tekrar, ortalama puan, hatalar)
// bu cihazda saklanır. Uyarılar ve açıklamalar kaynaklı; doğrudan deneye dayanmayan
// açıklamalar "biyomekanik açıklama" diye ayrıca işaretlenir.
(function(root){
'use strict';

// MediaPipe vücut noktaları
const P = { nose:0, lEar:7, rEar:8, lSh:11, rSh:12, lEl:13, rEl:14, lWr:15, rWr:16, lHip:23, rHip:24, lKn:25, rKn:26, lAn:27, rAn:28 };

function angle(a, b, c){ // b köşesindeki açı (derece)
  const v1x = a.x-b.x, v1y = a.y-b.y, v2x = c.x-b.x, v2y = c.y-b.y;
  const d = Math.hypot(v1x,v1y)*Math.hypot(v2x,v2y);
  if(!d) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (v1x*v2x+v1y*v2y)/d))) * 180 / Math.PI;
}
function fromVertical(top, bottom){ // gövdenin dikeyden sapması (derece)
  return Math.abs(Math.atan2(top.x-bottom.x, bottom.y-top.y)) * 180 / Math.PI;
}
const mid = (a, b) => ({ x:(a.x+b.x)/2, y:(a.y+b.y)/2 });
const vis = (lm, ids) => ids.every(i => lm[i] && (lm[i].visibility == null || lm[i].visibility > 0.5));
// Yandan çekimde kameraya yakın tarafı seç.
const sideOf = lm => ((lm[P.lSh].visibility||0)+(lm[P.lHip].visibility||0)+(lm[P.lKn].visibility||0)) >= ((lm[P.rSh].visibility||0)+(lm[P.rHip].visibility||0)+(lm[P.rKn].visibility||0)) ? 'l' : 'r';

const SOURCES = {
  rom: 'Schoenfeld ve Grgic (2020), SAGE Open Medicine derlemesi: tam hareket aralığı kısmi aralığa göre kas gelişimi için genelde eşit ya da daha iyi. Pedrosa ve ark. (2022): kasın uzadığı bölümün çalışılması özellikle önemli.',
  squat: 'Kubo ve ark. (2019), European Journal of Applied Physiology: derin squat, yarım squata göre kalça ve iç bacak kaslarında daha fazla gelişme sağladı.',
  tempo: 'Schoenfeld ve ark. (2015), Sports Medicine: 0,5–8 saniyelik tekrar süreleri benzer kas gelişimi sağlar. Bu yüzden tempo puanı az etkiler; uyarının amacı ağırlığı kontrolde tutmak.',
  bio_ohp: 'Biyomekanik açıklama (doğrudan bir deney değil): gövde geriye yaslandıkça hareket eğimli bench press\'e döner, iş üst göğse kayar ve bel omurlarına yük biner.',
  bio_raise: 'Biyomekanik açıklama (doğrudan bir deney değil): omuz kulağa doğru kalkınca trapez işi devralır, yan omuzdaki yük azalır.',
  bio_swing: 'Biyomekanik açıklama (doğrudan bir deney değil): sallanma momentum üretir, yükün bir kısmı sırt kaslarından alınır.',
  bio_squat: 'Biyomekanik açıklama (doğrudan bir deney değil): aşırı öne eğilme yükü bele ve kalçaya kaydırır; ayak bileği esnekliği ve bar konumuyla ilgili olabilir.'
};

const FAULTS = {
  lockout:       { cue:'Kolunu tepede tam uzat', pen:15, src:'rom' },
  shallow_ohp:   { cue:'Ağırlığı çene hizasına kadar indir', pen:25, src:'rom' },
  arch:          { cue:'Karnını sık, belini çukurlaştırma', pen:20, src:'bio_ohp' },
  low_raise:     { cue:'Omuz hizasına kadar kaldır', pen:20, src:'rom' },
  high_raise:    { cue:'Omuz hizasında dur', pen:10, src:'bio_raise' },
  shrug:         { cue:'Omzunu kulağına çekme', pen:15, src:'bio_raise' },
  asym:          { cue:'İki kolu eşit kaldır', pen:10, src:null },
  chin:          { cue:'Çeneni bara kadar getir', pen:25, src:'rom' },
  hang:          { cue:'Altta kollarını tam aç', pen:20, src:'rom' },
  swing:         { cue:'Sallanma, gövdeni sabit tut', pen:15, src:'bio_swing' },
  shallow_squat: { cue:'Daha derin in, uyluk yere paralel olsun', pen:25, src:'squat' },
  lean:          { cue:'Göğsünü dik tut', pen:15, src:'bio_squat' },
  fast:          { cue:'İnişi kontrollü yap', pen:10, src:'tempo' }
};

// Her hareket ailesi: value = hareketi temsil eden açı (dinlenmede küçük, işte büyük).
// restIn altına inince tekrar biter, startOut üstüne çıkınca başlar.
const MODES = {
  ohp: {
    label:'Omuz press', view:'Telefonu yan tarafına koy, tüm üst vücudun kadrajda olsun.',
    need:[P.lSh,P.rSh,P.lEl,P.rEl,P.lWr,P.rWr,P.lHip,P.rHip],
    value: lm => (angle(lm[P.lSh],lm[P.lEl],lm[P.lWr]) + angle(lm[P.rSh],lm[P.rEl],lm[P.rWr])) / 2,
    restIn:110, startOut:125, descentAfterPeak:true,
    sample: (lm, acc, v, rest) => { if(rest) return; acc.lean = Math.max(acc.lean||0, fromVertical(mid(lm[P.lSh],lm[P.rSh]), mid(lm[P.lHip],lm[P.rHip]))); },
    judge: acc => [acc.peak < 160 && 'lockout', acc.restMin > 95 && 'shallow_ohp', acc.lean > 15 && 'arch'].filter(Boolean)
  },
  raise: {
    label:'Lateral raise', view:'Telefonu karşına koy, iki kolun ve kafan kadrajda olsun.',
    need:[P.lEar,P.rEar,P.lSh,P.rSh,P.lEl,P.rEl,P.lHip,P.rHip],
    value: lm => (angle(lm[P.lHip],lm[P.lSh],lm[P.lEl]) + angle(lm[P.rHip],lm[P.rSh],lm[P.rEl])) / 2,
    restIn:35, startOut:45, descentAfterPeak:true,
    sample: (lm, acc, v, rest) => {
      const neck = ((lm[P.lSh].y-lm[P.lEar].y) + (lm[P.rSh].y-lm[P.rEar].y)) / 2;
      if(rest){ acc.neckBase = acc.neckBase == null ? neck : acc.neckBase*0.9 + neck*0.1; return; }
      acc.neckMin = Math.min(acc.neckMin == null ? 9 : acc.neckMin, neck);
      if(v > 50) acc.asym = Math.max(acc.asym||0, Math.abs(angle(lm[P.lHip],lm[P.lSh],lm[P.lEl]) - angle(lm[P.rHip],lm[P.rSh],lm[P.rEl])));
    },
    judge: acc => [acc.peak < 75 && 'low_raise', acc.peak > 110 && 'high_raise',
      acc.neckBase > 0 && acc.neckMin / acc.neckBase < 0.75 && 'shrug', acc.asym > 15 && 'asym'].filter(Boolean)
  },
  vpull: {
    label:'Barfiks / lat çekiş', view:'Telefonu karşına koy, eller ve kalça kadrajda olsun.',
    need:[P.nose,P.lSh,P.rSh,P.lEl,P.rEl,P.lWr,P.rWr,P.lHip,P.rHip],
    value: lm => 180 - (angle(lm[P.lSh],lm[P.lEl],lm[P.lWr]) + angle(lm[P.rSh],lm[P.rEl],lm[P.rWr])) / 2,
    restIn:45, startOut:55, descentAfterPeak:true,
    sample: (lm, acc, v, rest) => { if(rest) return;
      const chin = lm[P.nose].y - (lm[P.lWr].y + lm[P.rWr].y) / 2;
      acc.chinBest = Math.min(acc.chinBest == null ? 9 : acc.chinBest, chin);
      const hx = (lm[P.lHip].x + lm[P.rHip].x) / 2;
      acc.hipMin = Math.min(acc.hipMin == null ? 9 : acc.hipMin, hx); acc.hipMax = Math.max(acc.hipMax == null ? -9 : acc.hipMax, hx);
    },
    judge: acc => [acc.chinBest > 0.02 && 'chin', acc.restMin > 30 && 'hang', (acc.hipMax - acc.hipMin) > 0.08 && 'swing'].filter(Boolean)
  },
  squat: {
    label:'Squat', view:'Telefonu yan tarafına, kalça hizasına koy; baştan ayağa kadrajda ol.',
    need:[P.lSh,P.rSh,P.lHip,P.rHip,P.lKn,P.rKn,P.lAn,P.rAn],
    value: lm => { const s = sideOf(lm); return 180 - angle(lm[s==='l'?P.lHip:P.rHip], lm[s==='l'?P.lKn:P.rKn], lm[s==='l'?P.lAn:P.rAn]); },
    restIn:25, startOut:35, descentAfterPeak:false,
    sample: (lm, acc, v, rest) => { if(rest) return; const s = sideOf(lm); acc.lean = Math.max(acc.lean||0, fromVertical(lm[s==='l'?P.lSh:P.rSh], lm[s==='l'?P.lHip:P.rHip])); },
    judge: acc => [acc.peak < 80 && 'shallow_squat', acc.lean > 55 && 'lean'].filter(Boolean)
  }
};

function modeFor(name){
  try{
    const h = root.ExInfo && root.ExInfo.bul(name);
    if(h && MODES[h.aile]) return h.aile;
  }catch(e){}
  const n = String(name||'').toLowerCase();
  if(/lateral|yana açış/.test(n)) return 'raise';
  if(/overhead|shoulder press|omuz pres|military/.test(n)) return 'ohp';
  if(/pull-?up|chin-?up|barfiks|pulldown/.test(n)) return 'vpull';
  if(/squat/.test(n)) return 'squat';
  return null;
}

// Kare kare beslenen tekrar sayacı. feed() olayları döner: {type:'rep', score, faults} ya da {type:'novis'}.
function createAnalyzer(modeId){
  const m = MODES[modeId];
  let ema = null, state = 'rest', acc = null, restMin = Infinity, reps = [], lastT = 0;
  function feed(t, lm){
    if(!lm || !vis(lm, m.need)) return { type:'novis' };
    const raw = m.value(lm);
    ema = ema == null ? raw : ema * 0.6 + raw * 0.4;
    const v = ema; lastT = t;
    if(state === 'rest'){
      restMin = Math.min(restMin, v);
      if(!acc) acc = {};
      if(v <= m.startOut) m.sample(lm, acc, v, true); // dinlenme ölçümleri (ör. boyun mesafesi)
      else {
        const base = acc; acc = { peak:v, peakT:t, startT:t, restMin, neckBase:base.neckBase };
        state = 'work'; m.sample(lm, acc, v, false);
      }
      return { type:'tick', value:v };
    }
    if(v > acc.peak){ acc.peak = v; acc.peakT = t; }
    m.sample(lm, acc, v, false);
    if(v < m.restIn){
      const descent = m.descentAfterPeak ? (t - acc.peakT) : (acc.peakT - acc.startT);
      const faults = m.judge(acc);
      if(descent > 0 && descent < 0.4) faults.push('fast');
      const score = Math.max(0, 100 - faults.reduce((s, f) => s + FAULTS[f].pen, 0));
      const rep = { n: reps.length + 1, score, faults, peak: Math.round(acc.peak) };
      reps.push(rep);
      state = 'rest'; restMin = v; acc = { neckBase: acc.neckBase };
      return { type:'rep', ...rep };
    }
    return { type:'tick', value:v };
  }
  function summary(){
    const count = {};
    reps.forEach(r => r.faults.forEach(f => count[f] = (count[f]||0) + 1));
    const top = Object.entries(count).sort((a,b) => b[1]-a[1]).map(([f,c]) => ({ id:f, count:c, ...FAULTS[f] }));
    const avg = reps.length ? Math.round(reps.reduce((s, r) => s + r.score, 0) / reps.length) : null;
    return { mode:modeId, reps:reps.length, avg, faults:top, list:reps.map(r => r.score) };
  }
  return { feed, summary, get reps(){ return reps; } };
}

const Core = { angle, fromVertical, MODES, FAULTS, SOURCES, P, modeFor, createAnalyzer };
root.FormCore = Core;
if(typeof module !== 'undefined' && module.exports){ module.exports = Core; return; }

// ── Arayüz ─────────────────────────────────────────────
// Kütüphane repoda (vendor/), yalnız Koç açılınca yüklenir. Model dosyası (~5 MB) Google'ın
// sunucusundan ilk açılışta iner, sonra tarayıcı önbelleğinde kalır.
const MP_URL = new URL('vendor/mediapipe-tasks-vision-0.10.14', document.baseURI).href;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const esc = v => (typeof escapeHtml === 'function') ? escapeHtml(v) : String(v==null?'':v).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BONES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
let landmarker = null, S = null;

async function getLandmarker(){
  if(landmarker) return landmarker;
  const vision = await import(`${MP_URL}/vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(`${MP_URL}/wasm`);
  landmarker = await vision.PoseLandmarker.createFromOptions(files, {
    baseOptions:{ modelAssetPath: MODEL, delegate:'GPU' }, runningMode:'VIDEO', numPoses:1
  });
  return landmarker;
}

function speak(text){
  try{
    if(!('speechSynthesis' in window) || !S || !S.voice) return;
    const now = performance.now();
    if(now - S.lastSpoke < 2500 || (S.lastText === text && now - S.lastSpoke < 8000)) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'tr-TR'; u.rate = 1.05;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
    S.lastSpoke = now; S.lastText = text;
  }catch(e){}
}

function overlayHtml(m, name){
  return `<div id="fcWrap" style="position:fixed;inset:0;z-index:9999;background:#000;color:#fff;display:flex;flex-direction:column">
    <div style="position:relative;flex:1;overflow:hidden">
      <video id="fcVideo" playsinline muted autoplay style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>
      <canvas id="fcCanvas" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
      <div style="position:absolute;top:0;left:0;right:0;padding:calc(env(safe-area-inset-top) + 10px) 14px 10px;background:linear-gradient(#000c,#0000)">
        <div style="font-size:12px;opacity:.75">${esc(name)} · ${esc(m.label)}</div>
        <div style="display:flex;align-items:baseline;gap:14px">
          <div><span id="fcReps" style="font-size:44px;font-weight:800">0</span> <span style="opacity:.7">tekrar</span></div>
          <div><span id="fcScore" style="font-size:28px;font-weight:700">–</span> <span style="opacity:.7">son puan</span></div>
        </div>
        <div id="fcCue" style="font-size:18px;font-weight:600;min-height:24px;color:#FFD400">${esc(m.view)}</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;padding:10px 14px calc(env(safe-area-inset-bottom) + 10px);background:#111">
      <button class="btn btn-outline btn-sm" onclick="FormCoach.flip()">🔄 Kamera</button>
      <button class="btn btn-outline btn-sm" id="fcVoiceBtn" onclick="FormCoach.voice()">🔊 Ses açık</button>
      <button class="btn btn-sm" style="flex:1" onclick="FormCoach.finish()">Seti bitir</button>
    </div>
  </div>`;
}

function draw(lm, color){
  const c = S.canvas, v = S.video, ctx = c.getContext('2d');
  const w = c.width = c.clientWidth * devicePixelRatio, h = c.height = c.clientHeight * devicePixelRatio;
  ctx.clearRect(0, 0, w, h);
  if(!lm) return;
  // video object-fit:cover hesabı
  const vw = v.videoWidth || 1, vh = v.videoHeight || 1, sc = Math.max(w / vw, h / vh);
  const ox = (w - vw * sc) / 2, oy = (h - vh * sc) / 2;
  const X = p => { const x = ox + p.x * vw * sc; return S.mirror ? w - x : x; }, Y = p => oy + p.y * vh * sc;
  ctx.lineWidth = 4 * devicePixelRatio; ctx.strokeStyle = color; ctx.fillStyle = '#fff';
  BONES.forEach(([a, b]) => { if(lm[a] && lm[b]){ ctx.beginPath(); ctx.moveTo(X(lm[a]), Y(lm[a])); ctx.lineTo(X(lm[b]), Y(lm[b])); ctx.stroke(); } });
  [0,11,12,13,14,15,16,23,24,25,26,27,28].forEach(i => { if(lm[i]){ ctx.beginPath(); ctx.arc(X(lm[i]), Y(lm[i]), 5 * devicePixelRatio, 0, 7); ctx.fill(); } });
}

function loop(){
  if(!S || !S.running) return;
  const v = S.video;
  if(v.readyState >= 2 && v.currentTime !== S.lastVT){
    S.lastVT = v.currentTime;
    const t = performance.now() / 1000;
    let lm = null;
    try{ const r = landmarker.detectForVideo(v, performance.now()); lm = r.landmarks && r.landmarks[0]; }catch(e){}
    const ev = S.an.feed(t, lm);
    const cueEl = document.getElementById('fcCue');
    if(ev.type === 'novis'){ if(cueEl) cueEl.textContent = S.mode.view; draw(lm, '#888'); }
    else if(ev.type === 'rep'){
      document.getElementById('fcReps').textContent = ev.n;
      document.getElementById('fcScore').textContent = ev.score;
      const f = ev.faults[0];
      const text = f ? FAULTS[f].cue : (ev.score >= 90 ? 'Güzel tekrar' : '');
      if(cueEl) cueEl.textContent = text;
      if(f) speak(FAULTS[f].cue); else speak(String(ev.n));
      S.flash = { color: f ? '#ef4444' : '#22c55e', until: t + 0.6 };
      draw(lm, S.flash.color);
    } else draw(lm, S.flash && S.flash.until > t ? S.flash.color : '#FFD400');
  }
  S.raf = requestAnimationFrame(loop);
}

async function startCamera(){
  if(S.stream) S.stream.getTracks().forEach(t => t.stop());
  S.stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:S.facing, width:{ ideal:1280 }, height:{ ideal:720 } }, audio:false });
  S.video.srcObject = S.stream;
  S.mirror = S.facing === 'user';
  S.video.style.transform = S.mirror ? 'scaleX(-1)' : '';
  await S.video.play();
}

function close(){
  if(!S) return;
  S.running = false; cancelAnimationFrame(S.raf);
  if(S.stream) S.stream.getTracks().forEach(t => t.stop());
  try{ speechSynthesis.cancel(); }catch(e){}
  document.getElementById('fcWrap')?.remove();
  S = null;
}

function saveSummary(sum){
  try{
    const uid = (typeof activeProfile === 'function' && activeProfile()?.id) || 'anon';
    const k = 'lockin_formcoach_' + uid;
    const list = JSON.parse(localStorage.getItem(k) || '[]');
    list.push({ date: new Date().toISOString().slice(0,10), exercise: S.name, mode: sum.mode, reps: sum.reps, avg: sum.avg, faults: sum.faults.map(f => f.id) });
    localStorage.setItem(k, JSON.stringify(list.slice(-300)));
  }catch(e){}
}

function showSummary(sum, name){
  const body = !sum.reps ? `<div style="font-size:14px;line-height:1.5">Tekrar algılanmadı. ${esc(MODES[sum.mode].view)}</div>` : `
    <div style="display:flex;gap:18px;align-items:baseline"><div><span style="font-size:36px;font-weight:800">${sum.reps}</span> tekrar</div><div><span style="font-size:36px;font-weight:800">${sum.avg}</span>/100 ort.</div></div>
    <div style="display:flex;gap:4px;align-items:flex-end;height:44px;margin:10px 0">${sum.list.map(s => `<div title="${s}" style="flex:1;height:${Math.max(8, s * .44)}px;border-radius:3px;background:${s>=80?'#22c55e':s>=60?'#FFD400':'#ef4444'}"></div>`).join('')}</div>
    ${sum.faults.length ? sum.faults.slice(0,3).map(f => `<div style="margin-top:10px"><div style="font-size:14px;font-weight:600">${esc(f.cue)} <span style="color:var(--muted);font-weight:400">· ${f.count}/${sum.reps} tekrar</span></div>
      ${f.src ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;line-height:1.45">${esc(SOURCES[f.src])}</div>` : ''}</div>`).join('') : '<div style="font-size:14px;margin-top:6px">Form hatası algılanmadı. 👏</div>'}
    <div style="font-size:11px;color:var(--muted);margin-top:12px;line-height:1.45">Puan tek kameradan yapılan bir tahmindir, tıbbi değerlendirme değildir. Ağrı hissedersen hareketi bırak.</div>`;
  const el = document.createElement('div');
  el.id = 'fcSum';
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center';
  el.innerHTML = `<div style="background:var(--surface);color:var(--text, inherit);width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:18px 18px calc(env(safe-area-inset-bottom) + 18px);max-height:85vh;overflow:auto">
    <div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--text-sub)">Set özeti · ${esc(name)}</div>
    <div style="margin-top:8px">${body}</div>
    <button class="btn btn-sm" style="width:100%;margin-top:14px" onclick="document.getElementById('fcSum').remove()">Tamam</button></div>`;
  document.body.appendChild(el);
}

const FormCoach = {
  supports: name => !!modeFor(name),
  async open(name){
    const modeId = modeFor(name);
    if(!modeId) return;
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ alert('Bu tarayıcı kameraya erişim vermiyor.'); return; }
    if(S) close();
    const m = MODES[modeId];
    document.body.insertAdjacentHTML('beforeend', overlayHtml(m, name));
    S = { name, modeId, mode:m, an:createAnalyzer(modeId), video:document.getElementById('fcVideo'), canvas:document.getElementById('fcCanvas'),
      facing:'user', voice:true, lastSpoke:0, lastText:'', running:false };
    const cue = document.getElementById('fcCue');
    try{
      cue.textContent = 'Kamera açılıyor…';
      await startCamera();
      cue.textContent = 'Hareket modeli yükleniyor… (ilk açılışta birkaç saniye)';
      await getLandmarker();
      if(!S) return;
      cue.textContent = m.view;
      S.running = true; loop();
    }catch(e){
      console.error('FormCoach error:', e);
      const msg = e && e.name === 'NotAllowedError' ? 'Kamera izni verilmedi. Tarayıcı ayarlarından izin verip tekrar dene.' : 'Koç başlatılamadı. İnternet bağlantını kontrol et ve tekrar dene.';
      close(); alert(msg);
    }
  },
  async flip(){ if(!S) return; S.facing = S.facing === 'user' ? 'environment' : 'user'; try{ await startCamera(); }catch(e){} },
  voice(){ if(!S) return; S.voice = !S.voice; const b = document.getElementById('fcVoiceBtn'); if(b) b.textContent = S.voice ? '🔊 Ses açık' : '🔇 Ses kapalı'; if(!S.voice) try{ speechSynthesis.cancel(); }catch(e){} },
  finish(){
    if(!S) return;
    const sum = S.an.summary(), name = S.name;
    if(sum.reps) saveSummary(sum);
    close(); showSummary(sum, name);
  },
  history(){ try{ const uid = (typeof activeProfile === 'function' && activeProfile()?.id) || 'anon'; return JSON.parse(localStorage.getItem('lockin_formcoach_' + uid) || '[]'); }catch(e){ return []; } }
};
root.FormCoach = FormCoach;
})(typeof window !== 'undefined' ? window : globalThis);
