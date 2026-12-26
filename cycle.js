// Döngüye uyumlu günlük öneri (yalnız kadın profillerinde, isteğe bağlı).
// Varsayılan öneri döngü evresine göre (kanıtı olan notlarla); isteğe bağlı sabah
// kaydı doldurulursa öneri o günkü hisse göre değişir.
// Sebep: araştırmalar döngü evresinin kuvvet performansına ve antrenman
// adaptasyonuna anlamlı bir etkisini göstermiyor (Colenso-Semple ve ark., 2023;
// McNulty ve ark., 2020), ama kişinin o günkü enerjisi, uykusu ve ağrısı değişiyor.
// Veriler yalnız bu cihazda (localStorage) tutulur, sunucuya gitmez.
(function(root){
'use strict';

const DAY = 86400000;
const toDate = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const fmt = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY);

const SOURCES = {
  phase: 'Colenso-Semple ve ark. (2023), Frontiers in Sports and Active Living: döngü evresinin akut kuvvete ve kuvvet antrenmanı adaptasyonuna etkisi gösterilemedi.',
  early: 'McNulty ve ark. (2020), Sports Medicine meta-analizi: regl günlerinde performansta küçük ve belirsiz bir düşüş olabilir; kişiden kişiye değişir.',
  rmr: 'Benton ve ark. (2020), sistematik derleme: luteal evrede dinlenik enerji harcaması bir miktar artabilir.',
  iron: 'ABD Ulusal Sağlık Enstitüleri (NIH ODS): regl gören kadınlarda demir ihtiyacı daha yüksektir (19–50 yaş için günlük 18 mg).',
  protein: 'Morton ve ark. (2018), British Journal of Sports Medicine: kas kazanımı için günlük ~1,6 g/kg protein yeterli; döngüye göre değiştirmeye gerek yok.',
  rir: 'Refalo ve ark. (2023), Sports Medicine: failure\'a gitmeden (1–3 tekrar yedekle) yapılan setler de kas gelişimini büyük ölçüde sağlar.',
  pain: 'Armour ve ark. (2019), Cochrane derlemesi: düzenli egzersiz regl ağrısının şiddetini azaltabilir (kanıt kalitesi düşük-orta).',
  foll: 'Sung ve ark. (2014), SpringerPlus: foliküler evrede yoğunlaştırılan kuvvet antrenmanı daha fazla kazanım sağladı; küçük bir çalışma, kanıt sınırlı.',
  acl: 'Herzberg ve ark. (2017), Orthopaedic Journal of Sports Medicine: yumurtlama öncesi dönemde diz ön çapraz bağ sakatlığı biraz daha sık görülebilir; kanıt düşük kaliteli.',
  temp: 'Yumurtlamadan sonra progesteron vücut ısısını yaklaşık 0,3–0,5 °C yükseltir; sıcakta terleme ve sıvı kaybı artabilir.',
  red: 'IOC uzlaşı bildirisi (Mountjoy ve ark., 2023): 3 ay veya daha uzun regl olmaması düşük enerji alımının (RED-S) işareti olabilir; doktor değerlendirmesi gerekir.'
};

// Geçmiş regl başlangıçlarından ortalama döngü uzunluğu (21–45 gün arası geçerli aralıklar).
function avgCycleLength(starts, fallback){
  const s = [...new Set(starts||[])].sort();
  const gaps = [];
  for(let i=1;i<s.length;i++){ const g = daysBetween(s[i-1], s[i]); if(g>=21 && g<=45) gaps.push(g); }
  const last = gaps.slice(-6);
  if(!last.length) return fallback || 28;
  return Math.round(last.reduce((a,b)=>a+b,0)/last.length);
}
function isIrregular(starts){
  const s = [...new Set(starts||[])].sort();
  const gaps = [];
  for(let i=1;i<s.length;i++) gaps.push(daysBetween(s[i-1], s[i]));
  const last = gaps.slice(-6);
  if(last.length < 2) return false;
  return Math.max(...last) - Math.min(...last) > 7;
}

// Evre tahmini. Hormonal doğum kontrolünde evre kullanılmaz.
function phaseFor(state, today){
  if(!state || !state.lastStart) return null;
  const hormonal = ['pill','hormonal_iud','other_hormonal'].includes(state.contraception);
  const len = avgCycleLength(state.starts, state.avgLen);
  const day = daysBetween(state.lastStart, today) + 1;
  if(day < 1) return null;
  const ovu = len - 14;
  let id;
  if(day <= 5) id = 'menstrual';
  else if(day < ovu - 1) id = 'follicular';
  else if(day <= ovu + 1) id = 'ovulation';
  else if(day <= len - 6) id = 'early_luteal';
  else if(day <= len + 7) id = 'late_luteal';
  else id = 'late';
  const lowConfidence = hormonal || isIrregular(state.starts) || id === 'late';
  return { id, day, len, hormonal, lowConfidence };
}
const PHASE_LABEL = { menstrual:'Regl dönemi', follicular:'Foliküler evre', ovulation:'Yumurtlama dönemi', early_luteal:'Erken luteal evre', late_luteal:'Geç luteal evre', late:'Regl gecikmiş görünüyor' };
// Evre etkisi küçük tutulur: araştırmalar belirgin bir performans farkı göstermiyor.
const PHASE_PRIOR = { menstrual:55, follicular:65, ovulation:65, early_luteal:62, late_luteal:58, late:60 };

// Sabah kaydı: energy/sleep/mood 1–5, pain 'none'|'mild'|'strong'.
function checkinScore(c){
  if(!c) return null;
  const avg = ((c.energy||3) + (c.sleep||3) + (c.mood||3)) / 3;
  let s = 20 + (avg - 1) * 20; // 1→20, 3 (normal his)→60, 5→100
  if(c.pain === 'strong') s -= 25; else if(c.pain === 'mild') s -= 10;
  return Math.max(0, Math.min(100, Math.round(s)));
}
function readiness(checkin, phase){
  const c = checkinScore(checkin);
  if(c == null) return null;
  if(!phase || phase.lowConfidence) return c;
  return Math.round(0.75 * c + 0.25 * PHASE_PRIOR[phase.id]);
}
function dayType(score){
  if(score == null) return null;
  if(score >= 80) return { id:'strong', label:'Güçlü gün', advice:'Programın tam. Ana harekette kiloyu artırmayı deneyebilirsin.' };
  if(score >= 55) return { id:'normal', label:'Normal gün', advice:'Programı olduğu gibi yap.' };
  if(score >= 35) return { id:'light', label:'Hafif gün', advice:'Isınma setinden sonra tek çalışma seti yap ve failure\'a gitme: 2 tekrar yedekte bırak. Toplam iş yaklaşık üçte bir azalır.' };
  return { id:'recovery', label:'Toparlanma günü', advice:'Bugün ağırlık yok: 20–30 dakika yürüyüş, mobilite ve esneme.' };
}

// Sabah kaydı yokken evreye göre varsayılan öneri. Kanıt evreye göre hacim
// düşürmeyi desteklemediği için varsayılan her evrede "normal gün"; evreye
// özgü olan, kanıtı olan küçük notlar.
function phaseDefault(phase){
  const normal = { id:'normal', label:'Normal gün', advice:'Programı olduğu gibi yap.' };
  if(!phase || phase.hormonal) return { day:normal, notes:[] };
  const notes = {
    menstrual: [{ text:'Programına devam et. Antrenman regl ağrısını azaltabilir. Ağrın güçlüyse sabah kaydını doldur, program hafifletilir.', src:'pain' },
                { text:'Bu günlerde performansta küçük bir düşüş olabilir ama herkeste görülmez; kendini iyi hissediyorsan normal çalış.', src:'early' }],
    follicular: [{ text:'Ana harekette kilo artırmayı denemek için iyi bir dönem olabilir.', src:'foll' }],
    ovulation: [{ text:'Zıplama ve ani yön değiştirme içeren hareketlerden önce ısınmayı atlama.', src:'acl' }],
    early_luteal: [{ text:'Vücut ısın biraz yüksek: antrenmanda her zamankinden fazla su iç.', src:'temp' }],
    late_luteal: [{ text:'Vücut ısın biraz yüksek: antrenmanda her zamankinden fazla su iç.', src:'temp' },
                  { text:'Regl öncesi belirtilerin (yorgunluk, şişkinlik, gerginlik) varsa sabah kaydını doldur, program ona göre ayarlanır.', src:null }],
    late: []
  };
  return { day:normal, notes:notes[phase.id] || [] };
}

function nutritionTips(phase, checkin){
  const tips = [];
  if(phase && !phase.hormonal && phase.id === 'menstrual') tips.push({ text:'Demirden zengin besinler ekle: kırmızı et, mercimek, nohut, ıspanak; yanına C vitamini (limon, biber) emilimi artırır.', src:'iron' });
  if(phase && !phase.lowConfidence && (phase.id === 'early_luteal' || phase.id === 'late_luteal') && checkin && checkin.appetite) tips.push({ text:'İştahın arttıysa bu evrede günlük hedefe 100–150 kcal eklemek makul. Bunu protein ve lifli besinlerle yap.', src:'rmr' });
  if(checkin && checkin.bloat) tips.push({ text:'Şişkinlik için tuzlu ve paketli yiyecekleri azalt, suyu artır.', src:null });
  tips.push({ text:'Proteini her gün aynı tut: kilogram başına yaklaşık 1,6 g.', src:'protein' });
  return tips;
}

function alerts(state, today){
  const out = [];
  if(!state || !state.lastStart) return out;
  const since = daysBetween(state.lastStart, today);
  const hormonal = ['pill','hormonal_iud','other_hormonal'].includes(state.contraception);
  if(since >= 90 && !hormonal) out.push({ level:'warn', text:'3 aydır regl kaydı yok. Bu bir doktor değerlendirmesi gerektirir; gebelik olasılığı ya da düşük enerji alımı olabilir. Bu süre boyunca uygulama kalori açığı önermemeli.', src:'red' });
  const len = avgCycleLength(state.starts, state.avgLen);
  if(len < 21 || len > 35) out.push({ level:'info', text:'Ortalama döngün 21–35 gün aralığının dışında görünüyor. Bunu bir kadın doğum uzmanıyla konuşmak iyi olur.', src:null });
  return out;
}

const Core = { phaseDefault, avgCycleLength, isIrregular, phaseFor, checkinScore, readiness, dayType, nutritionTips, alerts, PHASE_LABEL, PHASE_PRIOR, SOURCES, daysBetween, fmt };
root.CycleCore = Core;
if(typeof module !== 'undefined' && module.exports){ module.exports = Core; return; }

// ── Arayüz ─────────────────────────────────────────────
const esc = v => (typeof escapeHtml === 'function') ? escapeHtml(v) : String(v==null?'':v).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayKey = () => fmt(new Date());
const keyFor = uid => 'lockin_cycle_' + uid;
function load(uid){ try{ return JSON.parse(localStorage.getItem(keyFor(uid))) || null; }catch(e){ return null; } }
function save(uid, s){ try{ localStorage.setItem(keyFor(uid), JSON.stringify(s)); }catch(e){} }
function profile(){ try{ return typeof activeProfile === 'function' ? activeProfile() : null; }catch(e){ return null; } }
function eligible(p){
  if(!p || p.gender !== 'female') return false;
  const flags = Array.isArray(p.health_flags) ? p.health_flags : [];
  return !flags.includes('pregnancy');
}
let ui = { draft:{}, open:false };

const card = inner => `<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px">${inner}</div>`;
const head = (t, sub) => `<div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;font-weight:500;color:var(--text-sub)">${t}</div>${sub?`<div style="font-size:20px;font-weight:700;letter-spacing:-.02em;margin:2px 0 8px">${sub}</div>`:''}`;
const chip = (on, label, call) => `<button type="button" onclick="${call}" style="padding:7px 11px;border-radius:999px;border:1px solid ${on?'var(--acc)':'var(--border)'};background:${on?'var(--acc-dim)':'transparent'};color:inherit;font-size:13px;cursor:pointer">${label}</button>`;
const srcLine = id => id && SOURCES[id] ? `<div style="font-size:11px;color:var(--muted);margin-top:3px">Kaynak: ${esc(SOURCES[id])}</div>` : '';

function renderSetup(){
  const d = ui.draft;
  const opts = [['none','Kullanmıyorum'],['copper_iud','Bakır spiral'],['pill','Doğum kontrol hapı'],['hormonal_iud','Hormonal spiral / implant'],['other_hormonal','Diğer hormonal yöntem']];
  return card(`${head('Döngü takibi · isteğe bağlı','Enerjine göre günlük öneri')}
    <div style="font-size:13px;color:var(--text-sub);line-height:1.5">Her sabah 10 saniyelik bir kayıtla o günün antrenmanını ve beslenmesini enerjine göre ayarlarız. Regl döngün de hesaba katılır ama asıl belirleyici senin o günkü hissin, çünkü araştırmalar döngü evresinin kuvvete belirgin bir etkisini göstermiyor.</div>
    <div style="font-size:12px;color:var(--muted);margin-top:8px;line-height:1.5">Bu bilgiler sağlık verisidir. Yalnız bu telefonda saklanır, sunucuya gönderilmez, istediğin an silebilirsin. Uygulama doğum kontrolü ya da gebelik takibi için kullanılamaz; öneriler genel bilgidir, tıbbi tavsiye değildir.</div>
    <label style="display:block;font-size:13px;margin-top:12px">Son regl başlangıç tarihi
      <input type="date" class="prof-input" max="${todayKey()}" value="${esc(d.lastStart||'')}" onchange="Cycle.draft('lastStart',this.value)" style="display:block;width:100%;margin-top:4px"></label>
    <label style="display:block;font-size:13px;margin-top:10px">Ortalama döngü uzunluğu (gün)
      <input type="number" class="prof-input" min="21" max="45" value="${esc(d.avgLen||28)}" onchange="Cycle.draft('avgLen',+this.value)" style="display:block;width:100%;margin-top:4px"></label>
    <div style="font-size:13px;margin-top:10px">Hormonal doğum kontrolü</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${opts.map(([id,l])=>chip((d.contraception||'none')===id, l, `Cycle.draft('contraception','${id}')`)).join('')}</div>
    <label style="display:flex;gap:8px;align-items:flex-start;font-size:13px;margin-top:12px"><input type="checkbox" ${d.consent?'checked':''} onchange="Cycle.draft('consent',this.checked)"> Sağlık verilerimin bu cihazda bu amaçla işlenmesine açık rıza veriyorum.</label>
    <div style="display:flex;gap:8px;margin-top:12px">
      <button class="btn btn-sm" style="flex:1" onclick="Cycle.saveSetup()">Başlat</button>
      <button class="btn btn-outline btn-sm" onclick="Cycle.toggle(false)">Vazgeç</button>
    </div>`);
}

function renderCheckin(state){
  const d = ui.draft;
  const scale = (key, label) => `<div style="margin-top:10px"><div style="font-size:13px">${label}</div>
    <div style="display:flex;gap:6px;margin-top:5px">${[1,2,3,4,5].map(n=>chip(d[key]===n, String(n), `Cycle.draft('${key}',${n})`)).join('')}</div></div>`;
  const pain = [['none','Yok'],['mild','Hafif'],['strong','Güçlü']];
  return card(`${head('Sabah kaydı','Bugün nasılsın?')}
    ${scale('energy','Enerji (1 düşük · 5 yüksek)')}
    ${scale('sleep','Uyku kalitesi')}
    ${scale('mood','Ruh hali')}
    <div style="margin-top:10px"><div style="font-size:13px">Ağrı / kramp</div><div style="display:flex;gap:6px;margin-top:5px">${pain.map(([id,l])=>chip(d.pain===id,l,`Cycle.draft('pain','${id}')`)).join('')}</div></div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">
      ${chip(!!d.bloat,'Şişkinlik var',`Cycle.draft('bloat',${!d.bloat})`)}
      ${chip(!!d.appetite,'İştahım arttı',`Cycle.draft('appetite',${!d.appetite})`)}
      ${chip(!!d.periodToday,'Regl bugün başladı',`Cycle.draft('periodToday',${!d.periodToday})`)}
    </div>
    <div style="display:flex;gap:8px;margin-top:12px">
      <button class="btn btn-sm" style="flex:1" onclick="Cycle.saveCheckin()">Kaydet</button>
      <button class="btn btn-outline btn-sm" onclick="Cycle.cancel()">Vazgeç</button>
    </div>`);
}

function renderResult(state, c){
  const t = todayKey();
  const ph = phaseFor(state, t);
  const def = phaseDefault(ph);
  const score = c ? readiness(c, ph) : null;
  const dt = c ? dayType(score) : def.day;
  const changed = c && dt.id !== def.day.id;
  const al = alerts(state, t);
  const tips = nutritionTips(ph, c);
  const phaseTxt = ph ? (ph.hormonal ? 'Hormonal yöntem: evre hesaba katılmıyor' : `${PHASE_LABEL[ph.id]} · döngünün ${ph.day}. günü${ph.lowConfidence?' (tahmin güveni düşük)':''}`) : '';
  return card(`${head(c ? 'Bugün · sabah kaydına göre' : 'Bugün · döngüne göre', c ? `${dt.label} · ${score}/100` : dt.label)}
    <div style="font-size:12px;color:var(--muted)">${esc(phaseTxt)}</div>
    ${changed ? `<div style="font-size:12px;margin-top:6px;color:var(--acc)">Döngüne göre öneri "${esc(def.day.label)}" idi; sabah kaydına göre güncellendi.</div>` : ''}
    ${al.map(a=>`<div style="margin-top:10px;padding:10px;border-radius:10px;background:${a.level==='warn'?'rgba(239,68,68,.12)':'var(--surface2)'};font-size:13px;line-height:1.45">${esc(a.text)}${srcLine(a.src)}</div>`).join('')}
    <div style="margin-top:12px;font-size:14px;line-height:1.5"><b>Antrenman:</b> ${esc(dt.advice)}${dt.id==='light'?srcLine('rir'):''}</div>
    ${def.notes.map(n=>`<div style="font-size:13px;line-height:1.5;margin-top:6px">• ${esc(n.text)}${srcLine(n.src)}</div>`).join('')}
    ${c && dt.id!=='normal' && dt.id!=='strong'?`<div style="font-size:12px;color:var(--muted);margin-top:4px">Isınınca kendini iyi hissedersen normal programa geçebilirsin.</div>`:''}
    ${!c?`<button class="btn btn-outline btn-sm" style="width:100%;margin-top:10px" onclick="Cycle.redo()">Bugün nasılsın? Sabah kaydı (isteğe bağlı)</button>`:''}
    <div style="margin-top:12px;font-size:14px"><b>Beslenme</b></div>
    ${tips.map(x=>`<div style="font-size:13px;line-height:1.5;margin-top:4px">• ${esc(x.text)}${srcLine(x.src)}</div>`).join('')}
    <details style="margin-top:12px;font-size:12px;color:var(--muted)"><summary style="cursor:pointer">Bu öneri nasıl hesaplanıyor?</summary>
      <div style="margin-top:6px;line-height:1.5">Varsayılan öneri döngü evrene göre. Araştırmalar evreye göre antrenmanı azaltmayı desteklemediği için varsayılan her evrede normal program; evreye özgü notlar kanıtı olan konularda. Sabah kaydını doldurursan öneri o günkü hissine göre değişir: puanın %75'i sabah kaydından, %25'i evreden gelir. Hormonal yöntem ya da düzensiz döngüde yalnız sabah kaydı kullanılır.</div>
      ${srcLine('phase')}${srcLine('early')}</details>
    <div style="display:flex;gap:8px;margin-top:12px">
      ${c?`<button class="btn btn-outline btn-sm" style="flex:1" onclick="Cycle.redo()">Kaydı düzelt</button>`:''}
      <button class="btn btn-outline btn-sm" style="flex:1" onclick="Cycle.markPeriod()">Regl bugün başladı</button>
    </div>
    <button onclick="Cycle.erase()" style="background:none;border:none;color:var(--muted);font-size:12px;margin-top:10px;cursor:pointer;text-decoration:underline">Döngü verilerimi sil ve kapat</button>`);
}

function render(){
  const el = document.getElementById('dashCycleCard');
  if(!el) return;
  const p = profile();
  if(!eligible(p)){ el.innerHTML = ''; return; }
  const state = load(p.id);
  if(!state || !state.consent){
    if(!ui.open){
      el.innerHTML = `<button onclick="Cycle.toggle(true)" style="width:100%;text-align:left;background:var(--surface);border:1px dashed var(--border);border-radius:14px;padding:14px;color:inherit;cursor:pointer;font-size:14px">🌙 Enerjine ve döngüne göre günlük öneri al <span style="color:var(--muted);font-size:12px">· isteğe bağlı</span></button>`;
      return;
    }
    el.innerHTML = renderSetup(); return;
  }
  const c = state.checkins && state.checkins[todayKey()];
  el.innerHTML = ui.editing ? renderCheckin(state) : renderResult(state, c || null);
}

const Cycle = {
  render,
  toggle(open){ ui.open = open; ui.draft = open ? { avgLen:28, contraception:'none' } : {}; render(); },
  draft(k, v){ ui.draft[k] = v; render(); },
  saveSetup(){
    const p = profile(); if(!p) return;
    const d = ui.draft;
    if(!d.consent){ alert('Devam etmek için açık rıza kutusunu işaretlemelisin.'); return; }
    if(!d.lastStart){ alert('Son regl başlangıç tarihini seç.'); return; }
    const len = Math.max(21, Math.min(45, +d.avgLen || 28));
    save(p.id, { consent:true, consentAt:new Date().toISOString(), lastStart:d.lastStart, starts:[d.lastStart], avgLen:len, contraception:d.contraception||'none', checkins:{} });
    ui = { draft:{}, open:false }; render();
  },
  saveCheckin(){
    const p = profile(); if(!p) return;
    const s = load(p.id); if(!s) return;
    const d = ui.draft;
    if(!d.energy || !d.sleep || !d.mood || !d.pain){ alert('Enerji, uyku, ruh hali ve ağrıyı işaretle.'); return; }
    const t = todayKey();
    if(d.periodToday){ s.lastStart = t; s.starts = [...new Set([...(s.starts||[]), t])].sort(); }
    s.checkins = s.checkins || {};
    s.checkins[t] = { energy:d.energy, sleep:d.sleep, mood:d.mood, pain:d.pain, bloat:!!d.bloat, appetite:!!d.appetite };
    // Yalnız son 120 günün kaydı tutulur.
    const cut = fmt(new Date(Date.now() - 120*DAY));
    Object.keys(s.checkins).forEach(k=>{ if(k < cut) delete s.checkins[k]; });
    save(p.id, s); ui = { draft:{}, open:false, editing:false }; render();
  },
  redo(){
    const p = profile(); const s = p && load(p.id);
    ui.draft = Object.assign({}, s && s.checkins && s.checkins[todayKey()]); ui.editing = true; render();
  },
  cancel(){ ui.editing = false; ui.draft = {}; render(); },
  markPeriod(){
    const p = profile(); const s = p && load(p.id); if(!s) return;
    const t = todayKey();
    s.lastStart = t; s.starts = [...new Set([...(s.starts||[]), t])].sort();
    save(p.id, s); render();
  },
  erase(){
    const p = profile(); if(!p) return;
    if(!confirm('Döngü ve sabah kaydı verilerinin tamamı bu cihazdan silinecek. Emin misin?')) return;
    try{ localStorage.removeItem(keyFor(p.id)); }catch(e){}
    ui = { draft:{}, open:false }; render();
  }
};
root.Cycle = Cycle;
root.renderDashCycleCard = render;
})(typeof window !== 'undefined' ? window : globalThis);
