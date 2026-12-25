// Haftalık kas haritasının hesapları: hafta sınırları, set dağıtımı, durum, eğilim ve öneri.
// Saf fonksiyonlardır; veriyi gym_tracker.html yükler ve çizer.
(function(root){
'use strict';
const AYAR={
  birincil:1, ikincil:0.5,          // bir setin ana ve yardımcı kasa yazdığı pay
  hedef:{none:[4,10],beginner:[4,10],intermediate:[6,14],advanced:[10,20]}, // haftalık set, seviyeye göre
  varsayilan:[10,20],               // seviye seçilmemişse
  hafta:8, enAzHafta:3,             // grafikteki hafta sayısı; eğilim için gereken tam hafta
};
const KASLAR=[
  {id:'pectoral',ad:'Göğüs',yon:'front'},{id:'front_delt',ad:'Ön omuz',yon:'front'},{id:'side_delt',ad:'Yan omuz',yon:'front'},
  {id:'biceps',ad:'Biceps',yon:'front'},{id:'brachialis',ad:'Ön kol',yon:'front'},{id:'abs',ad:'Karın',yon:'front'},{id:'quad',ad:'Ön bacak',yon:'front'},
  {id:'traps',ad:'Trapez',yon:'back'},{id:'rear_delt',ad:'Arka omuz',yon:'back'},{id:'rhomboid',ad:'Orta sırt',yon:'back'},{id:'lat',ad:'Kanat',yon:'back'},
  {id:'triceps',ad:'Triceps',yon:'back'},{id:'glute',ad:'Kalça',yon:'back'},{id:'hamstring',ad:'Arka bacak',yon:'back'},{id:'calves',ad:'Baldır',yon:'back'},
];
const DURUM={yok:{ad:'Yok',im:'–'},az:{ad:'Az',im:'↓'},hedef:{ad:'Hedefte',im:'✓'},fazla:{ad:'Fazla',im:'↑'}};
const AYLAR=['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'];

const gunEkle=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
function haftaBasi(d){return gunEkle(d,-((d.getDay()+6)%7));}
// son: listedeki en yeni haftanın bu haftaya göre sırası (0 = bu hafta, -8 = 8 hafta önce)
function haftalar(simdi,son=0,n=AYAR.hafta){
  const bu=haftaBasi(simdi);
  return Array.from({length:n},(_,i)=>{const sira=son-(n-1-i);return {sira,bas:gunEkle(bu,sira*7),bit:gunEkle(bu,sira*7+7)};});
}
function haftaAdi(h){
  if(h.sira===0) return 'Bu hafta';
  if(h.sira===-1) return 'Geçen hafta';
  const s=gunEkle(h.bas,6);
  return h.bas.getMonth()===s.getMonth()?`${h.bas.getDate()}–${s.getDate()} ${AYLAR[s.getMonth()]}`:`${h.bas.getDate()} ${AYLAR[h.bas.getMonth()]} – ${s.getDate()} ${AYLAR[s.getMonth()]}`;
}
// Seçili haftayı içeren 8 haftalık sayfanın son haftası: 0, -8, -16...
function pencereSonu(sira){return -AYAR.hafta*Math.floor(-sira/AYAR.hafta)||0;}
const say=n=>String(Math.round(n*10)/10).replace('.',',');
// Tamamlanan setleri haftalara böler. Isınma sayılmaz. Toplamda her set bir kez sayılır.
function dagit(satirlar,hs){
  const sonuc=hs.map(()=>({toplam:0,hareketler:{}}));
  (satirlar||[]).forEach(r=>{
    if(!r||r.is_warmup||!r.exercise_name) return;
    const t=new Date(r.logged_at), i=hs.findIndex(h=>t>=h.bas&&t<h.bit);
    if(i<0) return;
    sonuc[i].toplam++;
    sonuc[i].hareketler[r.exercise_name]=(sonuc[i].hareketler[r.exercise_name]||0)+1;
  });
  return sonuc;
}
function durum(set,min,max){return !(set>0)?'yok':set<min?'az':set<=max?'hedef':'fazla';}
// Yalnız bitmiş haftalar eğilime girer. İlk kayıttan önceki haftalar sıfır değil boşluktur.
function tamHaftalar(degerler,hs,ilkKayit){
  const ilk=ilkKayit?haftaBasi(new Date(ilkKayit)):null;
  return hs.map((h,i)=>!ilk||h.bas<ilk||h.sira>=0?null:degerler[i]);
}
// En küçük kareler doğrusu; null değerler atlanır.
function egilim(seri){
  const n=[];(seri||[]).forEach((y,x)=>{if(y!==null&&y!==undefined)n.push([x,y]);});
  if(n.length<AYAR.enAzHafta||!n.some(p=>p[1]>0)) return null;
  const mx=n.reduce((a,p)=>a+p[0],0)/n.length, my=n.reduce((a,p)=>a+p[1],0)/n.length;
  const egim=n.reduce((a,p)=>a+(p[0]-mx)*(p[1]-my),0)/n.reduce((a,p)=>a+(p[0]-mx)**2,0);
  const y=x=>Math.max(0,my+egim*(x-mx)), x0=n[0][0], x1=n[n.length-1][0];
  return {egim,ort:my,n:n.length,x0,x1,y0:y(x0),y1:y(x1),yon:Math.abs(egim)<Math.max(0.25,my*0.03)?0:Math.sign(egim)};
}
function egilimCumlesi(seri,ne){
  const e=egilim(seri);
  if(!e){
    const v=(seri||[]).filter(x=>x!==null&&x!==undefined);
    if(v.length>=AYAR.enAzHafta) return `Son ${v.length} tam haftada kayıt yok.`;
    return `Eğilim için ${AYAR.enAzHafta} tam hafta kayıt gerekiyor, şu an ${v.length} var.`;
  }
  if(!e.yon) return `Son ${e.n} tam haftada ${ne} aynı seviyede: haftada ortalama ${say(e.ort)} set.`;
  return `Son ${e.n} tam haftada ${ne} haftada ortalama ${say(Math.abs(e.egim))} ${e.yon>0?'artıyor':'azalıyor'}.`;
}
// Tek öneri. kalan: bu haftanın planında yapılmamış set. plandaki/yeni: hareket adı.
function oneri(o){
  const {set,min,max,kalan=0,buHafta,dikkat,plandaki,yeni,enCok}=o, d=durum(set,min,max), bitince=buHafta?'':' Gelecek hafta için:';
  if(d==='hedef') return buHafta?'Hedeftesin. Bu kas için bu hafta ek set gerekmiyor.':'O hafta hedefi tutturdun. Aynı düzeni sürdür.';
  if(d==='fazla'){
    const n=Math.min(3,Math.ceil(set-max));
    return `Hedefin ${say(set-max)} set üstünde. Gelecek hafta ${enCok?enCok+' hareketinden':'bu kastan'} ${n} set azalt.`;
  }
  if(buHafta&&kalan>0&&set+kalan>=min) return `Bu hafta planında ${say(kalan)} set daha var${plandaki?` (${plandaki})`:''}. Yaparsan hedefe ulaşırsın.`;
  if(dikkat) return 'Programın bilerek hafif tutuldu. Set eklemeden önce bir uzmana danış.';
  const n=Math.max(1,Math.min(3,Math.ceil(min-set-(buHafta?kalan:0))));
  if(plandaki) return `Hedefin altında.${bitince} ${plandaki} hareketine ${n} set ekle.`;
  if(yeni) return `Programında bu kası doğrudan çalıştıran hareket yok. ${yeni} ile haftada ${n} set başla.`;
  return `Hedefin altında. Haftada ${n} set ekleyerek başla.`;
}
root.MuscleMap={AYAR,KASLAR,DURUM,haftaBasi,haftalar,haftaAdi,pencereSonu,say,dagit,durum,tamHaftalar,egilim,egilimCumlesi,oneri};
if(typeof module!=='undefined'&&module.exports) module.exports=root.MuscleMap;
})(typeof window!=='undefined'?window:globalThis);
